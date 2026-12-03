import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  CircleGeometry,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPixelCanvas, disc, grime, rect, toPixelTexture, type PixelCanvas } from '../rendering/PixelTextures';
import { applyRetroShading } from '../rendering/RetroShading';
import type { Livery } from './AircraftStats';

// ---------------------------------------------------------------------------
// Atlas layout (128×128 px). Top view, bottom view, side view and a misc strip.
// ---------------------------------------------------------------------------
const ATLAS = 128;
const X_RANGE = 6.5; // half span mapped in top/bottom views
const Z_MIN = -7.6;
const Z_MAX = 7.6;
const Y_MIN = -1.6;
const Y_MAX = 3.6;

const topPx = (x: number, z: number) => [((x + X_RANGE) / (2 * X_RANGE)) * 64, ((z - Z_MIN) / (Z_MAX - Z_MIN)) * 64];
const sidePx = (z: number, y: number) => [((z - Z_MIN) / (Z_MAX - Z_MIN)) * 128, 64 + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * 56];

function paintAtlas(l: Livery): PixelCanvas {
  const pc = createPixelCanvas(ATLAS, ATLAS);
  const panel = 'rgba(0,0,0,0.10)';
  // TOP -----------------------------------------------------------------
  rect(pc, 0, 0, 64, 64, l.primary);
  for (let i = 3; i < 64; i += 6) {
    rect(pc, 0, i, 64, 1, panel);
    rect(pc, i, 0, 1, 64, panel);
  }
  const [, noseY] = topPx(0, -6.2);
  rect(pc, 0, 0, 64, noseY, l.secondary); // radome
  // spine stripe
  const [sx] = topPx(0, 0);
  const [, s0] = topPx(0, -1.6); // starts behind the canopy
  const [, s1] = topPx(0, 6.0);
  rect(pc, sx - 2, s0, 4, s1 - s0, l.secondary);
  rect(pc, sx - 1, s0, 2, s1 - s0, l.accent);
  // leading edge chevrons
  for (let t = 0; t <= 1; t += 0.02) {
    const x = 0.6 + t * 5.2;
    const z = -1.5 + t * 4.3 + 0.35;
    for (const sgn of [-1, 1]) {
      const [px0, py0] = topPx(sgn * x, z);
      rect(pc, px0, py0, 1, 2, l.secondary);
    }
  }
  // wingtips & stab tips
  for (const sgn of [-1, 1]) {
    const [tx] = topPx(sgn * 5.5, 0);
    const [, ty0] = topPx(0, 2.4);
    const [, ty1] = topPx(0, 4.2);
    rect(pc, tx - 2, ty0, 4, ty1 - ty0, l.accent);
    const [stx] = topPx(sgn * 2.8, 0);
    const [, sty0] = topPx(0, 5.7);
    const [, sty1] = topPx(0, 7.0);
    rect(pc, stx - 1, sty0, 2, sty1 - sty0, l.accent);
    // roundel
    const [rx, ry] = topPx(sgn * 3.4, 1.2);
    disc(pc, rx, ry, 3, l.secondary);
    disc(pc, rx, ry, 2, '#f4f1e8');
    disc(pc, rx, ry, 1, l.accent);
  }
  // BOTTOM --------------------------------------------------------------
  rect(pc, 64, 0, 64, 64, l.belly);
  for (let i = 3; i < 64; i += 6) {
    rect(pc, 64, i, 64, 1, panel);
    rect(pc, 64 + i, 0, 1, 64, panel);
  }
  rect(pc, 64, 0, 64, noseY, l.secondary);
  for (const sgn of [-1, 1]) {
    const [ix, iy0] = topPx(sgn * 1.15, -2.2);
    const [, iy1] = topPx(0, 1.6);
    rect(pc, 64 + ix - 2, iy0, 4, iy1 - iy0, '#2a2e35');
    const [wx] = topPx(sgn * 5.5, 0);
    const [, wy0] = topPx(0, 2.4);
    const [, wy1] = topPx(0, 4.2);
    rect(pc, 64 + wx - 2, wy0, 4, wy1 - wy0, l.accent);
  }
  // SIDE ----------------------------------------------------------------
  rect(pc, 0, 64, 128, 56, l.primary);
  const [, water] = sidePx(0, -0.1);
  rect(pc, 0, water, 128, 120 - water, l.belly);
  const [, cheat0] = sidePx(0, 0.34);
  rect(pc, 0, cheat0, 128, 3, l.accent);
  rect(pc, 0, cheat0 + 3, 128, 1, l.secondary);
  const [noseX] = sidePx(-6.2, 0);
  rect(pc, 0, 64, noseX, 56, l.secondary);
  for (let x = 6; x < 128; x += 7) rect(pc, x, 64, 1, 56, panel);
  // exhaust soot
  for (let i = 0; i < 14; i++) rect(pc, 114 + i, 64, 1, 56, `rgba(30,28,30,${0.03 * i})`);
  // fin band + emblem (symmetric so it reads correctly on both sides)
  const [f0] = sidePx(3.8, 0);
  const [f1] = sidePx(6.4, 0);
  const [, fy0] = sidePx(0, 3.0);
  const [, fy1] = sidePx(0, 2.4);
  rect(pc, f0, fy0, f1 - f0, fy1 - fy0, l.accent);
  const [ex, ey] = sidePx(5.0, 1.6);
  disc(pc, ex, ey, 2, l.secondary);
  rect(pc, ex - 4, ey, 9, 1, l.secondary);
  // intake lip
  const [ia] = sidePx(-2.3, 0);
  const [, iy] = sidePx(0, 0.1);
  rect(pc, ia, iy, 3, 6, '#22262c');
  // MISC strip --------------------------------------------------------------
  rect(pc, 0, 120, 128, 8, l.secondary);
  grime(pc, 12, 31);
  return pc;
}

/** Assigns atlas UVs per triangle by dominant face normal (top/bottom/side/misc). */
function projectUVs(geo: BufferGeometry): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const n = new Vector3();
  const e1 = new Vector3();
  const e2 = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : c;
      let px: number;
      let py: number;
      if (ay >= ax && ay >= az) {
        [px, py] = topPx(p.x, p.z);
        if (n.y < 0) px += 64;
      } else if (ax >= az) {
        [px, py] = sidePx(p.z, p.y);
      } else {
        [px] = topPx(p.x, 0);
        px *= 2;
        py = 124;
      }
      uv[(i + k) * 2] = Math.min(Math.max(px, 0.5), ATLAS - 0.5) / ATLAS;
      uv[(i + k) * 2 + 1] = 1 - Math.min(Math.max(py, 0.5), ATLAS - 0.5) / ATLAS;
    }
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function planform(points: [number, number][], thickness: number): ExtrudeGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const geo = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2); // shape y (forward) → -Z, extrusion → +Y
  return geo;
}

function finShape(points: [number, number][], thickness: number): ExtrudeGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  const geo = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(Math.PI / 2); // shape x (forward) → -Z, extrusion → X
  return geo;
}

const mirrorPts = (pts: [number, number][]) => pts.map(([x, y]) => [-x, y] as [number, number]).reverse();

// Shared outline uniforms (resolution is updated by the renderer on resize).
export const outlineUniforms = {
  uResolution: { value: new Vector2(1920, 1080) },
  uThickness: { value: 1.6 },
};

function makeOutlineMaterial(color: string) {
  return new ShaderMaterial({
    uniforms: { ...outlineUniforms, uColor: { value: new Color(color) } },
    vertexShader: /* glsl */ `
      uniform vec2 uResolution; uniform float uThickness;
      void main() {
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vec2 dir = normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-6);
        clip.xy += dir * uThickness * 2.0 / uResolution * clip.w;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
    side: BackSide,
  });
}

function outlineGeometry(geos: BufferGeometry[]): BufferGeometry {
  const cleaned = geos.map((g) => {
    const c = g.clone();
    for (const name of Object.keys(c.attributes)) if (name !== 'position') c.deleteAttribute(name);
    const m = mergeVertices(c, 1e-3);
    m.computeVertexNormals();
    return m;
  });
  return mergeGeometries(cleaned)!;
}

export interface AircraftParts {
  root: Group;
  /** Group that banks/pitches with control surfaces (child of root). */
  stabs: Group[];
  canards: Group[];
  flaperons: Group[];
  afterburner: Mesh;
  afterburnerMat: ShaderMaterial;
  nozzleGlow: Mesh;
  strobe: Mesh;
  canopy: Mesh;
  outline: Mesh;
  wingtipLeft: Vector3;
  wingtipRight: Vector3;
  materials: Material[];
}

/** Builds the SF-1 Kestrel: low-poly, pixel-art liveried, outlined. Nose points to -Z. */
export function buildKestrel(livery: Livery): AircraftParts {
  const atlas = toPixelTexture(paintAtlas(livery));
  const bodyMat = applyRetroShading(new MeshPhongMaterial({ map: atlas, flatShading: true, shininess: 35, specular: new Color('#3a3a3a') }));
  const canopyMat = applyRetroShading(
    new MeshPhongMaterial({ color: livery.canopy, flatShading: true, shininess: 90, specular: new Color('#9fd3ff'), emissive: new Color('#0b1e2a') }),
  );
  const metalMat = applyRetroShading(new MeshPhongMaterial({ color: '#3b3f47', flatShading: true, shininess: 60 }));

  const root = new Group();
  root.name = 'kestrel';

  // --- static body ---------------------------------------------------------
  const fuselage = new LatheGeometry(
    [
      [0.001, -7.2],
      [0.38, -6.3],
      [0.72, -4.8],
      [0.92, -3.0],
      [1.0, -0.5],
      [0.98, 2.5],
      [0.82, 5.2],
      [0.68, 6.9],
    ].map(([r, z]) => new Vector2(r, z)),
    8,
  );
  fuselage.rotateX(Math.PI / 2);
  fuselage.rotateZ(Math.PI / 8); // flat top facet
  fuselage.scale(1, 0.8, 1);

  const intakeL = new BoxGeometry(0.7, 0.9, 3.8);
  intakeL.translate(-1.05, -0.15, -0.3);
  const intakeR = new BoxGeometry(0.7, 0.9, 3.8);
  intakeR.translate(1.05, -0.15, -0.3);
  const spine = new BoxGeometry(0.7, 0.45, 6);
  spine.translate(0, 0.72, 1.8);

  const wingPts: [number, number][] = [
    [0.6, 1.5],
    [5.6, -2.7],
    [5.9, -3.9],
    [0.6, -4.6],
  ];
  const wingR = planform(wingPts, 0.2);
  const wingL = planform(mirrorPts(wingPts), 0.2);
  wingR.translate(0, -0.12, 0);
  wingL.translate(0, -0.12, 0);

  const finPts: [number, number][] = [
    [-2.3, 0],
    [-4.7, 2.9],
    [-6.1, 2.9],
    [-6.5, 0],
  ];
  const fins: BufferGeometry[] = [];
  for (const sgn of [-1, 1]) {
    const fin = finShape(finPts, 0.16);
    fin.rotateZ(-sgn * 0.26);
    fin.translate(sgn * 0.62, 0.45, 0);
    fins.push(fin);
  }

  const bodyParts = [fuselage, intakeL, intakeR, spine, wingR, wingL, ...fins];
  const body = new Mesh(mergeGeometries(bodyParts.map(projectUVs))!, bodyMat);
  root.add(body);

  // canopy
  const canopyGeo = new SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  canopyGeo.scale(0.56, 0.62, 1.75);
  canopyGeo.translate(0, 0.62, -3.3);
  const canopy = new Mesh(canopyGeo, canopyMat);
  root.add(canopy);

  // nozzle + glow
  const nozzleGeo = new CylinderGeometry(0.6, 0.5, 0.9, 8, 1, true);
  nozzleGeo.rotateX(Math.PI / 2);
  nozzleGeo.translate(0, 0, 7.25);
  const nozzle = new Mesh(nozzleGeo, metalMat);
  nozzle.material.side = DoubleSide;
  root.add(nozzle);
  const glowMat = new MeshBasicMaterial({ color: '#ffb35a' });
  const nozzleGlow = new Mesh(new CircleGeometry(0.48, 8), glowMat);
  nozzleGlow.position.set(0, 0, 7.15);
  root.add(nozzleGlow);

  // --- animated surfaces -----------------------------------------------------
  const makePivot = (geo: BufferGeometry, pivot: Vector3) => {
    geo.translate(-pivot.x, -pivot.y, -pivot.z);
    const g = new Group();
    g.position.copy(pivot);
    g.add(new Mesh(projectUVsAt(geo, pivot), bodyMat));
    root.add(g);
    return g;
  };
  // projectUVs needs model-space coordinates: shift, project, shift back
  function projectUVsAt(geo: BufferGeometry, pivot: Vector3) {
    geo.translate(pivot.x, pivot.y, pivot.z);
    const out = projectUVs(geo);
    out.translate(-pivot.x, -pivot.y, -pivot.z);
    return out;
  }

  const stabPts: [number, number][] = [
    [0.5, -4.7],
    [3.1, -6.0],
    [3.1, -6.9],
    [0.5, -7.0],
  ];
  const stabs = [
    makePivot(planform(mirrorPts(stabPts), 0.14), new Vector3(-0.5, 0, 5.4)),
    makePivot(planform(stabPts, 0.14), new Vector3(0.5, 0, 5.4)),
  ];
  const canardPts: [number, number][] = [
    [0.6, 4.3],
    [2.1, 3.4],
    [2.1, 3.0],
    [0.6, 3.0],
  ];
  const canards = [
    makePivot(planform(mirrorPts(canardPts), 0.1), new Vector3(-0.6, 0.2, -3.6)),
    makePivot(planform(canardPts, 0.1), new Vector3(0.6, 0.2, -3.6)),
  ];
  for (const c of canards) c.position.y += 0.2;
  const flaperons: Group[] = [];
  for (const sgn of [-1, 1]) {
    const flap = new BoxGeometry(2.6, 0.12, 0.6);
    flap.translate(sgn * 3.6, -0.12, 4.35);
    flaperons.push(makePivot(flap, new Vector3(sgn * 3.6, -0.12, 4.05)));
  }

  // --- afterburner --------------------------------------------------------
  const abGeo = new ConeGeometry(0.5, 1, 10, 1, true);
  abGeo.rotateX(Math.PI / 2);
  abGeo.translate(0, 0, 0.5);
  const afterburnerMat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vZ;
      void main() { vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uHeat; varying float vZ;
      void main() {
        float flick = 0.8 + 0.2 * sin(uTime * 60.0 + vZ * 12.0);
        vec3 cool = vec3(0.45, 0.7, 1.0);
        vec3 hot = mix(vec3(1.0, 0.95, 0.7), vec3(1.0, 0.42, 0.1), vZ);
        vec3 col = mix(cool, hot, uHeat);
        float a = pow(1.0 - vZ, 1.6) * flick;
        // banded falloff for a pixel-art flame
        a = floor(a * 5.0) / 5.0;
        gl_FragColor = vec4(col * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const afterburner = new Mesh(abGeo, afterburnerMat);
  afterburner.position.set(0, 0, 7.55);
  afterburner.renderOrder = 6;
  root.add(afterburner);

  // --- nav lights -----------------------------------------------------------
  const navGeo = new BoxGeometry(0.22, 0.22, 0.22);
  const red = new Mesh(navGeo, new MeshBasicMaterial({ color: '#ff3030' }));
  red.position.set(-5.85, -0.05, 3.3);
  const green = new Mesh(navGeo, new MeshBasicMaterial({ color: '#30ff6a' }));
  green.position.set(5.85, -0.05, 3.3);
  const strobe = new Mesh(navGeo, new MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, 3.0, 6.2);
  root.add(red, green, strobe);

  // --- outline (static body + canopy) --------------------------------------
  const outline = new Mesh(outlineGeometry([...bodyParts, canopyGeo, nozzleGeo]), makeOutlineMaterial('#131925'));
  root.add(outline);

  root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && m !== afterburner && m !== outline) m.castShadow = true;
  });

  const materials: Material[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && !materials.includes(m.material as Material)) materials.push(m.material as Material);
  });

  return {
    root,
    stabs,
    canards,
    flaperons,
    afterburner,
    afterburnerMat,
    nozzleGlow,
    strobe,
    canopy,
    outline,
    wingtipLeft: new Vector3(-5.85, -0.05, 3.6),
    wingtipRight: new Vector3(5.85, -0.05, 3.6),
    materials,
  };
}

export function disposeParts(parts: AircraftParts) {
  parts.root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.geometry.dispose();
  });
  for (const m of parts.materials) {
    (m as MeshPhongMaterial).map?.dispose();
    m.dispose();
  }
}
