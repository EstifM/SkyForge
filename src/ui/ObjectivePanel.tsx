import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';
import { formatTime } from './format';


/** Active course readout: name, gate count, running time and personal best. */
export function ObjectivePanel() {
  const engine = useApp((s) => s.engine);
  const root = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const gate = useRef<HTMLSpanElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const best = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!engine) return;
    let last = '';
    return engine.events.on('telemetry', () => {
      const o = engine.exploration.objective;
      const show = o.state !== 'free';
      root.current!.style.display = show ? '' : 'none';
      if (!show) {
        last = '';
        return;
      }
      const head = `${o.name}|${o.state}|${o.gate}|${o.best}`;
      if (head !== last) {
        last = head;
        name.current!.textContent = o.name;
        gate.current!.textContent = o.state === 'armed' ? 'FLY THROUGH START' : `GATE ${o.gate}/${o.total}`;
        best.current!.textContent = `GOLD ${formatTime(o.gold)}${o.best !== null ? ` · BEST ${formatTime(o.best)}` : ''}`;
      }
      time.current!.textContent = formatTime(o.time);
    });
  }, [engine]);

  return (
    <div className="objective mono" ref={root} style={{ display: 'none' }}>
      <div className="objective-name" ref={name} />
      <div className="objective-row">
        <span ref={gate} />
        <span className="objective-time" ref={time} />
      </div>
      <div className="objective-best" ref={best} />
    </div>
  );
}
