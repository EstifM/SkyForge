import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';

const POOL = 8;

/** Screen-space labels for the next gate, nearby course starts and uncharted places. */
export function WorldMarkers() {
  const engine = useApp((s) => s.engine);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!engine) return;
    const cache: string[] = [];
    return engine.events.on('telemetry', () => {
      const markers = engine.exploration.markers;
      for (let i = 0; i < POOL; i++) {
        const el = refs.current[i];
        if (!el) continue;
        const m = markers[i];
        if (!m.visible) {
          if (cache[i] !== 'hidden') {
            el.style.display = 'none';
            cache[i] = 'hidden';
          }
          continue;
        }
        const dist = m.dist >= 1000 ? `${(m.dist / 1000).toFixed(1)}km` : `${Math.round(m.dist)}m`;
        const text = `${m.label} · ${dist}`;
        // keep labels on screen at the left / right edges
        const edge = m.sx < 0.14 ? ' edge-l' : m.sx > 0.86 ? ' edge-r' : '';
        const key = `${m.kind}|${m.offscreen ? 1 : 0}|${edge}|${text}`;
        if (cache[i] !== key) {
          cache[i] = key;
          el.style.display = '';
          el.className = `wmarker ${m.kind}${m.offscreen ? ' off' : ''}${edge}`;
          el.lastElementChild!.textContent = text;
        }
        el.style.transform = `translate(${(m.sx * 100).toFixed(2)}vw, ${(m.sy * 100).toFixed(2)}vh)`;
      }
    });
  }, [engine]);

  return (
    <div className="wmarkers">
      {Array.from({ length: POOL }, (_, i) => (
        <div
          key={i}
          className="wmarker"
          style={{ display: 'none' }}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          <i />
          <span />
        </div>
      ))}
    </div>
  );
}
