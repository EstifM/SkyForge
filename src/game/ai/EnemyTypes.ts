import type { AirframeShape } from '../aircraft/AircraftModel';
import type { AircraftStats } from '../aircraft/AircraftStats';
import { KESTREL } from '../aircraft/AircraftStats';

export type BehaviorKind = 'patrol' | 'pursuit' | 'aggressive';
export type EnemyKind = 'gnat' | 'hound' | 'talon';

/** Tactical parameters for an enemy type (scaled further by difficulty). */
export interface EnemyProfile {
  behavior: BehaviorKind;
  detectRange: number;
  /** Detection only counts inside this half-angle around the nose (radians); attacks always alert. */
  detectCone: number;
  gunRange: number;
  /** Fire when the lead point is within this angle of the nose. */
  gunCone: number;
  /** Aim error added to bullets (radians). */
  spread: number;
  /** Seconds between decisions; lower reacts faster. */
  reaction: number;
  missiles: number;
  /** Chance to break hard when the player sits on its tail or a missile comes in. */
  dodge: number;
  /** Health fraction below which it disengages for a while. */
  breakaway: number;
  /** Uses afterburner to close distance. */
  boosts: boolean;
  gunDamage: number;
  score: number;
  xp: number;
  credits: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  stats: AircraftStats;
  shape: AirframeShape;
  profile: EnemyProfile;
}

const ironreef = { secondary: '#9b2424', accent: '#ffcf3d', belly: '#2c3036', canopy: '#5a1818' };

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  gnat: {
    kind: 'gnat',
    name: 'Gnat',
    stats: {
      ...KESTREL,
      id: 'gnat',
      name: 'IR-3 Gnat',
      role: 'Patrol craft',
      maxSpeed: 125,
      boostSpeed: 170,
      minSpeed: 48,
      stallSpeed: 40,
      pitchRate: 1.1,
      rollRate: 2.6,
      maxHealth: 60,
      livery: { primary: '#8a8470', ...ironreef },
    },
    shape: {
      name: 'gnat',
      scale: 0.95,
      length: 0.85,
      wing: [
        [0.6, 0.6],
        [6.6, -0.4],
        [6.6, -1.8],
        [0.6, -2.4],
      ],
      fin: [
        [-2.6, 0],
        [-4.4, 2.4],
        [-5.4, 2.4],
        [-5.6, 0],
      ],
      fins: 1,
      finCant: 0,
      stab: [
        [0.5, -4.0],
        [2.8, -4.8],
        [2.8, -5.5],
        [0.5, -5.6],
      ],
      canards: false,
      intakes: false,
    },
    profile: { behavior: 'patrol', detectRange: 1300, detectCone: 1.9, gunRange: 650, gunCone: 0.09, spread: 0.045, reaction: 0.45, missiles: 0, dodge: 0.25, breakaway: 0.3, boosts: false, gunDamage: 2, score: 100, xp: 40, credits: 20 },
  },
  hound: {
    kind: 'hound',
    name: 'Hound',
    stats: {
      ...KESTREL,
      id: 'hound',
      name: 'IR-7 Hound',
      role: 'Pursuit fighter',
      maxSpeed: 145,
      boostSpeed: 215,
      pitchRate: 1.25,
      rollRate: 3.1,
      maxHealth: 90,
      livery: { primary: '#4a4f57', ...ironreef },
    },
    shape: {
      name: 'hound',
      scale: 1,
      length: 1.05,
      wing: [
        [0.6, 2.8],
        [5.0, -4.6],
        [5.0, -5.4],
        [0.6, -5.6],
      ],
      fin: [
        [-3.0, 0],
        [-5.6, 2.6],
        [-6.6, 2.6],
        [-6.9, 0],
      ],
      fins: 2,
      finCant: 0.12,
      stab: [
        [0.5, -6.2],
        [1.2, -6.5],
        [1.2, -6.9],
        [0.5, -6.9],
      ],
      canards: false,
      intakes: true,
    },
    profile: { behavior: 'pursuit', detectRange: 2600, detectCone: Math.PI, gunRange: 850, gunCone: 0.07, spread: 0.035, reaction: 0.3, missiles: 0, dodge: 0.45, breakaway: 0.25, boosts: true, gunDamage: 2.5, score: 150, xp: 70, credits: 35 },
  },
  talon: {
    kind: 'talon',
    name: 'Talon',
    stats: {
      ...KESTREL,
      id: 'talon',
      name: 'IR-9 Talon',
      role: 'Air superiority',
      maxSpeed: 158,
      boostSpeed: 240,
      pitchRate: 1.45,
      rollRate: 3.6,
      maxHealth: 140,
      boostCapacity: 140,
      livery: { primary: '#2a2d33', secondary: '#c22b2b', accent: '#ffcf3d', belly: '#1c1e22', canopy: '#7a1414' },
    },
    shape: {
      name: 'talon',
      scale: 1.1,
      length: 1.1,
      wing: [
        [0.6, 0.2],
        [5.4, 1.8],
        [5.7, 0.8],
        [0.6, -3.8],
      ],
      fin: [
        [-2.6, 0],
        [-5.0, 3.1],
        [-6.4, 3.1],
        [-6.9, 0],
      ],
      fins: 2,
      finCant: 0.35,
      stab: [
        [0.5, -5.0],
        [3.4, -6.4],
        [3.4, -7.2],
        [0.5, -7.4],
      ],
      canards: true,
      intakes: true,
    },
    profile: { behavior: 'aggressive', detectRange: 3500, detectCone: Math.PI, gunRange: 950, gunCone: 0.06, spread: 0.026, reaction: 0.2, missiles: 2, dodge: 0.8, breakaway: 0.2, boosts: true, gunDamage: 3, score: 300, xp: 120, credits: 60 },
  },
};

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Multipliers applied on top of an enemy profile. */
export const DIFFICULTY: Record<Difficulty, { spread: number; damage: number; reaction: number; dodge: number; score: number; label: string }> = {
  easy: { spread: 1.6, damage: 0.6, reaction: 1.5, dodge: 0.5, score: 0.75, label: 'Easy' },
  normal: { spread: 1, damage: 1, reaction: 1, dodge: 1, score: 1, label: 'Normal' },
  hard: { spread: 0.65, damage: 1.4, reaction: 0.7, dodge: 1.3, score: 1.5, label: 'Hard' },
};
