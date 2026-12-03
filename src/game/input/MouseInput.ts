/**
 * Optional mouse steering: the cursor's offset from screen centre acts as a
 * virtual stick (vertical → pitch, horizontal → roll). Buttons are tracked for
 * future weapon bindings (primary/secondary fire arrive with combat).
 */
export class MouseInput {
  x = 0;
  y = 0;
  inside = false;
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerleave', this.onLeave);
    el.addEventListener('contextmenu', this.onContext);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = this.el.getBoundingClientRect();
    const s = Math.min(r.width, r.height) * 0.38;
    this.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / s));
    this.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / s));
    this.inside = true;
  };

  private onLeave = () => {
    this.inside = false;
  };

  private onContext = (e: Event) => e.preventDefault();

  /** Applies a small deadzone and a response curve. */
  axis(v: number) {
    const dz = 0.06;
    const a = Math.abs(v);
    if (a < dz) return 0;
    const t = (a - dz) / (1 - dz);
    return Math.sign(v) * t * t * (0.6 + 0.4 * t) * 1.3;
  }

  dispose() {
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerleave', this.onLeave);
    this.el.removeEventListener('contextmenu', this.onContext);
  }
}
