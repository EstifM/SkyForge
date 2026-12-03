import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three';
import type { ColliderWorld } from '../world/Colliders';
import type { Terrain } from '../world/Terrain';
import { courseRewards, parTimes, pathLength, type CourseDef } from './Courses';

export type GateLook = 'hidden' | 'start' | 'active' | 'upcoming';

export interface Gate {
  pos: Vector3;
  normal: Vector3;
  r: number;
  mesh: Mesh;
  look: GateLook;
}

export interface Course {
  def: CourseDef;
  gates: Gate[];
  length: number;
  par: ReturnType<typeof parTimes>;
  rewards: ReturnType<typeof courseRewards>;
}

/**
 * Builds the ring meshes for every course and owns their materials. A ring is a
 * unit torus scaled to the gate radius, facing along the gate normal.
 */
export class GateField {
  readonly group = new Group();
  readonly courses: Course[];
  private geo = new TorusGeometry(1, 0.075, 6, 28);
  private mats: Record<Exclude<GateLook, 'hidden'>, MeshBasicMaterial> = {
    start: new MeshBasicMaterial({ color: '#4fe3ff' }),
    active: new MeshBasicMaterial({ color: '#ffb02e' }),
    upcoming: new MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false }),
  };

  constructor(defs: CourseDef[], terrain: Terrain, colliders: ColliderWorld) {
    this.group.name = 'ring-gates';
    this.courses = defs.map((def) => {
      const pts = def.gates.map((g) => {
        const r = g.r ?? def.radius;
        const y = g.fixed ? g.y : Math.max(g.y, terrain.surfaceAt(g.x, g.z) + r + 10);
        return { ...g, y, r };
      });
      const gates: Gate[] = pts.map((g, i) => {
        const pos = new Vector3(g.x, g.y, g.z);
        const normal = new Vector3();
        if (g.normal) normal.set(g.normal[0], 0, g.normal[1]);
        else {
          const a = pts[Math.max(0, i - 1)];
          const b = pts[Math.min(pts.length - 1, i + 1)];
          normal.set(b.x - a.x, b.y - a.y, b.z - a.z);
          normal.y *= 0.5; // keep rings mostly upright
        }
        normal.normalize();
        // the normal must point along the direction of travel
        if (i > 0 && !g.normal) {
          const p = pts[i - 1];
          if (normal.dot(new Vector3(g.x - p.x, g.y - p.y, g.z - p.z)) < 0) normal.negate();
        }
        const mesh = new Mesh(this.geo, this.mats.start);
        mesh.position.copy(pos);
        mesh.scale.setScalar(g.r);
        mesh.lookAt(pos.clone().add(normal));
        mesh.visible = false;
        mesh.name = `gate-${def.id}-${i}`;
        this.group.add(mesh);
        if (import.meta.env.DEV) {
          const hit = colliders.query(pos, 4);
          if (hit) console.warn(`[gates] ${def.id} #${i} overlaps ${hit.name}`);
        }
        return { pos, normal, r: g.r, mesh, look: 'hidden' as GateLook };
      });
      const length = pathLength(pts);
      return { def, gates, length, par: parTimes(length), rewards: courseRewards(def) };
    });
  }

  setLook(g: Gate, look: GateLook) {
    g.look = look;
    g.mesh.visible = look !== 'hidden';
    if (look !== 'hidden') g.mesh.material = this.mats[look];
  }

  hideAll() {
    for (const c of this.courses) for (const g of c.gates) this.setLook(g, 'hidden');
  }

  /** Gentle pulse on the gates that matter right now. */
  update(time: number) {
    const s = 1 + Math.sin(time * 4) * 0.04;
    for (const c of this.courses)
      for (const g of c.gates) {
        if (g.look === 'active') g.mesh.scale.setScalar(g.r * s);
        else if (g.look === 'start') g.mesh.rotateZ(0.01);
      }
  }

  dispose() {
    this.geo.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}

/**
 * Did the segment a→b pass forward through the gate disc?
 * Returns true only when crossing from behind to in front, inside radius (+tolerance).
 */
export function crossesGate(g: Gate, a: Vector3, b: Vector3, tolerance = 1.5) {
  const n = g.normal;
  const d0 = (a.x - g.pos.x) * n.x + (a.y - g.pos.y) * n.y + (a.z - g.pos.z) * n.z;
  const d1 = (b.x - g.pos.x) * n.x + (b.y - g.pos.y) * n.y + (b.z - g.pos.z) * n.z;
  if (!(d0 < 0 && d1 >= 0)) return false;
  const f = d0 / (d0 - d1);
  const x = a.x + (b.x - a.x) * f - g.pos.x;
  const y = a.y + (b.y - a.y) * f - g.pos.y;
  const z = a.z + (b.z - a.z) * f - g.pos.z;
  return x * x + y * y + z * z <= (g.r + tolerance) * (g.r + tolerance);
}
