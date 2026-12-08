/** Weapon tuning. All distances in metres, speeds in m/s, times in seconds. */
export type WeaponId = 'guns' | 'rockets' | 'missiles';
export type SecondaryId = 'rockets' | 'missiles';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  short: string;
  damage: number;
  cooldown: number;
  ammo: number;
  /** Muzzle speed added to the shooter's velocity (missiles accelerate to this). */
  speed: number;
  range: number;
  /** Random cone half-angle (radians). */
  spread: number;
  splashRadius: number;
  splashDamage: number;
}

export const GUNS: WeaponDef = { id: 'guns', name: 'Machine guns', short: 'GUN', damage: 6, cooldown: 0.07, ammo: 800, speed: 950, range: 1100, spread: 0.003, splashRadius: 0, splashDamage: 0 };
export const ROCKETS: WeaponDef = { id: 'rockets', name: 'Rockets', short: 'RKT', damage: 48, cooldown: 0.28, ammo: 18, speed: 420, range: 1800, spread: 0.006, splashRadius: 22, splashDamage: 28 };
export const MISSILES: WeaponDef = { id: 'missiles', name: 'Guided missiles', short: 'MSL', damage: 75, cooldown: 0.9, ammo: 6, speed: 340, range: 2600, spread: 0, splashRadius: 16, splashDamage: 30 };

export const WEAPONS: Record<WeaponId, WeaponDef> = { guns: GUNS, rockets: ROCKETS, missiles: MISSILES };

export const MISSILE = {
  lockRange: 2200,
  /** Half-angle of the seeker cone (radians, ~17°). */
  lockCone: 0.3,
  lockTime: 1.0,
  /** Max turn rate (rad/s). Hard breaks at close range can beat it. */
  turnRate: 2.4,
  /** Seeker gimbal limit: beyond this off-boresight angle the lock breaks. */
  gimbal: 1.2,
  life: 7.5,
  fuse: 9,
};
