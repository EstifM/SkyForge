export type CameraMode = 'chase' | 'cockpit' | 'overhead' | 'cinematic';

/** Mutable snapshot the engine refreshes every rendered frame (never re-allocated). */
export interface Telemetry {
  x: number; // world position (radar)
  z: number;
  speed: number; // m/s
  altitude: number; // m above sea level
  agl: number; // m above ground/water
  verticalSpeed: number;
  heading: number; // degrees 0-360
  pitch: number; // degrees
  bank: number; // degrees
  throttle: number; // 0-1
  boost: number; // 0-1
  boosting: boolean;
  superBoost: boolean;
  health: number; // 0-1
  gLoad: number;
  stalled: boolean;
  grounded: boolean;
  /** Landing gear extension 0..1, and whether it is locked up (no landing in this mode). */
  gear: number;
  gearLocked: boolean;
  pullUp: boolean;
  boundary: number; // 0-1 severity
  ceiling: boolean;
  crashed: boolean;
  respawnIn: number;
  cameraMode: CameraMode;
  fovDeg: number;
  weather: string;
  windSpeed: number; // m/s
  windFrom: number; // degrees the wind blows from
  cloud: number; // 0-1 cloud density around the camera (white-out)
}

export interface DebugInfo {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  renderScale: number;
  quality: string;
  x: number;
  y: number;
  z: number;
  speed: number;
  altitude: number;
  groundHeight: number;
  collision: string;
}

export function createTelemetry(): Telemetry {
  return {
    x: 0,
    z: 0,
    speed: 0,
    altitude: 0,
    agl: 0,
    verticalSpeed: 0,
    heading: 0,
    pitch: 0,
    bank: 0,
    throttle: 0,
    boost: 1,
    boosting: false,
    superBoost: false,
    health: 1,
    gLoad: 1,
    stalled: false,
    grounded: false,
    gear: 0,
    gearLocked: false,
    pullUp: false,
    boundary: 0,
    ceiling: false,
    crashed: false,
    respawnIn: 0,
    cameraMode: 'chase',
    fovDeg: 65,
    weather: 'clear',
    windSpeed: 0,
    windFrom: 0,
    cloud: 0,
  };
}
