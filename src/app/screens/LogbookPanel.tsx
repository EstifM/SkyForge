import { useEffect, useRef, useState } from 'react';
import { POIS } from '../../game/exploration/Discoveries';
import { FEATS } from '../../game/exploration/Feats';
import { MAP_PX, MAP_PX_H, MAP_SCALE, MAP_X0, MAP_Z0 } from '../../game/exploration/MapImage';
import { levelFor, saves } from '../../game/progression/SaveManager';
import { useProfile } from '../../ui/useProfile';
import { useApp } from '../store';

function fmtDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m ${Math.floor(s % 60)}s`;
}

/** Exploration log: chart, discoveries, feats and lifetime stats. */
export function LogbookPanel() {
  const engine = useApp((s) => s.engine);
  const setPanel = useApp((s) => s.setPanel);
  const p = useProfile();
  const mapRef = useRef<HTMLCanvasElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const pois = engine?.exploration.poiList ?? POIS;
  const found = pois.filter((x) => p.discovered.includes(x.id)).length;

  useEffect(() => {
    const c = mapRef.current;
    if (!c || !engine) return;
    const ctx = c.getContext('2d')!;
    c.width = MAP_PX;
    c.height = MAP_PX_H;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(engine.mapCanvas, 0, 0);
    const s = MAP_SCALE;
    ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    for (const poi of pois) {
      const got = p.discovered.includes(poi.id);
      if (poi.hidden && !got) continue;
      const x = Math.round((poi.x - MAP_X0) * s);
      const y = Math.round((poi.z - MAP_Z0) * s);
      ctx.fillStyle = '#04141a';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = got ? (poi.hidden ? '#d38bff' : '#9ff5d0') : '#ffc23d';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(got ? poi.name : '?', x, y - 8);
    }
  }, [engine, pois, p.discovered]);

  return (
    <div className="screen panel-screen">
      <div className="panel wide">
        <header>
          <h2 className="mono">LOGBOOK</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body logbook">
          <div className="logbook-map">
            <canvas ref={mapRef} className="chart" aria-label="Archipelago chart" />
            <div className="stats mono">
              <div>
                <b>LV {levelFor(p.xp)}</b> · {p.xp} XP · {p.credits} CR
              </div>
              <div>Airborne {fmtDuration(p.stats.flightTime)}</div>
              <div>Flown {(p.stats.distance / 1000).toFixed(1)} km</div>
              <div>
                Landings {p.stats.landings} · Crashes {p.stats.crashes}
              </div>
              <div>Courses finished {p.stats.coursesCompleted}</div>
            </div>
          </div>
          <div>
            <h3>
              Discoveries {found}/{pois.length}
            </h3>
            <ul className="log-list">
              {pois.map((poi) => {
                const got = p.discovered.includes(poi.id);
                return (
                  <li key={poi.id} className={got ? 'got' : ''}>
                    <b>{got || !poi.hidden ? poi.name : '???'}</b>
                    <small>{got ? poi.blurb : poi.hidden ? 'A secret location. Explore off the beaten path.' : 'Not yet visited.'}</small>
                  </li>
                );
              })}
            </ul>
            <h3>
              Feats {p.feats.length}/{FEATS.length}
            </h3>
            <ul className="log-list">
              {FEATS.map((f) => (
                <li key={f.id} className={p.feats.includes(f.id) ? 'got' : ''}>
                  <b>{f.name}</b>
                  <small>
                    {f.blurb} · {f.xp} XP
                  </small>
                </li>
              ))}
            </ul>
            <div className="panel-actions">
              {!confirmReset ? (
                <button className="btn ghost small" onClick={() => setConfirmReset(true)}>
                  Reset progress
                </button>
              ) : (
                <button
                  className="btn small danger"
                  onClick={() => {
                    saves.reset();
                    setConfirmReset(false);
                  }}
                >
                  Confirm: erase all progress
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
