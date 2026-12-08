import { Vector3, type Quaternion } from 'three';
import type { Combatant } from './Combatant';
import { GUNS, MISSILE } from './WeaponDefs';

const _fwd = new Vector3();
const _to = new Vector3();

/**
 * Player target selection, missile lock and gun lead. Prefers the enemy
 * closest to the nose; `cycle` steps through candidates by angle.
 */
export class TargetingSystem {
  target: Combatant | null = null;
  /** Seconds the target has been inside the seeker cone. */
  lockTime = 0;
  locked = false;
  readonly lead = new Vector3();
  leadValid = false;
  private manualUntil = 0;

  private score(origin: Vector3, quat: Quaternion, c: Combatant) {
    _fwd.set(0, 0, -1).applyQuaternion(quat);
    _to.subVectors(c.position, origin);
    const d = _to.length();
    const ang = _fwd.angleTo(_to);
    return ang + d / 6000;
  }

  private candidates(origin: Vector3, enemies: readonly Combatant[]) {
    return enemies.filter((e) => e.alive && e.position.distanceTo(origin) < 4000);
  }

  cycle(origin: Vector3, quat: Quaternion, enemies: readonly Combatant[], time: number) {
    const list = this.candidates(origin, enemies).sort((a, b) => this.score(origin, quat, a) - this.score(origin, quat, b));
    if (!list.length) {
      this.target = null;
      return;
    }
    const i = this.target ? list.indexOf(this.target) : -1;
    this.setTarget(list[(i + 1) % list.length]);
    this.manualUntil = time + 6;
  }

  private setTarget(t: Combatant | null) {
    if (t !== this.target) {
      this.target = t;
      this.lockTime = 0;
      this.locked = false;
    }
  }

  update(dt: number, origin: Vector3, quat: Quaternion, speed: number, enemies: readonly Combatant[], missilesSelected: boolean, time: number) {
    // automatic selection unless the player picked one recently
    if (!this.target || !this.target.alive || this.target.position.distanceTo(origin) > 4500 || (time > this.manualUntil && dt > 0)) {
      let best: Combatant | null = null;
      let bestScore = Infinity;
      for (const c of this.candidates(origin, enemies)) {
        const s = this.score(origin, quat, c);
        if (s < bestScore) {
          bestScore = s;
          best = c;
        }
      }
      // keep the current one unless another is clearly better (avoids flicker)
      if (best && this.target && this.target.alive && best !== this.target && bestScore > this.score(origin, quat, this.target) - 0.15) best = this.target;
      this.setTarget(best);
    }
    const t = this.target;
    this.leadValid = false;
    if (!t) {
      this.lockTime = 0;
      this.locked = false;
      return;
    }
    _fwd.set(0, 0, -1).applyQuaternion(quat);
    _to.subVectors(t.position, origin);
    const dist = _to.length();
    const inSeeker = missilesSelected && dist < MISSILE.lockRange && _fwd.angleTo(_to) < MISSILE.lockCone;
    if (inSeeker) this.lockTime = Math.min(MISSILE.lockTime, this.lockTime + dt);
    else this.lockTime = Math.max(0, this.lockTime - dt * 3);
    this.locked = this.lockTime >= MISSILE.lockTime;

    // gun lead: where to put the nose so rounds meet the target (two iterations)
    if (dist < GUNS.range * 1.3) {
      let tof = dist / (GUNS.speed + speed);
      for (let i = 0; i < 2; i++) {
        this.lead.copy(t.velocity).multiplyScalar(tof).add(t.position);
        tof = this.lead.distanceTo(origin) / (GUNS.speed + speed);
      }
      this.leadValid = true;
    }
  }

  get lockProgress() {
    return this.lockTime / MISSILE.lockTime;
  }

  reset() {
    this.target = null;
    this.lockTime = 0;
    this.locked = false;
  }
}
