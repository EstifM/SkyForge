import { ProfileChip } from '../../ui/ProfileChip';
import { useApp } from '../store';

export function MainMenu() {
  const engine = useApp((s) => s.engine);
  const setScreen = useApp((s) => s.setScreen);
  const setPanel = useApp((s) => s.setPanel);
  const setPaused = useApp((s) => s.setPaused);

  const fly = () => {
    setPaused(false);
    setScreen('flight');
    engine?.startFlight();
  };

  return (
    <div className="screen menu">
      <div className="menu-card">
        <div className="logo big">
          SKY<span>FORGE</span>
        </div>
        <p className="tagline mono">Aerial adventure · Kahu Archipelago</p>
        <ProfileChip />
        <nav className="menu-buttons">
          <button className="btn primary" onClick={fly} autoFocus>
            Free Flight
          </button>
          <button className="btn" onClick={() => setPanel('missions')}>
            Missions
          </button>
          <button className="btn" onClick={() => setPanel('dogfight')}>
            Dogfight
          </button>
          <button className="btn" onClick={() => setPanel('survival')}>
            Survival
          </button>
          <button className="btn" onClick={() => setPanel('hangar')}>
            Hangar
          </button>
          <button className="btn" onClick={() => setPanel('challenges')}>
            Challenges
          </button>
          <button className="btn" onClick={() => setPanel('logbook')}>
            Logbook
          </button>
          <button className="btn" onClick={() => setPanel('controls')}>
            Controls
          </button>
          <button className="btn" onClick={() => setPanel('settings')}>
            Settings
          </button>
        </nav>
        <p className="build mono dim">
          Milestone 4 build: free flight, exploration, ring courses, missions, Dogfight, Survival and the hangar. Sound and final polish come in Milestone 5.
        </p>
      </div>
    </div>
  );
}
