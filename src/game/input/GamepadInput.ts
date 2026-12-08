export type PadEdge = 'gear' | 'barrelLeft' | 'barrelRight' | 'camera' | 'pause' | 'secondary' | 'switchWeapon' | 'cycleTarget';

/**
 * Standard-mapping gamepad support via the browser Gamepad API.
 * Left stick: pitch/roll · Right stick: yaw (X) and throttle (Y)
 * RT: guns · LT: rocket/missile · A: afterburner · X: switch weapon · B: next target
 * LB/RB: barrel roll · Y: camera · Start: pause
 */
export class GamepadInput {
  connected = false;
  pitch = 0;
  roll = 0;
  yaw = 0;
  throttleAxis = 0;
  boost = false;
  guns = false;
  private prevButtons: boolean[] = [];
  private prevLT = false;
  private edges = new Set<PadEdge>();

  private dz(v: number, d = 0.12) {
    const a = Math.abs(v);
    return a < d ? 0 : (Math.sign(v) * (a - d)) / (1 - d);
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (p && p.connected) {
        pad = p;
        break;
      }
    }
    this.connected = !!pad;
    if (!pad) {
      this.pitch = this.roll = this.yaw = this.throttleAxis = 0;
      this.boost = this.guns = false;
      return;
    }
    const ax = pad.axes;
    this.roll = this.dz(ax[0] ?? 0);
    this.pitch = this.dz(ax[1] ?? 0); // stick back (positive) = nose up
    this.yaw = this.dz(ax[2] ?? 0);
    this.throttleAxis = -this.dz(ax[3] ?? 0, 0.25);
    const b = (i: number) => pad!.buttons[i]?.value ?? 0;
    this.guns = b(7) > 0.4;
    const lt = b(6) > 0.4;
    if (lt && !this.prevLT) this.edges.add('secondary');
    this.prevLT = lt;
    this.boost = b(0) > 0.5;
    const pressed = (i: number) => (pad!.buttons[i]?.pressed ?? false) && !this.prevButtons[i];
    if (pressed(4)) this.edges.add('barrelLeft');
    if (pressed(5)) this.edges.add('barrelRight');
    if (pressed(3)) this.edges.add('camera');
    if (pressed(9)) this.edges.add('pause');
    if (pressed(2)) this.edges.add('switchWeapon');
    if (pressed(1)) this.edges.add('cycleTarget');
    if (pressed(13)) this.edges.add('gear'); // d-pad down
    this.prevButtons = pad.buttons.map((x) => x.pressed);
  }

  consume(edge: PadEdge) {
    if (this.edges.has(edge)) {
      this.edges.delete(edge);
      return true;
    }
    return false;
  }
}
