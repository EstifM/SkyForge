import { BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial, Vector3 } from 'three';
import { mulberry32 } from '../core/math';
import { RETRO_GLSL, retroUniforms } from '../rendering/RetroShading';

/**
 * GPU rain: 1px streaks in a box that wraps around the camera. Positions are
 * computed entirely in the vertex shader (no per-frame CPU work).
 */
export class Rain {
  readonly mesh: LineSegments;
  private material: ShaderMaterial;

  constructor(count: number) {
    const rand = mulberry32(77);
    const seeds = new Float32Array(count * 2 * 3);
    const ends = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = rand();
      const y = rand();
      const z = rand();
      seeds.set([x, y, z, x, y, z], i * 6);
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(seeds, 3));
    geo.setAttribute('aEnd', new BufferAttribute(ends, 1));
    this.material = new ShaderMaterial({
      uniforms: {
        uCam: { value: new Vector3() },
        uFall: { value: new Vector3(0, -38, 0) },
        uTime: { value: 0 },
        uBox: { value: 140 },
        uLen: { value: 3.2 },
        uIntensity: { value: 0 },
        uRetroLevels: retroUniforms.uRetroLevels,
        uDitherScale: retroUniforms.uDitherScale,
      },
      vertexShader: /* glsl */ `
        uniform vec3 uCam; uniform vec3 uFall; uniform float uTime; uniform float uBox; uniform float uLen;
        attribute float aEnd;
        varying float vSeed;
        void main() {
          vSeed = fract(position.x * 13.7 + position.z * 7.3);
          vec3 p = mod(position * uBox + uFall * uTime - uCam, uBox) - uBox * 0.5 + uCam;
          p -= normalize(uFall) * uLen * aEnd;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        varying float vSeed;
        ${RETRO_GLSL}
        void main() {
          if (vSeed > uIntensity || bayer4(gl_FragCoord.xy / uDitherScale) > 0.7) discard;
          gl_FragColor = vec4(0.78, 0.84, 0.92, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  update(time: number, cameraPos: Vector3, intensity: number, windX: number, windZ: number) {
    // rain falls from the cloud deck: fade out above it
    const k = intensity * Math.min(1, Math.max(0, (780 - cameraPos.y) / 140));
    this.mesh.visible = k > 0.01;
    if (!this.mesh.visible) return;
    const u = this.material.uniforms;
    u.uIntensity.value = k;
    u.uTime.value = time;
    u.uCam.value.copy(cameraPos);
    u.uFall.value.set(windX * 0.6, -38, windZ * 0.6);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
