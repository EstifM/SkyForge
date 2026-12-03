import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { RETRO_GLSL, retroUniforms } from '../rendering/RetroShading';

export const SKY_COLORS = {
  zenith: new Color('#2f7fd6'),
  horizon: new Color('#cfeefa'),
  below: new Color('#9fd6ea'),
  sun: new Color('#fff4d6'),
};

/** Banded gradient sky dome with a pixel sun; follows the camera. */
export class Sky {
  readonly mesh: Mesh;
  private material: ShaderMaterial;

  constructor(radius: number, sunDir: Vector3) {
    this.material = new ShaderMaterial({
      uniforms: {
        uZenith: { value: SKY_COLORS.zenith },
        uHorizon: { value: SKY_COLORS.horizon },
        uBelow: { value: SKY_COLORS.below },
        uSunColor: { value: SKY_COLORS.sun },
        uSunDir: { value: sunDir.clone().normalize() },
        uSunVis: { value: 1 },
        uRetroLevels: retroUniforms.uRetroLevels,
        uDitherScale: retroUniforms.uDitherScale,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uBelow;
        uniform vec3 uSunColor; uniform vec3 uSunDir; uniform float uSunVis;
        varying vec3 vDir;
        ${RETRO_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            float t = pow(smoothstep(0.0, 0.75, h), 0.65);
            t = floor(t * 9.0 + 0.5) / 9.0 * 0.35 + t * 0.65; // soft banding
            col = mix(uHorizon, uZenith, t);
          } else {
            col = mix(uHorizon, uBelow, smoothstep(0.0, -0.08, h));
          }
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * uSunVis * (step(0.9993, s) * 2.0 + pow(s, 40.0) * 0.25 + pow(s, 6.0) * 0.12);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb = retroQuantize(gl_FragColor.rgb);
        }`,
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new Mesh(new SphereGeometry(radius, 32, 16), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.name = 'sky';
  }

  setSunVisibility(v: number) {
    this.material.uniforms.uSunVis.value = v;
  }

  update(cameraPos: Vector3) {
    this.mesh.position.copy(cameraPos);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
