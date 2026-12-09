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
  | 'fireGuns'
  | 'fireSecondary'
  | 'switchWeapon'
  | 'cycleTarget'
  | 'gear'
  | 'camera'
  | 'pause'
  | 'debug';

export type KeyBindings = Record<ActionName, string[]>;

export const ACTION_LABELS: Record<ActionName, string> = {
  pitchUp: 'Pitch up (climb)',
  pitchDown: 'Pitch down (dive)',
  rollLeft: 'Turn / roll left',
  rollRight: 'Turn / roll right',
  yawLeft: 'Yaw left',
  yawRight: 'Yaw right',
  throttleUp: 'Throttle up',
  throttleDown: 'Throttle down',
  boost: 'Afterburner (double-tap: ×2)',
  barrelLeft: 'Barrel roll left',
  barrelRight: 'Barrel roll right',
  fireGuns: 'Fire guns',
  fireSecondary: 'Fire rocket / missile',
  switchWeapon: 'Switch rocket / missile',
  cycleTarget: 'Next target',
  gear: 'Landing gear (auto when you approach slowly)',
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
  fireGuns: ['Mouse0', 'KeyK'],
  fireSecondary: ['Mouse2', 'KeyL'],
  switchWeapon: ['KeyG'],
  cycleTarget: ['KeyT'],
  gear: ['KeyB'],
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
  /** Simple: left/right turns. Full: left/right rolls (classic flight controls). */
  steering: 'simple' | 'full';
  mouseSteer: boolean;
  touchControls: 'auto' | 'on' | 'off';
  touchLayout: 'stick-left' | 'stick-right';
  /** Steer by tilting the phone instead of the on-screen stick. */
  tiltSteer: boolean;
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
  steering: 'simple',
  mouseSteer: false,
  touchControls: 'auto',
  touchLayout: 'stick-left',
  tiltSteer: false,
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
    Mouse0: 'LMB',
    Mouse1: 'MMB',
    Mouse2: 'RMB',
  };
  return map[code] ?? code;
}
