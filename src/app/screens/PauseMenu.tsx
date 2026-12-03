import { useApp } from '../store';

export function PauseMenu() {
  const engine = useApp((s) => s.engine);
  const setPaused = useApp((s) => s.setPaused);
  const setPanel = useApp((s) => s.setPanel);
  const setScreen = useApp((s) => s.setScreen);
  const courseId = engine?.exploration.activeCourseId ?? null;

  return (
    <div className="screen pause">
      <div className="menu-card small">
        <h2 className="mono">PAUSED</h2>
        <nav className="menu-buttons">
          <button className="btn primary" autoFocus onClick={() => setPaused(false)}>
            Resume
          </button>
          {courseId ? (
            <>
              <button
                className="btn"
                onClick={() => {
                  engine?.retryCourse(courseId);
                  setPaused(false);
                }}
              >
                Restart course
              </button>
              <button
                className="btn"
                onClick={() => {
                  engine?.exploration.abandonCourse();
                  setPaused(false);
                }}
              >
                Abandon course
              </button>
            </>
          ) : (
            <button
              className="btn"
              onClick={() => {
                engine?.startFlight();
                setPaused(false);
              }}
            >
              Restart flight
            </button>
          )}
          <button className="btn" onClick={() => setPanel('logbook')}>
            Logbook
          </button>
          <button className="btn" onClick={() => setPanel('controls')}>
            Controls
          </button>
          <button className="btn" onClick={() => setPanel('settings')}>
            Settings
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              setPaused(false);
              setScreen('menu');
              engine?.enterAttract();
            }}
          >
            Quit to menu
          </button>
        </nav>
      </div>
    </div>
  );
}
