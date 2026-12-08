import { MISSIONS } from '../../game/missions/MissionDefs';
import { formatTime } from '../../ui/format';
import { useApp } from '../store';

/** Mission complete / failed screen. */
export function MissionResultScreen() {
  const r = useApp((s) => s.missionResult);
  const engine = useApp((s) => s.engine);
  const setResult = useApp((s) => s.setMissionResult);
  const setPaused = useApp((s) => s.setPaused);
  const setScreen = useApp((s) => s.setScreen);
  if (!r) return null;
  const close = () => {
    setResult(null);
    setPaused(false);
  };

  return (
    <div className="screen pause">
      <div className="menu-card small result">
        <h2 className="mono">{r.success ? 'MISSION COMPLETE' : 'MISSION FAILED'}</h2>
        <div className="result-name">{r.name}</div>
        <div className="result-body mono">
          {!r.success && <div className="bad">{r.reason}</div>}
          <div className="result-time">{formatTime(r.time)}</div>
          {r.success && r.newBest && r.best !== null && <div className="good">New best time (was {formatTime(r.best)})</div>}
          <div>Kills {r.kills}</div>
          {r.success ? (
            <div className="good">
              +{r.xp} XP · +{r.credits} CR{r.first ? ' · first completion' : ' · replay reward'}
            </div>
          ) : (
            <div>Kill rewards were banked as you scored them.</div>
          )}
          {r.next && <div>Unlocked: {MISSIONS[r.next].name}</div>}
        </div>
        <nav className="menu-buttons">
          {r.next ? (
            <button
              className="btn primary"
              autoFocus
              onClick={() => {
                close();
                engine?.startMission(r.next!);
              }}
            >
              Next mission
            </button>
          ) : null}
          <button
            className={`btn${r.next ? '' : ' primary'}`}
            autoFocus={!r.next}
            onClick={() => {
              close();
              engine?.startMission(r.id);
            }}
          >
            {r.success ? 'Fly again' : 'Retry'}
          </button>
          <button
            className="btn"
            onClick={() => {
              close();
              engine?.startFlight();
            }}
          >
            Free flight
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              close();
              setScreen('menu');
              engine?.enterAttract();
            }}
          >
            Menu
          </button>
        </nav>
      </div>
    </div>
  );
}
