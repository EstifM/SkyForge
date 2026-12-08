import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';
import type { BlipKind } from '../game/exploration/ExplorationManager';
import { MAP_SCALE, MAP_X0, MAP_Z0 } from '../game/exploration/MapImage';

const RANGE = 1800; // metres from centre to rim
const BLIP_COLOR: Record<BlipKind, string> = {
  poi: '#9ff5d0',
  'poi-new': '#ffc23d',
  gate: '#ffb02e',
  start: '#4fe3ff',
  hostile: '#ff4d3d',
  friendly: '#5dff8a',
};

/** Heading-up radar drawn over the archipelago chart. */
export function Radar() {
  const engine = useApp((s) => s.engine);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!engine) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const map = engine.mapCanvas;
    const s = MAP_SCALE;
    let frame = 0;
    return engine.events.on('telemetry', (t) => {
      // the radar refreshes at 30 Hz; it does not need every frame
      if (++frame % 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = canvas.clientWidth;
      if (canvas.width !== Math.round(size * dpr)) {
        canvas.width = canvas.height = Math.round(size * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const R = size / 2;
      const k = (R - 2) / RANGE; // metres → px
      const h = (t.heading * Math.PI) / 180;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(R, R, R - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#0e3456';
      ctx.fillRect(0, 0, size, size);
      ctx.translate(R, R);
      ctx.rotate(-h);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.85;
      ctx.save();
      ctx.scale(k / s, k / s);
      ctx.drawImage(map, -(t.x - MAP_X0) * s, -(t.z - MAP_Z0) * s);
      ctx.restore();
      ctx.globalAlpha = 1;

      // blips
      for (const b of engine.exploration.blips) {
        let dx = (b.x - t.x) * k;
        let dz = (b.z - t.z) * k;
        const d = Math.hypot(dx, dz);
        const edge = R - 6;
        if (d > edge) {
          if (b.kind !== 'gate' && b.kind !== 'hostile' && b.kind !== 'friendly') continue;
          dx *= edge / d;
          dz *= edge / d;
        }
        ctx.fillStyle = '#04141a';
        ctx.fillRect(Math.round(dx) - 4, Math.round(dz) - 4, 8, 8);
        ctx.fillStyle = BLIP_COLOR[b.kind];
        ctx.fillRect(Math.round(dx) - 3, Math.round(dz) - 3, 6, 6);
      }
      // hostiles: red, drawn last so they sit on top
      for (const b of engine.combat.blips) {
        let dx = (b.x - t.x) * k;
        let dz = (b.z - t.z) * k;
        const d = Math.hypot(dx, dz);
        const edge = R - 6;
        if (d > edge) {
          dx *= edge / d;
          dz *= edge / d;
        }
        const sz = b.kind === 'enemy' ? 4 : 3;
        ctx.fillStyle = '#04141a';
        ctx.fillRect(Math.round(dx) - sz - 1, Math.round(dz) - sz - 1, sz * 2 + 2, sz * 2 + 2);
        ctx.fillStyle = b.kind === 'enemy' ? '#ff3b2f' : '#ff8a3d';
        ctx.fillRect(Math.round(dx) - sz, Math.round(dz) - sz, sz * 2, sz * 2);
      }
      // north marker
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(0, -(R - 9));
      ctx.rotate(h);
      ctx.fillText('N', 0, 0);
      ctx.restore();
      ctx.restore();

      // range ring + player
      ctx.strokeStyle = 'rgba(159,245,208,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(R, R, R / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(159,245,208,0.8)';
      ctx.beginPath();
      ctx.arc(R, R, R - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(R, R - 7);
      ctx.lineTo(R - 5, R + 5);
      ctx.lineTo(R, R + 2);
      ctx.lineTo(R + 5, R + 5);
      ctx.closePath();
      ctx.fill();
    });
  }, [engine]);

  return <canvas className="radar" ref={ref} aria-label="Radar" />;
}
