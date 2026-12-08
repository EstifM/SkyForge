import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';
import { formatTime } from './format';

/** In-flight mission objective: name, current objective, progress, timer and warnings. */
export function MissionPanel() {
  const engine = useApp((s) => s.engine);
  const root = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const warn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!engine) return;
    const cache: Record<string, string> = {};
    const set = (el: HTMLElement | null, k: string, v: string) => {
      if (!el || cache[k] === v) return;
      cache[k] = v;
      el.textContent = v;
    };
    return engine.events.on('telemetry', () => {
      const o = engine.missions.objective;
      const show = o.active ? '' : 'none';
      if (cache.show !== show) {
        cache.show = show;
        root.current!.style.display = show;
      }
      if (!o.active) return;
      set(name.current, 'name', `${o.name.toUpperCase()} · ${o.step}/${o.steps}`);
      set(text.current, 'text', o.text);
      set(progress.current, 'progress', o.progress);
      set(time.current, 'time', formatTime(o.time));
      set(warn.current, 'warn', o.warning);
      warn.current!.style.display = o.warning ? '' : 'none';
    });
  }, [engine]);

  return (
    <div className="objective mission mono" ref={root} style={{ display: 'none' }}>
      <div className="objective-name" ref={name} />
      <div className="mission-text" ref={text} />
      <div className="objective-row">
        <span ref={progress} />
        <span className="objective-time" ref={time} />
      </div>
      <div className="mission-warn" ref={warn} style={{ display: 'none' }} />
    </div>
  );
}
