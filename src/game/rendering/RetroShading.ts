import type { Material, WebGLProgramParametersWithUniforms } from 'three';

/**
 * Shared uniforms for the selective retro treatment: colour quantisation with
 * ordered (Bayer) dithering. Applied to world + aircraft materials, never to the HUD.
 */
export const retroUniforms = {
  uRetroLevels: { value: 30 },
  uDitherScale: { value: 1 },
  uTime: { value: 0 },
};

export const RETRO_GLSL = /* glsl */ `
uniform float uRetroLevels;
uniform float uDitherScale;
float bayer4(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  int i = int(q.x) + int(q.y) * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}
vec3 retroQuantize(vec3 c) {
  float d = bayer4(gl_FragCoord.xy / uDitherScale) - 0.5;
  return floor(c * uRetroLevels + d + 0.5) / uRetroLevels;
}
`;

export interface RetroPatchOptions {
  /** Wind sway for instanced vegetation. */
  sway?: boolean;
  /** Ordered-dither fade (0 = invisible, 1 = solid); no sorting needed. */
  fade?: { value: number };
}

/** Patches a built-in material (Lambert/Phong/Standard) with retro quantisation. */
export function applyRetroShading<T extends Material>(material: T, opts: RetroPatchOptions = {}): T {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uRetroLevels = retroUniforms.uRetroLevels;
    shader.uniforms.uDitherScale = retroUniforms.uDitherScale;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${RETRO_GLSL}\nvoid main() {`)
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n gl_FragColor.rgb = retroQuantize(gl_FragColor.rgb);',
      );
    if (opts.fade) {
      shader.uniforms.uFade = opts.fade;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform float uFade;\nvoid main() {\n  if (bayer4(gl_FragCoord.xy / uDitherScale) > uFade) discard;');
    }
    if (opts.sway) {
      shader.uniforms.uTime = retroUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'uniform float uTime;\nvoid main() {')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float sw = sin(uTime * 1.6 + ip.x * 0.05 + ip.z * 0.07) * 0.05 * max(transformed.y - 2.5, 0.0);
  transformed.x += sw;
  transformed.z += sw * 0.6;
#endif`,
        );
    }
  };
  material.customProgramCacheKey = () => `retro${opts.sway ? '-sway' : ''}${opts.fade ? '-fade' : ''}`;
  return material;
}
