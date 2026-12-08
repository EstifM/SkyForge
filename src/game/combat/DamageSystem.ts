import { Emitter } from '../core/Emitter';
import type { Combatant } from './Combatant';

export interface DamageEvents {
  hit: { target: Combatant; source: Combatant | null; amount: number; weapon: string };
  kill: { target: Combatant; source: Combatant | null; weapon: string };
}

/** Single place where health changes, so scoring and feedback see every hit. */
export class DamageSystem {
  readonly events = new Emitter<DamageEvents>();
  /** Multiplier applied to damage dealt to the player (difficulty). */
  playerDamageScale = 1;

  apply(target: Combatant, amount: number, source: Combatant | null, weapon: string) {
    if (!target.alive || amount <= 0) return;
    const dmg = target.faction === 'player' ? amount * this.playerDamageScale : amount;
    target.health = Math.max(0, target.health - dmg);
    target.onDamaged(dmg, source);
    this.events.emit('hit', { target, source, amount: dmg, weapon });
    if (target.health <= 0 && target.alive) {
      target.alive = false;
      target.onKilled(source);
      this.events.emit('kill', { target, source, weapon });
    }
  }

  /** Area damage with linear falloff; the direct-hit target is excluded. */
  splash(x: number, y: number, z: number, radius: number, damage: number, targets: readonly Combatant[], source: Combatant | null, weapon: string, exclude?: Combatant) {
    for (const t of targets) {
      if (!t.alive || t === exclude) continue;
      const d = Math.hypot(t.position.x - x, t.position.y - y, t.position.z - z) - t.radius;
      if (d < radius) this.apply(t, damage * (1 - Math.max(0, d) / radius), source, weapon);
    }
  }
}
