import { DirectionalLight, Fog, HemisphereLight, PCFShadowMap, type Scene, Vector3, type WebGLRenderer } from 'three';
import type { QualityProfile } from '../core/GameConfig';
import type { Effects } from '../effects/Particles';
import { retroUniforms } from '../rendering/RetroShading';
import { Ambient } from './Ambient';
import { Clouds } from './Clouds';
import { ColliderWorld } from './Colliders';
import { FloatingIslands } from './FloatingIslands';
import { Landmarks } from './Landmarks';
import { Ocean } from './Ocean';
import { Sky, SKY_COLORS } from './Sky';
import { Structures } from './Structures';
import { Terrain } from './Terrain';
import { Vegetation } from './Vegetation';
import { WeatherSystem } from './WeatherSystem';

export const SUN_DIR = new Vector3(0.45, 0.62, 0.35).normalize();

/** Builds and updates every piece of the Kahu Archipelago environment. */
export class WorldManager {
  readonly terrain: Terrain;
  readonly colliders = new ColliderWorld();
  readonly sun: DirectionalLight;
  private hemi: HemisphereLight;
  private sky: Sky;
  private ocean: Ocean;
  readonly clouds: Clouds;
  readonly weather: WeatherSystem;
  readonly landmarks: Landmarks;
  private ambient: Ambient;
  private vegetation: Vegetation;
  private structures: Structures;
  private floating: FloatingIslands;
  private smokeTimer = 0;
  private scene: Scene;
  private shadows: boolean;

  constructor(scene: Scene, renderer: WebGLRenderer, profile: QualityProfile) {
    this.scene = scene;
    this.shadows = profile.shadows;
    const fog = new Fog(SKY_COLORS.horizon.clone(), profile.drawDistance * 0.22, profile.drawDistance);
    scene.fog = fog;

    this.hemi = new HemisphereLight('#cdeeff', '#5b7a45', 1.55);
    this.sun = new DirectionalLight('#fff1d6', 2.4);
    this.sun.position.copy(SUN_DIR).multiplyScalar(1000);
    scene.add(this.hemi, this.sun, this.sun.target);
    if (profile.shadows) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = PCFShadowMap;
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      const s = this.sun.shadow.camera;
      s.left = -260;
      s.right = 260;
      s.top = 260;
      s.bottom = -260;
      s.near = 10;
      s.far = 2400;
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.6;
    }

    this.terrain = new Terrain(profile.terrainSegments, profile.shadows);
    this.sky = new Sky(profile.drawDistance * 1.2, SUN_DIR);
    this.ocean = new Ocean(this.terrain.depthTexture, this.terrain.size, profile.drawDistance * 1.3, SUN_DIR, this.terrain.canyon.depthTexture, this.terrain.canyon.depthRect);
    this.clouds = new Clouds(profile.cloudCount);
    this.vegetation = new Vegetation(this.terrain, profile.treeCount, profile.shadows);
    this.structures = new Structures(this.terrain, this.colliders, profile.shadows);
    this.floating = new FloatingIslands(this.colliders, profile.shadows);
    this.landmarks = new Landmarks(this.terrain, this.colliders, this.floating, profile.shadows);
    this.ambient = new Ambient(scene, profile.treeCount > 1500 ? 1 : 0.6);

    scene.add(this.sky.mesh, this.terrain.mesh, this.terrain.canyon.group, this.ocean.mesh, ...this.clouds.meshes, this.structures.group, this.floating.group, this.landmarks.group);
    this.weather = new WeatherSystem({
      scene,
      fog,
      sky: this.sky,
      ocean: this.ocean,
      clouds: this.clouds,
      sun: this.sun,
      hemi: this.hemi,
      drawDistance: profile.drawDistance,
      rainCount: Math.round(profile.particleBudget * 1.5),
    });
    for (const m of this.vegetation.meshes) scene.add(m);
  }

  /** Per-render-frame environmental animation. */
  update(dt: number, time: number, cameraPos: Vector3, focus: Vector3, effects: Effects) {
    retroUniforms.uTime.value = time;
    this.sky.update(cameraPos);
    this.weather.update(dt, time, cameraPos);
    this.ocean.update(time, cameraPos);
    this.clouds.update(dt);
    this.landmarks.update(dt, time, effects);
    this.ambient.update(time);
    this.structures.update(time);
    this.floating.update(time);

    if (this.shadows) {
      // keep the shadow frustum centred on the player, snapped to texels to avoid shimmer
      const step = 520 / this.sun.shadow.mapSize.x;
      const fx = Math.round(focus.x / step) * step;
      const fz = Math.round(focus.z / step) * step;
      this.sun.target.position.set(fx, focus.y, fz);
      this.sun.position.set(fx, focus.y, fz).addScaledVector(SUN_DIR, 1200);
    }

    // volcano plume: pixel smoke rising from the crater
    this.smokeTimer -= dt;
    while (this.smokeTimer < 0) {
      this.smokeTimer += 0.12;
      const c = this.structures.craterTop;
      const r = Math.random;
      effects.smoke.spawn({
        x: c.x + (r() - 0.5) * 50,
        y: c.y + 6,
        z: c.z + (r() - 0.5) * 50,
        vx: (r() - 0.5) * 3,
        vy: 10 + r() * 6,
        vz: (r() - 0.5) * 3,
        life: 16 + r() * 6,
        size0: 30 + r() * 20,
        size1: 120 + r() * 60,
        color0: [0.42, 0.38, 0.37, 0.9],
        color1: [0.86, 0.87, 0.9, 0],
        drag: 0.08,
        gravity: -0.15,
      });
    }
  }

  dispose() {
    this.terrain.dispose();
    this.sky.dispose();
    this.ocean.dispose();
    this.clouds.dispose();
    this.vegetation.dispose();
    this.structures.dispose();
    this.floating.dispose();
    this.landmarks.dispose();
    this.ambient.dispose();
    this.weather.dispose();
    this.scene.remove(this.hemi, this.sun);
  }
}
