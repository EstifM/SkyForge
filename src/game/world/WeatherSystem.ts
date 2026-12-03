import { BufferAttribute, BufferGeometry, Color, Line, LineBasicMaterial, type DirectionalLight, type Fog, type HemisphereLight, type Scene, type Vector3 } from 'three';
import { lerp, mulberry32 } from '../core/math';
import { Rain } from '../effects/Rain';
import type { Clouds } from './Clouds';
import type { Ocean } from './Ocean';
import { SKY_COLORS, type Sky } from './Sky';

export type WeatherKind = 'clear' | 'overcast' | 'rain' | 'storm';
export type WeatherMode = 'dynamic' | WeatherKind;
export const WEATHER_ORDER: WeatherKind[] = ['clear', 'overcast', 'rain', 'storm'];

interface WeatherParams {
  zenith: Color;
  horizon: Color;
  below: Color;
  sun: number;
  hemi: number;
  sunVis: number;
  fogNear: number; // fraction of draw distance
  fogFar: number;
  cloudBright: number;
  cloudEmissive: Color;
  deck: number;
  rain: number;
  wind: number; // m/s
  turbulence: number;
  storm: number;
}

const preset = (p: Omit<WeatherParams, 'zenith' | 'horizon' | 'below' | 'cloudEmissive'> & { zenith: string; horizon: string; below: string; cloudEmissive: string }): WeatherParams => ({
  ...p,
  zenith: new Color(p.zenith),
  horizon: new Color(p.horizon),
  below: new Color(p.below),
  cloudEmissive: new Color(p.cloudEmissive),
});

const PRESETS: Record<WeatherKind, WeatherParams> = {
  clear: preset({ zenith: '#2f7fd6', horizon: '#cfeefa', below: '#9fd6ea', sun: 2.4, hemi: 1.55, sunVis: 1, fogNear: 0.22, fogFar: 1, cloudBright: 1, cloudEmissive: '#8fa6c4', deck: 0, rain: 0, wind: 5, turbulence: 0, storm: 0 }),
  overcast: preset({ zenith: '#7f97ae', horizon: '#cbd5dd', below: '#aab8c3', sun: 1.1, hemi: 1.75, sunVis: 0.15, fogNear: 0.14, fogFar: 0.78, cloudBright: 0.86, cloudEmissive: '#8492a3', deck: 0.9, rain: 0, wind: 9, turbulence: 0.15, storm: 0.25 }),
  rain: preset({ zenith: '#5d6f82', horizon: '#9eabb6', below: '#8796a3', sun: 0.6, hemi: 1.55, sunVis: 0, fogNear: 0.07, fogFar: 0.52, cloudBright: 0.68, cloudEmissive: '#6b7684', deck: 1, rain: 0.65, wind: 12, turbulence: 0.35, storm: 0.55 }),
  storm: preset({ zenith: '#343e4b', horizon: '#6d7986', below: '#5c6873', sun: 0.25, hemi: 1.2, sunVis: 0, fogNear: 0.04, fogFar: 0.4, cloudBright: 0.48, cloudEmissive: '#465060', deck: 1, rain: 1, wind: 18, turbulence: 0.85, storm: 1 }),
};

function cloneParams(p: WeatherParams): WeatherParams {
  return { ...p, zenith: p.zenith.clone(), horizon: p.horizon.clone(), below: p.below.clone(), cloudEmissive: p.cloudEmissive.clone() };
}

function lerpParams(out: WeatherParams, a: WeatherParams, b: WeatherParams, t: number) {
  out.zenith.lerpColors(a.zenith, b.zenith, t);
  out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.below.lerpColors(a.below, b.below, t);
  out.cloudEmissive.lerpColors(a.cloudEmissive, b.cloudEmissive, t);
  for (const k of ['sun', 'hemi', 'sunVis', 'fogNear', 'fogFar', 'cloudBright', 'deck', 'rain', 'wind', 'turbulence', 'storm'] as const) {
    out[k] = lerp(a[k], b[k], t);
  }
}

export interface WeatherTargets {
  scene: Scene;
  fog: Fog;
  sky: Sky;
  ocean: Ocean;
  clouds: Clouds;
  sun: DirectionalLight;
  hemi: HemisphereLight;
  drawDistance: number;
  rainCount: number;
}

const _white = new Color(1, 1, 1);

/**
 * Drives atmosphere: interpolates between weather presets, schedules dynamic
 * changes, and owns rain + lightning. Exposes wind and turbulence for flight.
 */
export class WeatherSystem {
  kind: WeatherKind = 'clear';
  private target: WeatherKind = 'clear';
  private from = cloneParams(PRESETS.clear);
  readonly current = cloneParams(PRESETS.clear);
  private t = 1;
  private duration = 30;
  private hold = 150;
  private mode: WeatherMode = 'dynamic';
  private rand = mulberry32(Date.now() % 100000);
  private rain: Rain;
  private bolt: Line;
  private boltPositions: Float32Array;
  private flash = 0;
  private nextLightning = 8;
  private windAngle = 0.4;
  readonly wind = { x: 0, z: 0 };
  private tg: WeatherTargets;
  onLightning?: (x: number, z: number) => void;

  constructor(tg: WeatherTargets) {
    this.tg = tg;
    this.rain = new Rain(tg.rainCount);
    this.boltPositions = new Float32Array(14 * 3);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.boltPositions, 3));
    this.bolt = new Line(geo, new LineBasicMaterial({ color: '#f4f8ff', fog: false }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    tg.scene.add(this.rain.mesh, this.bolt);
    this.apply(0);
  }

  get label() {
    return this.t < 1 ? `${this.kind}→${this.target}` : this.kind;
  }

  get turbulence() {
    return this.current.turbulence;
  }

  get windSpeed() {
    return this.current.wind;
  }

  setMode(mode: WeatherMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode !== 'dynamic') this.transitionTo(mode, 6);
    else this.hold = 60;
  }

  /** Immediately start a transition (also used by debug tools). */
  transitionTo(kind: WeatherKind, seconds = 30) {
    if (kind === this.target && this.t >= 1) return;
    this.from = cloneParams(this.current);
    this.target = kind;
    this.t = 0;
    this.duration = seconds;
  }

  update(dt: number, time: number, camera: Vector3) {
    // scheduling
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.duration);
      const e = this.t * this.t * (3 - 2 * this.t);
      lerpParams(this.current, this.from, PRESETS[this.target], e);
      if (this.t >= 1) {
        this.kind = this.target;
        this.hold = 120 + this.rand() * 120;
      }
    } else if (this.mode === 'dynamic') {
      this.hold -= dt;
      if (this.hold <= 0) {
        const i = WEATHER_ORDER.indexOf(this.kind);
        const step = i === 0 ? 1 : i === WEATHER_ORDER.length - 1 ? -1 : this.rand() < 0.55 ? -1 : 1;
        this.transitionTo(WEATHER_ORDER[i + step], 35);
      }
    }

    // wind slowly veers
    this.windAngle += Math.sin(time * 0.05) * dt * 0.02;
    this.wind.x = Math.cos(this.windAngle) * this.current.wind;
    this.wind.z = Math.sin(this.windAngle) * this.current.wind;

    // lightning
    if (this.current.storm > 0.85) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.nextLightning = 5 + this.rand() * 10;
        this.strike(camera);
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.bolt.visible = this.flash > 0.35;

    this.apply(time);
    this.rain.update(time, camera, this.current.rain, this.wind.x, this.wind.z);
  }

  private strike(camera: Vector3) {
    const ang = this.rand() * Math.PI * 2;
    const dist = 600 + this.rand() * 1200;
    const x = camera.x + Math.cos(ang) * dist;
    const z = camera.z + Math.sin(ang) * dist;
    let px = x;
    let pz = z;
    for (let i = 0; i < 14; i++) {
      const y = 680 - (i / 13) * 680;
      this.boltPositions.set([px, y, pz], i * 3);
      px += (this.rand() - 0.5) * 60;
      pz += (this.rand() - 0.5) * 60;
    }
    this.bolt.geometry.attributes.position.needsUpdate = true;
    this.flash = 1;
    this.onLightning?.(x, z);
  }

  private apply(time: number) {
    const c = this.current;
    // flicker: flash comes in two pulses
    const f = this.flash * (0.6 + 0.4 * Math.sin(time * 60));
    SKY_COLORS.zenith.copy(c.zenith).lerp(_white, f * 0.25);
    SKY_COLORS.horizon.copy(c.horizon).lerp(_white, f * 0.35);
    SKY_COLORS.below.copy(c.below);
    this.tg.fog.color.copy(SKY_COLORS.horizon);
    this.tg.fog.near = this.tg.drawDistance * c.fogNear;
    this.tg.fog.far = this.tg.drawDistance * c.fogFar;
    this.tg.sky.setSunVisibility(c.sunVis);
    this.tg.sun.intensity = c.sun;
    this.tg.hemi.intensity = c.hemi + f * 2.5;
    this.tg.ocean.setWeather(SKY_COLORS.horizon, c.storm);
    this.tg.clouds.setCoverage(c.deck);
    this.tg.clouds.setTint(c.cloudBright + f * 0.4, c.cloudEmissive);
    this.tg.clouds.setWind(this.wind.x || 4.5, this.wind.z || 1.8);
  }

  dispose() {
    this.tg.scene.remove(this.rain.mesh, this.bolt);
    this.rain.dispose();
    this.bolt.geometry.dispose();
    (this.bolt.material as LineBasicMaterial).dispose();
  }
}
