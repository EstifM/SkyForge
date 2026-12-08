import { AIRCRAFT, isAircraftId, MAX_UPGRADE, upgradeCost, type AircraftId, type UpgradeKind, type UpgradeLevels } from '../aircraft/AircraftRoster';

/**
 * Versioned player profile, persisted to IndexedDB with a localStorage fallback.
 * The engine mutates it through the methods below; React subscribes to changes.
 */
export type Medal = 'bronze' | 'silver' | 'gold';
export const MEDAL_RANK: Record<Medal, number> = { bronze: 1, silver: 2, gold: 3 };

export interface ProfileStats {
  flightTime: number; // seconds airborne
  distance: number; // metres flown
  landings: number;
  crashes: number;
  coursesCompleted: number;
  kills: number;
  dogfightsWon: number;
  missionsCompleted: number;
  survivalBestWave: number;
}

export interface HangarData {
  owned: AircraftId[];
  selected: AircraftId;
  upgrades: Partial<Record<AircraftId, UpgradeLevels>>;
}

export interface MissionRecord {
  completed: boolean;
  bestTime: number | null;
  attempts: number;
}

export interface Profile {
  version: 2;
  xp: number;
  credits: number;
  discovered: string[];
  feats: string[];
  bestTimes: Record<string, number>;
  medals: Record<string, Medal>;
  /** Best combat scores keyed by mode + difficulty, e.g. "dogfight-normal". */
  bestScores: Record<string, number>;
  hangar: HangarData;
  missions: Record<string, MissionRecord>;
  stats: ProfileStats;
}

export const PROFILE_VERSION = 2;
const NO_UPGRADES: UpgradeLevels = { engine: 0, armor: 0, weapons: 0 };

export function emptyProfile(): Profile {
  return {
    version: 2,
    xp: 0,
    credits: 0,
    discovered: [],
    feats: [],
    bestTimes: {},
    medals: {},
    bestScores: {},
    hangar: { owned: ['kestrel'], selected: 'kestrel', upgrades: {} },
    missions: {},
    stats: { flightTime: 0, distance: 0, landings: 0, crashes: 0, coursesCompleted: 0, kills: 0, dogfightsWon: 0, missionsCompleted: 0, survivalBestWave: 0 },
  };
}

export function levelFor(xp: number) {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/** XP required to reach a given level. */
export function xpForLevel(level: number) {
  return (level - 1) * (level - 1) * 100;
}

/**
 * Accept any older/partial save and fill missing fields so progress is never discarded.
 * v1 → v2 added the hangar (owned aircraft, selection, upgrades) and mission records.
 */
export function migrateProfile(raw: unknown): Profile {
  const base = emptyProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Omit<Profile, 'version'>> & { version?: number };
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  const h = (r.hangar ?? {}) as Partial<HangarData>;
  const owned = (Array.isArray(h.owned) ? h.owned : []).filter(isAircraftId);
  if (!owned.includes('kestrel')) owned.unshift('kestrel');
  const upgrades: HangarData['upgrades'] = {};
  for (const [id, lv] of Object.entries(h.upgrades ?? {})) {
    if (!isAircraftId(id) || !lv) continue;
    const c = (v: unknown) => Math.max(0, Math.min(MAX_UPGRADE, Math.floor(num(v, 0))));
    upgrades[id] = { engine: c(lv.engine), armor: c(lv.armor), weapons: c(lv.weapons) };
  }
  const missions: Record<string, MissionRecord> = {};
  for (const [id, m] of Object.entries(r.missions ?? {})) {
    if (!m || typeof m !== 'object') continue;
    missions[id] = { completed: !!m.completed, bestTime: typeof m.bestTime === 'number' ? m.bestTime : null, attempts: num(m.attempts, 0) };
  }
  return {
    version: 2,
    xp: num(r.xp, 0),
    credits: num(r.credits, 0),
    discovered: strs(r.discovered),
    feats: strs(r.feats),
    bestTimes: { ...(r.bestTimes ?? {}) },
    medals: { ...(r.medals ?? {}) },
    bestScores: { ...(r.bestScores ?? {}) },
    hangar: { owned, selected: isAircraftId(h.selected) && owned.includes(h.selected) ? h.selected : 'kestrel', upgrades },
    missions,
    stats: { ...base.stats, ...(r.stats ?? {}) },
  };
}

const DB_NAME = 'skyforge';
const STORE = 'profile';
const KEY = 'main';
const LS_KEY = 'skyforge.profile';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class SaveManager {
  profile: Profile = emptyProfile();
  /** Bumped on every change so React can use it as a snapshot key. */
  revision = 0;
  private listeners = new Set<() => void>();
  private db: IDBDatabase | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  async load(): Promise<void> {
    let raw: unknown = null;
    try {
      this.db = await openDb();
      raw = await new Promise((resolve, reject) => {
        const req = this.db!.transaction(STORE).objectStore(STORE).get(KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch {
      this.db = null;
    }
    if (!raw) {
      try {
        const ls = localStorage.getItem(LS_KEY);
        if (ls) raw = JSON.parse(ls);
      } catch {
        raw = null;
      }
    }
    this.profile = migrateProfile(raw);
    this.changed(false);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getRevision = () => this.revision;

  get level() {
    return levelFor(this.profile.xp);
  }

  hasDiscovered(id: string) {
    return this.profile.discovered.includes(id);
  }

  hasFeat(id: string) {
    return this.profile.feats.includes(id);
  }

  /** Returns true if this was a new discovery. */
  discover(id: string, xp: number, credits: number) {
    if (this.hasDiscovered(id)) return false;
    this.profile.discovered.push(id);
    this.reward(xp, credits);
    return true;
  }

  unlockFeat(id: string, xp: number, credits: number) {
    if (this.hasFeat(id)) return false;
    this.profile.feats.push(id);
    this.reward(xp, credits);
    return true;
  }

  /**
   * Records a course result. Rewards are only paid for improvements (a better medal),
   * so replaying a course cannot farm XP. Returns what changed.
   */
  recordCourse(id: string, time: number, medal: Medal | null, rewards: Record<Medal, { xp: number; credits: number }>) {
    const p = this.profile;
    const prevBest = p.bestTimes[id];
    const newBest = prevBest === undefined || time < prevBest;
    if (newBest) p.bestTimes[id] = time;
    const prevMedal = p.medals[id];
    const prevRank = prevMedal ? MEDAL_RANK[prevMedal] : 0;
    let xp = 0;
    let credits = 0;
    if (medal && MEDAL_RANK[medal] > prevRank) {
      // pay the difference between the new medal and the old one
      xp = rewards[medal].xp - (prevMedal ? rewards[prevMedal].xp : 0);
      credits = rewards[medal].credits - (prevMedal ? rewards[prevMedal].credits : 0);
      p.medals[id] = medal;
    }
    p.stats.coursesCompleted++;
    this.reward(xp, credits);
    return { newBest, prevBest, medalImproved: xp > 0 || credits > 0, xp, credits };
  }

  /** Repeatable rewards (combat kills, mode completion). */
  addReward(xp: number, credits: number) {
    if (xp <= 0 && credits <= 0) return;
    this.reward(xp, credits);
  }

  /** Stores a score if it beats the previous best. Returns the previous best. */
  recordScore(key: string, score: number) {
    const prev = this.profile.bestScores[key];
    if (prev === undefined || score > prev) {
      this.profile.bestScores[key] = score;
      this.changed();
    }
    return prev;
  }

  // --- hangar -----------------------------------------------------------------------
  upgradesFor(id: AircraftId): UpgradeLevels {
    return this.profile.hangar.upgrades[id] ?? NO_UPGRADES;
  }

  owns(id: AircraftId) {
    return this.profile.hangar.owned.includes(id);
  }

  /** Why an aircraft can't be bought yet, or null if it can. */
  buyBlocker(id: AircraftId): 'owned' | 'level' | 'credits' | null {
    const def = AIRCRAFT[id];
    if (this.owns(id)) return 'owned';
    if (this.level < def.level) return 'level';
    if (this.profile.credits < def.cost) return 'credits';
    return null;
  }

  buyAircraft(id: AircraftId) {
    if (this.buyBlocker(id)) return false;
    this.profile.credits -= AIRCRAFT[id].cost;
    this.profile.hangar.owned.push(id);
    this.profile.hangar.selected = id;
    this.changed();
    return true;
  }

  selectAircraft(id: AircraftId) {
    if (!this.owns(id) || this.profile.hangar.selected === id) return;
    this.profile.hangar.selected = id;
    this.changed();
  }

  buyUpgrade(id: AircraftId, kind: UpgradeKind) {
    if (!this.owns(id)) return false;
    const cur = this.upgradesFor(id);
    const cost = upgradeCost(AIRCRAFT[id], kind, cur[kind]);
    if (cost === null || this.profile.credits < cost) return false;
    this.profile.credits -= cost;
    this.profile.hangar.upgrades[id] = { ...cur, [kind]: cur[kind] + 1 };
    this.changed();
    return true;
  }

  // --- missions ---------------------------------------------------------------------
  missionRecord(id: string): MissionRecord {
    return this.profile.missions[id] ?? { completed: false, bestTime: null, attempts: 0 };
  }

  /**
   * Records a mission result. The full reward is paid on the first completion and a
   * quarter of it on replays, so missions stay worth flying without being a farm.
   */
  recordMission(id: string, success: boolean, time: number, reward: { xp: number; credits: number }) {
    const rec = { ...this.missionRecord(id) };
    rec.attempts++;
    let xp = 0;
    let credits = 0;
    let first = false;
    let newBest = false;
    if (success) {
      first = !rec.completed;
      newBest = rec.bestTime === null || time < rec.bestTime;
      if (newBest) rec.bestTime = time;
      rec.completed = true;
      const k = first ? 1 : 0.25;
      xp = Math.round(reward.xp * k);
      credits = Math.round(reward.credits * k);
      if (first) this.profile.stats.missionsCompleted++;
    }
    this.profile.missions[id] = rec;
    this.reward(xp, credits);
    return { first, newBest, xp, credits };
  }

  addStats(patch: Partial<ProfileStats>, notify = false) {
    const s = this.profile.stats;
    for (const k of Object.keys(patch) as (keyof ProfileStats)[]) s[k] += patch[k] ?? 0;
    if (notify) this.changed();
    else this.scheduleSave();
  }

  reset() {
    this.profile = emptyProfile();
    this.changed();
  }

  private reward(xp: number, credits: number) {
    this.profile.xp += xp;
    this.profile.credits += credits;
    this.changed();
  }

  private changed(save = true) {
    this.revision++;
    for (const fn of this.listeners) fn();
    if (save) this.scheduleSave();
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, 400);
  }

  async flush() {
    const data = JSON.parse(JSON.stringify(this.profile)) as Profile;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    } catch {
      // storage full or blocked: IndexedDB below may still work
    }
    if (!this.db) return;
    await new Promise<void>((resolve) => {
      const tx = this.db!.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
}

/** Single app-wide save instance. */
export const saves = new SaveManager();
