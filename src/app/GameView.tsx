import { useEffect, useRef, useState } from 'react';
import { detectQuality } from '../game/core/GameConfig';
import { GameEngine } from '../game/core/GameEngine';
import { saves } from '../game/progression/SaveManager';
import { useApp, useSettings } from './store';

/** Mounts the Three.js engine. Rebuilt only when the quality profile changes. */
export function GameView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qualitySetting = useSettings((s) => s.settings.quality);
  const quality = qualitySetting === 'auto' ? detectQuality() : qualitySetting;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current!;
    const canvas = canvasRef.current!;
    const app = useApp.getState();
    app.setReady(false);
    let engine: GameEngine | null = null;
    let offs: (() => void)[] = [];
    // defer one frame so the loading screen paints before world generation
    const timer = window.setTimeout(() => {
      try {
        engine = new GameEngine(canvas, container, useSettings.getState().settings, quality, saves);
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      offs = [
        engine.exploration.events.on('courseEnd', (r) => {
          const a = useApp.getState();
          a.setResult(r);
          a.setPaused(true);
        }),
        engine.exploration.events.on('courseFail', (f) => {
          const courseId = engine?.exploration.objective.courseId ?? '';
          // let the crash play out before the result card appears
          window.setTimeout(() => {
            const a = useApp.getState();
            if (a.screen !== 'flight' || a.result) return;
            a.setResult({ failed: true, courseId, name: f.name, reason: f.reason });
            a.setPaused(true);
          }, 1400);
        }),
        engine.combat.events.on('dogfightEnd', (r) => {
          const a = useApp.getState();
          if (a.screen !== 'flight') return;
          a.setDogfightResult(r);
          a.setPaused(true);
        }),
        engine.missions.events.on('missionEnd', (r) => {
          const a = useApp.getState();
          if (a.screen !== 'flight') return;
          a.setMissionResult(r);
          a.setPaused(true);
        }),
        engine.events.on('pauseRequest', () => {
          const a = useApp.getState();
          if (a.screen !== 'flight' || a.dogfightResult || a.missionResult) return;
          if (a.result) {
            a.setResult(null);
            a.setPaused(false);
            return;
          }
          const next = !a.paused;
          a.setPaused(next);
          if (!next) a.setPanel(null);
        }),
        engine.events.on('toggleDebug', () => {
          const s = useSettings.getState();
          s.update({ showDebug: !s.settings.showDebug });
        }),
      ];
      const a = useApp.getState();
      if (a.screen === 'flight') engine.startFlight();
      engine.setPaused(a.paused);
      engine.start();
      a.setEngine(engine);
      a.setReady(true);
    }, 40);
    return () => {
      window.clearTimeout(timer);
      offs.forEach((f) => f());
      useApp.getState().setEngine(null);
      engine?.dispose();
    };
  }, [quality]);

  // push settings changes into the live engine
  useEffect(
    () =>
      useSettings.subscribe((s) => {
        useApp.getState().engine?.applySettings(s.settings);
      }),
    [],
  );
  // keep the engine pause state in sync with the UI
  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        if (s.paused !== prev.paused) s.engine?.setPaused(s.paused);
      }),
    [],
  );

  return (
    <div ref={containerRef} className="game-view">
      <canvas ref={canvasRef} className="game-canvas" />
      {error && (
        <div className="fatal">
          <h2>Graphics unavailable</h2>
          <p>SKYFORGE needs WebGL 2. Your browser reported: {error}</p>
        </div>
      )}
    </div>
  );
}
