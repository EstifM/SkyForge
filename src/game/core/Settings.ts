import type { WeatherMode } from '../world/WeatherSystem';
import type { QualityLevel } from './GameConfig';

export type ActionName =
  | 'pitchUp'
  | 'pitchDown'
  | 'rollLeft'
  | 'rollRight'
  | 'yawLeft'
  | 'yawRight'
  | 'throttleUp'
  | 'throttleDown'
  | 'boost'
  | 'barrelLeft'
  | 'barrelRight'
  | 'camera'
  | 'pause'
  | 'debug';

export type KeyBindings = Record<ActionName, string[]>;

export const ACTION_LABELS: Record<ActionName, string> = {
  pitchUp: 'Pitch up (climb)',
  pitchDown: 'Pitch down (dive)',
  rollLeft: 'Roll left',
  rollRight: 'Roll right',
  yawLeft: 'Yaw left',
  yawRight: 'Yaw right',
  throttleUp: 'Throttle up',
  throttleDown: 'Throttle down',
  boost: 'Afterburner',
  barrelLeft: 'Barrel roll left',
  barrelRight: 'Barrel roll right',
  camera: 'Switch camera',
  pause: 'Pause',
  debug: 'Debug overlay',
};

export const DEFAULT_BINDINGS: KeyBindings = {
  pitchUp: ['KeyW', 'ArrowUp'],
  pitchDown: ['KeyS', 'ArrowDown'],
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  yawLeft: ['KeyZ'],
  yawRight: ['KeyX'],
  throttleUp: ['KeyR', 'ShiftLeft'],
  throttleDown: ['KeyF'],
  boost: ['Space'],
  barrelLeft: ['KeyQ'],
  barrelRight: ['KeyE'],
  camera: ['KeyC'],
  pause: ['Escape', 'KeyP'],
  debug: ['F3', 'Backquote'],
};

export interface EngineSettings {
  quality: QualityLevel | 'auto';
  /** 0 = off, otherwise integer upscale factor for the retro pixel filter. */
  pixelFilter: 0 | 2 | 3;
  invertPitch: boolean;
  sensitivity: number;
  autoLevel: boolean;
  mouseSteer: boolean;
  touchControls: 'auto' | 'on' | 'off';
  touchLayout: 'stick-left' | 'stick-right';
  cameraShake: boolean;
  showDebug: boolean;
  weather: WeatherMode;
  bindings: KeyBindings;
}

export const DEFAULT_SETTINGS: EngineSettings = {
  quality: 'auto',
  pixelFilter: 0,
  invertPitch: false,
  sensitivity: 1,
  autoLevel: true,
  mouseSteer: false,
  touchControls: 'auto',
  touchLayout: 'stick-left',
  cameraShake: true,
  showDebug: false,
  weather: 'dynamic',
  bindings: DEFAULT_BINDINGS,
};

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Space: 'Space',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    Escape: 'Esc',
    Backquote: '`',
  };
  return map[code] ?? code;
}
