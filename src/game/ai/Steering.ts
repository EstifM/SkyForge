import { Quaternion, Vector3 } from 'three';
import type { FlightInput } from '../aircraft/FlightPhysics';
import { clamp } from '../core/math';

const _l = new Vector3();
const _inv = new Quaternion();
const _right = new Vector3();
const _up = new Vector3();

/**
 * "Roll then pull" pilot: converts a desired world direction into stick inputs
 * for the shared flight model, the way a human would fly it. Returns the angle
 * (radians) between the nose and the desired direction.
 */
export function steerToward(quat: Quaternion, dir: Vector3, input: FlightInput, gain = 1): number {
  _inv.copy(quat).invert();
  _l.copy(dir).normalize().applyQuaternion(_inv); // local: x right, y up, -z forward
  const off = Math.acos(clamp(-_l.z, -1, 1));
  // pitch toward the target in the aircraft's vertical plane
  input.pitch = clamp(Math.atan2(_l.y, -_l.z) * 2.6 * gain, -1, 1);
  if (off > 0.12) {
    // put the target "above" the canopy, then pull
    const rollErr = Math.atan2(_l.x, Math.max(_l.y, -1));
    input.roll = clamp(rollErr * 1.8 * gain, -1, 1);
    // pushing negative G is weak; prefer rolling over when the target is below
    if (_l.y < 0 && Math.abs(rollErr) > 1) input.pitch = Math.max(input.pitch, 0.1);
  } else {
    // nearly on target: level the wings and fine-track with yaw
    _right.set(1, 0, 0).applyQuaternion(quat);
    _up.set(0, 1, 0).applyQuaternion(quat);
    const bank = Math.atan2(-_right.y, _up.y);
    input.roll = clamp(-bank * 1.2 + _l.x * 4, -1, 1);
  }
  input.yaw = clamp(_l.x * 3, -1, 1);
  return off;
}
