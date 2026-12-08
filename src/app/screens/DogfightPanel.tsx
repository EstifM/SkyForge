import { useState } from 'react';
import { DIFFICULTY, ENEMIES, type Difficulty } from '../../game/ai/EnemyTypes';
import { useProfile } from '../../ui/useProfile';
import { useApp } from '../store';

const ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

/** Dogfight briefing: difficulty, enemy roster, best scores, launch. */
export function DogfightPanel() {
  const engine = useApp((s) => s.engine);
  const setPanel = useApp((s) => s.setPanel);
  const setScreen = useApp((s) => s.setScreen);
  const setPaused = useApp((s) => s.setPaused);
  const profile = useProfile();
  const [diff, setDiff] = useState<Difficulty>('normal');

  const start = () => {
    setPanel(null);
    setScreen('flight');
    setPaused(false);
    engine?.startDogfight(diff);
  };

  return (
    <div className="screen panel-screen">
      <div className="panel">
        <header>
          <h2 className="mono">DOGFIGHT</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body">
          <p className="small-text">
            Ironreef has scrambled its fighters over the southern sea. Survive and destroy three escalating waves. You get a partial repair and rearm between
            waves. If you are shot down or crash, the run ends.
          </p>
          <h3>Difficulty</h3>
          <div className="segmented diff-pick" role="radiogroup">
            {ORDER.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={diff === d} className={diff === d ? 'on' : ''} onClick={() => setDiff(d)}>
                {DIFFICULTY[d].label}
                <small>best {profile.bestScores[`dogfight-${d}`] ?? '—'}</small>
              </button>
            ))}
          </div>
          <p className="dim small-text">
            {diff === 'easy' && 'Enemies shoot less accurately, react slower and deal 60% damage. Score ×0.75.'}
            {diff === 'normal' && 'Standard enemy pilots. Score ×1.'}
            {diff === 'hard' && 'Sharper aim, faster reactions, 140% damage and an extra fighter in each wave. Score ×1.5.'}
          </p>
          <h3>Hostiles</h3>
          <ul className="log-list">
            {Object.values(ENEMIES).map((e) => (
              <li key={e.kind} className="got">
                <b>
                  {e.stats.name} · {e.stats.role}
                </b>
                <small>
                  {e.kind === 'gnat' && 'Slow, lightly armoured. Breaks off when damaged.'}
                  {e.kind === 'hound' && 'Fast pursuit fighter. Hunts you with guns and evades when chased.'}
                  {e.kind === 'talon' && 'Heavily armoured ace. Fires guided missiles and dodges hard. Turn sharply to shake a missile.'}{' '}
                  · {e.profile.score} pts
                </small>
              </li>
            ))}
          </ul>
          <h3>Weapons</h3>
          <p className="small-text dim">
            Guns: LMB or K. Rockets / missiles: RMB or L. Switch: G. Next target: T. Hold the target inside the seeker circle until it reads LOCK, then fire a
            missile. Unlocked missiles fly straight.
          </p>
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
