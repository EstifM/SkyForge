import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  NormalBlending,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import { RETRO_GLSL, retroUniforms } from '../rendering/RetroShading';

export interface ParticleSpawn {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  life: number;
  size0: number;
  size1: number;
  color0: [number, number, number, number];
  color1: [number, number, number, number];
  drag?: number;
  gravity?: number;
}

/**
 * Pooled particle system rendered as square pixel sprites. "dither" mode uses
 * ordered-dither alpha (screen-door transparency) so no sorting is needed and
 * smoke reads as pixel art; "additive" is used for fire and flashes.
 */
export class ParticleSystem {
  readonly points: Points;
  private max: number;
  private alive = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array; // remaining, total
  private size: Float32Array; // current, s0, s1
  private col: Float32Array; // current rgba
  private c0: Float32Array;
  private c1: Float32Array;
  private phys: Float32Array; // drag, gravity
  private sizes: Float32Array; // s0, s1
  private geo: BufferGeometry;
  private material: ShaderMaterial;

  constructor(max: number, mode: 'dither' | 'additive') {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max * 2);
    this.size = new Float32Array(max);
    this.col = new Float32Array(max * 4);
    this.c0 = new Float32Array(max * 4);
    this.c1 = new Float32Array(max * 4);
    this.phys = new Float32Array(max * 2);
    this.sizes = new Float32Array(max * 2);
    this.geo = new BufferGeometry();
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('aColor', new BufferAttribute(this.col, 4).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('aSize', new BufferAttribute(this.size, 1).setUsage(DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const additive = mode === 'additive';
    this.material = new ShaderMaterial({
      uniforms: UniformsUtils.merge([UniformsLib.fog, { uScale: { value: 600 } }]),
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        uniform float uScale;
        attribute vec4 aColor;
        attribute float aSize;
        varying vec4 vColor;
        void main() {
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = max(aSize * uScale / -mvPosition.z, 1.0);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <fog_pars_fragment>
        varying vec4 vColor;
        ${RETRO_GLSL}
        void main() {
          ${additive ? '' : 'if (vColor.a < bayer4(gl_FragCoord.xy / uDitherScale)) discard;'}
          gl_FragColor = vec4(vColor.rgb, ${additive ? 'vColor.a' : '1.0'});
          #include <colorspace_fragment>
          #include <fog_fragment>
          gl_FragColor.rgb = retroQuantize(gl_FragColor.rgb);
        }`,
      fog: true,
      transparent: additive,
      depthWrite: !additive,
      blending: additive ? AdditiveBlending : NormalBlending,
    });
    this.material.uniforms.uRetroLevels = retroUniforms.uRetroLevels;
    this.material.uniforms.uDitherScale = retroUniforms.uDitherScale;
    this.points = new Points(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 5 : 0;
  }

  /** Pixel scale so `size` is in world metres. */
  setScale(viewportHeightPx: number, fovDeg: number) {
    this.material.uniforms.uScale.value = viewportHeightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  spawn(p: ParticleSpawn) {
    if (this.alive >= this.max) return;
    const i = this.alive++;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = p.vx ?? 0;
    this.vel[i * 3 + 1] = p.vy ?? 0;
    this.vel[i * 3 + 2] = p.vz ?? 0;
    this.life[i * 2] = p.life;
    this.life[i * 2 + 1] = p.life;
    this.sizes[i * 2] = p.size0;
    this.sizes[i * 2 + 1] = p.size1;
    this.size[i] = p.size0;
    this.c0.set(p.color0, i * 4);
    this.c1.set(p.color1, i * 4);
    this.col.set(p.color0, i * 4);
    this.phys[i * 2] = p.drag ?? 0;
    this.phys[i * 2 + 1] = p.gravity ?? 0;
  }

  private copy(from: number, to: number) {
    this.pos.copyWithin(to * 3, from * 3, from * 3 + 3);
    this.vel.copyWithin(to * 3, from * 3, from * 3 + 3);
    this.life.copyWithin(to * 2, from * 2, from * 2 + 2);
    this.sizes.copyWithin(to * 2, from * 2, from * 2 + 2);
    this.size[to] = this.size[from];
    this.c0.copyWithin(to * 4, from * 4, from * 4 + 4);
    this.c1.copyWithin(to * 4, from * 4, from * 4 + 4);
    this.col.copyWithin(to * 4, from * 4, from * 4 + 4);
    this.phys.copyWithin(to * 2, from * 2, from * 2 + 2);
  }

  update(dt: number, windX = 0, windZ = 0) {
    let i = 0;
    while (i < this.alive) {
      this.life[i * 2] -= dt;
      if (this.life[i * 2] <= 0) {
        this.alive--;
        if (i !== this.alive) this.copy(this.alive, i);
        continue;
      }
      const t = 1 - this.life[i * 2] / this.life[i * 2 + 1];
      const drag = Math.exp(-this.phys[i * 2] * dt);
      this.vel[i * 3] = this.vel[i * 3] * drag + windX * dt * 0.3;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - this.phys[i * 2 + 1] * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * drag + windZ * dt * 0.3;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.sizes[i * 2] + (this.sizes[i * 2 + 1] - this.sizes[i * 2]) * t;
      for (let c = 0; c < 4; c++) {
        this.col[i * 4 + c] = this.c0[i * 4 + c] + (this.c1[i * 4 + c] - this.c0[i * 4 + c]) * t;
      }
      i++;
    }
    this.geo.setDrawRange(0, this.alive);
    (this.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aColor') as BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aSize') as BufferAttribute).needsUpdate = true;
  }

  get count() {
    return this.alive;
  }

  clear() {
    this.alive = 0;
    this.geo.setDrawRange(0, 0);
  }

  dispose() {
    this.geo.dispose();
    this.material.dispose();
  }
}

/** Shared effect presets built on the two particle pools. */
export class Effects {
  readonly smoke: ParticleSystem;
  readonly fire: ParticleSystem;

  constructor(budget: number) {
    this.smoke = new ParticleSystem(Math.floor(budget * 0.6), 'dither');
    this.fire = new ParticleSystem(Math.floor(budget * 0.4), 'additive');
  }

  explosion(x: number, y: number, z: number, scale = 1) {
    const r = Math.random;
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const b = (r() - 0.3) * Math.PI;
      const sp = (14 + r() * 30) * scale;
      this.fire.spawn({
        x, y, z,
        vx: Math.cos(a) * Math.cos(b) * sp,
        vy: Math.sin(b) * sp,
        vz: Math.sin(a) * Math.cos(b) * sp,
        life: 0.5 + r() * 0.6,
        size0: (5 + r() * 5) * scale,
        size1: (12 + r() * 8) * scale,
        color0: [1, 0.85, 0.45, 1],
        color1: [0.9, 0.25, 0.05, 0],
        drag: 2.5,
      });
    }
    this.fire.spawn({ x, y, z, life: 0.25, size0: 20 * scale, size1: 50 * scale, color0: [1, 1, 0.9, 1], color1: [1, 0.6, 0.2, 0] });
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2;
      const sp = (4 + r() * 12) * scale;
      this.smoke.spawn({
        x: x + (r() - 0.5) * 6, y: y + (r() - 0.5) * 6, z: z + (r() - 0.5) * 6,
        vx: Math.cos(a) * sp, vy: 3 + r() * 8, vz: Math.sin(a) * sp,
        life: 2.5 + r() * 2.5,
        size0: (6 + r() * 6) * scale,
        size1: (22 + r() * 14) * scale,
        color0: [0.25, 0.22, 0.21, 1],
        color1: [0.55, 0.55, 0.57, 0],
        drag: 1.2,
        gravity: -1.5,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.smoke.spawn({
        x, y, z,
        vx: (r() - 0.5) * 70 * scale, vy: 10 + r() * 35 * scale, vz: (r() - 0.5) * 70 * scale,
        life: 1.2 + r(),
        size0: 1.2, size1: 0.8,
        color0: [0.12, 0.12, 0.14, 1], color1: [0.12, 0.12, 0.14, 1],
        drag: 0.4, gravity: 30,
      });
    }
  }

  splash(x: number, z: number, scale = 1) {
    const r = Math.random;
    for (let i = 0; i < 40; i++) {
      const a = r() * Math.PI * 2;
      const sp = (5 + r() * 18) * scale;
      this.smoke.spawn({
        x: x + Math.cos(a) * 3, y: 0.5, z: z + Math.sin(a) * 3,
        vx: Math.cos(a) * sp, vy: 18 + r() * 30 * scale, vz: Math.sin(a) * sp,
        life: 1.4 + r() * 0.8,
        size0: 3 * scale, size1: 7 * scale,
        color0: [0.95, 0.98, 1, 1], color1: [0.75, 0.9, 0.95, 0],
        drag: 0.6, gravity: 28,
      });
    }
  }

  setScale(viewportHeightPx: number, fovDeg: number) {
    this.smoke.setScale(viewportHeightPx, fovDeg);
    this.fire.setScale(viewportHeightPx, fovDeg);
  }

  update(dt: number) {
    this.smoke.update(dt, 4.5, 1.8);
    this.fire.update(dt);
  }

  dispose() {
    this.smoke.dispose();
    this.fire.dispose();
  }
}
