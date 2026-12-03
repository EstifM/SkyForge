import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  TorusGeometry,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/math';
import { makeHangarTexture, makeRunwayTexture, makeStripeTexture, makeWindowTexture } from '../rendering/PixelTextures';
import { applyRetroShading } from '../rendering/RetroShading';
import type { ColliderWorld } from './Colliders';
import { LANDMARKS, RUNWAY } from './IslandDefs';
import { createNoise2D } from './Noise';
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

function roughen(geo: BufferGeometry, amount: number, seed: number) {
  const noise = createNoise2D(seed);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = noise(x * 0.08 + y * 0.05, z * 0.08 - y * 0.03);
    const len = Math.hypot(x, z) || 1;
    pos.setXYZ(i, x + (x / len) * n * amount, y + n * amount * 0.3, z + (z / len) * n * amount);
  }
  geo.computeVertexNormals();
}

/** Airfield, lighthouse, sea arch and stacks, village, radio mast and crater glow. */
export class Structures {
  readonly group = new Group();
  private materials: Material[] = [];
  private beam!: Mesh;
  private windsock!: Object3D;
  private blinkers: Mesh[] = [];
  private lava!: Mesh;

  constructor(terrain: Terrain, colliders: ColliderWorld, shadows: boolean) {
    this.group.name = 'structures';
    this.buildAirfield(colliders);
    this.buildLighthouse(terrain, colliders);
    this.buildArchAndStacks(colliders);
    this.buildVillage(colliders);
    this.buildMast(terrain, colliders);
    this.buildCrater(terrain);
    this.group.traverse((o) => {
      if ((o as Mesh).isMesh) {
        const m = o as Mesh;
        if (!(m.material as Material).transparent) {
          m.castShadow = shadows;
          m.receiveShadow = shadows;
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) if (!this.materials.includes(mat)) this.materials.push(mat);
      }
    });
  }

  private buildAirfield(colliders: ColliderWorld) {
    const y = RUNWAY.height;
    const runwayTex = makeRunwayTexture();
    const runway = new Mesh(new PlaneGeometry(RUNWAY.width, RUNWAY.length), lambert({ map: runwayTex }));
    runway.geometry.rotateX(-Math.PI / 2);
    runway.geometry.rotateY(Math.PI / 2);
    runway.position.set(RUNWAY.x, y + 0.25, RUNWAY.z);
    this.group.add(runway);

    const asphalt = lambert({ color: '#4a4d52' });
    const taxi = new Mesh(new PlaneGeometry(760, 22), asphalt);
    taxi.geometry.rotateX(-Math.PI / 2);
    taxi.position.set(RUNWAY.x - 40, y + 0.2, RUNWAY.z + 95);
    this.group.add(taxi);
    const apron = new Mesh(new PlaneGeometry(420, 110), asphalt);
    apron.geometry.rotateX(-Math.PI / 2);
    apron.position.set(RUNWAY.x - 80, y + 0.18, RUNWAY.z + 165);
    this.group.add(apron);
    for (const dx of [-330, 250]) {
      const link = new Mesh(new PlaneGeometry(20, 80), asphalt);
      link.geometry.rotateX(-Math.PI / 2);
      link.position.set(RUNWAY.x + dx, y + 0.19, RUNWAY.z + 55);
      this.group.add(link);
    }

    // hangars facing the runway
    const doorTex = makeHangarTexture();
    const wall = lambert({ color: '#8f998f' });
    const door = lambert({ map: doorTex });
    const roofMat = lambert({ color: '#b04a3a' });
    for (let i = 0; i < 3; i++) {
      const hx = RUNWAY.x - 240 + i * 85;
      const hz = RUNWAY.z + 250;
      const body = new Mesh(new BoxGeometry(62, 16, 50), [wall, wall, wall, wall, wall, door]);
      body.position.set(hx, y + 8, hz);
      const roof = new Mesh(new CylinderGeometry(31, 31, 50, 8, 1, false, -Math.PI / 2, Math.PI), roofMat);
      roof.geometry.rotateX(-Math.PI / 2);
      roof.scale.set(1, 0.42, 1);
      roof.position.set(hx, y + 16, hz);
      this.group.add(body, roof);
      colliders.add({ kind: 'box', name: 'Hangar', minX: hx - 31, maxX: hx + 31, minY: y - 5, maxY: y + 29, minZ: hz - 25, maxZ: hz + 25 });
    }

    // control tower
    const tx = RUNWAY.x + 230;
    const tz = RUNWAY.z + 200;
    const towerTex = makeWindowTexture('#d8d2c4', '#2c4a63', '#ffd77a');
    towerTex.repeat.set(3, 3);
    const shaft = new Mesh(new CylinderGeometry(4.5, 5.5, 30, 8), lambert({ color: '#d8d2c4' }));
    shaft.position.set(tx, y + 15, tz);
    const cab = new Mesh(new CylinderGeometry(9, 7, 7, 8), lambert({ map: towerTex, emissive: '#1a2a3a' }));
    cab.position.set(tx, y + 33.5, tz);
    const capRoof = new Mesh(new CylinderGeometry(10, 10, 1.2, 8), lambert({ color: '#3d4650' }));
    capRoof.position.set(tx, y + 37.6, tz);
    const beacon = new Mesh(new BoxGeometry(1.2, 1.2, 1.2), new MeshBasicMaterial({ color: '#ff3b30' }));
    beacon.position.set(tx, y + 39, tz);
    this.blinkers.push(beacon);
    this.group.add(shaft, cab, capRoof, beacon);
    colliders.add({ kind: 'cylinder', name: 'Control tower', x: tx, z: tz, r: 9, y0: y - 5, y1: y + 39 });

    // fuel tanks
    const tankMat = lambert({ color: '#e6e1d3' });
    for (let i = 0; i < 2; i++) {
      const fx = RUNWAY.x + 330 + i * 22;
      const fz = RUNWAY.z + 230;
      const tank = new Mesh(new CylinderGeometry(8, 8, 11, 10), tankMat);
      tank.position.set(fx, y + 5.5, fz);
      this.group.add(tank);
      colliders.add({ kind: 'cylinder', name: 'Fuel tank', x: fx, z: fz, r: 8, y0: y - 5, y1: y + 11 });
    }

    // windsock
    const pole = new Mesh(new CylinderGeometry(0.25, 0.25, 9, 5), lambert({ color: '#cfcfcf' }));
    pole.position.set(RUNWAY.x - 520, y + 4.5, RUNWAY.z - 60);
    const sockTex = makeStripeTexture('#ff6a2b', '#f4f1e8', 4);
    const sock = new Mesh(new ConeGeometry(1, 6, 8, 1, true), lambert({ map: sockTex, side: DoubleSide }));
    sock.geometry.rotateZ(-Math.PI / 2);
    sock.geometry.translate(3, 0, 0);
    const sockPivot = new Group();
    sockPivot.position.set(RUNWAY.x - 520, y + 8.6, RUNWAY.z - 60);
    sockPivot.add(sock);
    this.windsock = sockPivot;
    this.group.add(pole, sockPivot);

    // runway edge lights (one instanced draw call)
    const half = RUNWAY.length / 2;
    const count = Math.floor(RUNWAY.length / 50) * 2 + 2;
    const lights = new InstancedMesh(new BoxGeometry(0.9, 0.6, 0.9), new MeshBasicMaterial({ color: '#ffffff' }), count);
    const m = new Matrix4();
    const col = new Color();
    let k = 0;
    for (let x = -half; x <= half && k < count - 1; x += 50) {
      for (const side of [-1, 1]) {
        m.makeTranslation(RUNWAY.x + x, y + 0.5, RUNWAY.z + side * (RUNWAY.width / 2 + 2));
        lights.setMatrixAt(k, m);
        lights.setColorAt(k, col.set(Math.abs(x) > half - 60 ? (x < 0 ? '#38ff7a' : '#ff4a4a') : '#ffe9a8'));
        k++;
      }
    }
    lights.count = k;
    this.group.add(lights);
  }

  private buildLighthouse(terrain: Terrain, colliders: ColliderWorld) {
    const { x, z } = LANDMARKS.lighthouse;
    const g = terrain.heightAt(x, z);
    const stripes = makeStripeTexture('#e8463a', '#f6f2ea', 6);
    const tower = new Mesh(new CylinderGeometry(3.2, 4.8, 34, 10), lambert({ map: stripes }));
    tower.position.set(x, g + 17, z);
    const gallery = new Mesh(new CylinderGeometry(4.8, 4.8, 1, 10), lambert({ color: '#2b2f36' }));
    gallery.position.set(x, g + 34.5, z);
    const lamp = new Mesh(new CylinderGeometry(2.6, 2.6, 4, 8), new MeshBasicMaterial({ color: '#fff0a8' }));
    lamp.position.set(x, g + 37, z);
    const cap = new Mesh(new ConeGeometry(3.6, 3.2, 10), lambert({ color: '#c23b30' }));
    cap.position.set(x, g + 40.6, z);
    const beamGeo = new ConeGeometry(14, 160, 12, 1, true);
    beamGeo.translate(0, -80, 0);
    beamGeo.rotateZ(Math.PI / 2);
    this.beam = new Mesh(
      beamGeo,
      new MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    );
    this.beam.position.set(x, g + 37, z);
    const house = new Mesh(new BoxGeometry(10, 6, 8), lambert({ color: '#f1e9d6' }));
    house.position.set(x + 11, g + 3, z + 4);
    const roof = new Mesh(new ConeGeometry(8, 4, 4), lambert({ color: '#3b6f8f' }));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x + 11, g + 8, z + 4);
    this.group.add(tower, gallery, lamp, cap, this.beam, house, roof);
    colliders.add({ kind: 'cylinder', name: 'Lighthouse', x, z, r: 5, y0: g - 5, y1: g + 42 });
  }

  private buildArchAndStacks(colliders: ColliderWorld) {
    const rock = lambert({ color: '#8f8271' });
    const { x, z, rotation } = LANDMARKS.arch;
    const R = 72;
    const archGeo = new TorusGeometry(R, 17, 6, 14, Math.PI);
    roughen(archGeo, 6, 77);
    const arch = new Mesh(archGeo, rock);
    arch.position.set(x, -18, z);
    arch.rotation.y = rotation;
    this.group.add(arch);
    for (let a = 0; a <= Math.PI + 0.01; a += Math.PI / 12) {
      const lx = Math.cos(a) * R;
      const ly = Math.sin(a) * R - 18;
      colliders.add({
        kind: 'sphere',
        name: 'Sea arch',
        x: x + lx * Math.cos(rotation),
        y: ly,
        z: z - lx * Math.sin(rotation),
        r: 18,
      });
    }
    const grass = lambert({ color: '#5aa832' });
    LANDMARKS.seaStacks.forEach((s, i) => {
      const geo = new CylinderGeometry(s.r * 0.75, s.r, s.h + 30, 7, 5);
      roughen(geo, s.r * 0.18, 100 + i);
      const stack = new Mesh(geo, rock);
      stack.position.set(s.x, (s.h - 30) / 2, s.z);
      const top = new Mesh(new CylinderGeometry(s.r * 0.8, s.r * 0.78, 3, 7), grass);
      top.position.set(s.x, s.h + 1, s.z);
      this.group.add(stack, top);
      colliders.add({ kind: 'cylinder', name: 'Sea stack', x: s.x, z: s.z, r: s.r, y0: -30, y1: s.h + 3 });
    });
  }

  private buildVillage(colliders: ColliderWorld) {
    const rand = mulberry32(555);
    const parts: BufferGeometry[] = [];
    const walls = ['#f3e7cf', '#e9d2a6', '#d8e8e0', '#f0d9c8'];
    const roofs = ['#c9573e', '#2f8a8f', '#e0a43a', '#a6453a'];
    const cx = 2150;
    const cz = 2250;
    const y = 9;
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2;
      const r = 30 + rand() * 150;
      const hx = cx + Math.cos(a) * r * 1.2;
      const hz = cz + Math.sin(a) * r * 0.8;
      const w = 7 + rand() * 6;
      const d = 6 + rand() * 5;
      const h = 4 + rand() * 3;
      const body = new BoxGeometry(w, h, d);
      body.translate(hx, y + h / 2, hz);
      parts.push(colored(body, walls[i % walls.length]));
      const roof = new ConeGeometry(Math.max(w, d) * 0.78, 3.5, 4);
      roof.rotateY(Math.PI / 4);
      roof.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.translate(hx, y + h + 1.75, hz);
      parts.push(colored(roof, roofs[Math.floor(rand() * roofs.length)]));
      colliders.add({ kind: 'box', name: 'Hut', minX: hx - w / 2, maxX: hx + w / 2, minY: 0, maxY: y + h + 3.5, minZ: hz - d / 2, maxZ: hz + d / 2 });
    }
    // pier
    for (let i = 0; i < 10; i++) {
      const plank = new BoxGeometry(5, 0.6, 9);
      plank.translate(cx + 40, 1.4, cz + 190 + i * 9);
      parts.push(colored(plank, '#8a6a45'));
    }
    const village = new Mesh(mergeGeometries(parts)!, lambert({ vertexColors: true }));
    village.name = 'village';
    this.group.add(village);
  }

  private buildMast(terrain: Terrain, colliders: ColliderWorld) {
    const { x, z } = LANDMARKS.radioMast;
    const g = terrain.heightAt(x, z);
    const mast = new Mesh(new CylinderGeometry(0.6, 1.6, 70, 4), lambert({ color: '#d84a3a' }));
    mast.position.set(x, g + 35, z);
    const light = new Mesh(new BoxGeometry(1.6, 1.6, 1.6), new MeshBasicMaterial({ color: '#ff2a2a' }));
    light.position.set(x, g + 71, z);
    this.blinkers.push(light);
    this.group.add(mast, light);
    colliders.add({ kind: 'cylinder', name: 'Radio mast', x, z, r: 2.5, y0: g - 5, y1: g + 72 });
  }

  private buildCrater(terrain: Terrain) {
    const { x, z } = LANDMARKS.crater;
    const g = terrain.heightAt(x, z);
    this.lava = new Mesh(new CylinderGeometry(46, 46, 1, 9), new MeshBasicMaterial({ color: '#ff7a2a' }));
    this.lava.position.set(x, g + 1.5, z);
    this.group.add(this.lava);
  }

  /** Height of the crater floor (for volcano smoke emitter). */
  get craterTop() {
    return this.lava.position;
  }

  update(time: number) {
    this.beam.rotation.y = time * 0.9;
    this.windsock.rotation.y = Math.atan2(-1.8, 4.5) + Math.sin(time * 1.3) * 0.08;
    this.windsock.rotation.z = -0.15 + Math.sin(time * 2.1) * 0.05;
    const on = Math.sin(time * 3.2) > 0.2;
    for (const b of this.blinkers) b.visible = on;
    (this.lava.material as MeshBasicMaterial).color.setHSL(0.05 + Math.sin(time * 1.7) * 0.012, 1, 0.55 + Math.sin(time * 2.3) * 0.04);
  }

  dispose() {
    this.group.traverse((o) => {
      if ((o as Mesh).isMesh) (o as Mesh).geometry.dispose();
    });
    for (const m of this.materials) {
      const mm = m as MeshLambertMaterial;
      mm.map?.dispose();
      m.dispose();
    }
  }
}
