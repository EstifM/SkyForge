export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityProfile {
  maxPixelRatio: number;
  minRenderScale: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  terrainSegments: number;
  treeCount: number;
  cloudCount: number;
  drawDistance: number;
  particleBudget: number;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: {
    maxPixelRatio: 1,
    minRenderScale: 0.6,
    antialias: false,
    shadows: false,
    shadowMapSize: 0,
    terrainSegments: 176,
    treeCount: 700,
    cloudCount: 34,
    drawDistance: 5200,
    particleBudget: 400,
  },
  medium: {
    maxPixelRatio: 1.5,
    minRenderScale: 0.6,
    antialias: true,
    shadows: false,
    shadowMapSize: 1024,
    terrainSegments: 256,
    treeCount: 1600,
    cloudCount: 52,
    drawDistance: 7000,
    particleBudget: 800,
  },
  high: {
    maxPixelRatio: 2,
    minRenderScale: 0.65,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    terrainSegments: 320,
    treeCount: 2800,
    cloudCount: 70,
    drawDistance: 9000,
    particleBudget: 1400,
  },
};

/** World layout constants (1 unit = 1 metre). */
export const WORLD = {
  terrainSize: 9000,
  boundaryRadius: 3900,
  hardRadius: 4500,
  ceiling: 2600,
  seaLevel: 0,
} as const;

/**
 * The play area is a capsule: everything within boundaryRadius of the line from the
 * archipelago centre north to Ochre Mesa. Returns the distance from that line and the
 * nearest point on it (used to steer aircraft back inside).
 */
export const PLAY_AXIS = { ax: 0, az: 0, bx: 0, bz: -6100 } as const;
export function playAreaDistance(x: number, z: number, out?: { x: number; z: number }): number {
  const dx = PLAY_AXIS.bx - PLAY_AXIS.ax;
  const dz = PLAY_AXIS.bz - PLAY_AXIS.az;
  const t = Math.min(1, Math.max(0, ((x - PLAY_AXIS.ax) * dx + (z - PLAY_AXIS.az) * dz) / (dx * dx + dz * dz)));
  const px = PLAY_AXIS.ax + dx * t;
  const pz = PLAY_AXIS.az + dz * t;
  if (out) {
    out.x = px;
    out.z = pz;
  }
  return Math.hypot(x - px, z - pz);
}

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

export const SPAWN = {
  x: -420,
  y: 240,
  z: 1060,
  /** Heading in radians, 0 = north (-Z), positive turns toward +X (east). */
  heading: Math.PI / 2,
  speed: 105,
};

export function detectQuality(): QualityLevel {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 8;
  if (coarse) return cores >= 8 && memory >= 6 ? 'medium' : 'low';
  if (cores <= 4 || memory <= 4) return 'medium';
  return 'high';
}

export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}
