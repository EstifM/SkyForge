/**
 * Tilt steering from the phone's motion sensor (deviceorientation).
 *
 * The orientation angles are turned into a gravity vector in screen space, so it works the
 * same in portrait and both landscape directions:
 *  - turning the phone like a steering wheel steers left / right
 *  - tipping the top edge away pushes the nose down, toward you pulls it up
 * "Calibrate" stores the current hold angle as neutral.
 */

const NEUTRAL_KEY = 'skyforge.tiltNeutral';
const ROLL_RANGE = 28; // degrees of wheel turn for full input
const PITCH_RANGE = 20; // degrees of tip for full input
const DEAD = 2.5; // degrees

type OrientationEventCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iOS needs a permission prompt, triggered from a tap. Resolves true when tilt can be used. */
export async function requestTiltPermission(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const ctor = DeviceOrientationEvent as OrientationEventCtor;
  if (typeof ctor.requestPermission === 'function') {
    try {
      return (await ctor.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

function screenAngle(): number {
  const so = screen.orientation?.angle;
  if (typeof so === 'number') return so;
  const legacy = (window as Window & { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

const shape = (deg: number, range: number) => {
  const a = Math.abs(deg);
  if (a < DEAD) return 0;
  return Math.sign(deg) * Math.min(1, (a - DEAD) / (range - DEAD));
};

export class TiltReader {
  /** Raw wheel angle and tip angle (degrees) from the latest sensor event. */
  private wheel = 0;
  private tip = 0;
  private has = false;
  private neutralTip: number;
  private running = false;

  constructor() {
    const saved = Number(localStorage.getItem(NEUTRAL_KEY));
    this.neutralTip = Number.isFinite(saved) && saved !== 0 ? saved : 40;
  }

  private onOrient = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    const b = (e.beta * Math.PI) / 180;
    const g = (e.gamma * Math.PI) / 180;
    // gravity in device axes (x right, y up the screen in portrait, z out of the screen)
    const gx = Math.sin(g) * Math.cos(b);
    const gy = -Math.sin(b);
    const gz = -Math.cos(g) * Math.cos(b);
    // rotate into the current screen orientation
    const a = (screenAngle() * Math.PI) / 180;
    const sx = gx * Math.cos(a) - gy * Math.sin(a);
    const sy = gx * Math.sin(a) + gy * Math.cos(a);
    this.wheel = (Math.atan2(sx, -sy) * 180) / Math.PI;
    this.tip = (Math.atan2(-gz, Math.hypot(sx, sy)) * 180) / Math.PI;
    this.has = true;
  };

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener('deviceorientation', this.onOrient);
  }

  stop() {
    this.running = false;
    this.has = false;
    window.removeEventListener('deviceorientation', this.onOrient);
  }

  get ready() {
    return this.has;
  }

  /** Use the current hold angle as neutral. */
  calibrate() {
    if (!this.has) return;
    this.neutralTip = this.tip;
    localStorage.setItem(NEUTRAL_KEY, String(this.tip));
  }

  /** Stick values (-1..1): x right, y down (same as the on-screen stick). */
  read(): { x: number; y: number } | null {
    if (!this.has) return null;
    // tipping the top away (bigger tip angle) pushes the nose down, like a yoke
    return { x: shape(this.wheel, ROLL_RANGE), y: shape(this.tip - this.neutralTip, PITCH_RANGE) };
  }
}
