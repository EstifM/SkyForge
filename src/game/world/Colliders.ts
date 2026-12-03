import type { Vector3 } from 'three';

export interface SphereCollider {
  kind: 'sphere';
  name: string;
  x: number;
  y: number;
  z: number;
  r: number;
}
export interface CylinderCollider {
  kind: 'cylinder';
  name: string;
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}
export interface BoxCollider {
  kind: 'box';
  name: string;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}
export type Collider = SphereCollider | CylinderCollider | BoxCollider;

/**
 * Static analytic colliders for structures and landmarks. Uses a coarse spatial
 * hash so the per-step query only checks nearby shapes.
 */
export class ColliderWorld {
  private cells = new Map<number, Collider[]>();
  private readonly cellSize = 200;
  readonly all: Collider[] = [];

  private key(cx: number, cz: number) {
    return (cx + 1000) * 4096 + (cz + 1000);
  }

  add(c: Collider) {
    this.all.push(c);
    let minX: number, maxX: number, minZ: number, maxZ: number;
    if (c.kind === 'box') {
      minX = c.minX;
      maxX = c.maxX;
      minZ = c.minZ;
      maxZ = c.maxZ;
    } else {
      minX = c.x - c.r;
      maxX = c.x + c.r;
      minZ = c.z - c.r;
      maxZ = c.z + c.r;
    }
    for (let cx = Math.floor(minX / this.cellSize); cx <= Math.floor(maxX / this.cellSize); cx++) {
      for (let cz = Math.floor(minZ / this.cellSize); cz <= Math.floor(maxZ / this.cellSize); cz++) {
        const k = this.key(cx, cz);
        let list = this.cells.get(k);
        if (!list) {
          list = [];
          this.cells.set(k, list);
        }
        list.push(c);
      }
    }
  }

  /** Returns the first collider intersecting a sphere at p with radius r. */
  query(p: Vector3, r: number): Collider | null {
    const list = this.cells.get(this.key(Math.floor(p.x / this.cellSize), Math.floor(p.z / this.cellSize)));
    if (!list) return null;
    for (const c of list) {
      if (c.kind === 'sphere') {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const dz = p.z - c.z;
        const rr = c.r + r;
        if (dx * dx + dy * dy + dz * dz < rr * rr) return c;
      } else if (c.kind === 'cylinder') {
        if (p.y < c.y0 - r || p.y > c.y1 + r) continue;
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const rr = c.r + r;
        if (dx * dx + dz * dz < rr * rr) return c;
      } else {
        if (
          p.x > c.minX - r &&
          p.x < c.maxX + r &&
          p.y > c.minY - r &&
          p.y < c.maxY + r &&
          p.z > c.minZ - r &&
          p.z < c.maxZ + r
        )
          return c;
      }
    }
    return null;
  }

  /** Nearest collider distance (debug display only; not used in hot path). */
  nearest(p: Vector3): { name: string; dist: number } | null {
    let best: { name: string; dist: number } | null = null;
    const list = this.cells.get(this.key(Math.floor(p.x / this.cellSize), Math.floor(p.z / this.cellSize)));
    if (!list) return null;
    for (const c of list) {
      let d: number;
      if (c.kind === 'sphere') d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - c.r;
      else if (c.kind === 'cylinder') d = Math.hypot(p.x - c.x, p.z - c.z) - c.r;
      else d = Math.hypot(Math.max(c.minX - p.x, 0, p.x - c.maxX), Math.max(c.minY - p.y, 0, p.y - c.maxY), Math.max(c.minZ - p.z, 0, p.z - c.maxZ));
      if (!best || d < best.dist) best = { name: c.name, dist: d };
    }
    return best;
  }
}
