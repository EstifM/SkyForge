import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_BINDINGS, DEFAULT_SETTINGS, type EngineSettings } from '../game/core/Settings';
import type { GameEngine } from '../game/core/GameEngine';
import type { DogfightResult } from '../game/combat/CombatManager';
import type { CourseResult } from '../game/exploration/ExplorationManager';
import type { MissionResult } from '../game/missions/MissionManager';

export type ResultView = (CourseResult & { failed?: false }) | { failed: true; courseId: string; name: string; reason: string };

export type Screen = 'menu' | 'flight';
export type Panel = null | 'settings' | 'controls' | 'challenges' | 'logbook' | 'dogfight' | 'survival' | 'missions' | 'hangar';

interface AppState {
  screen: Screen;
  paused: boolean;
  panel: Panel;
  ready: boolean;
  engine: GameEngine | null;
  result: ResultView | null;
  setResult: (r: ResultView | null) => void;
  dogfightResult: DogfightResult | null;
  setDogfightResult: (r: DogfightResult | null) => void;
  missionResult: MissionResult | null;
  setMissionResult: (r: MissionResult | null) => void;
  setScreen: (s: Screen) => void;
  setPaused: (p: boolean) => void;
  setPanel: (p: Panel) => void;
  setEngine: (e: GameEngine | null) => void;
  setReady: (r: boolean) => void;
}

export const useApp = create<AppState>((set) => ({
  screen: 'menu',
  paused: false,
  panel: null,
  ready: false,
  engine: null,
  result: null,
  setResult: (result) => set({ result }),
  dogfightResult: null,
  setDogfightResult: (dogfightResult) => set({ dogfightResult }),
  missionResult: null,
  setMissionResult: (missionResult) => set({ missionResult }),
  setScreen: (screen) => set({ screen }),
  setPaused: (paused) => set({ paused }),
  setPanel: (panel) => set({ panel }),
  setEngine: (engine) => set({ engine }),
  setReady: (ready) => set({ ready }),
}));

interface SettingsState {
  settings: EngineSettings;
  update: (patch: Partial<EngineSettings>) => void;
  reset: () => void;
}

/** Player preferences, persisted to localStorage with a versioned schema. */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      update: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      reset: () => set({ settings: DEFAULT_SETTINGS }),
    }),
    {
      name: 'skyforge.settings',
      version: 1,
      migrate: (persisted, version) => {
        // v1 is the first schema. Future versions add fields here without discarding progress.
        const p = (persisted ?? {}) as Partial<SettingsState>;
        if (version < 1) return { settings: DEFAULT_SETTINGS } as SettingsState;
        return p as SettingsState;
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<SettingsState> | undefined;
        const settings = { ...DEFAULT_SETTINGS, ...(p?.settings ?? {}) };
        settings.bindings = { ...DEFAULT_BINDINGS, ...(p?.settings?.bindings ?? {}) };
        return { ...current, settings };
      },
    },
  ),
);
