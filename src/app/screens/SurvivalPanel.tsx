import { survivalWave } from '../../game/combat/CombatManager';
import { ENEMIES } from '../../game/ai/EnemyTypes';
import { useProfile } from '../../ui/useProfile';
import { useApp } from '../store';

const PREVIEW = [1, 3, 5, 8];

/** Survival briefing: endless escalating waves. */
export function SurvivalPanel() {
  const engine = useApp((s) => s.engine);
  const setPanel = useApp((s) => s.setPanel);
  const setScreen = useApp((s) => s.setScreen);
  const setPaused = useApp((s) => s.setPaused);
  const profile = useProfile();

  const start = () => {
    setPanel(null);
    setScreen('flight');
    setPaused(false);
    engine?.startSurvival();
  };

  return (
    <div className="screen panel-screen">
      <div className="panel">
        <header>
          <h2 className="mono">SURVIVAL</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body">
          <p className="small-text">
            Endless waves over the southern sea. Every wave brings more and tougher fighters. Their guns hit 7% harder each wave, and from wave 7 the pilots
            fly like aces. You get a small repair and rearm between waves. There is no landing, and the run ends when you go down.
          </p>
          <p className="mono small-text">
            Best score {profile.bestScores.survival ?? '—'} · best wave {profile.stats.survivalBestWave || '—'}
          </p>
          <h3>What to expect</h3>
          <ul className="log-list">
            {PREVIEW.map((n) => {
              const list = survivalWave(n);
              const counts = list.reduce<Record<string, number>>((m, k) => ((m[ENEMIES[k].name] = (m[ENEMIES[k].name] ?? 0) + 1), m), {});
              return (
                <li key={n} className="got">
                  <b>Wave {n}</b>
                  <small>{Object.entries(counts).map(([k, v]) => `${v}× ${k}`).join(' · ')}</small>
                </li>
              );
            })}
          </ul>
          <p className="dim small-text">Rewards: kill XP and credits as you score, plus 40 XP and 30 CR for every wave cleared.</p>
          <div className="panel-actions">
            <button className="btn primary" onClick={start} autoFocus>
              Launch
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
