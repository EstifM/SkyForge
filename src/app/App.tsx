import { useEffect } from 'react';
import { isTouchDevice } from '../game/core/GameConfig';
import { Banners } from '../ui/Banners';
import { DebugOverlay } from '../ui/DebugOverlay';
import { HUD } from '../ui/HUD';
import { MobileControls } from '../ui/MobileControls';
import { Notices } from '../ui/Notices';
import { ObjectivePanel } from '../ui/ObjectivePanel';
import { Radar } from '../ui/Radar';
import { WorldMarkers } from '../ui/WorldMarkers';
import { GameView } from './GameView';
import { ChallengeResult } from './screens/ChallengeResult';
import { ChallengesPanel } from './screens/ChallengesPanel';
import { ControlsPanel } from './screens/ControlsPanel';
import { LogbookPanel } from './screens/LogbookPanel';
import { LoadingScreen } from './screens/LoadingScreen';
import { MainMenu } from './screens/MainMenu';
import { PauseMenu } from './screens/PauseMenu';
import { SettingsPanel } from './screens/SettingsPanel';
import { useApp, useSettings } from './store';

export default function App() {
  const screen = useApp((s) => s.screen);
  const paused = useApp((s) => s.paused);
  const panel = useApp((s) => s.panel);
  const ready = useApp((s) => s.ready);
  const result = useApp((s) => s.result);
  const showDebug = useSettings((s) => s.settings.showDebug);
  const touchPref = useSettings((s) => s.settings.touchControls);
  const showTouch = touchPref === 'on' || (touchPref === 'auto' && isTouchDevice());

  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', prevent);
    return () => document.removeEventListener('gesturestart', prevent);
  }, []);

  return (
    <div className={`app${showTouch && screen === 'flight' ? ' touch' : ''}`}>
      <GameView />
      {!ready && <LoadingScreen />}
      {ready && screen === 'menu' && !panel && <MainMenu />}
      {ready && screen === 'flight' && (
        <>
          <WorldMarkers />
          <HUD />
          <Radar />
          <ObjectivePanel />
          <Banners />
          <Notices />
          {showTouch && !paused && <MobileControls />}
          {paused && !panel && !result && <PauseMenu />}
          {result && !panel && <ChallengeResult />}
        </>
      )}
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'controls' && <ControlsPanel />}
      {panel === 'challenges' && <ChallengesPanel />}
      {panel === 'logbook' && <LogbookPanel />}
      {showDebug && ready && <DebugOverlay />}
    </div>
  );
}
