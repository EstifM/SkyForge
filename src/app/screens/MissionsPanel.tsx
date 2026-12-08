import { useState } from 'react';
import { MISSION_ORDER, MISSIONS, type MissionId } from '../../game/missions/MissionDefs';
import { formatTime } from '../../ui/format';
import { useProfile } from '../../ui/useProfile';
import { AIRCRAFT } from '../../game/aircraft/AircraftRoster';
import { useApp } from '../store';

/** Mission list with briefing, objectives, rewards and launch. */
export function MissionsPanel() {
  const engine = useApp((s) => s.engine);
  const setPanel = useApp((s) => s.setPanel);
  const setScreen = useApp((s) => s.setScreen);
  const setPaused = useApp((s) => s.setPaused);
  const profile = useProfile();
  const unlocked = (id: MissionId) => engine?.missions.isUnlocked(id) ?? id === 'patrol';
  const firstOpen = MISSION_ORDER.find((id) => unlocked(id) && !profile.missions[id]?.completed) ?? 'patrol';
  const [pick, setPick] = useState<MissionId>(firstOpen);
  const def = MISSIONS[pick];
  const rec = profile.missions[pick];
  const open = unlocked(pick);

  const start = () => {
    setPanel(null);
    setScreen('flight');
    setPaused(false);
    engine?.startMission(pick);
  };

  return (
    <div className="screen panel-screen">
      <div className="panel wide">
        <header>
          <h2 className="mono">MISSIONS</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body missions">
          <ul className="mission-list">
            {MISSION_ORDER.map((id, i) => {
              const r = profile.missions[id];
              const ok = unlocked(id);
              return (
                <li key={id}>
                  <button type="button" className={`${pick === id ? 'on' : ''}${ok ? '' : ' locked'}`} onClick={() => setPick(id)}>
                    <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                    <b>{MISSIONS[id].name}</b>
                    <small>{!ok ? 'Locked' : r?.completed ? '✓ Complete' : 'New'}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mission-brief">
            <h3>
              {def.name} · <span className="dim">{def.type}</span>
            </h3>
            <p className="small-text">{def.brief}</p>
            <h3>Objectives</h3>
            <ol className="small-text objectives-list">
              {def.objectives.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ol>
            <p className="small-text mono">
              Reward: {def.reward.xp} XP · {def.reward.credits} CR{rec?.completed ? ' (replays pay 25%)' : ''}
              {rec?.bestTime != null ? ` · best ${formatTime(rec.bestTime)}` : ''}
            </p>
            <p className="dim small-text">
              Flying the {AIRCRAFT[profile.hangar.selected].stats.name}. A crash or shoot-down fails the mission.
            </p>
            <div className="panel-actions">
              <button className="btn primary" disabled={!open} onClick={start} autoFocus>
                {open ? 'Launch mission' : 'Complete the previous mission first'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
