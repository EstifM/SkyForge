import type { Scene, Vector3 } from 'three';
import type { Effects } from '../effects/Particles';
import { createBehavior } from './EnemyBehavior';
import { EnemyController, type AIContext } from './EnemyController';
import { ENEMIES, type Difficulty, type EnemyKind } from './EnemyTypes';

export interface SpawnOptions {
  alerted?: boolean;
  patrolRadius?: number;
  speed?: number;
}

/** Owns every enemy aircraft: spawning, stepping, visuals and cleanup of wrecks. */
export class AIManager {
  readonly enemies: EnemyController[] = [];
  difficulty: Difficulty = 'normal';
  private scene: Scene;
  /** Reused context for enemies hunting something other than the player. */
  private preyCtx: AIContext | null = null;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  spawn(kind: EnemyKind, x: number, y: number, z: number, heading: number, opts: SpawnOptions = {}) {
    const def = ENEMIES[kind];
    const e = new EnemyController(this.scene, def, createBehavior(def.profile.behavior), this.difficulty);
    e.spawn(x, y, z, heading, opts.speed ?? def.stats.maxSpeed * 0.8);
    e.alerted = !!opts.alerted;
    if (e.alerted) e.setMode('pursue');
    e.patrolRadius = opts.patrolRadius ?? 500;
    e.patrolDir = Math.random() < 0.5 ? -1 : 1;
    this.enemies.push(e);
    return e;
  }

  /** Enemies still flying (not shot down). */
  get active() {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  step(dt: number, ctx: AIContext) {
    for (const e of this.enemies) {
      if (e.prey && !e.prey.alive) e.prey = null;
      if (!e.prey) {
        e.step(dt, ctx);
        continue;
      }
      const pc = (this.preyCtx ??= { ...ctx });
      Object.assign(pc, ctx);
      pc.player = e.prey;
      pc.playerQuat = e.prey.quaternion;
      pc.playerGrounded = false;
      e.step(dt, pc);
    }
    // remove wrecks that have hit the surface
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].finished) {
        this.enemies[i].dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  updateVisuals(alpha: number, dt: number, time: number, cameraPos: Vector3, effects: Effects) {
    for (const e of this.enemies) e.updateVisual(alpha, dt, time, cameraPos, effects);
  }

  clear() {
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
  }
}
