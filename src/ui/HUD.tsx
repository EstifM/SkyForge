import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';
import type { Telemetry } from '../game/core/Telemetry';

const CAMERA_LABEL: Record<Telemetry['cameraMode'], string> = {
  chase: 'CHASE',
  cockpit: 'COCKPIT',
  overhead: 'OVERHEAD',
  cinematic: 'CINEMATIC',
};

const HUD_COLOR = '#9ff5d0';
const HUD_SHADOW = 'rgba(4, 20, 24, 0.75)';

/** compact: phone layout (no pitch ladder or bank arc). clean: clean-view mode (boresight only). */
function drawHud(ctx: CanvasRenderingContext2D, w: number, h: number, t: Telemetry, compact = false, clean = false) {
  ctx.clearRect(0, 0, w, h);
  const showLadder = !compact && (t.cameraMode === 'chase' || t.cameraMode === 'cockpit');
  ctx.lineWidth = 2;
  ctx.strokeStyle = HUD_COLOR;
  ctx.fillStyle = HUD_COLOR;
  ctx.shadowColor = HUD_SHADOW;
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  ctx.font = '12px "JetBrains Mono", ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'middle';
  const cx = Math.round(w / 2);
  const cy = Math.round(h * (t.cameraMode === 'cockpit' ? 0.5 : 0.44));

  if (showLadder && !t.crashed) {
    // pitch ladder rotated by bank
    const pxPerDeg = h / t.fovDeg;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 170, cy - 150, 340, 300);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate((-t.bank * Math.PI) / 180);
    const base = Math.round(t.pitch / 10) * 10;
    for (let d = base - 30; d <= base + 30; d += 10) {
      if (d < -90 || d > 90) continue;
      const y = Math.round((t.pitch - d) * pxPerDeg);
      const half = d === 0 ? 120 : 52;
      const gap = 26;
      ctx.globalAlpha = d === 0 ? 0.9 : 0.65;
      ctx.beginPath();
      if (d < 0) ctx.setLineDash([6, 5]);
      ctx.moveTo(-half, y);
      ctx.lineTo(-gap, y);
      ctx.moveTo(gap, y);
      ctx.lineTo(half, y);
      if (d !== 0) {
        const tick = d > 0 ? 6 : -6;
        ctx.moveTo(-half, y);
        ctx.lineTo(-half, y + tick);
        ctx.moveTo(half, y);
        ctx.lineTo(half, y + tick);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (d !== 0) {
        ctx.textAlign = 'right';
        ctx.fillText(String(Math.abs(d)), -half - 6, y);
        ctx.textAlign = 'left';
        ctx.fillText(String(Math.abs(d)), half + 6, y);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // boresight "W"
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.lineTo(cx - 5, cy + 7);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 5, cy + 7);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx + 22, cy);
    ctx.stroke();

    // bank arc
    const r = 140;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 1.28, Math.PI * 1.72);
    ctx.stroke();
    for (const a of [-60, -45, -30, -15, 0, 15, 30, 45, 60]) {
      const rad = ((a - 90) * Math.PI) / 180;
      const len = a % 30 === 0 ? 9 : 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
      ctx.lineTo(cx + Math.cos(rad) * (r + len), cy + Math.sin(rad) * (r + len));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const b = ((Math.max(-65, Math.min(65, t.bank)) - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(b) * (r - 2), cy + Math.sin(b) * (r - 2));
    ctx.lineTo(cx + Math.cos(b - 0.04) * (r - 12), cy + Math.sin(b - 0.04) * (r - 12));
    ctx.lineTo(cx + Math.cos(b + 0.04) * (r - 12), cy + Math.sin(b + 0.04) * (r - 12));
    ctx.closePath();
    ctx.fill();
  }

  if (compact && !t.crashed && (t.cameraMode === 'chase' || t.cameraMode === 'cockpit')) {
    // small boresight only, slightly transparent
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy);
    ctx.lineTo(cx - 7, cy);
    ctx.lineTo(cx - 3.5, cy + 5);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 3.5, cy + 5);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx + 16, cy);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (clean) return;

  // heading tape
  const tapeW = Math.min(compact ? 220 : 360, w * 0.6);
  const tx = cx - tapeW / 2;
  const ty = compact ? 22 : 34;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx, ty - 16, tapeW, 40);
  ctx.clip();
  const pxPerHdg = tapeW / 90;
  const start = Math.floor((t.heading - 50) / 5) * 5;
  ctx.textAlign = 'center';
  for (let hd = start; hd <= t.heading + 50; hd += 5) {
    const x = cx + (hd - t.heading) * pxPerHdg;
    const norm = ((hd % 360) + 360) % 360;
    const major = norm % 15 === 0;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, ty);
    ctx.lineTo(Math.round(x) + 0.5, ty + (major ? 9 : 5));
    ctx.stroke();
    if (norm % 30 === 0) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10).padStart(2, '0');
      ctx.fillText(label, x, ty + 18);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(cx, ty - 2);
  ctx.lineTo(cx - 5, ty - 10);
  ctx.lineTo(cx + 5, ty - 10);
  ctx.closePath();
  ctx.fill();
}

export function HUD() {
  const engine = useApp((s) => s.engine);
  const setPaused = useApp((s) => s.setPaused);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const els = useRef<Record<string, HTMLElement | null>>({});
  const reg = (k: string) => (el: HTMLElement | null) => {
    els.current[k] = el;
  };

  useEffect(() => {
    if (!engine) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const cache: Record<string, string> = {};
    const setText = (k: string, v: string) => {
      if (cache[k] === v) return;
      cache[k] = v;
      const el = els.current[k];
      if (el) el.textContent = v;
    };
    const setStyle = (k: string, prop: 'width' | 'height', v: string) => {
      const key = `${k}.${prop}`;
      if (cache[key] === v) return;
      cache[key] = v;
      const el = els.current[k];
      if (el) el.style[prop] = v;
    };
    const setFlag = (k: string, cls: string, on: boolean) => {
      const key = `${k}.${cls}`;
      const v = on ? '1' : '0';
      if (cache[key] === v) return;
      cache[key] = v;
      els.current[k]?.classList.toggle(cls, on);
    };
    let cw = 0;
    let ch = 0;
    return engine.events.on('telemetry', (t) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w !== cw || h !== ch) {
        cw = w;
        ch = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const app = canvas.closest('.app');
      const compact = !!app?.classList.contains('touch');
      drawHud(ctx, w, h, t, compact, compact && document.documentElement.classList.contains('hud-clean'));

      setText('spd', String(Math.round(t.speed * 3.6)));
      setText('alt', String(Math.round(t.altitude)));
      setText('agl', `AGL ${Math.max(0, Math.round(t.agl))}`);
      setText('vs', `V/S ${t.verticalSpeed >= 0 ? '+' : ''}${Math.round(t.verticalSpeed)}`);
      setText('g', `${t.gLoad.toFixed(1)}G`);
      setText('gear', t.gearLocked ? 'GEAR LOCKED' : t.gear >= 0.99 ? 'GEAR DOWN' : t.gear > 0.01 ? 'GEAR ···' : 'GEAR UP');
      setFlag('gear', 'down', t.gear >= 0.99);
      setText('thr', `THR ${Math.round(t.throttle * 100)}%`);
      setText('hdg', String(Math.round(t.heading) % 360).padStart(3, '0'));
      setText('cam', CAMERA_LABEL[t.cameraMode]);
      setStyle('thrBar', 'height', `${Math.round(t.throttle * 100)}%`);
      setStyle('hpBar', 'width', `${Math.round(t.health * 100)}%`);
      setStyle('boostBar', 'width', `${Math.round(t.boost * 100)}%`);
      setFlag('boostBar', 'active', t.boosting);
      setFlag('boostBar', 'super', t.superBoost);
      setText('boostLbl', t.superBoost ? 'BOOST ×2' : 'BOOST');
      setFlag('boostBar', 'low', t.boost < 0.12);
      setFlag('wPull', 'show', t.pullUp);
      setFlag('wStall', 'show', t.stalled);
      setFlag('wBound', 'show', t.boundary > 0);
      setFlag('wCeil', 'show', t.ceiling);
      setFlag('wGround', 'show', t.grounded);
      setFlag('crash', 'show', t.crashed);
      setText('respawn', t.respawnIn > 0 ? `Respawning in ${Math.ceil(t.respawnIn)}` : '');
      setFlag('root', 'cockpit', t.cameraMode === 'cockpit');
      const fog = els.current.cloud;
      if (fog) {
        const o = (Math.round(t.cloud * 20) / 20).toFixed(2);
        if (cache.cloud !== o) {
          cache.cloud = o;
          fog.style.opacity = o;
        }
      }
      const kts = Math.round(t.windSpeed * 1.944);
      setText('wx', `${t.weather.toUpperCase()} · WIND ${String(Math.round(t.windFrom / 10) * 10 || 360).padStart(3, '0')}/${kts}KT`);
      setFlag('root', 'minimal', t.cameraMode === 'cinematic');
    });
  }, [engine]);

  useEffect(() => {
    els.current.root = rootRef.current;
  });

  return (
    <div className="hud" ref={rootRef}>
      <div className="cloud-fog" ref={reg('cloud')} />
      <div className="cockpit-frame" />
      <canvas className="hud-canvas" ref={canvasRef} />
      <div className="hud-hdg mono" ref={reg('hdg')} />

      <div className="hud-left">
        <div className="readout">
          <label>SPD</label>
          <b ref={reg('spd')}>0</b>
          <small>KM/H</small>
        </div>
        <div className="throttle">
          <div className="throttle-track">
            <div className="throttle-fill" ref={reg('thrBar')} />
          </div>
          <span ref={reg('thr')} />
        </div>
      </div>

      <div className="hud-right">
        <div className="readout">
          <label>ALT</label>
          <b ref={reg('alt')}>0</b>
          <small>M</small>
        </div>
        <div className="sub mono" ref={reg('agl')} />
        <div className="sub mono" ref={reg('vs')} />
        <div className="sub mono" ref={reg('g')} />
        <div className="sub mono gear-ind" ref={reg('gear')} />
      </div>

      <div className="hud-bottom-left">
        <div className="bar">
          <label>HULL</label>
          <div className="bar-track">
            <div className="bar-fill hp" ref={reg('hpBar')} />
          </div>
        </div>
        <div className="bar">
          <label ref={reg('boostLbl')}>BOOST</label>
          <div className="bar-track">
            <div className="bar-fill boost" ref={reg('boostBar')} />
          </div>
        </div>
      </div>

      <div className="hud-bottom-right mono">
        <div className="wx" ref={reg('wx')} />
        <span className="cam-label">CAM</span> <span ref={reg('cam')} />
      </div>

      <div className="warnings mono">
        <div className="warn danger" ref={reg('wPull')}>
          PULL UP
        </div>
        <div className="warn danger" ref={reg('wStall')}>
          STALL
        </div>
        <div className="warn" ref={reg('wBound')}>
          LEAVING AREA · TURNING BACK
        </div>
        <div className="warn" ref={reg('wCeil')}>
          ALTITUDE CEILING
        </div>
        <div className="warn info" ref={reg('wGround')}>
          ON GROUND · THROTTLE UP + PULL TO TAKE OFF
        </div>
      </div>

      <div className="crash-overlay mono" ref={reg('crash')}>
        <div>AIRCRAFT LOST</div>
        <small ref={reg('respawn')} />
      </div>

      <button className="hud-pause" aria-label="Pause" onClick={() => setPaused(true)}>
        ❚❚
      </button>
    </div>
  );
}
