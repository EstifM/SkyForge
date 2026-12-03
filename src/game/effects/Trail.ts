import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3 } from 'three';
import { RETRO_GLSL, retroUniforms } from '../rendering/RetroShading';

const _dir = new Vector3();
const _toCam = new Vector3();
const _side = new Vector3();

/**
 * Camera-facing ribbon trail (wingtip vortices / contrails). Fixed-size ring
 * buffer, rebuilt in place each frame. Fades with age and an overall intensity.
 */
export class Trail {
  readonly mesh: Mesh;
  private points: Vector3[];
  private ages: Float32Array;
  private head = 0;
  private filled = 0;
  private positions: Float32Array;
  private alphas: Float32Array;
  private geo: BufferGeometry;
  private material: ShaderMaterial;
  private lastPush = new Vector3(1e9, 0, 0);
  private width: number;
  private maxAge: number;

  constructor(segments = 48, width = 0.5, maxAge = 1.6) {
    this.width = width;
    this.maxAge = maxAge;
    this.points = Array.from({ length: segments }, () => new Vector3());
    this.ages = new Float32Array(segments);
    this.positions = new Float32Array(segments * 2 * 3);
    this.alphas = new Float32Array(segments * 2);
    const index: number[] = [];
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo = new BufferGeometry();
    this.geo.setAttribute('position', new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new BufferAttribute(this.alphas, 1).setUsage(DynamicDrawUsage));
    this.geo.setIndex(index);
    this.material = new ShaderMaterial({
      uniforms: { uRetroLevels: retroUniforms.uRetroLevels, uDitherScale: retroUniforms.uDitherScale },
      vertexShader: /* glsl */ `
        attribute float aAlpha; varying float vA;
        void main() { vA = aAlpha; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        ${RETRO_GLSL}
        void main() {
          if (vA < bayer4(gl_FragCoord.xy / uDitherScale)) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
        }`,
      side: DoubleSide,
    });
    this.mesh = new Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  reset() {
    this.filled = 0;
    this.head = 0;
    this.lastPush.set(1e9, 0, 0);
    this.geo.setDrawRange(0, 0);
  }

  /** Adds a sample, ages existing ones, and rebuilds the ribbon facing the camera. */
  update(dt: number, p: Vector3, intensity: number, cameraPos: Vector3) {
    for (let i = 0; i < this.filled; i++) this.ages[i] += dt;
    if (p.distanceToSquared(this.lastPush) > 4) {
      this.points[this.head].copy(p);
      this.ages[this.head] = 0;
      this.head = (this.head + 1) % this.points.length;
      this.filled = Math.min(this.filled + 1, this.points.length);
      this.lastPush.copy(p);
    }
    const n = this.filled;
    const len = this.points.length;
    for (let k = 0; k < n; k++) {
      // k = 0 newest
      const idx = (this.head - 1 - k + len) % len;
      const pt = k === 0 ? p : this.points[idx];
      const nextIdx = (idx - 1 + len) % len;
      const other = k + 1 < n ? this.points[nextIdx] : pt;
      _dir.subVectors(pt, other);
      if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, 1);
      _toCam.subVectors(cameraPos, pt);
      _side.crossVectors(_dir, _toCam).normalize().multiplyScalar(this.width * 0.5);
      const age = this.ages[idx];
      const a = Math.max(0, 1 - age / this.maxAge) * intensity * (k === 0 ? 0 : 1);
      const o = k * 6;
      this.positions[o] = pt.x + _side.x;
      this.positions[o + 1] = pt.y + _side.y;
      this.positions[o + 2] = pt.z + _side.z;
      this.positions[o + 3] = pt.x - _side.x;
      this.positions[o + 4] = pt.y - _side.y;
      this.positions[o + 5] = pt.z - _side.z;
      this.alphas[k * 2] = a;
      this.alphas[k * 2 + 1] = a;
    }
    this.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    (this.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aAlpha') as BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.material.dispose();
  }
}
