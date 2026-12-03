/**
 * Shared state written by the React touch controls (multitouch via pointer IDs)
 * and read by the engine each frame. Kept as a plain mutable object so touch
 * handling never triggers React renders.
 */
export class TouchInput {
  active = false;
  stickX = 0;
  stickY = 0;
  /** Absolute throttle while the lever is being dragged, otherwise -1. */
  throttle = -1;
  boost = false;
  private edges = new Set<'barrelLeft' | 'barrelRight' | 'camera' | 'pause'>();

  press(edge: 'barrelLeft' | 'barrelRight' | 'camera' | 'pause') {
    this.edges.add(edge);
  }

  consume(edge: 'barrelLeft' | 'barrelRight' | 'camera' | 'pause') {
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
    this.edges.clear();
  }
}
