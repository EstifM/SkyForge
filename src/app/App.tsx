import { useEffect } from 'react';
import { isTouchDevice } from '../game/core/GameConfig';
import { Banners } from '../ui/Banners';
import { CombatOverlay } from '../ui/CombatOverlay';
import { DebugOverlay } from '../ui/DebugOverlay';
import { HUD } from '../ui/HUD';
import { MobileControls } from '../ui/MobileControls';
import { RotateHint } from '../ui/RotateHint';
import { Notices } from '../ui/Notices';
import { MissionPanel } from '../ui/MissionPanel';
import { ObjectivePanel } from '../ui/ObjectivePanel';
import { Radar } from '../ui/Radar';
import { WorldMarkers } from '../ui/WorldMarkers';
import { GameView } from './GameView';
import { ChallengeResult } from './screens/ChallengeResult';
import { ChallengesPanel } from './screens/ChallengesPanel';
import { ControlsPanel } from './screens/ControlsPanel';
import { DogfightPanel } from './screens/DogfightPanel';
import { DogfightResultScreen } from './screens/DogfightResult';
import { HangarPanel } from './screens/HangarPanel';
import { MissionResultScreen } from './screens/MissionResult';
import { MissionsPanel } from './screens/MissionsPanel';
import { SurvivalPanel } from './screens/SurvivalPanel';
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
  const dogfightResult = useApp((s) => s.dogfightResult);
  const missionResult = useApp((s) => s.missionResult);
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
          <CombatOverlay />
          <HUD />
          <Radar />
          <ObjectivePanel />
          <MissionPanel />
          <Banners />
          <Notices />
          {showTouch && !paused && <MobileControls />}
          {showTouch && !result && !dogfightResult && !missionResult && <RotateHint />}
          {paused && !panel && !result && !dogfightResult && !missionResult && <PauseMenu />}
          {result && !panel && <ChallengeResult />}
          {dogfightResult && !panel && <DogfightResultScreen />}
          {missionResult && !panel && <MissionResultScreen />}
        </>
      )}
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'controls' && <ControlsPanel />}
      {panel === 'challenges' && <ChallengesPanel />}
      {panel === 'logbook' && <LogbookPanel />}
      {panel === 'dogfight' && <DogfightPanel />}
      {panel === 'survival' && <SurvivalPanel />}
      {panel === 'missions' && <MissionsPanel />}
      {panel === 'hangar' && <HangarPanel />}
      {showDebug && ready && <DebugOverlay />}
    </div>
  );
}
