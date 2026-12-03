import { Quaternion, type Scene, Vector3 } from 'three';
import { clamp } from '../core/math';
import { Trail } from '../effects/Trail';
import { buildKestrel, disposeParts, type AircraftParts } from './AircraftModel';
import type { AircraftStats } from './AircraftStats';
import { createFlightState, stepFlight, type FlightAssist, type FlightInput, type FlightState } from './FlightPhysics';

const _tip = new Vector3();

/** One aircraft: simulation state + visual model + effects, with render interpolation. */
export class Aircraft {
  readonly stats: AircraftStats;
  readonly state: FlightState;
  readonly parts: AircraftParts;
  /** Interpolated pose for rendering/camera. */
  readonly renderPosition = new Vector3();
  readonly renderQuaternion = new Quaternion();
  health: number;
  alive = true;
  private trails: Trail[];
  private trailIntensity = 0;
  private scene: Scene;

  constructor(scene: Scene, stats: AircraftStats) {
    this.scene = scene;
    this.stats = stats;
    this.state = createFlightState(stats);
    this.health = stats.maxHealth;
    this.parts = buildKestrel(stats.livery);
    this.trails = [new Trail(), new Trail()];
    scene.add(this.parts.root);
    for (const t of this.trails) scene.add(t.mesh);
  }

  /** Places the aircraft in level flight at a position/heading. */
  reset(x: number, y: number, z: number, heading: number, speed: number) {
    const s = this.state;
    s.position.set(x, y, z);
    s.prevPosition.copy(s.position);
    s.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), -heading);
    s.prevQuaternion.copy(s.quaternion);
    s.speed = speed;
    s.velocity.set(0, 0, -1).applyQuaternion(s.quaternion).multiplyScalar(speed);
    s.angVel.set(0, 0, 0);
    s.throttle = 0.55;
    s.boost = this.stats.boostCapacity;
    s.boosting = false;
    s.grounded = false;
    s.stalled = false;
    s.maneuver.active = false;
    s.maneuver.cooldown = 0;
    this.health = this.stats.maxHealth;
    this.alive = true;
    this.parts.root.visible = true;
    for (const t of this.trails) t.reset();
    this.renderPosition.copy(s.position);
    this.renderQuaternion.copy(s.quaternion);
  }

  step(input: FlightInput, assist: FlightAssist, dt: number) {
    if (!this.alive) return;
    stepFlight(this.state, input, this.stats, assist, dt);
  }

  destroy() {
    this.alive = false;
    this.parts.root.visible = false;
    this.state.boosting = false;
  }

  setCockpitView(cockpit: boolean) {
    this.parts.canopy.visible = !cockpit;
    this.parts.outline.visible = !cockpit;
  }

  updateVisual(alpha: number, dt: number, time: number, cameraPos: Vector3) {
    const s = this.state;
    this.renderPosition.lerpVectors(s.prevPosition, s.position, alpha);
    this.renderQuaternion.slerpQuaternions(s.prevQuaternion, s.quaternion, alpha);
    const root = this.parts.root;
    root.position.copy(this.renderPosition);
    root.quaternion.copy(this.renderQuaternion);

    // control surfaces
    const p = s.surfaces;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.parts.stabs[i].rotation.x = -p.pitch * 0.32 + side * p.roll * 0.18;
      this.parts.canards[i].rotation.x = p.pitch * 0.25;
      this.parts.flaperons[i].rotation.x = side * p.roll * 0.4 - p.pitch * 0.12;
    }

    // engine / afterburner
    const heat = s.boosting ? 1 : 0;
    const mat = this.parts.afterburnerMat;
    mat.uniforms.uTime.value = time;
    mat.uniforms.uHeat.value += (heat - mat.uniforms.uHeat.value) * Math.min(dt * 8, 1);
    const len = s.boosting ? 6 + Math.sin(time * 40) * 0.6 : 0.8 + s.throttle * 1.8;
    const ab = this.parts.afterburner;
    ab.scale.z += (len - ab.scale.z) * Math.min(dt * 10, 1);
    const w = s.boosting ? 1.25 : 0.85 + s.throttle * 0.2;
    ab.scale.x = ab.scale.y = w;
    ab.visible = this.alive;
    this.parts.strobe.visible = Math.sin(time * 7) > 0.85;

    // wingtip trails at high G, high speed or while boosting
    const want = clamp(Math.max((Math.abs(s.gLoad) - 2.2) / 2, (s.speed - this.stats.maxSpeed * 0.95) / 40, s.boosting ? 0.7 : 0), 0, 1);
    this.trailIntensity += (want * (this.alive ? 1 : 0) - this.trailIntensity) * Math.min(dt * 4, 1);
    const tips = [this.parts.wingtipLeft, this.parts.wingtipRight];
    for (let i = 0; i < 2; i++) {
      _tip.copy(tips[i]).applyQuaternion(this.renderQuaternion).add(this.renderPosition);
      this.trails[i].update(dt, _tip, this.trailIntensity, cameraPos);
    }
  }

  dispose() {
    this.scene.remove(this.parts.root);
    for (const t of this.trails) {
      this.scene.remove(t.mesh);
      t.dispose();
    }
    disposeParts(this.parts);
  }
}

export type { FlightInput, FlightAssist };
