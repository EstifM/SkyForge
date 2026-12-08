import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshLambertMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { WORLD } from '../core/GameConfig';
import { clamp, lerp, smoothstep } from '../core/math';
import { applyRetroShading } from '../rendering/RetroShading';
import { CanyonIsland } from './CanyonIsland';
import { FLATTEN_ZONES, ISLANDS, type IslandDef } from './IslandDefs';
import { createNoise2D, fbm, ridged } from './Noise';

const noise = createNoise2D(1337);
const detail = createNoise2D(4242);

function smax(a: number, b: number, k: number) {
  const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
}

function seafloorAt(x: number, z: number) {
  return -46 + 10 * fbm(noise, x * 0.0006, z * 0.0006, 3);
}

function islandHeight(def: IslandDef, x: number, z: number, seafloor: number): number {
  const dx = x - def.x;
  const dz = z - def.z;
  const rot = def.rotation ?? 0;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const rx = (dx * c + dz * s) / (def.stretchX ?? 1);
  const rz = (-dx * s + dz * c) / (def.stretchZ ?? 1);
  let d = Math.hypot(rx, rz) / def.radius;
  if (d > 1.45) return -Infinity; // cheap reject before noise warp
  d *= 1 + 0.22 * fbm(noise, x * 0.0012, z * 0.0012, 3) + 0.05 * detail(x * 0.006, z * 0.006);
  if (d >= 1.02) return -Infinity;
  const t = clamp(1 - d, 0, 1);
  const H = def.height;
  const rough = def.roughness ?? 1;
  let h = 0;
  switch (def.profile) {
    case 'volcano': {
      h = H * Math.pow(t, 1.75);
      h += H * 0.16 * rough * ridged(detail, x * 0.0032, z * 0.0032, 4) * t * (1 - t) * 3;
      h -= H * 0.3 * smoothstep(0.11, 0, d); // crater
      break;
    }
    case 'hill': {
      const st = t * t * (3 - 2 * t);
      h = H * Math.pow(st, 1.2) + H * 0.25 * rough * fbm(detail, x * 0.006, z * 0.006, 3) * t;
      break;
    }
    case 'plateau': {
      h = H * smoothstep(0.1, 0.35, t) + 3 * rough * fbm(detail, x * 0.004, z * 0.004, 2);
      break;
    }
    case 'ridge': {
      h = H * Math.pow(t, 1.3) * (0.6 + 0.5 * rough * ridged(detail, x * 0.0025, z * 0.0025, 4));
      break;
    }
    case 'atoll': {
      // ring reef around a shallow turquoise lagoon
      const ring = Math.max(0, 1 - Math.abs(d - 0.74) / 0.11);
      const lagoon = lerp(seafloor, -4.5 + 1.5 * fbm(detail, x * 0.01, z * 0.01, 2), smoothstep(0.95, 0.8, d));
      const crest = H * Math.pow(ring, 1.4) * (0.75 + 0.5 * fbm(detail, x * 0.008, z * 0.008, 2)) - 2.5;
      return Math.max(lagoon, crest);
    }
  }
  const base = lerp(seafloor, -3, smoothstep(0, 0.12, t)) + 8 * smoothstep(0.1, 0.22, t);
  return base + h;
}

function flattenWeight(x: number, z: number) {
  for (const zone of FLATTEN_ZONES) {
    const dx = x - zone.x;
    const dz = z - zone.z;
    const c = Math.cos(zone.rotation);
    const s = Math.sin(zone.rotation);
    const lx = Math.abs(dx * c + dz * s) - zone.halfX;
    const lz = Math.abs(-dx * s + dz * c) - zone.halfZ;
    const outside = Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
    if (outside < zone.margin) return { w: 1 - smoothstep(0, zone.margin, outside), h: zone.height, zone };
  }
  return null;
}

/** The authored + procedural height function (expensive; used to bake the grid). */
export function analyticHeight(x: number, z: number): number {
  const sea = seafloorAt(x, z);
  let h = sea;
  for (const def of ISLANDS) {
    const ih = islandHeight(def, x, z, sea);
    if (ih > -Infinity) h = smax(h, ih, 12);
  }
  const f = flattenWeight(x, z);
  if (f) h = lerp(h, f.h, f.w);
  return h;
}

const C = {
  deepSand: new Color('#b89f6a'),
  sand: new Color('#ead39a'),
  wetSand: new Color('#cdb47c'),
  grassLight: new Color('#86c94a'),
  grass: new Color('#5daa36'),
  dryGrass: new Color('#a6bf5b'),
  jungle: new Color('#3a8a30'),
  jungleDark: new Color('#2a6b2a'),
  rock: new Color('#8d8172'),
  rockDark: new Color('#625a52'),
  ash: new Color('#4d4441'),
  crater: new Color('#2f2725'),
  lava: new Color('#d8572a'),
};
const tmpColor = new Color();

export class Terrain {
  readonly size = WORLD.terrainSize;
  readonly half = WORLD.terrainSize / 2;
  readonly segments: number;
  readonly cell: number;
  readonly heights: Float32Array;
  readonly mesh: Mesh;
  readonly depthTexture: DataTexture;
  /** High-resolution tile for Ochre Mesa and the Sunder Gorge, north of the archipelago. */
  readonly canyon: CanyonIsland;

  constructor(segments: number, receiveShadow: boolean) {
    this.segments = segments;
    this.canyon = new CanyonIsland(segments >= 320 ? 11 : segments >= 256 ? 13 : 16, receiveShadow);
    this.cell = this.size / segments;
    const n = segments + 1;
    this.heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        this.heights[j * n + i] = analyticHeight(-this.half + i * this.cell, -this.half + j * this.cell);
      }
    }
    this.mesh = this.buildMesh(receiveShadow);
    this.depthTexture = this.buildDepthTexture();
  }

  private buildMesh(receiveShadow: boolean): Mesh {
    const n = this.segments + 1;
    const positions = new Float32Array(n * n * 3);
    const colors = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const x = -this.half + i * this.cell;
        const z = -this.half + j * this.cell;
        const h = this.heights[k];
        positions[k * 3] = x;
        positions[k * 3 + 1] = h;
        positions[k * 3 + 2] = z;
        this.colorFor(x, z, h, i, j, tmpColor);
        colors[k * 3] = tmpColor.r;
        colors[k * 3 + 1] = tmpColor.g;
        colors[k * 3 + 2] = tmpColor.b;
      }
    }
    const index = new Uint32Array(this.segments * this.segments * 6);
    let p = 0;
    for (let j = 0; j < this.segments; j++) {
      for (let i = 0; i < this.segments; i++) {
        const a = j * n + i;
        const b = (j + 1) * n + i;
        const c = (j + 1) * n + i + 1;
        const d = j * n + i + 1;
        index[p++] = a;
        index[p++] = b;
        index[p++] = d;
        index[p++] = b;
        index[p++] = c;
        index[p++] = d;
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    geo.setIndex(new BufferAttribute(index, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat = applyRetroShading(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    const mesh = new Mesh(geo, mat);
    mesh.receiveShadow = receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.name = 'terrain';
    return mesh;
  }

  private gridSlope(i: number, j: number): number {
    const n = this.segments + 1;
    const i0 = Math.max(i - 1, 0);
    const i1 = Math.min(i + 1, this.segments);
    const j0 = Math.max(j - 1, 0);
    const j1 = Math.min(j + 1, this.segments);
    const dx = (this.heights[j * n + i1] - this.heights[j * n + i0]) / ((i1 - i0) * this.cell);
    const dz = (this.heights[j1 * n + i] - this.heights[j0 * n + i]) / ((j1 - j0) * this.cell);
    return Math.hypot(dx, dz);
  }

  private colorFor(x: number, z: number, h: number, i: number, j: number, out: Color) {
    const slope = this.gridSlope(i, j);
    const n1 = detail(x * 0.01, z * 0.01);
    const n2 = noise(x * 0.04, z * 0.04);
    const beachLine = 4 + n1 * 2.5;
    if (h < -2) {
      out.copy(C.wetSand).lerp(C.deepSand, clamp(-h / 30, 0, 1));
    } else if (h < beachLine) {
      out.copy(C.sand).lerp(C.wetSand, clamp(1 - h / beachLine, 0, 1) * 0.5);
    } else {
      // vegetation band by altitude
      const f = flattenWeight(x, z);
      if (h < 70) out.copy(C.grassLight).lerp(C.grass, clamp((h - beachLine) / 50 + n1 * 0.4, 0, 1));
      else if (h < 320) out.copy(C.jungle).lerp(C.jungleDark, clamp(0.5 + n1 * 0.8, 0, 1));
      else out.copy(C.jungleDark).lerp(C.rock, smoothstep(320, 420, h));
      if (f && f.w > 0.5) out.lerp(C.dryGrass, 0.7);
      // rock on steep slopes
      const rockAmt = smoothstep(0.55, 0.95, slope + n2 * 0.12);
      if (rockAmt > 0) out.lerp(h > 300 ? C.rockDark : C.rock, rockAmt);
      // volcanic summit
      if (h > 430) out.lerp(C.ash, smoothstep(430, 520, h));
      const dc = Math.hypot(x, z + 80);
      if (dc < 220 && h > 300) out.lerp(C.crater, smoothstep(220, 120, dc));
      if (dc < 60 && h > 300) out.lerp(C.lava, 0.6);
    }
    // gentle per-vertex variation
    const v = 1 + n2 * 0.06;
    out.r *= v;
    out.g *= v;
    out.b *= v;
  }

  private buildDepthTexture(): DataTexture {
    const n = this.segments + 1;
    const data = new Uint8Array(n * n * 4);
    for (let k = 0; k < n * n; k++) {
      const depth = clamp(-this.heights[k] / 45, 0, 1);
      data[k * 4] = Math.round(depth * 255);
      data[k * 4 + 3] = 255;
    }
    const tex = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  /** Height of the rendered (triangulated) surface; matches the mesh exactly. */
  heightAt(x: number, z: number): number {
    if (this.canyon.contains(x, z)) return this.canyon.heightAt(x, z);
    const gx = (x + this.half) / this.cell;
    const gz = (z + this.half) / this.cell;
    if (gx < 0 || gz < 0 || gx >= this.segments || gz >= this.segments) return seafloorAt(x, z);
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const fx = gx - i;
    const fz = gz - j;
    const n = this.segments + 1;
    const ha = this.heights[j * n + i];
    const hb = this.heights[(j + 1) * n + i];
    const hc = this.heights[(j + 1) * n + i + 1];
    const hd = this.heights[j * n + i + 1];
    if (fx + fz < 1) return ha + (hd - ha) * fx + (hb - ha) * fz;
    return hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
  }

  /** Surface the aircraft can collide with: terrain or sea, whichever is higher. */
  surfaceAt(x: number, z: number): number {
    return Math.max(this.heightAt(x, z), WORLD.seaLevel);
  }

  slopeAt(x: number, z: number): number {
    const e = this.canyon.contains(x, z) ? this.canyon.cell * 0.5 : this.cell * 0.5;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
    this.depthTexture.dispose();
    this.canyon.dispose();
  }
}

/** True inside an authored flat zone (runway, village) — keeps props off them. */
export function inFlattenZone(x: number, z: number): boolean {
  const f = flattenWeight(x, z);
  return !!f && f.w > 0.05;
}
