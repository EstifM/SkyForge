import { BufferAttribute, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyRetroShading } from '../rendering/RetroShading';
import type { ColliderWorld } from './Colliders';
import { LANDMARKS } from './IslandDefs';
import { createNoise2D } from './Noise';

function tint(geo: BufferGeometry, fn: (y: number) => string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const arr = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    c.set(fn(pos.getY(i)));
    arr.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(arr, 3));
  return g;
}

/** Signature landmark: rock islands suspended above the volcano, gently bobbing. */
export class FloatingIslands {
  readonly group = new Group();
  private items: { mesh: Mesh; baseY: number; phase: number }[] = [];
  private material: MeshLambertMaterial;

  constructor(colliders: ColliderWorld, shadows: boolean) {
    this.material = applyRetroShading(new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#3a3026', emissiveIntensity: 0.6 }));
    const noise = createNoise2D(808);
    LANDMARKS.floatingIslands.forEach((fi, idx) => {
      const r = fi.r;
      const depth = r * 1.6;
      const rock = new ConeGeometry(r, depth, 9, 4);
      rock.rotateX(Math.PI); // tip down
      rock.translate(0, -depth / 2, 0);
      const pos = rock.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const n = noise(x * 0.04 + idx * 10, z * 0.04 + y * 0.03);
        pos.setXYZ(i, x * (1 + n * 0.4), y + n * 10, z * (1 + n * 0.4));
      }
      const parts: BufferGeometry[] = [
        tint(rock, (y) => (y > -6 ? '#a3784c' : y > -depth * 0.35 ? '#b8a68c' : y > -depth * 0.7 ? '#a08f7a' : '#8a7c6c')),
      ];
      const turf = new CylinderGeometry(r * 1.02, r * 0.98, 4, 9);
      turf.translate(0, 1.5, 0);
      parts.push(tint(turf, () => '#6fbf3f'));
      // a few trees on top
      for (let t = 0; t < Math.round(r / 18); t++) {
        const a = (t / Math.round(r / 18)) * Math.PI * 2 + idx;
        const d = r * 0.45 * ((t % 3) / 3 + 0.4);
        const trunk = new CylinderGeometry(0.6, 0.9, 6, 5);
        trunk.translate(Math.cos(a) * d, 6, Math.sin(a) * d);
        parts.push(tint(trunk, () => '#6e5236'));
        const crown = new IcosahedronGeometry(4.5, 0);
        crown.translate(Math.cos(a) * d, 11, Math.sin(a) * d);
        parts.push(tint(crown, () => (t % 2 ? '#2f7f2c' : '#3f9a33')));
      }
      const mesh = new Mesh(mergeGeometries(parts)!, this.material);
      mesh.position.set(fi.x, fi.y, fi.z);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.name = 'floating-island';
      this.group.add(mesh);
      this.items.push({ mesh, baseY: fi.y, phase: idx * 1.7 });
      // stacked spheres approximate the inverted cone
      for (let s = 0; s < 4; s++) {
        const f = s / 4;
        colliders.add({ kind: 'sphere', name: 'Floating island', x: fi.x, y: fi.y - depth * (f * 0.9) - r * 0.1, z: fi.z, r: r * (1 - f * 0.85) });
      }
    });
  }

  /** Island meshes, so landmarks can be parented and bob with them. */
  islandMesh(i: number): Mesh {
    return this.items[i].mesh;
  }

  update(time: number) {
    // Bob purely visually (±1.5 m); colliders are sized with margin to cover it.
    for (const it of this.items) it.mesh.position.y = it.baseY + Math.sin(time * 0.4 + it.phase) * 1.5;
  }

  dispose() {
    for (const it of this.items) it.mesh.geometry.dispose();
    this.material.dispose();
  }
}
