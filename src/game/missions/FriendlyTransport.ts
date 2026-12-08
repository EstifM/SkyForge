import { Vector3, type Scene } from 'three';
import { Aircraft } from '../aircraft/Aircraft';
import type { AirframeShape } from '../aircraft/AircraftModel';
import { KESTREL, type AircraftStats } from '../aircraft/AircraftStats';
import { createFlightInput } from '../aircraft/FlightPhysics';
import { steerToward } from '../ai/Steering';
import { newCombatantId, type Combatant } from '../combat/Combatant';
import type { Effects } from '../effects/Particles';

const TRANSPORT_STATS: AircraftStats = {
  ...KESTREL,
  id: 'albatross',
  name: 'Albatross',
  role: 'Cargo transport',
  minSpeed: 62,
  stallSpeed: 40,
  maxSpeed: 82,
  boostSpeed: 90,
  pitchRate: 0.55,
  rollRate: 1.1,
  bankTurn: 0.32,
  maxHealth: 260,
  livery: { primary: '#f1efe6', secondary: '#2a5d8f', accent: '#4fe3ff', belly: '#c5ccd3', canopy: '#16334d' },
};

const TRANSPORT_SHAPE: AirframeShape = {
  name: 'albatross',
  scale: 1.7,
  length: 1.25,
  width: 1.5,
  // long straight high-aspect wing
  wing: [
    [0.8, 0.4],
    [8.4, -0.4],
    [8.4, -1.7],
    [0.8, -2.6],
  ],
  fin: [
    [-3.0, 0],
    [-5.6, 3.1],
    [-6.9, 3.1],
    [-7.2, 0],
  ],
  fins: 1,
  finCant: 0,
  stab: [
    [0.6, -5.6],
    [3.4, -6.4],
    [3.4, -7.2],
    [0.6, -7.3],
  ],
  canards: false,
  intakes: false,
  engines: 2,
};

const _dir = new Vector3();

/**
 * Friendly cargo aircraft for escort missions: flies a fixed route on autopilot.
 * It is on the player's side, so player rounds pass through it and enemies can be told to hunt it.
 */
export class FriendlyTransport implements Combatant {
  readonly id = newCombatantId();
  readonly name = 'Albatross';
  readonly faction = 'player' as const;
  readonly kind = 'air' as const;
  readonly radius = 13;
  readonly maxHealth = TRANSPORT_STATS.maxHealth;
  readonly aircraft: Aircraft;
  alive = true;
  /** Index of the next waypoint; equals route.length once it has arrived. */
  next = 1;
  private input = createFlightInput();
  private route: Vector3[];
  private effects: Effects;
  private smoke = 0;
  onHurt?: (amount: number) => void;

  constructor(scene: Scene, route: Vector3[], effects: Effects) {
    this.route = route;
    this.effects = effects;
    this.aircraft = new Aircraft(scene, TRANSPORT_STATS, TRANSPORT_SHAPE);
    const a = route[0];
    const b = route[1];
    this.aircraft.reset(a.x, a.y, a.z, Math.atan2(b.x - a.x, -(b.z - a.z)), 72);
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
  get arrived() {
    return this.next >= this.route.length;
  }
  /** Next point on the route (the last one once arrived). */
  get target() {
    return this.route[Math.min(this.next, this.route.length - 1)];
  }

  onDamaged(amount: number) {
    this.onHurt?.(amount);
  }

  onKilled() {
    const p = this.position;
    this.effects.explosion(p.x, p.y, p.z, 2);
    this.aircraft.destroy();
  }

  step(dt: number) {
    if (!this.alive) return;
    const s = this.aircraft.state;
    if (!this.arrived && s.position.distanceTo(this.route[this.next]) < 180) this.next++;
    _dir.subVectors(this.target, s.position);
    _dir.y *= 0.5;
    steerToward(s.quaternion, _dir, this.input, 0.8);
    this.input.throttleSet = 0.7;
    this.input.throttleAxis = 0;
    this.aircraft.step(this.input, { autoLevel: false, sensitivity: 1 }, dt);
  }

  updateVisual(alpha: number, dt: number, time: number, cameraPos: Vector3) {
    if (!this.alive) return;
    this.aircraft.updateVisual(alpha, dt, time, cameraPos);
    const frac = this.health / this.maxHealth;
    if (frac < 0.6) {
      this.smoke -= dt;
      if (this.smoke <= 0) {
        this.smoke = frac < 0.3 ? 0.04 : 0.1;
        const p = this.aircraft.renderPosition;
        this.effects.smoke.spawn({ x: p.x, y: p.y, z: p.z, life: 2, size0: 3, size1: 11, color0: [0.24, 0.24, 0.25, 0.75], color1: [0.5, 0.5, 0.52, 0] });
      }
    }
  }

  dispose() {
    this.aircraft.dispose();
  }
}
