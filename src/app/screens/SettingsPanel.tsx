import type { ReactNode } from 'react';
import { detectQuality } from '../../game/core/GameConfig';
import type { EngineSettings } from '../../game/core/Settings';
import { useApp, useSettings } from '../store';
import { requestTiltPermission } from '../../ui/tilt';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="row">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPanel() {
  const s = useSettings((st) => st.settings);
  const update = useSettings((st) => st.update);
  const reset = useSettings((st) => st.reset);
  const setPanel = useApp((st) => st.setPanel);
  const set = (patch: Partial<EngineSettings>) => update(patch);

  return (
    <div className="screen panel-screen">
      <div className="panel">
        <header>
          <h2 className="mono">SETTINGS</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body">
          <h3>Graphics</h3>
          <Row label="Quality" hint={`Auto picks ${detectQuality().toUpperCase()} on this device. Changing it rebuilds the world.`}>
            <Segmented
              value={s.quality}
              options={[
                ['auto', 'Auto'],
                ['low', 'Low'],
                ['medium', 'Med'],
                ['high', 'High'],
              ]}
              onChange={(quality) => set({ quality })}
            />
          </Row>
          <Row label="Retro pixel filter" hint="Renders the 3D view at lower resolution with crisp pixels. Also improves performance.">
            <Segmented
              value={s.pixelFilter}
              options={[
                [0, 'Off'],
                [2, '2×'],
                [3, '3×'],
              ]}
              onChange={(pixelFilter) => set({ pixelFilter })}
            />
          </Row>
          <Row label="Weather" hint="Dynamic cycles clear → overcast → rain → storm every few minutes. Storms add turbulence and wind drift.">
            <Segmented
              value={s.weather}
              options={[
                ['dynamic', 'Auto'],
                ['clear', 'Clear'],
                ['overcast', 'Cloud'],
                ['rain', 'Rain'],
                ['storm', 'Storm'],
              ]}
              onChange={(weather) => set({ weather })}
            />
          </Row>
          <Row label="Camera shake">
            <input type="checkbox" checked={s.cameraShake} onChange={(e) => set({ cameraShake: e.target.checked })} />
          </Row>

          <h3>Flight</h3>
          <Row label="Invert pitch" hint="Off: W / stick-up climbs. On: classic flight-sim style.">
            <input type="checkbox" checked={s.invertPitch} onChange={(e) => set({ invertPitch: e.target.checked })} />
          </Row>
          <Row label={`Control sensitivity ${s.sensitivity.toFixed(2)}×`}>
            <input type="range" min={0.5} max={1.5} step={0.05} value={s.sensitivity} onChange={(e) => set({ sensitivity: Number(e.target.value) })} />
          </Row>
          <Row
            label="Steering"
            hint={s.steering === 'simple' ? 'Left / right turns the aircraft and levels out when released.' : 'Left / right rolls the aircraft (classic flight controls).'}
          >
            <Segmented
              value={s.steering}
              options={[
                ['simple', 'Simple turns'],
                ['full', 'Full roll'],
              ]}
              onChange={(v) => set({ steering: v })}
            />
          </Row>
          <Row label="Auto-level assist (full roll)" hint="Wings return to level when you release roll.">
            <input type="checkbox" checked={s.autoLevel} onChange={(e) => set({ autoLevel: e.target.checked })} />
          </Row>
          <Row label="Mouse steering" hint="Cursor offset from centre steers the aircraft.">
            <input type="checkbox" checked={s.mouseSteer} onChange={(e) => set({ mouseSteer: e.target.checked })} />
          </Row>

          <h3>Touch</h3>
          <Row label="Touch controls">
            <Segmented
              value={s.touchControls}
              options={[
                ['auto', 'Auto'],
                ['on', 'On'],
                ['off', 'Off'],
              ]}
              onChange={(touchControls) => set({ touchControls })}
            />
          </Row>
          <Row label="Layout" hint="Which side the flight stick sits on.">
            <Segmented
              value={s.touchLayout}
              options={[
                ['stick-left', 'Stick left'],
                ['stick-right', 'Stick right'],
              ]}
              onChange={(touchLayout) => set({ touchLayout })}
            />
          </Row>

          <Row label="Tilt steering" hint="Steer by tilting your phone instead of the stick. Calibrate from the ⋯ menu in flight.">
            <input
              type="checkbox"
              checked={s.tiltSteer}
              onChange={(e) => {
                const on = e.target.checked;
                if (!on) return set({ tiltSteer: false });
                void requestTiltPermission().then((ok) => ok && set({ tiltSteer: true }));
              }}
            />
          </Row>

          <h3>Developer</h3>
          <Row label="Debug overlay" hint="Also toggled with F3 or `">
            <input type="checkbox" checked={s.showDebug} onChange={(e) => set({ showDebug: e.target.checked })} />
          </Row>
          <div className="panel-actions">
            <button className="btn ghost small" onClick={reset}>
              Reset all to defaults
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
