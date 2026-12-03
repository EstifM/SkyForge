import { LANDMARKS, RUNWAY } from '../world/IslandDefs';

/** Flying feats: skill challenges detected from live flight state. */
export interface FeatDef {
  id: string;
  name: string;
  blurb: string;
  xp: number;
  credits: number;
}

export const FEATS: FeatDef[] = [
  { id: 'thread_arch', name: 'Eye of the Needle', blurb: 'Fly through the opening of Gull Arch.', xp: 120, credits: 60 },
  { id: 'wave_skimmer', name: 'Wave Skimmer', blurb: 'Hold below 8 m over open water above 90 m/s for 3 seconds.', xp: 80, credits: 40 },
  { id: 'low_pass', name: 'Low Pass', blurb: 'Buzz the Anchor Field runway below 10 m at over 120 m/s.', xp: 80, credits: 40 },
  { id: 'greaser', name: 'Greaser', blurb: 'Touch down on the runway with a sink rate under 1.5 m/s.', xp: 100, credits: 60 },
  { id: 'skyward', name: 'Skyward', blurb: 'Climb above 2,400 m.', xp: 60, credits: 30 },
  { id: 'roll_call', name: 'Roll Call', blurb: 'Perform three barrel rolls within 10 seconds.', xp: 60, credits: 30 },
  { id: 'inverted', name: 'Topsy-Turvy', blurb: 'Fly upside down for 5 seconds.', xp: 60, credits: 30 },
  { id: 'under_rock', name: 'Under the Rock', blurb: 'Pass directly beneath a floating island.', xp: 100, credits: 50 },
  { id: 'storm_chaser', name: 'Storm Chaser', blurb: 'Fly for 60 seconds straight through a thunderstorm without crashing.', xp: 120, credits: 70 },
];

export interface FeatSample {
  x: number;
  y: number;
  z: number;
  px: number; // previous position
  py: number;
  pz: number;
  speed: number;
  agl: number;
  overWater: boolean;
  upY: number; // aircraft up vector .y
  grounded: boolean;
  rollStarted: boolean; // barrel roll began this step
  storm: boolean;
}

const archN = { x: Math.sin(LANDMARKS.arch.rotation), z: Math.cos(LANDMARKS.arch.rotation) };
const ARCH_Y = -18;
const ARCH_INNER = 52;

export function onRunway(x: number, z: number, margin = 0) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.length / 2 + margin && Math.abs(z - RUNWAY.z) < RUNWAY.width / 2 + margin;
}

/** Tracks timers between steps and reports feat ids as they are achieved. */
export class FeatTracker {
  private skim = 0;
  private inverted = 0;
  private storm = 0;
  private rolls: number[] = [];
  private t = 0;

  reset() {
    this.skim = 0;
    this.inverted = 0;
    this.storm = 0;
    this.rolls.length = 0;
  }

  step(dt: number, s: FeatSample, out: string[]) {
    this.t += dt;
    if (s.grounded) {
      this.skim = 0;
      this.inverted = 0;
      return;
    }

    // Eye of the Needle: crossing the arch plane inside its opening
    const a = LANDMARKS.arch;
    const d0 = (s.px - a.x) * archN.x + (s.pz - a.z) * archN.z;
    const d1 = (s.x - a.x) * archN.x + (s.z - a.z) * archN.z;
    if (d0 * d1 <= 0 && d0 !== d1) {
      const f = d0 / (d0 - d1);
      const cx = s.px + (s.x - s.px) * f - a.x;
      const cy = s.py + (s.y - s.py) * f - ARCH_Y;
      const cz = s.pz + (s.z - s.pz) * f - a.z;
      if (cy > 0 && Math.hypot(cx, cy, cz) < ARCH_INNER) out.push('thread_arch');
    }

    this.skim = s.overWater && s.agl < 8 && s.speed > 90 ? this.skim + dt : 0;
    if (this.skim >= 3) out.push('wave_skimmer');

    if (onRunway(s.x, s.z, 10) && s.agl < 10 && s.speed > 120) out.push('low_pass');

    if (s.y > 2400) out.push('skyward');

    if (s.rollStarted) this.rolls.push(this.t);
    while (this.rolls.length && this.t - this.rolls[0] > 10) this.rolls.shift();
    if (this.rolls.length >= 3) out.push('roll_call');

    this.inverted = s.upY < -0.8 ? this.inverted + dt : 0;
    if (this.inverted >= 5) out.push('inverted');

    for (const fi of LANDMARKS.floatingIslands) {
      const bottom = fi.y - fi.r * 1.6;
      if (Math.hypot(s.x - fi.x, s.z - fi.z) < fi.r * 0.7 && s.y < bottom - 4 && s.y > bottom - 160) out.push('under_rock');
    }

    this.storm = s.storm ? this.storm + dt : 0;
    if (this.storm >= 60) out.push('storm_chaser');
  }

  /** Called on a gentle touchdown with the sink rate just before contact. */
  touchdown(x: number, z: number, sinkRate: number, out: string[]) {
    if (onRunway(x, z) && sinkRate < 1.5) out.push('greaser');
  }
}
