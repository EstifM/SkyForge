import { DIFFICULTY } from '../../game/ai/EnemyTypes';
import { formatTime } from '../../ui/format';
import { useApp } from '../store';

/** Dogfight game-over / victory screen. */
export function DogfightResultScreen() {
  const r = useApp((s) => s.dogfightResult);
  const engine = useApp((s) => s.engine);
  const setResult = useApp((s) => s.setDogfightResult);
  const setPaused = useApp((s) => s.setPaused);
  const setScreen = useApp((s) => s.setScreen);
  if (!r) return null;

  return (
    <div className="screen pause">
      <div className="menu-card small result">
        <h2 className="mono">{r.won ? 'VICTORY' : r.mode === 'survival' ? 'RUN OVER' : 'SHOT DOWN'}</h2>
        <div className="result-name">{r.mode === 'survival' ? 'Survival' : `Dogfight · ${DIFFICULTY[r.difficulty].label}`}</div>
        <div className="result-body mono">
          <div className="result-time">{r.score.toLocaleString()}</div>
          {r.newBest ? <div className="good">New best score{r.best !== undefined ? ` (was ${r.best})` : ''}</div> : <div>Best {r.best}</div>}
          <div>
            {r.waveTotal ? `Waves ${r.waves}/${r.waveTotal}` : `Waves cleared ${r.waves}`} · Kills {r.kills} · Time {formatTime(r.time)}
          </div>
          <div>Gun accuracy {Math.round(r.accuracy * 100)}%</div>
          <div>
            {r.mode === 'survival'
              ? `Wave rewards +${r.xp} XP +${r.credits} CR`
              : r.won
                ? `Victory bonus +${r.xp} XP +${r.credits} CR`
                : 'Kill rewards were banked as you scored them.'}
          </div>
        </div>
        <nav className="menu-buttons">
          <button
            className="btn primary"
            autoFocus
            onClick={() => {
              setResult(null);
              setPaused(false);
              if (r.mode === 'survival') engine?.startSurvival();
              else engine?.startDogfight(r.difficulty);
            }}
          >
            Fly again
          </button>
          <button
            className="btn"
            onClick={() => {
              setResult(null);
              setPaused(false);
              engine?.startFlight();
            }}
          >
            Free flight
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              setResult(null);
              setPaused(false);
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
