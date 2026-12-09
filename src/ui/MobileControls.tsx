/* oxlint-disable react/immutability -- touch state is an engine-owned mutable input buffer by design */
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useApp, useSettings } from '../app/store';
import { requestTiltPermission, TiltReader } from './tilt';

const STICK_RADIUS = 62;
const HINT_KEY = 'skyforge.touchHintSeen';

/** Capture can fail for synthetic or already-released pointers; controls still work without it. */
function capture(el: Element, id: number) {
  try {
    el.setPointerCapture(id);
  } catch {
    /* ignore */
  }
}

type Edge = 'barrelLeft' | 'barrelRight' | 'camera' | 'secondary' | 'switchWeapon' | 'cycleTarget' | 'gear';

/**
 * Phone flight controls, built to keep the view clear:
 * - controls sit faded and light up while touched
 * - weapons only show in combat, GEAR only near the ground
 * - swipe left / right anywhere on the open sky for a barrel roll
 * - thin throttle strip on the screen edge
 * - optional tilt steering (replaces the stick)
 * - two-finger tap hides almost all of the HUD
 * - rare actions (camera, gear, target, tilt) live in the ⋯ menu
 *
 * Each control captures its own pointer, so steering, boost and throttle work at the same time.
 * State is written straight into the engine's TouchInput (no React re-renders while flying).
 */
export function MobileControls() {
  const engine = useApp((s) => s.engine);
  const layout = useSettings((s) => s.settings.touchLayout);
  const tiltOn = useSettings((s) => s.settings.tiltSteer);
  const update = useSettings((s) => s.update);
  const rootRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const stripFillRef = useRef<HTMLDivElement>(null);
  const weaponsRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const stripId = useRef<{ id: number; y: number; v: number } | null>(null);
  const gestures = useRef(new Map<number, { x: number; y: number; t: number }>());
  const twoFinger = useRef<{ t: number; moved: boolean } | null>(null);
  const tilt = useRef<TiltReader | null>(null);
  const throttleNow = useRef(0.5);
  const [menu, setMenu] = useState(false);
  const [hint, setHint] = useState(() => !localStorage.getItem(HINT_KEY));
  const [tiltMsg, setTiltMsg] = useState('');

  const touch = engine?.input.touch;

  useEffect(() => {
    if (!touch) return;
    touch.active = true;
    return () => {
      touch.active = false;
      touch.reset();
      document.documentElement.classList.remove('hud-clean');
    };
  }, [touch]);

  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => {
      setHint(false);
      localStorage.setItem(HINT_KEY, '1');
    }, 7000);
    return () => clearTimeout(id);
  }, [hint]);

  // tilt sensor lifecycle
  useEffect(() => {
    if (!tiltOn) return;
    const r = new TiltReader();
    r.start();
    tilt.current = r;
    return () => {
      r.stop();
      tilt.current = null;
      if (touch && !stick.current) {
        touch.stickX = 0;
        touch.stickY = 0;
      }
    };
  }, [tiltOn, touch]);

  useEffect(() => {
    if (!engine || !touch) return;
    return engine.events.on('telemetry', (t) => {
      throttleNow.current = t.throttle;
      if (weaponsRef.current) weaponsRef.current.style.display = engine.combat.hud.active ? '' : 'none';
      // gear only matters near the ground
      if (gearRef.current) gearRef.current.style.display = !t.gearLocked && (t.agl < 300 || t.gear > 0.01) ? '' : 'none';
      if (stripFillRef.current && !stripId.current) stripFillRef.current.style.height = `${Math.round(t.throttle * 100)}%`;
      const r = tilt.current;
      if (r && !stick.current) {
        const v = r.read();
        if (v) {
          touch.stickX = v.x;
          touch.stickY = v.y;
        }
      }
    });
  }, [engine, touch]);

  if (!touch) return null;

  // lights the controls up while any finger is on them
  const lit = (on: boolean) => rootRef.current?.classList.toggle('lit', on);

  // --- stick -------------------------------------------------------------------
  const onStickDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (stick.current) return;
    capture(e.currentTarget, e.pointerId);
    stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    const zone = e.currentTarget.getBoundingClientRect();
    baseRef.current!.style.left = `${e.clientX - zone.left}px`;
    baseRef.current!.style.top = `${e.clientY - zone.top}px`;
    baseRef.current!.classList.add('active');
    lit(true);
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
    lit(false);
  };

  // --- throttle strip: drag up / down, relative to where the finger lands ----------
  const onStripDown = (e: RPointerEvent<HTMLDivElement>) => {
    capture(e.currentTarget, e.pointerId);
    stripId.current = { id: e.pointerId, y: e.clientY, v: throttleNow.current };
    e.currentTarget.classList.add('active');
  };
  const onStripMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = stripId.current;
    if (!s || s.id !== e.pointerId) return;
    const h = stripRef.current!.getBoundingClientRect().height;
    const v = Math.max(0, Math.min(1, s.v - (e.clientY - s.y) / h));
    touch.throttle = v;
    stripFillRef.current!.style.height = `${Math.round(v * 100)}%`;
  };
  const onStripUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (stripId.current?.id !== e.pointerId) return;
    stripId.current = null;
    touch.throttle = -1;
    e.currentTarget.classList.remove('active');
  };

  // --- open-sky gestures: swipe = barrel roll, two-finger tap = clean view ------------
  const onSkyDown = (e: RPointerEvent<HTMLDivElement>) => {
    gestures.current.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (gestures.current.size === 2) twoFinger.current = { t: performance.now(), moved: false };
  };
  const onSkyMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gestures.current.get(e.pointerId);
    if (g && twoFinger.current && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 24) twoFinger.current.moved = true;
  };
  const onSkyUp = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gestures.current.get(e.pointerId);
    gestures.current.delete(e.pointerId);
    if (!g) return;
    const tf = twoFinger.current;
    if (tf) {
      if (gestures.current.size === 0) {
        twoFinger.current = null;
        if (!tf.moved && performance.now() - tf.t < 350) document.documentElement.classList.toggle('hud-clean');
      }
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (performance.now() - g.t < 350 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) touch.press(dx < 0 ? 'barrelLeft' : 'barrelRight');
  };
  const onSkyCancel = (e: RPointerEvent<HTMLDivElement>) => {
    gestures.current.delete(e.pointerId);
    if (gestures.current.size === 0) twoFinger.current = null;
  };

  // --- buttons ------------------------------------------------------------------
  const hold = (on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (on) capture(e.currentTarget, e.pointerId);
    touch.boost = on;
    e.currentTarget.classList.toggle('pressed', on);
    lit(on);
  };
  const fire = (on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (on) capture(e.currentTarget, e.pointerId);
    touch.guns = on;
    e.currentTarget.classList.toggle('pressed', on);
    lit(on);
  };
  const tap = (edge: Edge) => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    touch.press(edge);
  };

  const toggleTilt = async () => {
    if (tiltOn) {
      update({ tiltSteer: false });
      setTiltMsg('');
      return;
    }
    const ok = await requestTiltPermission();
    if (!ok) {
      setTiltMsg('Motion access was blocked. Allow it in your browser settings to use tilt.');
      return;
    }
    update({ tiltSteer: true });
    setTiltMsg('Hold the phone how you like to fly, then tap Calibrate.');
  };

  return (
    <div ref={rootRef} className={`touch-controls ${layout}${tiltOn ? ' tilt' : ''}`}>
      <div className="sky-gestures" onPointerDown={onSkyDown} onPointerMove={onSkyMove} onPointerUp={onSkyUp} onPointerCancel={onSkyCancel} />

      {!tiltOn && (
        <div className="stick-zone" onPointerDown={onStickDown} onPointerMove={onStickMove} onPointerUp={onStickUp} onPointerCancel={onStickUp}>
          <div className="stick-base" ref={baseRef}>
            <div className="stick-knob" ref={knobRef} />
          </div>
        </div>
      )}

      <div className="throttle-strip" ref={stripRef} onPointerDown={onStripDown} onPointerMove={onStripMove} onPointerUp={onStripUp} onPointerCancel={onStripUp}>
        <div className="strip-fill" ref={stripFillRef} />
        <span className="mono">THR</span>
      </div>

      <div className="action-cluster">
        <div className="buttons weapons" ref={weaponsRef}>
          <div className="tbtn-row">
            <button className="tbtn small" aria-label="Fire rocket or missile" onPointerDown={tap('secondary')}>
              MSL
            </button>
            <button className="tbtn small" aria-label="Switch rocket or missile" onPointerDown={tap('switchWeapon')}>
              ⇄
            </button>
          </div>
          <button className="tbtn fire" onPointerDown={fire(true)} onPointerUp={fire(false)} onPointerCancel={fire(false)}>
            FIRE
          </button>
        </div>
        <div className="buttons">
          <button className="tbtn small pill" ref={gearRef} aria-label="Landing gear" onPointerDown={tap('gear')}>
            GEAR
          </button>
          <button className="tbtn boost" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)}>
            BOOST
          </button>
        </div>
      </div>

      <button className="more-btn" aria-label="More controls" onClick={() => setMenu((m) => !m)}>
        ⋯
      </button>
      {menu && (
        <div className="more-menu mono" onPointerDown={(e) => e.stopPropagation()}>
          <button onPointerDown={tap('camera')}>Camera</button>
          <button onPointerDown={tap('gear')}>Gear</button>
          <button onPointerDown={tap('cycleTarget')}>Next target</button>
          <button onClick={() => document.documentElement.classList.toggle('hud-clean')}>Clean view</button>
          <button onClick={() => void toggleTilt()}>{tiltOn ? 'Tilt steering: on' : 'Tilt steering: off'}</button>
          {tiltOn && (
            <button
              onClick={() => {
                tilt.current?.calibrate();
                setTiltMsg('Calibrated.');
              }}
            >
              Calibrate tilt
            </button>
          )}
          {tiltMsg && <p>{tiltMsg}</p>}
          <button className="close" onClick={() => setMenu(false)}>
            Close
          </button>
        </div>
      )}

      {hint && (
        <div className="touch-hint mono">
          Swipe ← → on the sky to roll · two-finger tap hides the HUD · ⋯ for more
        </div>
      )}
    </div>
  );
}
