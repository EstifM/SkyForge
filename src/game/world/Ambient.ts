import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Material,
  type Scene,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/math';
import { applyRetroShading, retroUniforms } from '../rendering/RetroShading';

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

interface Boat {
  mesh: Mesh;
  cx: number;
  cz: number;
  r: number;
  speed: number;
  phase: number;
}

interface Flock {
  cx: number;
  cz: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  first: number;
  count: number;
}

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);

/** Living-world detail: sailboats circling the islands and flapping seabird flocks. */
export class Ambient {
  private boats: Boat[] = [];
  private birds: InstancedMesh;
  private flocks: Flock[] = [];
  private birdOffsets: Float32Array;
  private scene: Scene;
  private materials: Material[] = [];
  private boatGeo: BufferGeometry;

  constructor(scene: Scene, density: number) {
    this.scene = scene;
    const rand = mulberry32(31337);

    // --- sailboats -----------------------------------------------------------
    const sails = ['#f4f1e8', '#ff6a2b', '#f4f1e8', '#3fb6c9', '#f2c94c', '#f4f1e8'];
    const routes = [
      { cx: 960, cz: 1650, r: 260 },
      { cx: 2150, cz: 2250, r: 560 },
      { cx: -2150, cz: 650, r: 700 },
      { cx: 2450, cz: -700, r: 480 },
      { cx: -2900, cz: 1900, r: 300 },
      { cx: 0, cz: -80, r: 2100 },
    ];
    const hull = new BoxGeometry(2.6, 1.4, 9);
    hull.translate(0, 0.4, 0);
    const bow = new ConeGeometry(1.3, 3, 4);
    bow.rotateX(-Math.PI / 2);
    bow.rotateZ(Math.PI / 4);
    bow.scale(1, 0.75, 1);
    bow.translate(0, 0.4, -6);
    const mast = new CylinderGeometry(0.15, 0.15, 11, 4);
    mast.translate(0, 6, -0.5);
    const baseParts = [colored(hull, '#f1ece0'), colored(bow, '#f1ece0'), colored(mast, '#5b4636')];
    this.boatGeo = mergeGeometries(baseParts)!;
    const boatMat = applyRetroShading(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.materials.push(boatMat);
    const count = Math.max(3, Math.round(routes.length * density));
    for (let i = 0; i < count; i++) {
      const route = routes[i % routes.length];
      const sail = new BufferGeometry();
      sail.setAttribute('position', new Float32BufferAttribute([0, 1.6, 0.2, 0, 11, -0.3, 0, 1.6, 4.4], 3));
      sail.computeVertexNormals();
      const sailMesh = new Mesh(sail, applyRetroShading(new MeshLambertMaterial({ color: sails[i % sails.length], side: DoubleSide })));
      this.materials.push(sailMesh.material as Material);
      const mesh = new Mesh(this.boatGeo, boatMat);
      mesh.add(sailMesh);
      mesh.name = 'sailboat';
      scene.add(mesh);
      this.boats.push({ mesh, ...route, speed: (6 + rand() * 4) / route.r, phase: rand() * Math.PI * 2 });
    }

    // --- seabirds --------------------------------------------------------------
    const flockDefs = [
      { cx: 2500, cz: -760, y: 70, r: 90 },
      { cx: 2150, cz: 2250, y: 45, r: 120 },
      { cx: 3000, cz: 1100, y: 90, r: 70 },
      { cx: -1150, cz: 2520, y: 40, r: 80 },
      { cx: -2900, cz: 1900, y: 50, r: 150 },
    ];
    const perFlock = Math.max(6, Math.round(14 * density));
    const total = flockDefs.length * perFlock;
    // a "V" of two thin wings; vertices with |x| > 0 flap in the shader
    const bird = new BufferGeometry();
    bird.setAttribute('position', new Float32BufferAttribute([0, 0, -0.5, -1.6, 0, 0.3, 0, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, 1.6, 0, 0.3], 3));
    bird.computeVertexNormals();
    const birdMat = new MeshLambertMaterial({ color: '#f6f6f2', emissive: '#9aa3ad', side: DoubleSide });
    birdMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = retroUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.21;
  transformed.y += sin(uTime * 9.0 + ph) * abs(transformed.x) * 0.55;
#endif`,
      );
    };
    birdMat.customProgramCacheKey = () => 'bird-flap';
    this.materials.push(birdMat);
    this.birds = new InstancedMesh(bird, birdMat, total);
    this.birds.instanceMatrix.setUsage(DynamicDrawUsage);
    this.birds.frustumCulled = false;
    this.birds.name = 'seabirds';
    this.birdOffsets = new Float32Array(total * 3);
    flockDefs.forEach((f, fi) => {
      this.flocks.push({ ...f, speed: 0.25 + rand() * 0.15, phase: rand() * 6, first: fi * perFlock, count: perFlock });
      for (let i = 0; i < perFlock; i++) {
        const k = fi * perFlock + i;
        this.birdOffsets[k * 3] = (rand() - 0.5) * 26;
        this.birdOffsets[k * 3 + 1] = (rand() - 0.5) * 8;
        this.birdOffsets[k * 3 + 2] = (rand() - 0.5) * 26;
      }
    });
    scene.add(this.birds);
  }

  update(time: number) {
    for (const b of this.boats) {
      const a = b.phase + time * b.speed;
      const x = b.cx + Math.cos(a) * b.r;
      const z = b.cz + Math.sin(a) * b.r;
      b.mesh.position.set(x, 0.2 + Math.sin(time * 1.3 + b.phase) * 0.25, z);
      // bow (-Z) follows the direction of travel
      b.mesh.rotation.set(Math.sin(time * 1.1 + b.phase) * 0.05, Math.PI - a, Math.sin(time * 0.9 + b.phase) * 0.06 + 0.12);
    }
    for (const f of this.flocks) {
      const a = f.phase + time * f.speed;
      const cx = f.cx + Math.cos(a) * f.r;
      const cz = f.cz + Math.sin(a) * f.r;
      _q.setFromAxisAngle(UP, Math.PI - a);
      for (let i = f.first; i < f.first + f.count; i++) {
        const o = i * 3;
        _p.set(cx + this.birdOffsets[o], f.y + this.birdOffsets[o + 1] + Math.sin(time * 0.8 + i) * 2, cz + this.birdOffsets[o + 2]);
        _m.compose(_p, _q, _s);
        this.birds.setMatrixAt(i, _m);
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const b of this.boats) {
      this.scene.remove(b.mesh);
      (b.mesh.children[0] as Mesh).geometry.dispose();
    }
    this.boatGeo.dispose();
    this.scene.remove(this.birds);
    this.birds.geometry.dispose();
    this.birds.dispose();
    for (const m of this.materials) m.dispose();
  }
}
