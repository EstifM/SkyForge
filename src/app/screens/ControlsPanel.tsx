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
    const bind = (code: string) => {
      const next = { ...bindings };
      // a key can only drive one action: remove it elsewhere
      for (const a of Object.keys(next) as ActionName[]) next[a] = next[a].filter((c) => c !== code);
      const list = [...next[listening.action]];
      list[listening.slot] = code;
      next[listening.action] = list.filter(Boolean);
      update({ bindings: next });
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape' || listening.action === 'pause') bind(e.code);
      setListening(null);
    };
    // mouse buttons can be bound too (the click that opened listening has already finished)
    const onMouse = (e: MouseEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      bind(`Mouse${e.button}`);
      setListening(null);
    };
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onMouse, true);
    window.addEventListener('contextmenu', noMenu, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onMouse, true);
      // let the trailing contextmenu of a right-click bind be swallowed first
      setTimeout(() => window.removeEventListener('contextmenu', noMenu, true), 50);
    };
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
            <h3>Keyboard &amp; mouse · click a key to rebind, then press a key or mouse button</h3>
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
              <li>Left stick: pitch / turn</li>
              <li>Right stick: yaw (left-right) · throttle (up-down)</li>
              <li>RT: guns · LT: rocket / missile</li>
              <li>X: switch rocket / missile · B: next target</li>
              <li>A: afterburner · LB / RB: barrel roll</li>
              <li>D-pad down: landing gear</li>
              <li>Y: camera · Start: pause</li>
            </ul>
            <h3>Touch</h3>
            <ul className="mono list">
              <li>Drag anywhere on the stick side to steer</li>
              <li>Throttle lever: drag up / down</li>
              <li>BOOST: hold for afterburner</li>
              <li>⟲ ⟳: barrel rolls · GEAR: landing gear</li>
              <li>FIRE, MSL, ⇄, TGT: weapons (combat only)</li>
            </ul>
            <h3>Tips</h3>
            <ul className="mono list">
              <li>Simple steering (default): left / right turns the aircraft. Pull up while turning to turn harder. Settings → Steering switches to full roll.</li>
              <li>Climbing bleeds speed; a steep slow climb stalls.</li>
              <li>To land: line up with the runway, slow down and descend gently. The gear drops automatically (or press B). Landing without gear is a crash. There is no landing in Dogfight or Survival.</li>
              <li>Roll slowly along the runway to rearm and repair, then throttle up and pull to take off.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
