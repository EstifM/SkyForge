import { Euler, Quaternion, Vector3 } from 'three';
import { WORLD } from '../core/GameConfig';
import { clamp, lerp } from '../core/math';
import type { AircraftStats } from './AircraftStats';

/** Normalised pilot intent for one simulation step. */
export interface FlightInput {
  pitch: number; // +1 nose up
  roll: number; // +1 roll right
  yaw: number; // +1 nose right
  throttleAxis: number; // rate of throttle change, -1..1
  throttleSet: number; // absolute throttle target 0..1, or -1 when unused
  boost: boolean;
  barrelRoll: number; // -1 left, +1 right, 0 none (edge-triggered)
}

export interface FlightAssist {
  autoLevel: boolean;
  sensitivity: number;
}

export interface FlightState {
  position: Vector3;
  prevPosition: Vector3;
  quaternion: Quaternion;
  prevQuaternion: Quaternion;
  velocity: Vector3;
  /** Local angular rates: x pitch, y yaw, z roll (rad/s). */
  angVel: Vector3;
  speed: number;
  throttle: number;
  boost: number;
  boosting: boolean;
  gLoad: number;
  stalled: boolean;
  grounded: boolean;
  maneuver: { active: boolean; dir: number; t: number; cooldown: number };
  boundary: number;
  ceiling: boolean;
  /** Smoothed control deflections for animating surfaces. */
  surfaces: { pitch: number; roll: number; yaw: number };
}

export const BARREL_ROLL_TIME = 0.75;

export function createFlightInput(): FlightInput {
  return { pitch: 0, roll: 0, yaw: 0, throttleAxis: 0, throttleSet: -1, boost: false, barrelRoll: 0 };
}

export function createFlightState(stats: AircraftStats): FlightState {
  return {
    position: new Vector3(),
    prevPosition: new Vector3(),
    quaternion: new Quaternion(),
    prevQuaternion: new Quaternion(),
    velocity: new Vector3(),
    angVel: new Vector3(),
    speed: 0,
    throttle: 0.5,
    boost: stats.boostCapacity,
    boosting: false,
    gLoad: 1,
    stalled: false,
    grounded: false,
    maneuver: { active: false, dir: 0, t: 0, cooldown: 0 },
    boundary: 0,
    ceiling: false,
    surfaces: { pitch: 0, roll: 0, yaw: 0 },
  };
}

const UP = new Vector3(0, 1, 0);
const _fwd = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _rightFlat = new Vector3();
const _tmp = new Vector3();
const _q = new Quaternion();
const _e = new Euler();

/** Turn authority: weak when slow, best at corner speed, tapering when very fast. */
export function speedAuthority(speed: number, s: AircraftStats): number {
  if (speed < s.cornerSpeed) return clamp(0.25 + 0.75 * (speed / s.cornerSpeed), 0.25, 1);
  const over = (speed - s.cornerSpeed) / (s.boostSpeed - s.cornerSpeed);
  return lerp(1, 0.62, clamp(over, 0, 1));
}

/**
 * Advances the arcade flight model by one fixed step. Pure with respect to the
 * scene: collision and ground contact are resolved by the caller.
 */
export function stepFlight(s: FlightState, input: FlightInput, st: AircraftStats, assist: FlightAssist, dt: number) {
  s.prevPosition.copy(s.position);
  s.prevQuaternion.copy(s.quaternion);

  _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
  _right.set(1, 0, 0).applyQuaternion(s.quaternion);
  _up.set(0, 1, 0).applyQuaternion(s.quaternion);
  _rightFlat.crossVectors(_fwd, UP); // length = cos(pitch)

  // --- throttle & boost -------------------------------------------------
  if (input.throttleSet >= 0) s.throttle = lerp(s.throttle, input.throttleSet, 1 - Math.exp(-8 * dt));
  else s.throttle = clamp(s.throttle + input.throttleAxis * 0.65 * dt, 0, 1);

  const canStart = s.boosting ? s.boost > 0 : s.boost > 12;
  s.boosting = input.boost && canStart;
  if (s.boosting) s.boost = Math.max(0, s.boost - st.boostDrain * dt);
  else s.boost = Math.min(st.boostCapacity, s.boost + st.boostRegen * dt);

  // --- speed ------------------------------------------------------------
  let target = s.grounded ? st.maxSpeed * s.throttle : lerp(st.minSpeed, st.maxSpeed, s.throttle);
  if (s.boosting) target = st.boostSpeed;
  if (s.ceiling) target *= 0.75;
  const diff = target - s.speed;
  if (diff > 0) {
    // thrust tapers as speed approaches the target, so gravity wins on steep climbs
    const thrust = st.acceleration * (s.boosting ? 1.8 : 1) * clamp(0.3 + diff / 45, 0.3, 1.5);
    s.speed += Math.min(diff, thrust * dt);
  } else {
    // drag grows with overspeed, so dives still build energy
    s.speed += Math.max(diff, -Math.min(st.deceleration, 2 + -diff * 0.5) * dt);
  }
  if (!s.grounded) {
    s.speed -= _fwd.y * 9.81 * dt; // climbing bleeds energy, diving gains it
    s.speed -= Math.abs(s.angVel.x) * s.speed * 0.045 * dt; // turn bleed
  } else {
    s.speed -= (s.throttle < 0.05 ? 14 : 2.5) * dt; // brakes / rolling friction
  }
  s.speed = clamp(s.speed, 0, st.boostSpeed * 1.3);

  // --- angular targets ----------------------------------------------------
  const auth = speedAuthority(s.speed, st) * assist.sensitivity;
  let tPitch = input.pitch * st.pitchRate * auth;
  let tRoll = -input.roll * st.rollRate * (0.55 + 0.45 * auth);
  const tYaw = -input.yaw * st.yawRate * auth;

  if (assist.autoLevel && Math.abs(input.roll) < 0.05 && !s.maneuver.active && _up.y > 0.2) {
    tRoll += -_right.y * 2.4; // ease wings back to level
  }

  // soft ceiling: push the nose down
  const excess = s.position.y - WORLD.ceiling;
  s.ceiling = excess > 0;
  if (s.ceiling && _fwd.y > -0.2) tPitch -= clamp(excess / 150, 0, 1) * 1.2;

  // --- barrel roll maneuver ---------------------------------------------
  const m = s.maneuver;
  if (m.cooldown > 0) m.cooldown -= dt;
  if (input.barrelRoll !== 0 && !m.active && m.cooldown <= 0 && !s.grounded && s.speed > st.stallSpeed) {
    m.active = true;
    m.dir = Math.sign(input.barrelRoll);
    m.t = 0;
  }

  const k = 1 - Math.exp(-st.responsiveness * dt);
  s.angVel.x += (tPitch - s.angVel.x) * k;
  s.angVel.y += (tYaw - s.angVel.y) * k;
  if (m.active) {
    m.t += dt;
    const ph = Math.min(m.t / BARREL_ROLL_TIME, 1);
    // rate profile integrates to exactly 2π over the maneuver
    s.angVel.z = -m.dir * ((Math.PI * Math.PI) / BARREL_ROLL_TIME) * Math.sin(Math.PI * ph);
    _tmp.copy(_rightFlat).normalize();
    s.velocity.addScaledVector(_tmp, m.dir * 165 * Math.sin(Math.PI * ph) * dt);
    if (m.t >= BARREL_ROLL_TIME) {
      m.active = false;
      m.cooldown = 0.5;
    }
  } else {
    s.angVel.z += (tRoll - s.angVel.z) * Math.min(k * 1.4, 1);
  }

  if (s.grounded) {
    s.angVel.z = 0;
    if (s.speed < st.stallSpeed * 1.05) s.angVel.x = Math.min(s.angVel.x, 0); // cannot rotate yet
  }

  // --- integrate orientation --------------------------------------------
  _q.setFromEuler(_e.set(s.angVel.x * dt, s.angVel.y * dt, s.angVel.z * dt, 'XYZ'));
  s.quaternion.multiply(_q);

  if (!s.grounded) {
    // banking turns the aircraft: horizontal lift follows the tilted up vector
    const lateral = _up.dot(_rightFlat);
    const yawRate = -lateral * st.bankTurn * speedAuthority(s.speed, st) * (s.maneuver.active ? 0 : 1);
    _q.setFromAxisAngle(UP, yawRate * dt);
    s.quaternion.premultiply(_q);

    // boundary: gently steer back toward the archipelago
    const dist = Math.hypot(s.position.x, s.position.z);
    s.boundary = clamp((dist - WORLD.boundaryRadius) / (WORLD.hardRadius - WORLD.boundaryRadius), 0, 1);
    if (s.boundary > 0) {
      const toCenter = Math.atan2(-s.position.x, -s.position.z);
      const heading = Math.atan2(_fwd.x, _fwd.z);
      let dh = toCenter - heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      _q.setFromAxisAngle(UP, clamp(dh, -1, 1) * s.boundary * 1.1 * dt);
      s.quaternion.premultiply(_q);
    }
  } else {
    s.boundary = 0;
  }

  // stall: nose drops toward the ground until airspeed recovers
  const stallAmt = clamp((st.stallSpeed - s.speed) / (st.stallSpeed * 0.4), 0, 1);
  s.stalled = stallAmt > 0 && !s.grounded;
  if (s.stalled && _fwd.y > -0.85) {
    _tmp.copy(_rightFlat).normalize();
    _q.setFromAxisAngle(_tmp, -1.5 * stallAmt * dt);
    s.quaternion.premultiply(_q);
  }
  s.quaternion.normalize();

  // --- velocity with inertia --------------------------------------------
  _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
  _tmp.copy(_fwd).multiplyScalar(s.speed);
  s.velocity.lerp(_tmp, 1 - Math.exp(-st.grip * dt));
  if (s.stalled) s.velocity.y -= 9.81 * stallAmt * dt * 2.5;
  if (s.grounded) s.velocity.y = Math.max(s.velocity.y, 0);
  s.position.addScaledVector(s.velocity, dt);

  // --- derived values -----------------------------------------------------
  const g = 1 + (s.angVel.x * s.speed) / 9.81;
  s.gLoad = lerp(s.gLoad, g, 1 - Math.exp(-6 * dt));
  const sk = 1 - Math.exp(-10 * dt);
  s.surfaces.pitch += (input.pitch - s.surfaces.pitch) * sk;
  s.surfaces.roll += (input.roll - s.surfaces.roll) * sk;
  s.surfaces.yaw += (input.yaw - s.surfaces.yaw) * sk;
}

/** Removes roll and clamps pitch while rolling on the ground. */
export function settleOnGround(s: FlightState) {
  _e.setFromQuaternion(s.quaternion, 'YXZ');
  _e.z = 0;
  _e.x = clamp(_e.x, 0, 0.22);
  s.quaternion.setFromEuler(_e);
}
