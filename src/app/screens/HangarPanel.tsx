import { useState } from 'react';
import {
  AIRCRAFT,
  AIRCRAFT_ORDER,
  buildAircraft,
  MAX_UPGRADE,
  ratings,
  UPGRADE_INFO,
  UPGRADE_KINDS,
  upgradeCost,
  type AircraftId,
} from '../../game/aircraft/AircraftRoster';
import { saves } from '../../game/progression/SaveManager';
import { AircraftPreview } from '../../ui/AircraftPreview';
import { useProfile } from '../../ui/useProfile';
import { useApp } from '../store';

function Bar({ label, value, base }: { label: string; value: number; base: number }) {
  return (
    <div className="stat-bar">
      <span>{label}</span>
      <div className="stat-track">
        <div className="stat-base" style={{ width: `${Math.round(base * 100)}%` }} />
        <div className="stat-up" style={{ left: `${Math.round(base * 100)}%`, width: `${Math.max(0, Math.round((value - base) * 100))}%` }} />
      </div>
    </div>
  );
}

/** Hangar: view, buy and select aircraft, and buy engine / armour / weapon upgrades. */
export function HangarPanel() {
  const setPanel = useApp((s) => s.setPanel);
  const profile = useProfile();
  const level = saves.level;
  const [view, setView] = useState<AircraftId>(profile.hangar.selected);
  const def = AIRCRAFT[view];
  const owned = profile.hangar.owned.includes(view);
  const selected = profile.hangar.selected === view;
  const up = saves.upgradesFor(view);
  const built = buildAircraft(view, up);
  const base = buildAircraft(view, { engine: 0, armor: 0, weapons: 0 });
  const r = ratings(built.stats, built.loadout);
  const r0 = ratings(base.stats, base.loadout);
  const blocker = saves.buyBlocker(view);

  return (
    <div className="screen panel-screen">
      <div className="panel wide">
        <header>
          <h2 className="mono">HANGAR</h2>
          <span className="mono hangar-cr">{profile.credits} CR · LV {level}</span>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body hangar">
          <div className="segmented hangar-tabs" role="tablist">
            {AIRCRAFT_ORDER.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>
                {AIRCRAFT[id].stats.name.split(' ')[1]}
                <small>{profile.hangar.selected === id ? 'flying' : profile.hangar.owned.includes(id) ? 'owned' : `${AIRCRAFT[id].cost} CR`}</small>
              </button>
            ))}
          </div>
          <div className="hangar-main">
            <AircraftPreview id={view} />
            <div className="hangar-info">
              <h3>
                {def.stats.name} · {def.stats.role}
              </h3>
              <p className="small-text">{def.blurb}</p>
              <Bar label="Speed" value={r.speed} base={r0.speed} />
              <Bar label="Agility" value={r.agility} base={r0.agility} />
              <Bar label="Armour" value={r.armor} base={r0.armor} />
              <Bar label="Firepower" value={r.firepower} base={r0.firepower} />
              <p className="dim small-text mono">
                Top {Math.round(built.stats.maxSpeed * 3.6)} km/h · boost {Math.round(built.stats.boostSpeed * 3.6)} km/h · hull {built.stats.maxHealth} · guns{' '}
                {built.loadout.guns} · rockets {built.loadout.rockets} · missiles {built.loadout.missiles}
              </p>
              <div className="panel-actions">
                {owned ? (
                  <button className="btn primary" disabled={selected} onClick={() => saves.selectAircraft(view)}>
                    {selected ? 'Selected' : 'Fly this aircraft'}
                  </button>
                ) : (
                  <button className="btn primary" disabled={!!blocker} onClick={() => saves.buyAircraft(view)}>
                    Buy for {def.cost} CR
                  </button>
                )}
                {!owned && blocker === 'level' && <span className="dim small-text"> Requires pilot level {def.level}</span>}
                {!owned && blocker === 'credits' && <span className="dim small-text"> Need {def.cost - profile.credits} more CR</span>}
              </div>
            </div>
          </div>
          <h3>Upgrades</h3>
          {!owned && <p className="dim small-text">Buy this aircraft to upgrade it.</p>}
          <ul className="log-list upgrades">
            {UPGRADE_KINDS.map((k) => {
              const cost = upgradeCost(def, k, up[k]);
              const can = owned && cost !== null && profile.credits >= cost;
              return (
                <li key={k} className={up[k] > 0 ? 'got' : ''}>
                  <b>
                    {UPGRADE_INFO[k].name}{' '}
                    <span className="pips">
                      {Array.from({ length: MAX_UPGRADE }, (_, i) => (
                        <i key={i} className={i < up[k] ? 'on' : ''} />
                      ))}
                    </span>
                  </b>
                  <small>{UPGRADE_INFO[k].effect}</small>
                  <button className="btn small" disabled={!can} onClick={() => saves.buyUpgrade(view, k)}>
                    {cost === null ? 'Maxed' : `Upgrade · ${cost} CR`}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="dim small-text">Earn credits from discoveries, courses, kills, missions, Dogfight and Survival. Upgrades apply the next time you take off.</p>
        </div>
      </div>
    </div>
  );
}
