import { Vector3, type PerspectiveCamera } from 'three';

/** A projected screen point: normalised 0..1 coordinates, clamped to the edge when offscreen. */
export interface ScreenPoint {
  sx: number;
  sy: number;
  visible: boolean;
  off: boolean;
}

export interface EnemyMarker extends ScreenPoint {
  kind: 'air' | 'ground';
  dist: number;
  targeted: boolean;
}

/** Mutable snapshot the HUD reads every frame (never re-allocated). */
export interface CombatHud {
  active: boolean;
  mode: 'off' | 'free' | 'dogfight' | 'survival' | 'mission';
  guns: number;
  gunsMax: number;
  secondary: string;
  secondaryAmmo: number;
  secondaryMax: number;
  target: ScreenPoint & { name: string; dist: number; health: number; size: number; present: boolean };
  pipper: ScreenPoint;
  lock: number;
  locked: boolean;
  enemies: EnemyMarker[];
  enemyCount: number;
  /** Seconds left on the flashes (0 = off). */
  hitFlash: number;
  killFlash: number;
  damageFlash: number;
  warnMissile: boolean;
  warnLock: boolean;
  rearming: boolean;
  score: number;
  kills: number;
  combo: number;
  wave: number;
  waveTotal: number;
  enemiesLeft: number;
  banner: string;
}

export const MAX_ENEMY_MARKERS = 12;

export function createCombatHud(): CombatHud {
  const pt = (): ScreenPoint => ({ sx: 0, sy: 0, visible: false, off: false });
  return {
    active: false,
    mode: 'off',
    guns: 0,
    gunsMax: 0,
    secondary: 'MSL',
    secondaryAmmo: 0,
    secondaryMax: 0,
    target: { ...pt(), name: '', dist: 0, health: 1, size: 0, present: false },
    pipper: pt(),
    lock: 0,
    locked: false,
    enemies: Array.from({ length: MAX_ENEMY_MARKERS }, () => ({ ...pt(), kind: 'air' as const, dist: 0, targeted: false })),
    enemyCount: 0,
    hitFlash: 0,
    killFlash: 0,
    damageFlash: 0,
    warnMissile: false,
    warnLock: false,
    rearming: false,
    score: 0,
    kills: 0,
    combo: 1,
    wave: 0,
    waveTotal: 0,
    enemiesLeft: 0,
    banner: '',
  };
}

const _v = new Vector3();

/** Projects a world point; with `edge`, offscreen points are pinned to the screen border. */
export function projectPoint(camera: PerspectiveCamera, p: Vector3, out: ScreenPoint, edge: boolean) {
  _v.copy(p).project(camera);
  const behind = _v.z > 1;
  let x = _v.x;
  let y = _v.y;
  if (behind) {
    x = -x;
    y = -y;
  }
  const off = behind || Math.abs(x) > 0.94 || Math.abs(y) > 0.9;
  if (off && !edge) {
    out.visible = false;
    return out;
  }
  if (off) {
    const k = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.9, 1e-3);
    x /= k;
    y /= k;
    if (behind && Math.abs(x) < 0.94 && Math.abs(y) < 0.9) y = -0.9;
  }
  out.sx = (x + 1) / 2;
  out.sy = (1 - y) / 2;
  out.off = off;
  out.visible = true;
  return out;
}
