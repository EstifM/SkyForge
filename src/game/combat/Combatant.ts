import type { Vector3 } from 'three';

export type Faction = 'player' | 'enemy';

/** Anything that can be shot: aircraft or ground emplacements. */
export interface Combatant {
  readonly id: number;
  readonly name: string;
  readonly faction: Faction;
  readonly kind: 'air' | 'ground';
  readonly position: Vector3;
  readonly velocity: Vector3;
  /** Hit sphere radius (m). */
  readonly radius: number;
  readonly maxHealth: number;
  health: number;
  alive: boolean;
  /** Called by the DamageSystem after health is reduced. */
  onDamaged(amount: number, source: Combatant | null): void;
  /** Called once when health reaches zero. */
  onKilled(source: Combatant | null): void;
}

let nextId = 1;
export function newCombatantId() {
  return nextId++;
}
