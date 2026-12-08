import { Color, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4, type DataTexture } from 'three';
import { RETRO_GLSL, retroUniforms } from '../rendering/RetroShading';
import { SKY_COLORS } from './Sky';

/**
 * Stylised ocean: colour from baked seafloor depth (turquoise shallows → deep blue),
 * animated shoreline foam bands, crest streaks and pixel sun glints. The plane
 * follows the camera; all patterns are in world space so movement is invisible.
 */
export class Ocean {
  readonly mesh: Mesh;
  private material: ShaderMaterial;

  constructor(depthMap: DataTexture, terrainSize: number, extent: number, sunDir: Vector3, depthMap2: DataTexture, rect2: [number, number, number, number]) {
    const half = terrainSize / 2;
    this.material = new ShaderMaterial({
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uTime: { value: 0 },
          uStorm: { value: 0 },
          uDepthMap: { value: null },
          uDepthMap2: { value: null },
          uMapRect2: { value: new Vector4(...rect2) },
          uMapRect: { value: new Vector4(-half, -half, terrainSize, terrainSize) },
          uDeep: { value: new Color('#1d5fa8') },
          uMid: { value: new Color('#1f93b8') },
          uShallow: { value: new Color('#45d4cf') },
          uFoam: { value: new Color('#f4fbff') },
          uHorizon: { value: SKY_COLORS.horizon },
          uSunDir: { value: sunDir.clone().normalize() },
          uSunColor: { value: new Color('#fffbe8') },
        },
      ]),
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <fog_pars_fragment>
        uniform float uTime;
        uniform float uStorm;
        uniform sampler2D uDepthMap;
        uniform vec4 uMapRect;
        uniform sampler2D uDepthMap2;
        uniform vec4 uMapRect2;
        uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform vec3 uFoam;
        uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor;
        varying vec3 vWorld;
        ${RETRO_GLSL}
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec2 uv = (vWorld.xz - uMapRect.xy) / uMapRect.zw;
          float depth = 1.0;
          vec2 uv2 = (vWorld.xz - uMapRect2.xy) / uMapRect2.zw;
          if (uv2.x > 0.0 && uv2.y > 0.0 && uv2.x < 1.0 && uv2.y < 1.0) depth = texture2D(uDepthMap2, uv2).r;
          else if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) depth = texture2D(uDepthMap, uv).r;
          vec3 col = mix(uShallow, uMid, smoothstep(0.03, 0.22, depth));
          col = mix(col, uDeep, smoothstep(0.22, 0.75, depth));

          // crest streaks
          float w = sin(vWorld.x * 0.021 + sin(vWorld.z * 0.013 + uTime * 0.4) * 2.2 + uTime * 0.7)
                  * sin(vWorld.z * 0.027 - uTime * 0.5 + sin(vWorld.x * 0.009) * 1.5);
          col = mix(col, vec3(dot(col, vec3(0.3, 0.45, 0.25))) * vec3(0.85, 0.92, 0.98), uStorm * 0.55);
          col = mix(col, col * 1.18 + 0.03, step(0.86, w));
          // storm whitecaps: small, fast, broken crests
          float w2 = sin(vWorld.x * 0.11 + uTime * 1.3 + sin(vWorld.z * 0.07) * 2.0)
                   * sin(vWorld.z * 0.13 - uTime * 1.1 + sin(vWorld.x * 0.05) * 1.7);
          col = mix(col, uFoam * 0.92, step(0.9 - uStorm * 0.08, w2) * step(0.2, w) * uStorm * 0.85);
          col *= 0.96 + 0.04 * step(0.0, w);

          // shoreline foam bands moving toward the beach
          float shore = 1.0 - smoothstep(0.0, 0.07, depth);
          float band = step(0.55, fract(depth * 26.0 + uTime * 0.25 + sin(vWorld.x * 0.05) * 0.15));
          float foam = shore * mix(0.35, 1.0, band);
          col = mix(col, uFoam, step(0.5, foam));

          // view-dependent sky reflection + pixel glints
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(V.y, 0.0), 4.0);
          col = mix(col, uHorizon, fres * 0.55);
          vec2 cellId = floor(vWorld.xz / 4.0);
          vec3 N = normalize(vec3((hash(cellId) - 0.5) * 0.22, 1.0, (hash(cellId + 7.0) - 0.5) * 0.22));
          vec3 R = reflect(-V, N);
          float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0);
          float twinkle = step(0.82, fract(hash(cellId + 3.0) + uTime * 0.5));
          col += uSunColor * step(0.5, spec) * twinkle * 0.8;

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
          gl_FragColor.rgb = retroQuantize(gl_FragColor.rgb);
        }`,
      fog: true,
    });
    this.material.uniforms.uDepthMap.value = depthMap;
    this.material.uniforms.uDepthMap2.value = depthMap2;
    this.material.uniforms.uRetroLevels = retroUniforms.uRetroLevels;
    this.material.uniforms.uDitherScale = retroUniforms.uDitherScale;
    const geo = new PlaneGeometry(extent * 2, extent * 2, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'ocean';
  }

  /** Weather hook: horizon colour for reflections and storm greying/whitecaps (0..1). */
  setWeather(horizon: Color, storm: number) {
    (this.material.uniforms.uHorizon.value as Color).copy(horizon);
    this.material.uniforms.uStorm.value = storm;
  }

  update(time: number, cameraPos: Vector3) {
    this.material.uniforms.uTime.value = time;
    this.mesh.position.set(Math.round(cameraPos.x / 50) * 50, 0, Math.round(cameraPos.z / 50) * 50);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
