import type { KeyboardInput } from './KeyboardInput';

/**
 * Mouse: optional cursor steering (offset from screen centre acts as a virtual
 * stick) and weapon buttons, which are fed into the keyboard binding table as
 * "Mouse0" / "Mouse2" so they stay rebindable like keys.
 */
export class MouseInput {
  x = 0;
  y = 0;
  inside = false;
  private el: HTMLElement;
  private keys: KeyboardInput;

  constructor(el: HTMLElement, keys: KeyboardInput) {
    this.el = el;
    this.keys = keys;
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerleave', this.onLeave);
    el.addEventListener('contextmenu', this.onContext);
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = this.el.getBoundingClientRect();
    const s = Math.min(r.width, r.height) * 0.38;
    this.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / s));
    this.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / s));
    this.inside = true;
  };

  private onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target as HTMLElement | null;
    // clicks on menus and HUD buttons are UI, not weapons
    if (!t || !this.el.contains(t) || t.closest('button, input, select, a, .panel, .menu-card, .touch-controls')) return;
    this.keys.pressCode(`Mouse${e.button}`);
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.keys.releaseCode(`Mouse${e.button}`);
  };

  private onBlur = () => {
    for (let b = 0; b < 5; b++) this.keys.releaseCode(`Mouse${b}`);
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
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
