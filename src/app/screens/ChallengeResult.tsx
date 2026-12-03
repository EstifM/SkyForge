import { formatTime } from '../../ui/format';
import { useApp } from '../store';
import { MedalIcon } from './ChallengesPanel';

/** Course finished / failed modal with Retry, Free flight and Menu. */
export function ChallengeResult() {
  const r = useApp((s) => s.result);
  const engine = useApp((s) => s.engine);
  const setResult = useApp((s) => s.setResult);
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
        <h2 className="mono">{r.failed ? 'COURSE FAILED' : 'COURSE COMPLETE'}</h2>
        <div className="result-name">{r.name}</div>
        {r.failed ? (
          <p className="mono dim">Run ended: {r.reason}.</p>
        ) : (
          <div className="result-body mono">
            <div className="result-time">
              <MedalIcon medal={r.medal} /> {formatTime(r.time)}
            </div>
            <div>{r.medal ? `${r.medal.toUpperCase()} MEDAL` : `No medal · bronze is ${formatTime(r.par.bronze)}`}</div>
            {r.newBest && r.prevBest !== undefined && <div className="good">New best (was {formatTime(r.prevBest)})</div>}
            {r.newBest && r.prevBest === undefined && <div className="good">First completion</div>}
            <div>{r.xp > 0 ? `+${r.xp} XP  +${r.credits} CR` : 'No new reward: improve your medal to earn more.'}</div>
          </div>
        )}
        <nav className="menu-buttons">
          <button
            className="btn primary"
            autoFocus
            onClick={() => {
              close();
              engine?.retryCourse(r.courseId);
            }}
          >
            Retry
          </button>
          <button className="btn" onClick={close}>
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
