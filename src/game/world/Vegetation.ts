import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/math';
import { applyRetroShading } from '../rendering/RetroShading';
import { inFlattenZone, type Terrain } from './Terrain';

function paint(geo: BufferGeometry, hex: string): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new BufferAttribute(arr, 3));
  return g;
}

function buildPalm(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const trunk = new CylinderGeometry(0.28, 0.45, 9, 5, 3);
  // gentle curve
  const pos = trunk.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 4.5;
    pos.setXYZ(i, pos.getX(i) + (y * y) * 0.012, y, pos.getZ(i));
  }
  parts.push(paint(trunk, '#8a6a45'));
  const top = new Vector3(0.97, 9, 0);
  for (let i = 0; i < 6; i++) {
    const leaf = new ConeGeometry(0.75, 5.2, 3);
    leaf.translate(0, 2.6, 0);
    leaf.scale(0.25, 1, 1); // flat blade once rotated horizontal
    leaf.rotateZ(-Math.PI / 2 - 0.35); // point outward and droop
    leaf.rotateY((i / 6) * Math.PI * 2 + 0.3);
    leaf.translate(top.x, top.y, top.z);
    parts.push(paint(leaf, i % 2 ? '#4fae3a' : '#3f9a33'));
  }
  const coconut = new IcosahedronGeometry(0.45, 0);
  coconut.translate(top.x, top.y - 0.4, top.z);
  parts.push(paint(coconut, '#6b4a2a'));
  return mergeGeometries(parts)!;
}

function buildJungleTree(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const trunk = new CylinderGeometry(0.45, 0.7, 6, 5);
  trunk.translate(0, 3, 0);
  parts.push(paint(trunk, '#6e5236'));
  const canopy = new IcosahedronGeometry(4.2, 0);
  canopy.scale(1, 0.75, 1);
  canopy.translate(0, 8, 0);
  parts.push(paint(canopy, '#2f7f2c'));
  const canopy2 = new IcosahedronGeometry(2.8, 0);
  canopy2.translate(1.4, 10.2, -0.8);
  parts.push(paint(canopy2, '#3f9a33'));
  return mergeGeometries(parts)!;
}

/** Instanced palms (coast) and broadleaf jungle trees (slopes) with wind sway. */
export class Vegetation {
  readonly meshes: InstancedMesh[] = [];

  constructor(terrain: Terrain, total: number, castShadow: boolean) {
    const rand = mulberry32(2024);
    const palmCount = Math.floor(total * 0.4);
    const treeCount = total - palmCount;
    const mat = applyRetroShading(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), { sway: true });
    const palm = new InstancedMesh(buildPalm(), mat, palmCount);
    const tree = new InstancedMesh(buildJungleTree(), mat, treeCount);
    const m = new Matrix4();
    const q = new Quaternion();
    const s = new Vector3();
    const p = new Vector3();
    const axis = new Vector3();

    const place = (mesh: InstancedMesh, count: number, minH: number, maxH: number, maxSlope: number) => {
      let placed = 0;
      let tries = 0;
      while (placed < count && tries < count * 40) {
        tries++;
        const x = (rand() * 2 - 1) * 3600;
        const z = (rand() * 2 - 1) * 3600;
        const h = terrain.heightAt(x, z);
        if (h < minH || h > maxH) continue;
        if (terrain.slopeAt(x, z) > maxSlope) continue;
        if (inFlattenZone(x, z)) continue;
        // clustering: favour groves
        if (Math.sin(x * 0.011) * Math.cos(z * 0.013) < -0.35 && rand() > 0.3) continue;
        axis.set(rand() - 0.5, 0, rand() - 0.5).normalize();
        q.setFromAxisAngle(axis, rand() * 0.18);
        q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rand() * Math.PI * 2));
        const sc = 0.75 + rand() * 0.6;
        s.set(sc, sc * (0.9 + rand() * 0.25), sc);
        p.set(x, h - 0.4, z);
        m.compose(p, q, s);
        mesh.setMatrixAt(placed++, m);
      }
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    place(palm, palmCount, 3.5, 45, 0.45);
    place(tree, treeCount, 30, 380, 0.75);
    for (const mesh of [palm, tree]) {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = false;
      mesh.name = 'vegetation';
      this.meshes.push(mesh);
    }
  }

  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.dispose();
    }
    (this.meshes[0]?.material as MeshLambertMaterial | undefined)?.dispose();
  }
}
