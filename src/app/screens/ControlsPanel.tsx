import { useEffect, useState } from 'react';
import { ACTION_LABELS, DEFAULT_BINDINGS, keyLabel, type ActionName } from '../../game/core/Settings';
import { useApp, useSettings } from '../store';

export function ControlsPanel() {
  const bindings = useSettings((s) => s.settings.bindings);
  const update = useSettings((s) => s.update);
  const setPanel = useApp((s) => s.setPanel);
  const [listening, setListening] = useState<{ action: ActionName; slot: number } | null>(null);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape' || listening.action === 'pause') {
        const next = { ...bindings };
        // a key can only drive one action: remove it elsewhere
        for (const a of Object.keys(next) as ActionName[]) next[a] = next[a].filter((c) => c !== e.code);
        const list = [...next[listening.action]];
        list[listening.slot] = e.code;
        next[listening.action] = list.filter(Boolean);
        update({ bindings: next });
      }
      setListening(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listening, bindings, update]);

  return (
    <div className="screen panel-screen">
      <div className="panel wide">
        <header>
          <h2 className="mono">CONTROLS</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body controls-grid">
          <section>
            <h3>Keyboard · click a key to rebind</h3>
            <table className="bindings">
              <tbody>
                {(Object.keys(ACTION_LABELS) as ActionName[]).map((a) => (
                  <tr key={a}>
                    <td>{ACTION_LABELS[a]}</td>
                    {[0, 1].map((slot) => (
                      <td key={slot}>
                        <button
                          className={`key ${listening?.action === a && listening.slot === slot ? 'listening' : ''}`}
                          onClick={() => setListening({ action: a, slot })}
                        >
                          {listening?.action === a && listening.slot === slot ? 'press…' : bindings[a][slot] ? keyLabel(bindings[a][slot]) : '—'}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn ghost small" onClick={() => update({ bindings: DEFAULT_BINDINGS })}>
              Reset key bindings
            </button>
          </section>
          <section>
            <h3>Gamepad</h3>
            <ul className="mono list">
              <li>Left stick: pitch / roll</li>
              <li>Right stick: yaw</li>
              <li>RT / LT: throttle up / down</li>
              <li>A: afterburner</li>
              <li>LB / RB: barrel roll</li>
              <li>Y: camera · Start: pause</li>
            </ul>
            <h3>Touch</h3>
            <ul className="mono list">
              <li>Drag anywhere on the stick side to steer</li>
              <li>Throttle lever: drag up / down</li>
              <li>BOOST: hold for afterburner</li>
              <li>⟲ ⟳: barrel rolls</li>
            </ul>
            <h3>Tips</h3>
            <ul className="mono list">
              <li>Bank, then pull up to turn hard.</li>
              <li>Climbing bleeds speed; a steep slow climb stalls.</li>
              <li>Land gently on the runway or flat ground, then throttle up and pull to take off.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
