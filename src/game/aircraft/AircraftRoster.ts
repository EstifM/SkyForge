import { KESTREL_SHAPE, type AirframeShape } from './AircraftModel';
import { KESTREL, type AircraftStats } from './AircraftStats';

export type AircraftId = 'kestrel' | 'lance' | 'bastion';

/** Weapons carried into a sortie. */
export interface Loadout {
  guns: number;
  rockets: number;
  missiles: number;
  gunDamage: number;
}

/** A player aircraft in the hangar: flight stats, airframe, weapons and how it is unlocked. */
export interface AircraftDef {
  id: AircraftId;
  stats: AircraftStats;
  shape: AirframeShape;
  loadout: Loadout;
  /** Credits to buy, and the pilot level needed before it can be bought. */
  cost: number;
  level: number;
  /** Multiplies upgrade prices (better airframes cost more to improve). */
  upgradeCost: number;
  blurb: string;
}

export const LANCE: AircraftStats = {
  id: 'lance',
  name: 'SF-4 Lance',
  role: 'Interceptor',
  minSpeed: 60,
  stallSpeed: 50,
  maxSpeed: 178,
  boostSpeed: 370,
  acceleration: 19,
  deceleration: 16,
  pitchRate: 1.12,
  rollRate: 3.7,
  yawRate: 0.45,
  responsiveness: 5.2,
  cornerSpeed: 130,
  bankTurn: 0.47,
  grip: 2.7,
  boostCapacity: 125,
  boostDrain: 20,
  boostRegen: 15,
  maxHealth: 85,
  livery: { primary: '#c9d1d6', secondary: '#1d5c63', accent: '#36e0c8', belly: '#8f9aa3', canopy: '#123c49' },
};

export const BASTION: AircraftStats = {
  id: 'bastion',
  name: 'SF-9 Bastion',
  role: 'Heavy fighter',
  minSpeed: 55,
  stallSpeed: 47,
  maxSpeed: 162,
  boostSpeed: 345,
  acceleration: 15,
  deceleration: 17,
  pitchRate: 1.12,
  rollRate: 2.7,
  yawRate: 0.5,
  responsiveness: 4.6,
  cornerSpeed: 118,
  bankTurn: 0.52,
  grip: 3.0,
  boostCapacity: 115,
  boostDrain: 21,
  boostRegen: 12,
  maxHealth: 175,
  livery: { primary: '#5d6650', secondary: '#23271f', accent: '#ffc23d', belly: '#9aa08c', canopy: '#2b3a2a' },
};

const LANCE_SHAPE: AirframeShape = {
  name: 'lance',
  scale: 1,
  length: 1.12,
  width: 0.9,
  // long cropped delta
  wing: [
    [0.6, 2.4],
    [4.8, -3.6],
    [4.8, -4.4],
    [0.6, -5.4],
  ],
  fin: [
    [-2.6, 0],
    [-5.6, 3.3],
    [-6.6, 3.3],
    [-6.9, 0],
  ],
  fins: 1,
  finCant: 0,
  stab: [
    [0.5, -5.8],
    [1.9, -6.6],
    [1.9, -7.1],
    [0.5, -7.2],
  ],
  canards: true,
  intakes: true,
  engines: 1,
};

const BASTION_SHAPE: AirframeShape = {
  name: 'bastion',
  scale: 1.12,
  length: 1.05,
  width: 1.35,
  // broad swept wing with big area
  wing: [
    [0.7, 1.6],
    [6.4, -2.4],
    [6.6, -3.7],
    [0.7, -4.9],
  ],
  fin: [
    [-2.6, 0],
    [-5.0, 2.7],
    [-6.3, 2.7],
    [-6.8, 0],
  ],
  fins: 2,
  finCant: 0.3,
  stab: [
    [0.6, -5.0],
    [3.5, -6.2],
    [3.5, -7.0],
    [0.6, -7.1],
  ],
  canards: false,
  intakes: true,
  engines: 2,
};

export const AIRCRAFT: Record<AircraftId, AircraftDef> = {
  kestrel: {
    id: 'kestrel',
    stats: KESTREL,
    shape: KESTREL_SHAPE,
    loadout: { guns: 800, rockets: 18, missiles: 6, gunDamage: 6 },
    cost: 0,
    level: 1,
    upgradeCost: 1,
    blurb: 'Nimble light fighter. Tight turns and quick rolls make it forgiving in a dogfight.',
  },
  lance: {
    id: 'lance',
    stats: LANCE,
    shape: LANCE_SHAPE,
    loadout: { guns: 650, rockets: 12, missiles: 8, gunDamage: 6 },
    cost: 1500,
    level: 3,
    upgradeCost: 1.25,
    blurb: 'Interceptor built around one big engine. Fastest climb and top speed, extra missiles, but it turns wide and is lightly armoured.',
  },
  bastion: {
    id: 'bastion',
    stats: BASTION,
    shape: BASTION_SHAPE,
    loadout: { guns: 1100, rockets: 24, missiles: 8, gunDamage: 8 },
    cost: 3000,
    level: 5,
    upgradeCost: 1.5,
    blurb: 'Twin-engine heavy fighter. Double the armour, heavier guns and the biggest weapons load. Slower to roll, but strong and fast in a straight line.',
  },
};

export const AIRCRAFT_ORDER: AircraftId[] = ['kestrel', 'lance', 'bastion'];

export function isAircraftId(v: unknown): v is AircraftId {
  return typeof v === 'string' && v in AIRCRAFT;
}

// --- upgrades -------------------------------------------------------------------

export type UpgradeKind = 'engine' | 'armor' | 'weapons';
export type UpgradeLevels = Record<UpgradeKind, number>;
export const MAX_UPGRADE = 3;
export const UPGRADE_KINDS: UpgradeKind[] = ['engine', 'armor', 'weapons'];
const BASE_UPGRADE_COST = [400, 800, 1400];

export const UPGRADE_INFO: Record<UpgradeKind, { name: string; effect: string }> = {
  engine: { name: 'Engine', effect: '+4% top speed, +10% acceleration and +12% boost per level' },
  armor: { name: 'Armour', effect: '+15% hull strength per level' },
  weapons: { name: 'Weapons', effect: '+12% gun damage, +10% rounds and extra rockets and missiles per level' },
};

export function upgradeCost(def: AircraftDef, kind: UpgradeKind, current: number): number | null {
  if (current >= MAX_UPGRADE) return null;
  void kind;
  return Math.round((BASE_UPGRADE_COST[current] * def.upgradeCost) / 10) * 10;
}

/** Final stats and loadout for an aircraft with its upgrades applied. */
export function buildAircraft(id: AircraftId, up: UpgradeLevels): { stats: AircraftStats; loadout: Loadout; shape: AirframeShape } {
  const def = AIRCRAFT[id];
  const e = up.engine;
  const a = up.armor;
  const w = up.weapons;
  const s = def.stats;
  const stats: AircraftStats = {
    ...s,
    maxSpeed: s.maxSpeed * (1 + 0.04 * e),
    boostSpeed: s.boostSpeed * (1 + 0.04 * e),
    acceleration: s.acceleration * (1 + 0.1 * e),
    boostCapacity: s.boostCapacity * (1 + 0.12 * e),
    maxHealth: Math.round(s.maxHealth * (1 + 0.15 * a)),
  };
  const l = def.loadout;
  const loadout: Loadout = {
    guns: Math.round(l.guns * (1 + 0.1 * w)),
    rockets: l.rockets + w * Math.ceil(l.rockets * 0.15),
    missiles: l.missiles + w,
    gunDamage: l.gunDamage * (1 + 0.12 * w),
  };
  return { stats, loadout, shape: def.shape };
}

/** 0..1 ratings for the hangar bars, relative to the best possible fully upgraded aircraft. */
export function ratings(stats: AircraftStats, loadout: Loadout) {
  return {
    speed: Math.min(1, stats.boostSpeed / 430),
    agility: Math.min(1, (stats.rollRate / 3.8) * 0.5 + (stats.bankTurn / 0.56) * 0.25 + (stats.pitchRate / 1.35) * 0.25),
    armor: Math.min(1, stats.maxHealth / 280),
    firepower: Math.min(1, (loadout.gunDamage * 10) / 130 * 0.6 + ((loadout.missiles + loadout.rockets / 3) / 22) * 0.4),
  };
}
