import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, Mesh, MeshLambertMaterial, RGBAFormat, UnsignedByteType } from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { applyRetroShading } from '../rendering/RetroShading';
import { createNoise2D, fbm } from './Noise';

const noise = createNoise2D(7331);
const detail = createNoise2D(9001);

/**
 * Ochre Mesa: a big plateau island north of the archipelago, cut by the Sunder Gorge.
 * The gorge is a terraced red-rock canyon wide enough to fly through, with a river
 * (below sea level, so the ocean fills it) along its floor. Two side forks join it.
 *
 * The island lives in its own high-resolution height tile (10–16 m cells) because the
 * archipelago grid (~28–51 m) is far too coarse for canyon walls.
 */
export const CANYON = {
  /** Tile bounds (world metres). */
  x0: -2800,
  x1: 2800,
  z0: -8000,
  z1: -4300,
  /** Island centre and half-extents of the plateau. */
  cx: 0,
  cz: -6150,
  ax: 2450,
  az: 1600,
  /** Plateau height above the sea. */
  top: 245,
} as const;

export interface CanyonPath {
  name: string;
  /** Half width at the rim and at the floor (metres). */
  rim: number;
  floor: number;
  /** Half width of the river channel. */
  river: number;
  points: [number, number][];
}

/** Main gorge runs west → east; the forks join it from the north and the south coast. */
export const CANYON_PATHS: CanyonPath[] = [
  {
    name: 'Sunder Gorge',
    rim: 235,
    floor: 58,
    river: 24,
    points: [
      [-3300, -5850],
      [-2800, -5900],
      [-2100, -6000],
      [-1400, -6250],
      [-700, -6330],
      [0, -6230],
      [700, -6000],
      [1400, -5920],
      [2100, -6060],
      [2800, -6300],
      [3300, -6320],
    ],
  },
  {
    name: 'North Fork',
    rim: 175,
    floor: 38,
    river: 14,
    points: [
      [250, -8300],
      [380, -7700],
      [260, -7100],
      [420, -6550],
      [700, -6000],
    ],
  },
  {
    name: 'South Fork',
    rim: 170,
    floor: 36,
    river: 13,
    points: [
      [-1400, -6250],
      [-1150, -5750],
      [-1000, -5200],
      [-1120, -4650],
      [-1080, -4100],
    ],
  },
];

/** Wide amphitheatre where the north fork meets the gorge, with a lone butte in it. */
export const AMPHITHEATRE = { x: 650, z: -6030, r: 520 };
export const ANVIL_BUTTE = { x: 620, z: -5800, r: 75, height: 205 };

/** Flat-topped mesas on the plateau. */
const MESAS = [
  { x: -1950, z: -6950, r: 260, h: 70 },
  { x: 1750, z: -6900, r: 300, h: 60 },
  { x: -450, z: -7350, r: 220, h: 80 },
  { x: 1650, z: -5050, r: 210, h: 55 },
  { x: -2050, z: -5250, r: 180, h: 50 },
];

// --- path geometry -------------------------------------------------------------

interface Sampled {
  def: CanyonPath;
  xs: Float32Array;
  zs: Float32Array;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Catmull-Rom through the control points, sampled every ~20 m. */
export function samplePath(points: [number, number][], step = 20): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

const SAMPLED: Sampled[] = CANYON_PATHS.map((def) => {
  const pts = samplePath(def.points);
  const xs = new Float32Array(pts.map((p) => p[0]));
  const zs = new Float32Array(pts.map((p) => p[1]));
  const pad = def.rim * 2 + 80;
  return {
    def,
    xs,
    zs,
    minX: Math.min(...xs) - pad,
    maxX: Math.max(...xs) + pad,
    minZ: Math.min(...zs) - pad,
    maxZ: Math.max(...zs) + pad,
  };
});

function distToPath(p: Sampled, x: number, z: number): number {
  let best = Infinity;
  const { xs, zs } = p;
  for (let i = 0; i < xs.length - 1; i++) {
    const ax = xs[i];
    const az = zs[i];
    const bx = xs[i + 1] - ax;
    const bz = zs[i + 1] - az;
    const px = x - ax;
    const pz = z - az;
    // quick reject: segments are ~20 m long, so a far start point means a far segment
    const r = best + 30;
    if (px * px + pz * pz > r * r) continue;
    const t = clamp((px * bx + pz * bz) / (bx * bx + bz * bz), 0, 1);
    const d = Math.hypot(px - bx * t, pz - bz * t);
    if (d < best) best = d;
  }
  return best;
}

/** Steps: a cliff over the first part of each step, then a flat shelf. */
function terrace(t: number, steps: number) {
  if (t >= 1) return 1;
  const s = t * steps;
  const k = Math.floor(s);
  return (k + smoothstep(0.04, 0.42, s - k)) / steps;
}

function seafloorAt(x: number, z: number) {
  return -46 + 10 * fbm(noise, x * 0.0006, z * 0.0006, 3);
}

/** Plateau top before the canyons are carved. */
function plateauTop(x: number, z: number) {
  let top = CANYON.top + 14 * fbm(noise, x * 0.0011, z * 0.0011, 3);
  for (const m of MESAS) {
    const d = Math.hypot(x - m.x, z - m.z) * (1 + 0.18 * detail(x * 0.004, z * 0.004));
    if (d < m.r + 60) top += m.h * terrace(smoothstep(m.r + 50, m.r - 30, d), 2);
  }
  return top;
}

/** Island outline: 0 inside, 1 at the coast (rounded rectangle with a ragged edge). */
function islandR(x: number, z: number) {
  const u = (x - CANYON.cx) / CANYON.ax;
  const v = (z - CANYON.cz) / CANYON.az;
  const r = Math.pow(Math.abs(u) ** 3 + Math.abs(v) ** 3, 1 / 3);
  return r * (1 + 0.12 * fbm(noise, x * 0.0008, z * 0.0008, 3) + 0.025 * detail(x * 0.006, z * 0.006));
}

/** Analytic height of the canyon island (expensive; baked into the tile). */
export function canyonHeight(x: number, z: number): number {
  const sea = seafloorAt(x, z);
  const r = islandR(x, z);
  if (r > 1.08) return sea;
  const top = plateauTop(x, z);
  // escarpment down to the sea in three steps, with a narrow beach shelf at the foot
  const coast = smoothstep(1.03, 0.9, r);
  let h = lerp(sea, top, terrace(coast, 3));
  const beach = smoothstep(1.06, 1.0, r) * smoothstep(0.93, 0.99, r);
  h = Math.max(h, lerp(sea, 2.5, beach));

  // carve the canyons
  const wob = 22 * fbm(detail, x * 0.005, z * 0.005, 2);
  const ax = x - AMPHITHEATRE.x;
  const az = z - AMPHITHEATRE.z;
  const widen = 1 + 0.75 * Math.exp(-(ax * ax + az * az) / (AMPHITHEATRE.r * AMPHITHEATRE.r));
  for (const p of SAMPLED) {
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    const def = p.def;
    const rim = def.rim * widen;
    const floor = def.floor * widen;
    const d = distToPath(p, x, z) + wob;
    if (d > rim + 40) continue;
    let ch: number;
    if (d < floor) {
      // river channel below sea level, sandy banks either side
      const bank = smoothstep(def.river * 0.6, floor, d);
      ch = lerp(-6, 5, bank) + 1.5 * detail(x * 0.02, z * 0.02) * bank;
    } else {
      const t = (d - floor) / (rim - floor);
      ch = 5 + (top - 5) * terrace(t, 4);
    }
    if (ch < h) h = ch;
  }

  // Anvil Butte rises out of the amphitheatre floor
  const bd = Math.hypot(x - ANVIL_BUTTE.x, z - ANVIL_BUTTE.z) * (1 + 0.12 * detail(x * 0.01, z * 0.01));
  if (bd < ANVIL_BUTTE.r + 70) {
    const bh = 5 + ANVIL_BUTTE.height * terrace(smoothstep(ANVIL_BUTTE.r + 60, ANVIL_BUTTE.r - 10, bd), 3);
    h = Math.max(h, bh);
  }
  return h;
}

// --- colours -------------------------------------------------------------------

const STRATA = ['#7b4636', '#9a5a3d', '#b8653d', '#cf7c45', '#a84d32', '#d99a62', '#e7c99c', '#c47648', '#b25a3a', '#dcb084', '#a9603f', '#d48a52'].map(
  (c) => new Color(c),
);
const K = {
  deepSand: new Color('#b89f6a'),
  wetSand: new Color('#cdb47c'),
  sand: new Color('#dcbc84'),
  riverbank: new Color('#6f9a3a'),
  riverbankDark: new Color('#4f7d2e'),
  shelf: new Color('#c99868'),
  scrub: new Color('#cf9a62'),
  scrubDust: new Color('#ddb27c'),
  scrubGreen: new Color('#9c9a56'),
};

// --- the tile ------------------------------------------------------------------

const CHUNK = 64;

export class CanyonIsland {
  readonly cell: number;
  readonly nx: number;
  readonly nz: number;
  readonly heights: Float32Array;
  readonly group = new Group();
  readonly depthTexture: DataTexture;
  private material: MeshLambertMaterial;

  constructor(cell: number, receiveShadow: boolean) {
    this.cell = cell;
    this.nx = Math.ceil((CANYON.x1 - CANYON.x0) / cell);
    this.nz = Math.ceil((CANYON.z1 - CANYON.z0) / cell);
    const w = this.nx + 1;
    this.heights = new Float32Array(w * (this.nz + 1));
    for (let j = 0; j <= this.nz; j++) {
      for (let i = 0; i <= this.nx; i++) this.heights[j * w + i] = canyonHeight(CANYON.x0 + i * cell, CANYON.z0 + j * cell);
    }
    this.material = applyRetroShading(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    const colors = this.buildColors();
    for (let cj = 0; cj < this.nz; cj += CHUNK) {
      for (let ci = 0; ci < this.nx; ci += CHUNK) {
        const mesh = this.buildChunk(ci, cj, Math.min(CHUNK, this.nx - ci), Math.min(CHUNK, this.nz - cj), colors);
        if (!mesh) continue;
        mesh.receiveShadow = receiveShadow;
        this.group.add(mesh);
      }
    }
    this.group.name = 'canyon-island';
    this.depthTexture = this.buildDepthTexture();
  }

  contains(x: number, z: number) {
    return x >= CANYON.x0 && x < CANYON.x1 && z >= CANYON.z0 && z < CANYON.z1;
  }

  private h(i: number, j: number) {
    return this.heights[clamp(j, 0, this.nz) * (this.nx + 1) + clamp(i, 0, this.nx)];
  }

  private buildColors(): Float32Array {
    const w = this.nx + 1;
    const out = new Float32Array(w * (this.nz + 1) * 3);
    const c = new Color();
    for (let j = 0; j <= this.nz; j++) {
      for (let i = 0; i <= this.nx; i++) {
        const x = CANYON.x0 + i * this.cell;
        const z = CANYON.z0 + j * this.cell;
        const h = this.h(i, j);
        const dx = (this.h(i + 1, j) - this.h(i - 1, j)) / (2 * this.cell);
        const dz = (this.h(i, j + 1) - this.h(i, j - 1)) / (2 * this.cell);
        const slope = Math.hypot(dx, dz);
        const n1 = detail(x * 0.012, z * 0.012);
        const n2 = noise(x * 0.05, z * 0.05);
        if (h < -2) c.copy(K.wetSand).lerp(K.deepSand, clamp(-h / 30, 0, 1));
        else if (h < 3.5) c.copy(K.sand);
        else {
          // horizontal rock layers, slightly tilted and wavy like real strata
          const layer = (h + x * 0.004 + 5 * n1) / 19;
          const idx = ((Math.floor(layer) % STRATA.length) + STRATA.length) % STRATA.length;
          c.copy(STRATA[idx]).lerp(STRATA[(idx + 1) % STRATA.length], smoothstep(0.75, 1, layer - Math.floor(layer)) * 0.5);
          const flat = smoothstep(0.45, 0.12, slope);
          if (h < 14) {
            // green strip along the river
            c.lerp(n2 > 0 ? K.riverbank : K.riverbankDark, flat * 0.9);
          } else if (h > CANYON.top - 30) {
            // dusty scrubland on the plateau top
            c.lerp(n1 > 0.5 ? K.scrubGreen : n2 > 0.3 ? K.scrubDust : K.scrub, flat * 0.8);
          } else {
            c.lerp(K.shelf, flat * 0.55);
          }
        }
        const v = 1 + n2 * 0.07;
        out[(j * w + i) * 3] = c.r * v;
        out[(j * w + i) * 3 + 1] = c.g * v;
        out[(j * w + i) * 3 + 2] = c.b * v;
      }
    }
    return out;
  }

  private buildChunk(ci: number, cj: number, cw: number, chh: number, colors: Float32Array): Mesh | null {
    const w = this.nx + 1;
    const vw = cw + 1;
    const vh = chh + 1;
    // skip chunks that are entirely deep seafloor (hidden under the ocean)
    let maxH = -Infinity;
    for (let j = 0; j < vh; j++) for (let i = 0; i < vw; i++) maxH = Math.max(maxH, this.h(ci + i, cj + j));
    if (maxH < -12) return null;
    const pos = new Float32Array(vw * vh * 3);
    const col = new Float32Array(vw * vh * 3);
    for (let j = 0; j < vh; j++) {
      for (let i = 0; i < vw; i++) {
        const k = j * vw + i;
        const g = (cj + j) * w + ci + i;
        pos[k * 3] = CANYON.x0 + (ci + i) * this.cell;
        pos[k * 3 + 1] = this.heights[g];
        pos[k * 3 + 2] = CANYON.z0 + (cj + j) * this.cell;
        col[k * 3] = colors[g * 3];
        col[k * 3 + 1] = colors[g * 3 + 1];
        col[k * 3 + 2] = colors[g * 3 + 2];
      }
    }
    const index = new Uint32Array(cw * chh * 6);
    let p = 0;
    for (let j = 0; j < chh; j++) {
      for (let i = 0; i < cw; i++) {
        const a = j * vw + i;
        const b = (j + 1) * vw + i;
        const c = (j + 1) * vw + i + 1;
        const d = j * vw + i + 1;
        index[p++] = a;
        index[p++] = b;
        index[p++] = d;
        index[p++] = b;
        index[p++] = c;
        index[p++] = d;
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(col, 3));
    geo.setIndex(new BufferAttribute(index, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new Mesh(geo, this.material);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  private buildDepthTexture(): DataTexture {
    // half resolution is plenty for the water colour
    const tw = Math.ceil((this.nx + 1) / 2);
    const th = Math.ceil((this.nz + 1) / 2);
    const data = new Uint8Array(tw * th * 4);
    for (let j = 0; j < th; j++) {
      for (let i = 0; i < tw; i++) {
        const k = j * tw + i;
        data[k * 4] = Math.round(clamp(-this.h(i * 2, j * 2) / 45, 0, 1) * 255);
        data[k * 4 + 3] = 255;
      }
    }
    const tex = new DataTexture(data, tw, th, RGBAFormat, UnsignedByteType);
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  /** World rect the depth texture covers (x, z, width, depth). */
  get depthRect(): [number, number, number, number] {
    const tw = Math.ceil((this.nx + 1) / 2);
    const th = Math.ceil((this.nz + 1) / 2);
    return [CANYON.x0, CANYON.z0, tw * 2 * this.cell, th * 2 * this.cell];
  }

  /** Height of the rendered surface (same triangulation as the mesh). */
  heightAt(x: number, z: number): number {
    const gx = (x - CANYON.x0) / this.cell;
    const gz = (z - CANYON.z0) / this.cell;
    const i = clamp(Math.floor(gx), 0, this.nx - 1);
    const j = clamp(Math.floor(gz), 0, this.nz - 1);
    const fx = gx - i;
    const fz = gz - j;
    const ha = this.h(i, j);
    const hb = this.h(i, j + 1);
    const hc = this.h(i + 1, j + 1);
    const hd = this.h(i + 1, j);
    if (fx + fz < 1) return ha + (hd - ha) * fx + (hb - ha) * fz;
    return hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
  }

  dispose() {
    for (const m of this.group.children) (m as Mesh).geometry.dispose();
    this.material.dispose();
    this.depthTexture.dispose();
  }
}
