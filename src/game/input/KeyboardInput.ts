import type { ActionName, KeyBindings } from '../core/Settings';

/** Tracks held keys and edge-triggered presses, mapped through configurable bindings. */
export class KeyboardInput {
  private heldCodes = new Set<string>();
  private pressed = new Set<string>();
  private bindings: KeyBindings;
  private codeToActions = new Map<string, ActionName[]>();
  enabled = true;

  constructor(bindings: KeyBindings) {
    this.bindings = bindings;
    this.rebuild();
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  setBindings(b: KeyBindings) {
    this.bindings = b;
    this.rebuild();
  }

  private rebuild() {
    this.codeToActions.clear();
    for (const [action, codes] of Object.entries(this.bindings) as [ActionName, string[]][]) {
      for (const c of codes) {
        const list = this.codeToActions.get(c) ?? [];
        list.push(action);
        this.codeToActions.set(c, list);
      }
    }
  }

  private onDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
    const actions = this.codeToActions.get(e.code);
    if (!actions) return;
    e.preventDefault();
    if (!e.repeat) for (const a of actions) this.pressed.add(a);
    this.heldCodes.add(e.code);
  };

  /** Feed a non-keyboard "code" (mouse buttons) through the same binding table. */
  pressCode(code: string) {
    const actions = this.codeToActions.get(code);
    if (actions && !this.heldCodes.has(code)) for (const a of actions) this.pressed.add(a);
    this.heldCodes.add(code);
  }

  releaseCode(code: string) {
    this.heldCodes.delete(code);
  }

  private onUp = (e: KeyboardEvent) => {
    this.heldCodes.delete(e.code);
  };

  private onBlur = () => {
    this.heldCodes.clear();
  };

  isHeld(a: ActionName) {
    const codes = this.bindings[a];
    for (let i = 0; i < codes.length; i++) if (this.heldCodes.has(codes[i])) return true;
    return false;
  }

  /** Returns true once per physical press. */
  consume(a: ActionName) {
    if (this.pressed.has(a)) {
      this.pressed.delete(a);
      return true;
    }
    return false;
  }

  clearPressed() {
    this.pressed.clear();
  }

  dispose() {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
