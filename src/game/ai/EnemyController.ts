import { Quaternion, Vector3, type Scene } from 'three';
import { Aircraft } from '../aircraft/Aircraft';
import { createFlightInput, type FlightInput } from '../aircraft/FlightPhysics';
import { playAreaDistance, WORLD } from '../core/GameConfig';
import { clamp } from '../core/math';
import { newCombatantId, type Combatant } from '../combat/Combatant';
import type { DamageSystem } from '../combat/DamageSystem';
import type { ProjectileSystem } from '../combat/ProjectileSystem';
import { WeaponRack } from '../combat/WeaponSystem';
import { GUNS, MISSILE } from '../combat/WeaponDefs';
import type { Effects } from '../effects/Particles';
import type { ColliderWorld } from '../world/Colliders';
import type { Terrain } from '../world/Terrain';
import type { EnemyBehavior } from './EnemyBehavior';
import { DIFFICULTY, type Difficulty, type EnemyDef } from './EnemyTypes';
import { steerToward } from './Steering';

const _axis = { x: 0, z: 0 };

export type EnemyMode = 'patrol' | 'pursue' | 'attack' | 'evade' | 'breakaway' | 'falling';

/** World and player references the AI reads each step. */
export interface AIContext {
  player: Combatant;
  playerQuat: Quaternion;
  playerGrounded: boolean;
  terrain: Terrain;
  colliders: ColliderWorld;
  projectiles: ProjectileSystem;
  damage: DamageSystem;
  effects: Effects;
  time: number;
  difficulty: Difficulty;
}

const _dir = new Vector3();
const _tmp = new Vector3();
const _fwd = new Vector3();
const _right = new Vector3();
const _look = new Vector3();
const _lead = new Vector3();
const _spin = new Quaternion();

/**
 * One enemy aircraft: flies the shared flight model through AI stick inputs,
 * owns its weapons, and implements Combatant so it can be hit like the player.
 * Tactical decisions come from a pluggable EnemyBehavior.
 */
export class EnemyController implements Combatant {
  readonly id = newCombatantId();
  readonly faction = 'enemy' as const;
  readonly kind = 'air' as const;
  readonly name: string;
  readonly radius: number;
  readonly maxHealth: number;
  readonly def: EnemyDef;
  readonly aircraft: Aircraft;
  readonly input: FlightInput = createFlightInput();
  readonly rack: WeaponRack;
  readonly behavior: EnemyBehavior;
  alive = true;
  mode: EnemyMode = 'patrol';
  modeTime = 0;
  thinkTimer = 0;
  alerted = false;
  /** Patrol orbit centre and radius. */
  readonly home = new Vector3();
  patrolRadius = 500;
  patrolDir = 1;
  evadeSign = 1;
  /** Seconds the player has been continuously inside this enemy's missile seeker. */
  lock = 0;
  missileTimer = 6;
  lastAttacker: Combatant | null = null;
  /**
   * Optional target other than the player (e.g. a transport in an escort mission).
   * Cleared when the player starts shooting this enemy, so it turns on them instead.
   */
  prey: (Combatant & { quaternion: Quaternion }) | null = null;
  lastHitTime = -100;
  /** Wreck has hit the ground/sea and can be removed. */
  finished = false;
  private smokeTimer = 0;
  /** Trigger discipline: fire in bursts with pauses between them. */
  private burst = 0;
  private burstPause = 0;
  private spinRate = 0;
  private difficulty: Difficulty;

  constructor(scene: Scene, def: EnemyDef, behavior: EnemyBehavior, difficulty: Difficulty) {
    this.def = def;
    this.name = def.name;
    this.behavior = behavior;
    this.difficulty = difficulty;
    this.aircraft = new Aircraft(scene, def.stats, def.shape);
    this.radius = 6.5 * def.shape.scale;
    this.maxHealth = def.stats.maxHealth;
    const d = DIFFICULTY[difficulty];
    this.rack = new WeaponRack({
      ammo: { guns: 100000, missiles: def.profile.missiles },
      gunDamage: def.profile.gunDamage,
      gunCooldown: 0.12,
      spread: def.profile.spread * d.spread,
    });
  }

  get position() {
    return this.aircraft.state.position;
  }
  get velocity() {
    return this.aircraft.state.velocity;
  }
  get quaternion() {
    return this.aircraft.state.quaternion;
  }
  get health() {
    return this.aircraft.health;
  }
  set health(v: number) {
    this.aircraft.health = v;
  }
  get profile() {
    return this.def.profile;
  }
  get reactionTime() {
    return this.def.profile.reaction * DIFFICULTY[this.difficulty].reaction;
  }
  get dodgeChance() {
    return clamp(this.def.profile.dodge * DIFFICULTY[this.difficulty].dodge, 0, 0.95);
  }

  spawn(x: number, y: number, z: number, heading: number, speed: number) {
    this.aircraft.reset(x, y, z, heading, speed);
    this.home.set(x, y, z);
    this.alive = true;
    this.finished = false;
    this.mode = 'patrol';
    this.modeTime = 0;
  }

  setMode(m: EnemyMode) {
    if (this.mode === m) return;
    this.mode = m;
    this.modeTime = 0;
  }

  onDamaged(_amount: number, source: Combatant | null) {
    if (source) {
      this.lastAttacker = source;
      this.alerted = true;
      if (this.prey && source !== this.prey && Math.random() < 0.6) this.prey = null;
    }
    this.lastHitTime = performance.now() / 1000;
    this.behavior.onDamaged(this);
  }

  onKilled() {
    this.setMode('falling');
    this.spinRate = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2.5);
  }

  /** One fixed simulation step. */
  step(dt: number, ctx: AIContext) {
    this.rack.tick(dt);
    if (this.mode === 'falling') {
      this.stepWreck(dt, ctx);
      return;
    }
    this.modeTime += dt;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = this.reactionTime * (0.8 + Math.random() * 0.4);
      this.behavior.think(this, ctx);
    }
    this.fly(dt, ctx);
    this.behavior.act(this, ctx, dt);
    this.aircraft.step(this.input, { autoLevel: false, sensitivity: 1 }, dt);
    this.input.barrelRoll = 0;
    this.checkCrash(ctx);
  }

  /** Desired direction for the current mode, with terrain and boundary avoidance layered on top. */
  private fly(dt: number, ctx: AIContext) {
    const s = this.aircraft.state;
    const p = s.position;
    const player = ctx.player;
    const f = this.input;
    let throttle = 0.75;
    let boost = false;
    _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);

    switch (this.mode) {
      case 'patrol': {
        // orbit the home point at patrol altitude
        const a = Math.atan2(p.z - this.home.z, p.x - this.home.x) + 0.35 * this.patrolDir;
        _dir.set(this.home.x + Math.cos(a) * this.patrolRadius - p.x, this.home.y - p.y, this.home.z + Math.sin(a) * this.patrolRadius - p.z);
        _dir.y *= 0.3;
        throttle = 0.55;
        break;
      }
      case 'pursue':
      case 'attack': {
        const dist = p.distanceTo(player.position);
        // lead pursuit with the gun time-of-flight
        const tof = Math.min(dist / (GUNS.speed + s.speed), 1.5);
        _lead.copy(player.velocity).multiplyScalar(tof).add(player.position);
        _dir.subVectors(_lead, p);
        throttle = dist > 600 ? 1 : dist < 250 ? 0.35 : 0.75;
        // a slow transport: match its speed instead of overshooting it
        if (this.prey) throttle = dist > 900 ? 1 : dist > 420 ? 0.4 : 0;
        boost = this.profile.boosts && dist > 1100 && s.boost > 30;
        break;
      }
      case 'evade': {
        // hard break perpendicular to the threat, alternating up/down
        _right.set(1, 0, 0).applyQuaternion(s.quaternion);
        _dir.copy(_right).multiplyScalar(this.evadeSign).addScaledVector(_fwd, 0.25);
        _dir.y += Math.sin(this.modeTime * 2) * 0.4;
        throttle = 1;
        boost = this.profile.boosts && s.boost > 20;
        break;
      }
      case 'breakaway': {
        _dir.subVectors(p, player.position);
        _dir.y = 0;
        _dir.normalize();
        _dir.y = 0.35;
        throttle = 1;
        boost = s.boost > 20;
        break;
      }
    }

    // --- avoidance (overrides intent) ---
    const surfHere = ctx.terrain.surfaceAt(p.x, p.z);
    _look.copy(s.velocity).multiplyScalar(3).add(p);
    const surfAhead = ctx.terrain.surfaceAt(_look.x, _look.z);
    const minAlt = this.mode === 'attack' ? 60 : 100;
    if (_look.y < surfAhead + minAlt || p.y < surfHere + minAlt * 0.6) {
      _dir.set(_fwd.x, 0, _fwd.z).normalize();
      _dir.y = 1.2;
      throttle = 1;
    }
    _look.copy(s.velocity).multiplyScalar(1.5).add(p);
    if (ctx.colliders.query(_look, 30)) {
      _dir.set(_fwd.x, 0, _fwd.z).normalize();
      _dir.y = 1.5;
    }
    const r = playAreaDistance(p.x, p.z, _axis);
    if (r > WORLD.boundaryRadius - 500) {
      _tmp.set(_axis.x - p.x, 0, _axis.z - p.z).normalize();
      _dir.normalize().lerp(_tmp, clamp((r - (WORLD.boundaryRadius - 500)) / 400, 0, 1));
    }
    if (p.y > WORLD.ceiling - 300) _dir.y = Math.min(_dir.y, -0.2 * _dir.length());
    if (s.speed < this.def.stats.stallSpeed * 1.2) {
      _dir.y = Math.min(_dir.y, 0); // recover energy before pulling
      throttle = 1;
    }

    steerToward(s.quaternion, _dir, f, 1);
    f.throttleSet = throttle;
    f.throttleAxis = 0;
    f.boost = boost;
    void dt;
  }

  /** Called by behaviors while attacking: guns and missiles. */
  fireControl(dt: number, ctx: AIContext) {
    const s = this.aircraft.state;
    const player = ctx.player;
    if (!player.alive || ctx.playerGrounded) {
      this.lock = 0;
      return;
    }
    const dist = s.position.distanceTo(player.position);
    _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
    const tof = dist / (GUNS.speed + s.speed);
    _lead.copy(player.velocity).multiplyScalar(tof).add(player.position).sub(s.position);
    const offLead = _fwd.angleTo(_lead);
    this.burstPause = Math.max(0, this.burstPause - dt);
    if (dist < this.profile.gunRange && offLead < this.profile.gunCone && this.burstPause <= 0) {
      _lead.normalize();
      this.rack.fireGuns(dt, this, s.quaternion, ctx.projectiles, _lead);
      this.burst += dt;
      if (this.burst > 0.9) {
        this.burst = 0;
        this.burstPause = 0.8 + Math.random() * 0.8;
      }
    }
    // missiles: hold the player in the seeker cone, then launch
    this.missileTimer -= dt;
    if (this.rack.ammo.missiles > 0) {
      _tmp.subVectors(player.position, s.position);
      const inCone = dist < 1800 && dist > 250 && _fwd.angleTo(_tmp) < MISSILE.lockCone * 1.2;
      this.lock = inCone ? this.lock + dt : Math.max(0, this.lock - dt * 2);
      if (this.lock > 1.8 && this.missileTimer <= 0) {
        if (this.rack.fireSecondary(this, s.quaternion, ctx.projectiles, player, 'missiles')) {
          this.missileTimer = 10;
          this.lock = 0;
        }
      }
    }
  }

  private checkCrash(ctx: AIContext) {
    const p = this.aircraft.state.position;
    const ground = ctx.terrain.surfaceAt(p.x, p.z);
    if (p.y < ground + 2 || ctx.colliders.query(p, this.radius * 0.5)) {
      // a crash caused while the player was chasing it still counts as their kill
      const recent = performance.now() / 1000 - this.lastHitTime < 12;
      ctx.damage.apply(this, this.health + 1, recent ? this.lastAttacker : null, 'crash');
    }
  }

  private stepWreck(dt: number, ctx: AIContext) {
    const s = this.aircraft.state;
    s.prevPosition.copy(s.position);
    s.prevQuaternion.copy(s.quaternion);
    s.velocity.y -= 9.81 * dt;
    s.velocity.multiplyScalar(1 - 0.15 * dt);
    s.position.addScaledVector(s.velocity, dt);
    _spin.setFromAxisAngle(_tmp.set(0, 0, 1), this.spinRate * dt);
    s.quaternion.multiply(_spin);
    s.boosting = false;
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.04;
      const p = s.position;
      ctx.effects.smoke.spawn({ x: p.x, y: p.y, z: p.z, life: 3, size0: 5, size1: 16, color0: [0.18, 0.17, 0.17, 0.9], color1: [0.4, 0.4, 0.42, 0] });
      ctx.effects.fire.spawn({ x: p.x, y: p.y, z: p.z, life: 0.3, size0: 5, size1: 2, color0: [1, 0.7, 0.2, 1], color1: [1, 0.3, 0.05, 0] });
    }
    const ground = ctx.terrain.heightAt(s.position.x, s.position.z);
    if (s.position.y <= Math.max(ground, 0) + 1 || this.modeTime > 30) {
      const p = s.position;
      if (ground < 0) ctx.effects.splash(p.x, p.z, 1.1);
      ctx.effects.explosion(p.x, Math.max(p.y, 1), p.z, 1);
      this.aircraft.destroy();
      this.finished = true;
    }
    this.modeTime += dt;
  }

  /** Per-frame visuals: interpolation, damage smoke. */
  updateVisual(alpha: number, dt: number, time: number, cameraPos: Vector3, effects: Effects) {
    if (this.finished) return;
    this.aircraft.updateVisual(alpha, dt, time, cameraPos);
    if (this.mode === 'falling') return;
    const frac = this.health / this.maxHealth;
    if (frac < 0.5) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = frac < 0.25 ? 0.04 : 0.09;
        const p = this.aircraft.renderPosition;
        effects.smoke.spawn({ x: p.x, y: p.y, z: p.z, life: 1.8, size0: 2.5, size1: 9, color0: [0.25, 0.25, 0.26, 0.75], color1: [0.5, 0.5, 0.52, 0] });
        if (frac < 0.25) effects.fire.spawn({ x: p.x, y: p.y, z: p.z, life: 0.2, size0: 3, size1: 1, color0: [1, 0.6, 0.2, 1], color1: [1, 0.3, 0.05, 0] });
      }
    }
  }

  dispose() {
    this.aircraft.dispose();
  }
}
