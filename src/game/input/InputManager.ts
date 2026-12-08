import { createFlightInput, type FlightInput } from '../aircraft/FlightPhysics';
import { clamp } from '../core/math';
import type { EngineSettings } from '../core/Settings';
import { GamepadInput } from './GamepadInput';
import { KeyboardInput } from './KeyboardInput';
import { MouseInput } from './MouseInput';
import { TouchInput } from './TouchInput';

export interface FrameEdges {
  camera: boolean;
  pause: boolean;
  debug: boolean;
  gear: boolean;
}

/** Weapon intent for the player, refreshed each rendered frame. */
export interface CombatInput {
  guns: boolean;
  /** Edge: fire one rocket / missile. Held secondary repeats at the weapon's cooldown. */
  secondary: boolean;
  secondaryHeld: boolean;
  switchWeapon: boolean;
  cycleTarget: boolean;
}

/**
 * Merges keyboard, mouse, touch and gamepad into one FlightInput. Digital keys
 * are ramped so the aircraft eases into maneuvers instead of snapping.
 */
export class InputManager {
  readonly keyboard: KeyboardInput;
  readonly mouse: MouseInput;
  readonly touch = new TouchInput();
  readonly gamepad = new GamepadInput();
  readonly flight: FlightInput = createFlightInput();
  readonly edges: FrameEdges = { camera: false, pause: false, debug: false, gear: false };
  readonly combat: CombatInput = { guns: false, secondary: false, secondaryHeld: false, switchWeapon: false, cycleTarget: false };
  private keyPitch = 0;
  private keyRoll = 0;
  private keyYaw = 0;
  private pendingBarrel = 0;
  private settings: EngineSettings;

  constructor(el: HTMLElement, settings: EngineSettings) {
    this.settings = settings;
    this.keyboard = new KeyboardInput(settings.bindings);
    this.mouse = new MouseInput(el, this.keyboard);
  }

  applySettings(s: EngineSettings) {
    this.settings = s;
    this.keyboard.setBindings(s.bindings);
  }

  /** Called once per rendered frame. */
  poll(dt: number) {
    const k = this.keyboard;
    const gp = this.gamepad;
    const t = this.touch;
    gp.poll();

    const ramp = (cur: number, target: number) => {
      const rate = target === 0 ? 9 : 6;
      const d = target - cur;
      return cur + clamp(d, -rate * dt, rate * dt);
    };
    const kp = (k.isHeld('pitchUp') ? 1 : 0) - (k.isHeld('pitchDown') ? 1 : 0);
    const kr = (k.isHeld('rollRight') ? 1 : 0) - (k.isHeld('rollLeft') ? 1 : 0);
    const ky = (k.isHeld('yawRight') ? 1 : 0) - (k.isHeld('yawLeft') ? 1 : 0);
    this.keyPitch = ramp(this.keyPitch, kp);
    this.keyRoll = ramp(this.keyRoll, kr);
    this.keyYaw = ramp(this.keyYaw, ky);

    let pitch = this.keyPitch + gp.pitch - t.stickY;
    let roll = this.keyRoll + gp.roll + t.stickX;
    const yaw = this.keyYaw + gp.yaw;
    if (this.settings.mouseSteer && this.mouse.inside) {
      pitch += -this.mouse.axis(this.mouse.y);
      roll += this.mouse.axis(this.mouse.x);
    }
    if (this.settings.invertPitch) pitch = -pitch;

    const f = this.flight;
    f.pitch = clamp(pitch, -1, 1);
    f.roll = clamp(roll, -1, 1);
    f.yaw = clamp(yaw, -1, 1);
    f.throttleAxis = clamp((k.isHeld('throttleUp') ? 1 : 0) - (k.isHeld('throttleDown') ? 1 : 0) + gp.throttleAxis, -1, 1);
    f.throttleSet = t.throttle;
    f.boost = k.isHeld('boost') || gp.boost || t.boost;

    if (k.consume('barrelLeft') || gp.consume('barrelLeft') || t.consume('barrelLeft')) this.pendingBarrel = -1;
    if (k.consume('barrelRight') || gp.consume('barrelRight') || t.consume('barrelRight')) this.pendingBarrel = 1;
    f.barrelRoll = this.pendingBarrel;

    this.edges.camera = k.consume('camera') || gp.consume('camera') || t.consume('camera');
    this.edges.pause = k.consume('pause') || gp.consume('pause') || t.consume('pause');
    this.edges.debug = k.consume('debug');
    // gear is consumed by the sim, so a tap between steps is kept
    if (k.consume('gear') || gp.consume('gear') || t.consume('gear')) this.edges.gear = true;

    const c = this.combat;
    c.guns = k.isHeld('fireGuns') || gp.guns || t.guns;
    // edges accumulate until the sim consumes them, so a quick tap is never lost
    if (k.consume('fireSecondary') || gp.consume('secondary') || t.consume('secondary')) c.secondary = true;
    c.secondaryHeld = k.isHeld('fireSecondary');
    if (k.consume('switchWeapon') || gp.consume('switchWeapon') || t.consume('switchWeapon')) c.switchWeapon = true;
    if (k.consume('cycleTarget') || gp.consume('cycleTarget') || t.consume('cycleTarget')) c.cycleTarget = true;
  }

  /** The sim calls this after a step so one-shot inputs fire exactly once. */
  consumeOneShots() {
    this.pendingBarrel = 0;
    this.flight.barrelRoll = 0;
    this.combat.secondary = false;
    this.combat.switchWeapon = false;
    this.combat.cycleTarget = false;
    this.edges.gear = false;
  }

  /** Drop stale input when pausing/resuming. */
  reset() {
    this.keyboard.clearPressed();
    this.touch.reset();
    this.keyPitch = this.keyRoll = this.keyYaw = 0;
    this.pendingBarrel = 0;
    this.combat.guns = this.combat.secondary = this.combat.switchWeapon = this.combat.cycleTarget = false;
  }

  dispose() {
    this.keyboard.dispose();
    this.mouse.dispose();
  }
}
