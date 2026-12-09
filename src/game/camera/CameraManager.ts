import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { CameraMode } from '../core/Telemetry';
import { clamp, damp, lerp, smoothstep } from '../core/math';

export interface CameraTarget {
  position: Vector3;
  quaternion: Quaternion;
  velocity: Vector3;
  speed: number;
  boosting: boolean;
  superBoost?: boolean;
  maxSpeed: number;
  alive: boolean;
}

const UP = new Vector3(0, 1, 0);
const MODES: CameraMode[] = ['chase', 'cockpit', 'overhead', 'cinematic'];

const _fwd = new Vector3();
const _up = new Vector3();
const _camUp = new Vector3();
const _eye = new Vector3();
const _look = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _flat = new Vector3();

/**
 * Owns the render camera. Each mode computes a desired pose; switching modes
 * blends from the previous pose over a short eased transition.
 */
export class CameraManager {
  readonly camera: PerspectiveCamera;
  mode: CameraMode = 'chase';
  shakeEnabled = true;
  private lagQuat = new Quaternion();
  private desiredPos = new Vector3();
  private desiredQuat = new Quaternion();
  private fromPos = new Vector3();
  private fromQuat = new Quaternion();
  private blend = 1;
  private fov = 65;
  private shake = 0;
  private overheadHeading = 0;
  private cinePoint = new Vector3();
  private cineTimer = 0;
  private initialized = false;
  private groundAt: (x: number, z: number) => number;

  constructor(aspect: number, groundAt: (x: number, z: number) => number) {
    this.camera = new PerspectiveCamera(65, aspect, 0.5, 12000);
    this.groundAt = groundAt;
  }

  setFar(far: number) {
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode: CameraMode) {
    if (mode === this.mode) return;
    this.fromPos.copy(this.camera.position);
    this.fromQuat.copy(this.camera.quaternion);
    this.blend = 0;
    this.mode = mode;
    this.cineTimer = 0;
  }

  cycle(): CameraMode {
    const next = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length];
    this.setMode(next);
    return next;
  }

  addShake(amount: number) {
    this.shake = Math.min(this.shake + amount, 3);
  }

  snap() {
    this.initialized = false;
  }

  update(dt: number, t: CameraTarget, time: number) {
    if (!this.initialized) {
      this.lagQuat.copy(t.quaternion);
      this.overheadHeading = Math.atan2(_fwd.set(0, 0, -1).applyQuaternion(t.quaternion).x, _fwd.z);
      this.blend = 1;
    }
    const speedK = clamp(t.speed / t.maxSpeed, 0, 1.6);
    let targetFov = 65;
    let near = 0.5;

    switch (this.mode) {
      case 'chase': {
        // lagged orientation gives a sense of weight without positional jitter
        if (t.alive) this.lagQuat.slerp(t.quaternion, 1 - Math.exp(-7 * dt));
        _fwd.set(0, 0, -1).applyQuaternion(this.lagQuat);
        _up.set(0, 1, 0).applyQuaternion(this.lagQuat);
        _camUp.copy(UP).lerp(_up, 0.55).normalize();
        const dist = 17 + speedK * 3 + (t.boosting ? 4 : 0);
        _eye.copy(t.position).addScaledVector(_fwd, -dist).addScaledVector(_camUp, 4.6);
        _look.copy(t.position).addScaledVector(_fwd, 30).addScaledVector(_camUp, 1.2);
        const ground = this.groundAt(_eye.x, _eye.z) + 2.5;
        if (_eye.y < ground) _eye.y = ground;
        this.setLook(_eye, _look, _camUp);
        targetFov = 64 + speedK * 8 + (t.superBoost ? 18 : t.boosting ? 11 : 0);
        break;
      }
      case 'cockpit': {
        this.lagQuat.copy(t.quaternion);
        _eye.set(0, 1.08, -3.05).applyQuaternion(t.quaternion).add(t.position);
        this.desiredPos.copy(_eye);
        this.desiredQuat.copy(t.quaternion);
        targetFov = 74 + speedK * 4 + (t.boosting ? 5 : 0);
        near = 0.2;
        break;
      }
      case 'overhead': {
        _fwd.set(0, 0, -1).applyQuaternion(t.quaternion);
        _flat.set(_fwd.x, 0, _fwd.z);
        if (_flat.lengthSq() > 0.01) {
          const h = Math.atan2(_flat.x, _flat.z);
          let dh = h - this.overheadHeading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          this.overheadHeading += dh * (1 - Math.exp(-2 * dt));
        }
        const height = 230 + speedK * 60;
        _flat.set(Math.sin(this.overheadHeading), 0, Math.cos(this.overheadHeading));
        _eye.copy(t.position).addScaledVector(_flat, -40);
        _eye.y = t.position.y + height;
        _look.copy(t.position).addScaledVector(_flat, 25);
        this.setLook(_eye, _look, _flat);
        targetFov = 55;
        break;
      }
      case 'cinematic': {
        this.cineTimer -= dt;
        const toPlane = _look.subVectors(t.position, this.cinePoint);
        const dist = toPlane.length();
        _fwd.copy(t.velocity).normalize();
        const passed = toPlane.dot(_fwd) > 0 && dist > 140;
        if (this.cineTimer <= 0 || passed || dist > 900) {
          // place a new vantage point ahead of the flight path
          const lead = Math.max(t.speed * 3.2, 120);
          _flat.crossVectors(_fwd, UP).normalize();
          const side = Math.random() > 0.5 ? 1 : -1;
          this.cinePoint
            .copy(t.position)
            .addScaledVector(_fwd, lead)
            .addScaledVector(_flat, side * (25 + Math.random() * 45))
            .addScaledVector(UP, -8 + Math.random() * 30);
          const g = this.groundAt(this.cinePoint.x, this.cinePoint.z) + 6;
          if (this.cinePoint.y < g) this.cinePoint.y = g;
          this.cineTimer = 7;
          if (this.blend >= 1) {
            this.fromPos.copy(this.cinePoint);
            this.fromQuat.copy(this.camera.quaternion);
            this.blend = 0.999; // cut, then settle look
          }
        }
        this.setLook(this.cinePoint, t.position, UP);
        targetFov = clamp(lerp(70, 18, smoothstep(60, 600, dist)), 18, 70);
        break;
      }
    }

    // transition blend
    if (this.blend < 1 && this.initialized) {
      this.blend = Math.min(1, this.blend + dt / 0.55);
      const e = smoothstep(0, 1, this.blend);
      this.camera.position.lerpVectors(this.fromPos, this.desiredPos, e);
      this.camera.quaternion.slerpQuaternions(this.fromQuat, this.desiredQuat, e);
    } else {
      this.camera.position.copy(this.desiredPos);
      this.camera.quaternion.copy(this.desiredQuat);
    }

    // speed / boost shake
    if (this.shakeEnabled) {
      const base = t.boosting ? 0.06 : 0;
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const amp = (base + this.shake * 0.4) * (this.mode === 'cinematic' ? 0.3 : 1);
      if (amp > 0) {
        this.camera.position.x += Math.sin(time * 71) * amp;
        this.camera.position.y += Math.sin(time * 53 + 1) * amp;
        this.camera.position.z += Math.sin(time * 61 + 2) * amp;
      }
    }

    this.fov = this.initialized ? damp(this.fov, targetFov, 4, dt) : targetFov;
    if (Math.abs(this.camera.fov - this.fov) > 0.01 || this.camera.near !== near) {
      this.camera.fov = this.fov;
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.initialized = true;
  }

  private setLook(eye: Vector3, target: Vector3, up: Vector3) {
    this.desiredPos.copy(eye);
    _m.lookAt(eye, target, up);
    _q.setFromRotationMatrix(_m);
    this.desiredQuat.copy(_q);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
