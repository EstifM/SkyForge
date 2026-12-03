import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, type Vector3 } from 'three';
import { mulberry32 } from '../core/math';
import { applyRetroShading } from '../rendering/RetroShading';

interface Cloud {
  x: number;
  y: number;
  z: number;
  first: number;
  count: number;
}

interface Puff {
  ox: number;
  oy: number;
  oz: number;
  sx: number;
  sy: number;
  sz: number;
  shade: number;
}

const WRAP = 5200;

/** One instanced layer of voxel clouds. */
class CloudLayer {
  readonly mesh: InstancedMesh;
  readonly clouds: Cloud[] = [];
  readonly puffs: Puff[] = [];
  readonly material: MeshLambertMaterial;
  readonly fade = { value: 1 };

  constructor(build: (rand: () => number, add: (c: Cloud, p: Puff[]) => void) => void, seed: number, fadeable: boolean) {
    const rand = mulberry32(seed);
    build(rand, (c, ps) => {
      c.first = this.puffs.length;
      c.count = ps.length;
      this.puffs.push(...ps);
      this.clouds.push(c);
    });
    this.material = applyRetroShading(
      new MeshLambertMaterial({ color: 0xffffff, emissive: new Color('#8fa6c4'), emissiveIntensity: 0.42, flatShading: true }),
      fadeable ? { fade: this.fade } : {},
    );
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), this.material, Math.max(1, this.puffs.length));
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const m = new Matrix4();
    const col = new Color();
    this.puffs.forEach((p, i) => {
      m.makeScale(p.sx, p.sy, p.sz);
      this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, col.setScalar(p.shade));
    });
  }

  update(dt: number, wx: number, wz: number) {
    const arr = this.mesh.instanceMatrix.array as Float32Array;
    for (const c of this.clouds) {
      c.x += wx * dt;
      c.z += wz * dt;
      if (c.x > WRAP) c.x -= WRAP * 2;
      if (c.x < -WRAP) c.x += WRAP * 2;
      if (c.z > WRAP) c.z -= WRAP * 2;
      if (c.z < -WRAP) c.z += WRAP * 2;
      for (let i = c.first; i < c.first + c.count; i++) {
        const p = this.puffs[i];
        arr[i * 16 + 12] = c.x + p.ox;
        arr[i * 16 + 13] = c.y + p.oy;
        arr[i * 16 + 14] = c.z + p.oz;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 0 outside, rising to 1 deep inside a puff. */
  densityAt(p: Vector3): number {
    let best = 0;
    for (const c of this.clouds) {
      if (Math.abs(c.x - p.x) > 400 || Math.abs(c.z - p.z) > 400 || Math.abs(c.y - p.y) > 200) continue;
      for (let i = c.first; i < c.first + c.count; i++) {
        const q = this.puffs[i];
        const dx = 1 - Math.abs(p.x - (c.x + q.ox)) / (q.sx * 0.5);
        if (dx <= 0) continue;
        const dy = 1 - Math.abs(p.y - (c.y + q.oy)) / (q.sy * 0.5);
        if (dy <= 0) continue;
        const dz = 1 - Math.abs(p.z - (c.z + q.oz)) / (q.sz * 0.5);
        if (dz <= 0) continue;
        best = Math.max(best, Math.min(dx, dy, dz));
      }
    }
    return Math.min(1, best * 4);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}

/**
 * Voxel "puff" clouds in three altitude layers, plus a storm deck that fades
 * in with overcast weather. Clouds drift with the wind and wrap around the area.
 */
export class Clouds {
  readonly layer: CloudLayer;
  readonly deck: CloudLayer;
  private wind = { x: 4.5, z: 1.8 };
  private tint = new Color(1, 1, 1);

  constructor(cloudCount: number) {
    this.layer = new CloudLayer(
      (rand, add) => {
        for (let c = 0; c < cloudCount; c++) {
          const layer = rand();
          const high = layer > 0.82;
          const y = high ? 1500 + rand() * 300 : layer > 0.45 ? 820 + rand() * 260 : 360 + rand() * 180;
          const puffs: Puff[] = [];
          if (high) {
            const n = 3 + Math.floor(rand() * 3);
            for (let i = 0; i < n; i++) {
              puffs.push({ ox: (rand() - 0.5) * 300, oy: rand() * 10, oz: (rand() - 0.5) * 120, sx: 140 + rand() * 160, sy: 8 + rand() * 6, sz: 40 + rand() * 50, shade: 0.97 });
            }
          } else {
            const size = 0.7 + rand() * 0.8;
            const n = 6 + Math.floor(rand() * 9);
            for (let i = 0; i < n; i++) {
              const ang = rand() * Math.PI * 2;
              const r = rand() * 70 * size;
              const s = (34 + rand() * 46) * size;
              const oy = rand() * 26 * size + (r < 30 * size ? 18 * size : 0);
              puffs.push({ ox: Math.cos(ang) * r * 1.5, oy, oz: Math.sin(ang) * r, sx: s * (1 + rand() * 0.4), sy: s * 0.8, sz: s, shade: oy < 12 ? 0.86 : 1 });
            }
          }
          add({ x: (rand() * 2 - 1) * WRAP, y, z: (rand() * 2 - 1) * WRAP, first: 0, count: 0 }, puffs);
        }
      },
      99,
      false,
    );
    this.deck = new CloudLayer(
      (rand, add) => {
        const n = Math.round(cloudCount * 0.7);
        for (let c = 0; c < n; c++) {
          const puffs: Puff[] = [];
          const k = 3 + Math.floor(rand() * 3);
          for (let i = 0; i < k; i++) {
            puffs.push({ ox: (rand() - 0.5) * 260, oy: rand() * 18, oz: (rand() - 0.5) * 260, sx: 160 + rand() * 140, sy: 22 + rand() * 18, sz: 160 + rand() * 140, shade: 0.62 + rand() * 0.12 });
          }
          add({ x: (rand() * 2 - 1) * WRAP, y: 640 + rand() * 80, z: (rand() * 2 - 1) * WRAP, first: 0, count: 0 }, puffs);
        }
      },
      123,
      true,
    );
    this.layer.mesh.name = 'clouds';
    this.deck.mesh.name = 'cloud-deck';
    this.setCoverage(0);
    this.update(0);
  }

  get meshes() {
    return [this.layer.mesh, this.deck.mesh];
  }

  setWind(x: number, z: number) {
    this.wind.x = x;
    this.wind.z = z;
  }

  /** Storm deck visibility 0..1. */
  setCoverage(v: number) {
    this.deck.fade.value = v;
    this.deck.mesh.visible = v > 0.01;
  }

  /** Multiplies cloud brightness (grey storm clouds). */
  setTint(brightness: number, emissive: Color) {
    this.tint.setScalar(brightness);
    for (const l of [this.layer, this.deck]) {
      l.material.color.copy(this.tint);
      l.material.emissive.copy(emissive);
    }
  }

  update(dt: number) {
    this.layer.update(dt, this.wind.x, this.wind.z);
    if (this.deck.mesh.visible) this.deck.update(dt, this.wind.x * 0.8, this.wind.z * 0.8);
  }

  densityAt(p: Vector3): number {
    let d = this.layer.densityAt(p);
    if (this.deck.fade.value > 0.4) d = Math.max(d, this.deck.densityAt(p) * this.deck.fade.value);
    return d;
  }

  dispose() {
    this.layer.dispose();
    this.deck.dispose();
  }
}
