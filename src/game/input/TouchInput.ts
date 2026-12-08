/**
 * Shared state written by the React touch controls (multitouch via pointer IDs)
 * and read by the engine each frame. Kept as a plain mutable object so touch
 * handling never triggers React renders.
 */
export type TouchEdge = 'gear' | 'barrelLeft' | 'barrelRight' | 'camera' | 'pause' | 'secondary' | 'switchWeapon' | 'cycleTarget';

export class TouchInput {
  active = false;
  stickX = 0;
  stickY = 0;
  /** Absolute throttle while the lever is being dragged, otherwise -1. */
  throttle = -1;
  boost = false;
  /** Held FIRE button (guns). */
  guns = false;
  private edges = new Set<TouchEdge>();

  press(edge: TouchEdge) {
    this.edges.add(edge);
  }

  consume(edge: TouchEdge) {
    if (this.edges.has(edge)) {
      this.edges.delete(edge);
      return true;
    }
    return false;
  }

  reset() {
    this.stickX = 0;
    this.stickY = 0;
    this.throttle = -1;
    this.boost = false;
    this.guns = false;
    this.edges.clear();
  }
}
