import { Quaternion, Vector3 } from 'three';
import type { Combatant } from './Combatant';
import type { ProjectileSystem } from './ProjectileSystem';
import { GUNS, MISSILES, ROCKETS, WEAPONS, type SecondaryId, type WeaponDef, type WeaponId } from './WeaponDefs';

const _fwd = new Vector3();
const _pos = new Vector3();
const _vel = new Vector3();
const _dir = new Vector3();
const _rand = new Vector3();

export interface RackConfig {
  ammo: Partial<Record<WeaponId, number>>;
  gunDamage?: number;
  /** Extra aim error (radians) for AI shooters. */
  spread?: number;
  /** Seconds between gun rounds (defaults to the player's gun rate). */
  gunCooldown?: number;
  /** Local muzzle offsets (alternating). */
  muzzles?: Vector3[];
}

/**
 * One shooter's weapons: ammo, cooldowns and muzzle alternation. Fires along
 * the shooter's nose (or a supplied aim direction) into the ProjectileSystem.
 */
export class WeaponRack {
  readonly ammo: Record<WeaponId, number> = { guns: 0, rockets: 0, missiles: 0 };
  readonly maxAmmo: Record<WeaponId, number> = { guns: 0, rockets: 0, missiles: 0 };
  secondary: SecondaryId = 'missiles';
  private cooldown: Record<WeaponId, number> = { guns: 0, rockets: 0, missiles: 0 };
  private muzzleIndex = 0;
  private muzzles: Vector3[];
  private gunDamage: number;
  private gunCooldown: number;
  spread: number;

  constructor(cfg: RackConfig) {
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      this.maxAmmo[id] = cfg.ammo[id] ?? 0;
      this.ammo[id] = this.maxAmmo[id];
    }
    this.gunDamage = cfg.gunDamage ?? GUNS.damage;
    this.spread = cfg.spread ?? 0;
    this.gunCooldown = cfg.gunCooldown ?? GUNS.cooldown;
    this.muzzles = cfg.muzzles ?? [new Vector3(-1.1, -0.3, -4.2), new Vector3(1.1, -0.3, -4.2)];
    if (this.maxAmmo.missiles === 0 && this.maxAmmo.rockets > 0) this.secondary = 'rockets';
  }

  get secondaryDef(): WeaponDef {
    return this.secondary === 'missiles' ? MISSILES : ROCKETS;
  }

  cooldownLeft(id: WeaponId) {
    return this.cooldown[id];
  }

  switchSecondary() {
    this.secondary = this.secondary === 'missiles' ? 'rockets' : 'missiles';
  }

  /** New loadout (aircraft change or upgrades): capacities, gun damage, full ammo. */
  configure(ammo: Partial<Record<WeaponId, number>>, gunDamage: number) {
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      this.maxAmmo[id] = ammo[id] ?? 0;
      this.ammo[id] = this.maxAmmo[id];
    }
    this.gunDamage = gunDamage;
  }

  tick(dt: number) {
    this.cooldown.guns = Math.max(0, this.cooldown.guns - dt);
    this.cooldown.rockets = Math.max(0, this.cooldown.rockets - dt);
    this.cooldown.missiles = Math.max(0, this.cooldown.missiles - dt);
  }

  /** Refill a fraction of each weapon's capacity (1 = full). */
  rearm(fraction: number) {
    for (const id of Object.keys(this.ammo) as WeaponId[]) {
      this.ammo[id] = Math.min(this.maxAmmo[id], this.ammo[id] + Math.ceil(this.maxAmmo[id] * fraction));
    }
  }

  /** Fire as many gun rounds as the cooldown allows this step. Returns rounds fired. */
  fireGuns(dt: number, shooter: Combatant, quat: Quaternion, proj: ProjectileSystem, aim?: Vector3) {
    let fired = 0;
    // allow sub-step accumulation so the rate is independent of the sim step
    while (this.cooldown.guns <= 0 && this.ammo.guns > 0) {
      this.cooldown.guns += this.gunCooldown;
      this.ammo.guns--;
      const m = this.muzzles[this.muzzleIndex++ % this.muzzles.length];
      _pos.copy(m).applyQuaternion(quat).add(shooter.position);
      _fwd.set(0, 0, -1).applyQuaternion(quat);
      _dir.copy(aim ?? _fwd);
      const spread = GUNS.spread + this.spread;
      _rand.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 2);
      _dir.add(_rand).normalize();
      _vel.copy(_dir).multiplyScalar(GUNS.speed).add(shooter.velocity);
      proj.fireBullet(_pos, _vel, GUNS.range / GUNS.speed, this.gunDamage, shooter.faction, shooter);
      fired++;
    }
    if (this.cooldown.guns < 0) this.cooldown.guns = 0;
    void dt;
    return fired;
  }

  /** Fire the selected secondary. Missiles track `target` if given (a lock), otherwise fly straight. */
  fireSecondary(shooter: Combatant, quat: Quaternion, proj: ProjectileSystem, target: Combatant | null, which: SecondaryId = this.secondary) {
    const def = which === 'missiles' ? MISSILES : ROCKETS;
    if (this.cooldown[which] > 0 || this.ammo[which] <= 0) return false;
    this.cooldown[which] = def.cooldown;
    this.ammo[which]--;
    const m = this.muzzles[this.muzzleIndex++ % this.muzzles.length];
    _pos.set(m.x * 1.6, m.y - 0.6, m.z + 3).applyQuaternion(quat).add(shooter.position);
    _fwd.set(0, 0, -1).applyQuaternion(quat);
    _rand.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(def.spread * 2);
    _dir.copy(_fwd).add(_rand).normalize();
    const base = shooter.velocity.length();
    const speed = which === 'missiles' ? Math.max(base, 60) : base + def.speed;
    _vel.copy(_dir).multiplyScalar(speed);
    return !!proj.launch(def, _pos, _vel, shooter.faction, shooter, which === 'missiles' ? target : null);
  }
}
