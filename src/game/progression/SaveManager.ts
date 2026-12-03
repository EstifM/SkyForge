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
}

export interface Profile {
  version: 1;
  xp: number;
  credits: number;
  discovered: string[];
  feats: string[];
  bestTimes: Record<string, number>;
  medals: Record<string, Medal>;
  stats: ProfileStats;
}

export const PROFILE_VERSION = 1;

export function emptyProfile(): Profile {
  return {
    version: 1,
    xp: 0,
    credits: 0,
    discovered: [],
    feats: [],
    bestTimes: {},
    medals: {},
    stats: { flightTime: 0, distance: 0, landings: 0, crashes: 0, coursesCompleted: 0 },
  };
}

export function levelFor(xp: number) {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/** XP required to reach a given level. */
export function xpForLevel(level: number) {
  return (level - 1) * (level - 1) * 100;
}

/** Accept any older/partial save and fill missing fields so progress is never discarded. */
export function migrateProfile(raw: unknown): Profile {
  const base = emptyProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Profile>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  return {
    version: 1,
    xp: num(r.xp, 0),
    credits: num(r.credits, 0),
    discovered: strs(r.discovered),
    feats: strs(r.feats),
    bestTimes: { ...(r.bestTimes ?? {}) },
    medals: { ...(r.medals ?? {}) },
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
