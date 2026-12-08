import { Vector3, type Object3D } from 'three';
import type { Effects } from '../effects/Particles';
import { newCombatantId, type Combatant } from './Combatant';
import type { ProjectileSystem } from './ProjectileSystem';

const _aim = new Vector3();
const _vel = new Vector3();
const _rand = new Vector3();
const ZERO = new Vector3();

const RANGE = 1400;
const BULLET_SPEED = 700;

/**
 * Ironreef anti-aircraft emplacement: turns its head toward the player, leads
 * the shot, and fires short bursts while in range. Destroyable.
 */
export class AASite implements Combatant {
  readonly id = newCombatantId();
  readonly name = 'AA gun';
  readonly faction = 'enemy' as const;
  readonly kind = 'ground' as const;
  readonly position = new Vector3();
  readonly velocity = ZERO;
  readonly radius = 7;
  readonly maxHealth = 120;
  health = 120;
  alive = true;
  spread = 0.035;
  damage = 3;
  private head: Object3D;
  private root: Object3D;
  private burst = 0;
  private pause = 1 + Math.random() * 2;
  private cooldown = 0;
  private smokeTimer = 0;
  private deadTime = 0;

  constructor(root: Object3D) {
    this.root = root;
    this.head = root.children[2];
    root.updateWorldMatrix(true, false);
    root.getWorldPosition(this.position);
    this.position.y += 4;
  }

  onDamaged() {}

  onKilled() {
    this.head.visible = false;
    this.deadTime = 0;
  }

  revive() {
    this.alive = true;
    this.health = this.maxHealth;
    this.head.visible = true;
  }

  step(dt: number, target: Combatant, targetGrounded: boolean, proj: ProjectileSystem, effects: Effects) {
    if (!this.alive) {
      // burning wreck for a while
      this.deadTime += dt;
      this.smokeTimer -= dt;
      if (this.deadTime < 40 && this.smokeTimer <= 0) {
        this.smokeTimer = 0.15;
        effects.smoke.spawn({ x: this.position.x, y: this.position.y, z: this.position.z, vy: 8, life: 5, size0: 6, size1: 24, color0: [0.15, 0.14, 0.14, 0.85], color1: [0.45, 0.45, 0.46, 0] });
      }
      return;
    }
    const dist = this.position.distanceTo(target.position);
    if (!target.alive || targetGrounded || dist > RANGE) {
      this.burst = 0;
      return;
    }
    // lead the target
    const tof = dist / BULLET_SPEED;
    _aim.copy(target.velocity).multiplyScalar(tof).add(target.position).sub(this.position);
    // head yaw is in the parent (outpost) frame
    const parentYaw = this.root.parent ? this.root.parent.rotation.y : 0;
    this.head.rotation.y = Math.atan2(-_aim.x, -_aim.z) - parentYaw;

    this.cooldown -= dt;
    if (this.burst > 0) {
      this.burst -= dt;
      while (this.cooldown <= 0) {
        this.cooldown += 0.12;
        _aim.normalize();
        _rand.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.spread * 2);
        _vel.copy(_aim).add(_rand).normalize().multiplyScalar(BULLET_SPEED);
        proj.fireBullet(this.position, _vel, RANGE / BULLET_SPEED + 0.3, this.damage, 'enemy', this);
      }
      if (this.burst <= 0) this.pause = 1.5 + Math.random() * 1.5;
    } else {
      this.cooldown = Math.max(this.cooldown, 0);
      this.pause -= dt;
      if (this.pause <= 0) this.burst = 1.2 + Math.random() * 0.6;
    }
  }
}
