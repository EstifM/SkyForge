import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Effects } from '../effects/Particles';
import { createPixelCanvas, grime, rect, toPixelTexture } from '../rendering/PixelTextures';
import { RETRO_GLSL, applyRetroShading, retroUniforms } from '../rendering/RetroShading';
import type { ColliderWorld } from './Colliders';
import type { FloatingIslands } from './FloatingIslands';
import { FLATTEN_ZONES, LANDMARKS } from './IslandDefs';
import type { Terrain } from './Terrain';

const lambert = (opts: ConstructorParameters<typeof MeshLambertMaterial>[0]) =>
  applyRetroShading(new MeshLambertMaterial({ flatShading: true, ...opts }));

function colored(geo: BufferGeometry, hex: string): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(arr, 3));
  return g;
}

function emblemTexture() {
  const pc = createPixelCanvas(32, 32);
  rect(pc, 0, 0, 32, 32, '#2a2d33');
  for (let y = 0; y < 32; y++) {
    const w = 16 - Math.abs(16 - y);
    rect(pc, 16 - w, y, w * 2, 1, '#1b1d21');
  }
  for (let y = 6; y < 26; y++) {
    const w = Math.max(0, 8 - Math.abs(16 - y));
    rect(pc, 16 - w, y, w * 2, 1, '#b0302a');
  }
  rect(pc, 15, 9, 2, 14, '#1b1d21');
  rect(pc, 0, 0, 32, 1, '#e8b923');
  rect(pc, 0, 31, 32, 1, '#e8b923');
  grime(pc, 14, 2);
  return toPixelTexture(pc);
}

function helipadTexture() {
  const pc = createPixelCanvas(32, 32);
  rect(pc, 0, 0, 32, 32, '#3c4046');
  for (let a = 0; a < 64; a++) {
    const x = 16 + Math.cos((a / 64) * Math.PI * 2) * 14;
    const y = 16 + Math.sin((a / 64) * Math.PI * 2) * 14;
    rect(pc, x, y, 1, 1, '#e8b923');
  }
  rect(pc, 10, 9, 3, 14, '#ece7d6');
  rect(pc, 19, 9, 3, 14, '#ece7d6');
  rect(pc, 13, 15, 6, 2, '#ece7d6');
  grime(pc, 12, 8);
  return toPixelTexture(pc);
}

/**
 * Milestone 2 set pieces: Ironreef enemy outpost, the Marlin shipwreck,
 * Smuggler's Cove, the Sky Shrine and the Skyfall waterfall.
 */
export class Landmarks {
  readonly group = new Group();
  /** AA emplacement objects (static now; combat hooks into them in Milestone 3). */
  readonly aaSites: Object3D[] = [];
  private radarDish!: Object3D;
  private crystal!: Mesh;
  private waterfallMat!: ShaderMaterial;
  private mistPoint = new Vector3();
  /** World position of Smuggler's Cove (computed from the shoreline at build time). */
  readonly coveSite = new Vector3();
  private mistTimer = 0;
  private blinkers: Mesh[] = [];
  private materials: Material[] = [];
  private shrineMesh!: Object3D;
  private waterfallMesh!: Object3D;
  private extraGeometries: BufferGeometry[] = [];

  constructor(terrain: Terrain, colliders: ColliderWorld, floating: FloatingIslands, shadows: boolean) {
    this.group.name = 'landmarks';
    this.buildIronreef(colliders);
    this.buildShipwreck(colliders);
    this.buildCove(terrain);
    this.buildShrine(floating);
    this.buildWaterfall(floating);
    for (const root of [this.group, this.shrineMesh, this.waterfallMesh]) {
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (!mats[0].transparent && m !== this.waterfallMesh) {
          m.castShadow = shadows;
          m.receiveShadow = shadows;
        }
        for (const mat of mats) if (!this.materials.includes(mat)) this.materials.push(mat);
      });
    }
  }

  private buildIronreef(colliders: ColliderWorld) {
    const def = LANDMARKS.ironreef;
    const zone = FLATTEN_ZONES.find((z) => z.name === 'Ironreef Outpost')!;
    const base = new Group();
    base.position.set(def.x, zone.height, def.z);
    base.rotation.y = -def.rotation;
    this.group.add(base);
    const toWorld = (lx: number, lz: number) => new Vector3(lx, 0, lz).applyAxisAngle(new Vector3(0, 1, 0), -def.rotation).add(base.position);

    const concrete = lambert({ color: '#6d7077' });
    const dark = lambert({ color: '#3b3f45' });
    const black = lambert({ color: '#1f2226' });
    const rust = lambert({ color: '#a8322a' });

    const pad = new Mesh(new PlaneGeometry(440, 290), concrete);
    pad.geometry.rotateX(-Math.PI / 2);
    pad.position.y = 0.3;
    base.add(pad);
    const emblem = new Mesh(new PlaneGeometry(70, 70), lambert({ map: emblemTexture() }));
    emblem.geometry.rotateX(-Math.PI / 2);
    emblem.position.set(-20, 0.4, 70);
    base.add(emblem);
    const heli = new Mesh(new CircleGeometry(16, 16), lambert({ map: helipadTexture() }));
    heli.geometry.rotateX(-Math.PI / 2);
    heli.position.set(-140, 0.4, 70);
    base.add(heli);

    const addBox = (w: number, h: number, d: number, x: number, z: number, mat: Material, name: string, y = 0) => {
      const m = new Mesh(new BoxGeometry(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      base.add(m);
      const p = toWorld(x, z);
      colliders.add({ kind: 'cylinder', name, x: p.x, z: p.z, r: Math.hypot(w, d) / 2, y0: zone.height - 5, y1: zone.height + y + h });
      return m;
    };
    // command bunker with rust stripe
    addBox(44, 10, 26, 10, -50, dark, 'Command bunker');
    const stripe = new Mesh(new BoxGeometry(44.4, 1.6, 26.4), rust);
    stripe.position.set(10, 7.5, -50);
    base.add(stripe);
    addBox(20, 4, 14, 10, -50, black, 'Command bunker', 10);
    // hangar
    addBox(56, 15, 38, 120, 30, dark, 'Hangar');
    const hroof = new Mesh(new CylinderGeometry(28, 28, 38, 8, 1, false, -Math.PI / 2, Math.PI), black);
    hroof.geometry.rotateX(-Math.PI / 2);
    hroof.scale.set(1, 0.35, 1);
    hroof.position.set(120, 15, 30);
    base.add(hroof);
    // fuel depot
    for (let i = 0; i < 3; i++) {
      const t = new Mesh(new CylinderGeometry(6, 6, 9, 10), rust);
      t.position.set(-150 + i * 16, 4.5, -80);
      base.add(t);
      const p = toWorld(-150 + i * 16, -80);
      colliders.add({ kind: 'cylinder', name: 'Fuel tank', x: p.x, z: p.z, r: 6, y0: zone.height - 5, y1: zone.height + 9 });
    }
    // radar tower + rotating dish
    const rt = new Mesh(new CylinderGeometry(2, 3, 22, 6), dark);
    rt.position.set(-70, 11, -95);
    base.add(rt);
    const dishPivot = new Group();
    dishPivot.position.set(-70, 24, -95);
    const dish = new Mesh(new SphereGeometry(10, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.32), lambert({ color: '#c9ccd1', side: DoubleSide }));
    dish.rotation.x = Math.PI / 2 - 0.35;
    dishPivot.add(dish);
    base.add(dishPivot);
    this.radarDish = dishPivot;
    const rp = toWorld(-70, -95);
    colliders.add({ kind: 'cylinder', name: 'Radar', x: rp.x, z: rp.z, r: 11, y0: zone.height - 5, y1: zone.height + 32 });
    // comms mast
    const mast = new Mesh(new CylinderGeometry(0.6, 1.8, 60, 4), rust);
    mast.position.set(80, 30, -100);
    base.add(mast);
    const light = new Mesh(new BoxGeometry(1.6, 1.6, 1.6), new MeshBasicMaterial({ color: '#ff2a2a' }));
    light.position.set(80, 61, -100);
    base.add(light);
    this.blinkers.push(light);
    const mp = toWorld(80, -100);
    colliders.add({ kind: 'cylinder', name: 'Comms mast', x: mp.x, z: mp.z, r: 2.5, y0: zone.height - 5, y1: zone.height + 62 });
    // AA emplacements
    const sandbag = lambert({ color: '#9b8a63' });
    for (const site of def.aaSites) {
      const g = new Group();
      g.position.set(site.x, 0, site.z);
      const ring = new Mesh(new TorusGeometry(6, 1.4, 4, 10), sandbag);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1;
      const turretBase = new Mesh(new CylinderGeometry(2.4, 3, 2.4, 8), dark);
      turretBase.position.y = 1.2;
      const head = new Group();
      head.position.y = 3;
      const box = new Mesh(new BoxGeometry(3.4, 2.2, 3.4), black);
      head.add(box);
      for (const side of [-0.8, 0.8]) {
        const barrel = new Mesh(new CylinderGeometry(0.25, 0.25, 6, 5), dark);
        barrel.rotation.x = -Math.PI / 2 + 0.7;
        barrel.position.set(side, 1.6, -2.2);
        head.add(barrel);
      }
      head.rotation.y = Math.atan2(site.x, site.z);
      g.add(ring, turretBase, head);
      g.name = 'aa-site';
      base.add(g);
      this.aaSites.push(g);
      const p = toWorld(site.x, site.z);
      colliders.add({ kind: 'cylinder', name: 'AA emplacement', x: p.x, z: p.z, r: 7, y0: zone.height - 5, y1: zone.height + 7 });
    }
    // perimeter wall segments
    for (const [x, z, w, d] of [
      [0, -140, 420, 2],
      [-200, 40, 2, 180],
      [200, -10, 2, 220],
      [-60, 140, 260, 2],
    ] as const) {
      const wall = new Mesh(new BoxGeometry(w, 4, d), concrete);
      wall.position.set(x, 2, z);
      base.add(wall);
    }
  }

  private buildShipwreck(colliders: ColliderWorld) {
    const { x, z, rotation } = LANDMARKS.shipwreck;
    const parts: BufferGeometry[] = [];
    const hull = new CylinderGeometry(5, 5, 34, 8, 1, false, Math.PI * 0.5, Math.PI);
    hull.rotateZ(Math.PI / 2);
    hull.scale(1, 0.9, 1.25);
    parts.push(colored(hull, '#5b4030'));
    const deck = new BoxGeometry(30, 0.6, 9);
    deck.translate(-1, -0.2, 0);
    parts.push(colored(deck, '#7a5a3e'));
    const mast = new CylinderGeometry(0.4, 0.5, 18, 5);
    mast.rotateZ(0.5);
    mast.translate(-4, 7, 0);
    parts.push(colored(mast, '#4a3528'));
    const cabin = new BoxGeometry(7, 4, 6);
    cabin.translate(8, 2, 0);
    parts.push(colored(cabin, '#6b4c36'));
    const wreck = new Mesh(mergeGeometries(parts)!, lambert({ vertexColors: true }));
    wreck.position.set(x, 0.6, z);
    wreck.rotation.set(0.12, rotation, 0.32);
    wreck.name = 'shipwreck';
    this.group.add(wreck);
    colliders.add({ kind: 'sphere', name: 'Shipwreck', x, y: 0, z, r: 12 });
  }

  private buildCove(terrain: Terrain) {
    const { islandX, islandZ, angle } = LANDMARKS.cove;
    // walk outward to the shoreline
    let r = 50;
    while (r < 900 && terrain.heightAt(islandX + Math.cos(angle) * r, islandZ + Math.sin(angle) * r) > 2) r += 8;
    const sx = islandX + Math.cos(angle) * r;
    const sz = islandZ + Math.sin(angle) * r;
    const hx = islandX + Math.cos(angle) * (r - 30);
    const hz = islandZ + Math.sin(angle) * (r - 30);
    const hy = terrain.heightAt(hx, hz);
    this.coveSite.set(sx, Math.max(hy, 1), sz);
    const parts: BufferGeometry[] = [];
    const hut = new BoxGeometry(8, 4, 6);
    hut.translate(hx, hy + 2, hz);
    parts.push(colored(hut, '#9a7650'));
    const roof = new ConeGeometry(6.5, 4, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(hx, hy + 6, hz);
    parts.push(colored(roof, '#c2a25a'));
    for (let i = 0; i < 6; i++) {
      const plank = new BoxGeometry(3, 0.5, 5);
      plank.rotateY(-angle + Math.PI / 2);
      plank.translate(sx + Math.cos(angle) * i * 5, 1.2, sz + Math.sin(angle) * i * 5);
      parts.push(colored(plank, '#7a5a3e'));
    }
    const boat = new BoxGeometry(2.5, 1, 7);
    boat.rotateY(-angle + 0.4);
    boat.translate(sx + Math.cos(angle + 0.25) * 26, 0.5, sz + Math.sin(angle + 0.25) * 26);
    parts.push(colored(boat, '#2f6f8f'));
    const crates = new BoxGeometry(2, 2, 2);
    crates.translate(hx + 6, hy + 1, hz + 2);
    parts.push(colored(crates, '#8a6a45'));
    const cove = new Mesh(mergeGeometries(parts)!, lambert({ vertexColors: true }));
    cove.name = 'smugglers-cove';
    this.group.add(cove);
  }

  private buildShrine(floating: FloatingIslands) {
    const island = floating.islandMesh(LANDMARKS.shrine.islandIndex);
    const shrine = new Group();
    shrine.position.set(0, 3.5, 0);
    const stone = lambert({ color: '#d9d2c2' });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new Mesh(new BoxGeometry(2.4, 9, 2.4), stone);
      p.position.set(Math.cos(a) * 16, 4.5, Math.sin(a) * 16);
      shrine.add(p);
      const cap = new Mesh(new BoxGeometry(3.2, 1, 3.2), stone);
      cap.position.set(Math.cos(a) * 16, 9.5, Math.sin(a) * 16);
      shrine.add(cap);
    }
    const altar = new Mesh(new CylinderGeometry(4, 5, 2, 8), stone);
    altar.position.y = 1;
    this.crystal = new Mesh(new OctahedronGeometry(2.4, 0), new MeshBasicMaterial({ color: '#7ff0ff' }));
    this.crystal.position.y = 6;
    shrine.add(altar, this.crystal);
    shrine.name = 'sky-shrine';
    island.add(shrine);
    this.shrineMesh = shrine;
  }

  private buildWaterfall(floating: FloatingIslands) {
    const idx = LANDMARKS.waterfall.islandIndex;
    const island = floating.islandMesh(idx);
    const fi = LANDMARKS.floatingIslands[idx];
    const a = LANDMARKS.waterfall.angle;
    const len = 430;
    const geo = new PlaneGeometry(13, len, 1, 24);
    geo.translate(0, -len / 2, 0);
    // bow outward slightly as it falls
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const t = -pos.getY(i) / len;
      pos.setZ(i, Math.sqrt(t) * 30);
      pos.setX(i, pos.getX(i) * (1 + t * 1.6));
    }
    this.waterfallMat = new ShaderMaterial({
      uniforms: { uTime: retroUniforms.uTime, uRetroLevels: retroUniforms.uRetroLevels, uDitherScale: retroUniforms.uDitherScale },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv;
        ${RETRO_GLSL}
        void main() {
          float fall = 1.0 - vUv.y;
          float alpha = (1.0 - smoothstep(0.55, 1.0, fall)) * (0.55 + 0.45 * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x));
          if (alpha < bayer4(gl_FragCoord.xy / uDitherScale)) discard;
          float streak = step(0.55, fract(vUv.y * 30.0 + uTime * 2.2 + floor(vUv.x * 7.0) * 0.37));
          vec3 col = mix(vec3(0.55, 0.85, 0.95), vec3(0.95, 1.0, 1.0), streak * 0.8 + fall * 0.3);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb = retroQuantize(gl_FragColor.rgb);
        }`,
      side: DoubleSide,
    });
    const fall = new Mesh(geo, this.waterfallMat);
    fall.position.set(Math.cos(a) * fi.r * 0.92, 2.2, Math.sin(a) * fi.r * 0.92);
    fall.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    fall.name = 'skyfall';
    island.add(fall);
    this.waterfallMesh = fall;
    // stream across the turf to the edge
    const stream = new Mesh(new BoxGeometry(fi.r * 0.6, 0.6, 8), new MeshBasicMaterial({ color: '#6fd2e8' }));
    stream.position.set(Math.cos(a) * fi.r * 0.62, 3.6, Math.sin(a) * fi.r * 0.62);
    stream.rotation.y = -a;
    island.add(stream);
    this.materials.push(stream.material, this.waterfallMat);
    this.extraGeometries.push(stream.geometry);
    this.mistPoint.set(fi.x + Math.cos(a) * (fi.r + 60), fi.y - len * 0.7, fi.z + Math.sin(a) * (fi.r + 60));
  }

  update(dt: number, time: number, effects: Effects) {
    this.radarDish.rotation.y = time * 0.8;
    this.crystal.rotation.y = time * 1.2;
    this.crystal.position.y = 6 + Math.sin(time * 1.5) * 0.6;
    const on = Math.sin(time * 2.7) > 0.3;
    for (const b of this.blinkers) b.visible = on;
    // mist where the waterfall breaks apart
    this.mistTimer -= dt;
    if (this.mistTimer < 0) {
      this.mistTimer = 0.25;
      const r = Math.random;
      effects.smoke.spawn({
        x: this.mistPoint.x + (r() - 0.5) * 40,
        y: this.mistPoint.y + (r() - 0.5) * 40,
        z: this.mistPoint.z + (r() - 0.5) * 40,
        vy: -6,
        life: 4,
        size0: 14,
        size1: 40,
        color0: [0.9, 0.97, 1, 0.55],
        color1: [0.95, 0.98, 1, 0],
        drag: 0.3,
      });
    }
  }

  dispose() {
    for (const root of [this.group, this.shrineMesh, this.waterfallMesh]) {
      root.traverse((o) => {
        if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose();
      });
    }
    for (const g of this.extraGeometries) g.dispose();
    for (const m of this.materials) {
      (m as MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  }
}

