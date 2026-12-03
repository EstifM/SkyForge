/**
 * Standard-mapping gamepad support via the browser Gamepad API.
 * Left stick: pitch/roll · Right stick X: yaw · RT/LT: throttle up/down
 * A: afterburner · LB/RB: barrel roll · Y: camera · Start: pause
 */
export class GamepadInput {
  connected = false;
  pitch = 0;
  roll = 0;
  yaw = 0;
  throttleAxis = 0;
  boost = false;
  private prevButtons: boolean[] = [];
  private edges = new Set<'barrelLeft' | 'barrelRight' | 'camera' | 'pause'>();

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
      this.boost = false;
      return;
    }
    const ax = pad.axes;
    this.roll = this.dz(ax[0] ?? 0);
    this.pitch = this.dz(ax[1] ?? 0); // stick back (positive) = nose up
    this.yaw = this.dz(ax[2] ?? 0);
    const b = (i: number) => pad!.buttons[i]?.value ?? 0;
    this.throttleAxis = b(7) - b(6);
    this.boost = b(0) > 0.5;
    const pressed = (i: number) => (pad!.buttons[i]?.pressed ?? false) && !this.prevButtons[i];
    if (pressed(4)) this.edges.add('barrelLeft');
    if (pressed(5)) this.edges.add('barrelRight');
    if (pressed(3)) this.edges.add('camera');
    if (pressed(9)) this.edges.add('pause');
    this.prevButtons = pad.buttons.map((x) => x.pressed);
  }

  consume(edge: 'barrelLeft' | 'barrelRight' | 'camera' | 'pause') {
    if (this.edges.has(edge)) {
      this.edges.delete(edge);
      return true;
    }
    return false;
  }
}
