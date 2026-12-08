import { Vector3 } from 'three';
import type { AIContext, EnemyController } from './EnemyController';
import type { BehaviorKind } from './EnemyTypes';

const _toPlayer = new Vector3();
const _fwd = new Vector3();
const _pfwd = new Vector3();

/**
 * Tactical brain for an enemy. `think` runs every reaction interval and picks a
 * mode; `act` runs every step for continuous work such as fire control.
 * New enemy types plug in by subclassing and overriding the hooks.
 */
export abstract class EnemyBehavior {
  abstract readonly kind: BehaviorKind;

  think(e: EnemyController, ctx: AIContext) {
    const p = e.position;
    const player = ctx.player;
    const dist = p.distanceTo(player.position);
    if (e.mode === 'falling') return;

    if (!player.alive) {
      if (e.mode !== 'patrol') e.setMode('patrol');
      e.alerted = false;
      return;
    }
    if (!e.alerted && this.detects(e, ctx, dist)) e.alerted = true;
    if (!e.alerted) {
      e.setMode('patrol');
      return;
    }

    // badly damaged: disengage for a while
    if (e.health / e.maxHealth < e.profile.breakaway && e.mode !== 'breakaway' && e.modeTime > 1) {
      e.setMode('breakaway');
      return;
    }
    if (e.mode === 'breakaway') {
      if (e.modeTime > (e.prey ? Math.min(2.5, this.breakawayTime(e)) : this.breakawayTime(e))) e.setMode('pursue');
      return;
    }
    if (e.mode === 'evade') {
      if (e.modeTime > 2.5) e.setMode('pursue');
      return;
    }

    // threats: player on our tail or a missile inbound
    if (this.threatened(e, ctx, dist) && Math.random() < e.dodgeChance) {
      e.evadeSign = Math.random() < 0.5 ? -1 : 1;
      if (Math.random() < 0.5) e.input.barrelRoll = e.evadeSign;
      e.setMode('evade');
      return;
    }

    // overshoot: too close and closing, extend and come back around
    if (dist < (e.prey ? 60 : 140) && e.mode === 'attack' && e.modeTime > 2) {
      e.setMode('breakaway');
      return;
    }

    if (this.giveUp(e, dist)) {
      e.alerted = false;
      e.setMode('patrol');
      return;
    }
    e.setMode(dist < e.profile.gunRange * 1.6 ? 'attack' : 'pursue');
  }

  act(e: EnemyController, ctx: AIContext, dt: number) {
    if (e.mode === 'attack' || e.mode === 'pursue') e.fireControl(dt, ctx);
    else e.lock = 0;
  }

  onDamaged(e: EnemyController) {
    e.alerted = true;
    // getting hit is the strongest dodge cue
    if (e.mode === 'attack' || e.mode === 'pursue') {
      if (Math.random() < e.dodgeChance * 0.6) {
        e.evadeSign = Math.random() < 0.5 ? -1 : 1;
        e.setMode('evade');
      }
    }
  }

  protected detects(e: EnemyController, ctx: AIContext, dist: number) {
    if (dist > e.profile.detectRange || ctx.playerGrounded) return false;
    _toPlayer.subVectors(ctx.player.position, e.position).normalize();
    _fwd.set(0, 0, -1).applyQuaternion(e.quaternion);
    return _fwd.angleTo(_toPlayer) < e.profile.detectCone;
  }

  /** Player behind us, close, and pointing at us — or a missile is tracking us. */
  protected threatened(e: EnemyController, ctx: AIContext, dist: number) {
    if (ctx.projectiles.incomingTo(e).count > 0) return true;
    if (dist > 700) return false;
    _toPlayer.subVectors(ctx.player.position, e.position).normalize();
    _fwd.set(0, 0, -1).applyQuaternion(e.quaternion);
    const behind = _fwd.dot(_toPlayer) < -0.3;
    _pfwd.set(0, 0, -1).applyQuaternion(ctx.playerQuat);
    const aimedAtUs = _pfwd.dot(_toPlayer) < -0.95;
    return behind && aimedAtUs;
  }

  protected breakawayTime(_e: EnemyController) {
    return 6;
  }

  protected giveUp(e: EnemyController, dist: number) {
    return dist > e.profile.detectRange * 2;
  }
}

/** Gnat: orbits its post, engages only when the player comes close in front or attacks it, and gives up easily. */
export class PatrolBehavior extends EnemyBehavior {
  readonly kind = 'patrol' as const;
  protected giveUp(e: EnemyController, dist: number) {
    return dist > e.profile.detectRange * 1.6 && e.modeTime > 6;
  }
  protected breakawayTime() {
    return 9;
  }
}

/** Hound: hunts the player relentlessly across the map. */
export class PursuitBehavior extends EnemyBehavior {
  readonly kind = 'pursuit' as const;
  protected giveUp() {
    return false;
  }
  protected breakawayTime() {
    return 4;
  }
}

/** Talon: hunts, boosts, launches missiles and dodges hard. Only briefly disengages. */
export class AggressiveBehavior extends EnemyBehavior {
  readonly kind = 'aggressive' as const;
  protected giveUp() {
    return false;
  }
  protected breakawayTime() {
    return 3;
  }
  protected threatened(e: EnemyController, ctx: AIContext, dist: number) {
    // also reacts to the player merely pointing at it from mid range
    if (super.threatened(e, ctx, dist)) return true;
    if (dist > 900) return false;
    _toPlayer.subVectors(e.position, ctx.player.position).normalize();
    _pfwd.set(0, 0, -1).applyQuaternion(ctx.playerQuat);
    return _pfwd.dot(_toPlayer) > 0.985 && Math.random() < 0.3;
  }
}

export function createBehavior(kind: BehaviorKind): EnemyBehavior {
  switch (kind) {
    case 'patrol':
      return new PatrolBehavior();
    case 'pursuit':
      return new PursuitBehavior();
    case 'aggressive':
      return new AggressiveBehavior();
  }
}
