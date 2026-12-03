import { MEDAL_RANK, type Medal } from '../../game/progression/SaveManager';
import { formatTime } from '../../ui/format';
import { useProfile } from '../../ui/useProfile';
import { useApp } from '../store';

const MEDALS: Medal[] = ['gold', 'silver', 'bronze'];

export function MedalIcon({ medal }: { medal: Medal | null | undefined }) {
  return <span className={`medal ${medal ?? 'none'}`} aria-label={medal ?? 'no medal'} />;
}

/** Ring-course list with par times, personal bests and a launch button. */
export function ChallengesPanel() {
  const engine = useApp((s) => s.engine);
  const setPanel = useApp((s) => s.setPanel);
  const setScreen = useApp((s) => s.setScreen);
  const setPaused = useApp((s) => s.setPaused);
  const profile = useProfile();
  const courses = engine?.exploration.courseList ?? [];

  const fly = (id: string) => {
    setPanel(null);
    setScreen('flight');
    setPaused(false);
    engine?.startCourse(id);
  };

  return (
    <div className="screen panel-screen">
      <div className="panel wide">
        <header>
          <h2 className="mono">CHALLENGES</h2>
          <button className="btn ghost small" onClick={() => setPanel(null)}>
            Close
          </button>
        </header>
        <div className="panel-body">
          <p className="dim small-text">
            Ring courses start the moment you fly through the cyan start ring. You can also find the rings in free flight. Crashing ends the run. Rewards are paid
            once per medal tier: beat your medal to earn more.
          </p>
          <div className="course-list">
            {courses.map((c) => {
              const medal = profile.medals[c.def.id];
              const best = profile.bestTimes[c.def.id];
              return (
                <div className="course-card" key={c.def.id}>
                  <div className="course-head">
                    <MedalIcon medal={medal} />
                    <div>
                      <div className="course-name">{c.def.name}</div>
                      <div className={`diff mono ${c.def.difficulty}`}>
                        {c.def.difficulty} · {c.gates.length} rings · {(c.length / 1000).toFixed(1)} km
                      </div>
                    </div>
                  </div>
                  <p className="course-blurb">{c.def.blurb}</p>
                  <div className="pars mono">
                    {MEDALS.map((m) => (
                      <span key={m} className={medal && MEDAL_RANK[medal] >= MEDAL_RANK[m] ? 'got' : ''}>
                        <MedalIcon medal={m} /> {formatTime(c.par[m])} · {c.rewards[m].xp} XP
                      </span>
                    ))}
                  </div>
                  <div className="course-foot mono">
                    <span>BEST {best !== undefined ? formatTime(best) : '—'}</span>
                    <button className="btn primary small" onClick={() => fly(c.def.id)}>
                      Fly
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
