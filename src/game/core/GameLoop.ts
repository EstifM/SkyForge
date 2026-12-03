import { SIM_DT } from './GameConfig';

/**
 * Fixed-timestep accumulator. The simulation advances in SIM_DT steps;
 * rendering interpolates using the returned alpha.
 */
export class GameLoop {
  private accumulator = 0;
  private lastTime = -1;
  readonly maxSteps = 5;

  /** Returns the clamped real frame delta in seconds. */
  frameDelta(nowMs: number): number {
    if (this.lastTime < 0) this.lastTime = nowMs;
    const dt = Math.min((nowMs - this.lastTime) / 1000, 0.25);
    this.lastTime = nowMs;
    return dt;
  }

  /** Adds frame time, invokes step() for each fixed tick, returns interpolation alpha. */
  advance(frameDt: number, step: (dt: number) => void): number {
    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= SIM_DT && steps < this.maxSteps) {
      step(SIM_DT);
      this.accumulator -= SIM_DT;
      steps++;
    }
    if (steps === this.maxSteps) this.accumulator = 0; // spiral-of-death guard
    return this.accumulator / SIM_DT;
  }

  resetClock(): void {
    this.lastTime = -1;
    this.accumulator = 0;
  }
}
