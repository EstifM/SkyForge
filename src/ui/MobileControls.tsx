/* oxlint-disable react/immutability -- touch state is an engine-owned mutable input buffer by design */
import { useEffect, useRef, type PointerEvent as RPointerEvent } from 'react';
import { useApp, useSettings } from '../app/store';

const STICK_RADIUS = 62;

/** Capture can fail for synthetic or already-released pointers; controls still work without it. */
function capture(el: Element, id: number) {
  try {
    el.setPointerCapture(id);
  } catch {
    /* ignore */
  }
}

/**
 * Multitouch flight controls. Each control captures its own pointer, so the
 * player can steer, hold boost and adjust throttle at the same time. State is
 * written straight into the engine's TouchInput (no React re-renders).
 */
export function MobileControls() {
  const engine = useApp((s) => s.engine);
  const layout = useSettings((s) => s.settings.touchLayout);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const leverRef = useRef<HTMLDivElement>(null);
  const leverKnobRef = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const leverId = useRef<number | null>(null);
  const weaponsRef = useRef<HTMLDivElement>(null);

  const touch = engine?.input.touch;

  useEffect(() => {
    if (!touch) return;
    touch.active = true;
    return () => {
      touch.active = false;
      touch.reset();
    };
  }, [touch]);

  // lever follows actual throttle when not being dragged
  useEffect(() => {
    if (!engine) return;
    return engine.events.on('telemetry', (t) => {
      if (weaponsRef.current) weaponsRef.current.style.display = engine.combat.hud.active ? '' : 'none';
      if (leverId.current !== null || !leverKnobRef.current) return;
      leverKnobRef.current.style.bottom = `${t.throttle * 100}%`;
    });
  }, [engine]);

  if (!touch) return null;

  const onStickDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (stick.current) return;
    capture(e.currentTarget, e.pointerId);
    stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    const base = baseRef.current!;
    const zone = e.currentTarget.getBoundingClientRect();
    base.style.left = `${e.clientX - zone.left}px`;
    base.style.top = `${e.clientY - zone.top}px`;
    base.classList.add('active');
  };
  const onStickMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    let dx = e.clientX - s.ox;
    let dy = e.clientY - s.oy;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx = (dx / len) * STICK_RADIUS;
      dy = (dy / len) * STICK_RADIUS;
    }
    knobRef.current!.style.transform = `translate(${dx}px, ${dy}px)`;
    const curve = (v: number) => {
      const a = Math.abs(v);
      return a < 0.06 ? 0 : Math.sign(v) * Math.pow((a - 0.06) / 0.94, 1.35);
    };
    touch.stickX = curve(dx / STICK_RADIUS);
    touch.stickY = curve(dy / STICK_RADIUS);
  };
  const onStickUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    touch.stickX = 0;
    touch.stickY = 0;
    knobRef.current!.style.transform = 'translate(0px, 0px)';
    baseRef.current!.classList.remove('active');
  };

  const leverSet = (clientY: number) => {
    const r = leverRef.current!.getBoundingClientRect();
    const v = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    touch.throttle = v;
    leverKnobRef.current!.style.bottom = `${v * 100}%`;
  };
  const onLeverDown = (e: RPointerEvent<HTMLDivElement>) => {
    capture(e.currentTarget, e.pointerId);
    leverId.current = e.pointerId;
    leverSet(e.clientY);
  };
  const onLeverMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (leverId.current === e.pointerId) leverSet(e.clientY);
  };
  const onLeverUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (leverId.current !== e.pointerId) return;
    leverId.current = null;
    touch.throttle = -1;
  };

  const hold = (on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (on) capture(e.currentTarget, e.pointerId);
    touch.boost = on;
    e.currentTarget.classList.toggle('pressed', on);
  };
  const fire = (on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (on) capture(e.currentTarget, e.pointerId);
    touch.guns = on;
    e.currentTarget.classList.toggle('pressed', on);
  };
  const tap = (edge: 'barrelLeft' | 'barrelRight' | 'camera' | 'secondary' | 'switchWeapon' | 'cycleTarget' | 'gear') => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    touch.press(edge);
  };

  return (
    <div className={`touch-controls ${layout}`}>
      <div className="stick-zone" onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp}>
        <div className="stick-base" ref={baseRef}>
          <div className="stick-knob" ref={knobRef} />
        </div>
        <span className="zone-hint mono">STEER</span>
      </div>
      <div className="action-cluster">
        <div className="buttons weapons" ref={weaponsRef}>
          <button className="tbtn fire" onPointerDown={fire(true)} onPointerUp={fire(false)} onPointerCancel={fire(false)}>
            FIRE
          </button>
          <div className="tbtn-row">
            <button className="tbtn small" aria-label="Fire rocket or missile" onPointerDown={tap('secondary')}>
              MSL
            </button>
            <button className="tbtn small" aria-label="Switch rocket or missile" onPointerDown={tap('switchWeapon')}>
              ⇄
            </button>
          </div>
          <button className="tbtn small cam" aria-label="Next target" onPointerDown={tap('cycleTarget')}>
            TGT
          </button>
        </div>
        <div className="lever" ref={leverRef} onPointerDown={onLeverDown} onPointerMove={onLeverMove} onPointerUp={onLeverUp} onPointerCancel={onLeverUp}>
          <div className="lever-knob" ref={leverKnobRef} />
          <span className="mono">THR</span>
        </div>
        <div className="buttons">
          <button className="tbtn boost" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)}>
            BOOST
          </button>
          <div className="tbtn-row">
            <button className="tbtn small" aria-label="Barrel roll left" onPointerDown={tap('barrelLeft')}>
              ⟲
            </button>
            <button className="tbtn small" aria-label="Barrel roll right" onPointerDown={tap('barrelRight')}>
              ⟳
            </button>
          </div>
          <div className="tbtn-row">
            <button className="tbtn small cam" onPointerDown={tap('camera')}>
              CAM
            </button>
            <button className="tbtn small cam" aria-label="Landing gear" onPointerDown={tap('gear')}>
              GEAR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
