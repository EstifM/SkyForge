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
