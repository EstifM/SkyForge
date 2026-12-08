import { Vector3, type PerspectiveCamera, type Scene } from 'three';
import { Emitter } from '../core/Emitter';
import type { Medal, SaveManager } from '../progression/SaveManager';
import type { WorldManager } from '../world/WorldManager';
import { COURSES } from './Courses';
import { POIS, type PoiDef } from './Discoveries';
import { FEATS, FeatTracker, type FeatSample } from './Feats';
import { crossesGate, GateField, type Course } from './Gates';

export interface CourseResult {
  courseId: string;
  name: string;
  time: number;
  medal: Medal | null;
  par: Record<Medal, number>;
  newBest: boolean;
  prevBest?: number;
  xp: number;
  credits: number;
}

export interface ExplorationEvents {
  discovery: { id: string; name: string; blurb: string; xp: number; credits: number; hidden: boolean };
  feat: { id: string; name: string; xp: number; credits: number };
  courseStart: { name: string };
  courseEnd: CourseResult;
  courseFail: { name: string; reason: string };
}

export interface Objective {
  state: 'free' | 'armed' | 'running';
  courseId: string;
  name: string;
  gate: number; // gates passed
  total: number;
  time: number;
  best: number | null;
  gold: number;
}

export type MarkerKind = 'gate' | 'start' | 'poi' | 'friendly';
export interface Marker {
  kind: MarkerKind;
  label: string;
  dist: number;
  /** Normalised screen position 0..1, already clamped to the edge when offscreen. */
  sx: number;
  sy: number;
  offscreen: boolean;
  visible: boolean;
}

export type BlipKind = 'poi' | 'poi-new' | 'gate' | 'start' | 'hostile' | 'friendly';

/** A marker another system (missions) wants drawn on screen and on the radar. */
export interface ExtraMarker {
  kind: 'gate' | 'friendly';
  label: string;
  pos: Vector3;
}
export interface Blip {
  x: number;
  z: number;
  kind: BlipKind;
}

export interface StepContext {
  prev: Vector3;
  pos: Vector3;
  speed: number;
  agl: number;
  overWater: boolean;
  upY: number;
  grounded: boolean;
  rollStarted: boolean;
}

const MAX_MARKERS = 8;
const _v = new Vector3();

/**
 * Exploration gameplay: discovery triggers, flying feats and timed ring courses.
 * Persists progress through the SaveManager and reports to the UI via events.
 */
export class ExplorationManager {
  readonly events = new Emitter<ExplorationEvents>();
  readonly objective: Objective = { state: 'free', courseId: '', name: '', gate: 0, total: 0, time: 0, best: null, gold: 0 };
  readonly markers: Marker[] = [];
  readonly blips: Blip[] = [];
  /** Mission waypoints and escorts. While `quiet`, course starts and uncharted places are hidden. */
  readonly extraMarkers: ExtraMarker[] = [];
  quiet = false;
  readonly gates: GateField;
  private course: Course | null = null;
  private next = 0;
  private feats = new FeatTracker();
  private featOut: string[] = [];
  private pois: PoiDef[];
  private statTimer = 0;
  private pendingStats = { flightTime: 0, distance: 0 };
  private world: WorldManager;
  private saves: SaveManager;
  private scene: Scene;
  private sample: FeatSample = { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, speed: 0, agl: 0, overWater: false, upY: 1, grounded: false, rollStarted: false, storm: false };

  constructor(scene: Scene, world: WorldManager, saves: SaveManager) {
    this.scene = scene;
    this.world = world;
    this.saves = saves;
    this.pois = POIS.map((p) => ({ ...p }));
    const cove = this.pois.find((p) => p.id === 'smugglers_cove');
    if (cove) cove.x = world.landmarks.coveSite.x;
    if (cove) cove.y = world.landmarks.coveSite.y;
    if (cove) cove.z = world.landmarks.coveSite.z;
    this.gates = new GateField(COURSES, world.terrain, world.colliders);
    scene.add(this.gates.group);
    for (let i = 0; i < MAX_MARKERS; i++) this.markers.push({ kind: 'poi', label: '', dist: 0, sx: 0, sy: 0, offscreen: false, visible: false });
    this.showStartGates();
  }

  get poiList(): readonly PoiDef[] {
    return this.pois;
  }

  get courseList() {
    return this.gates.courses;
  }

  // --- course control ----------------------------------------------------------
  /** Spawn pose for flying straight at a course's start gate. */
  courseSpawn(id: string) {
    const c = this.findCourse(id);
    const g = c.gates[0];
    // approach level and lined up with the ring centre
    const h = Math.hypot(g.normal.x, g.normal.z) || 1;
    const nx = g.normal.x / h;
    const nz = g.normal.z / h;
    const p = new Vector3(g.pos.x - nx * 420, g.pos.y, g.pos.z - nz * 420);
    p.y = Math.max(p.y, this.world.terrain.surfaceAt(p.x, p.z) + 40);
    const heading = Math.atan2(nx, -nz);
    return { x: p.x, y: p.y, z: p.z, heading };
  }

  /** Arms a course: it starts timing when the player flies through gate 1. */
  armCourse(id: string) {
    const c = this.findCourse(id);
    this.course = c;
    this.next = 0;
    this.objective.state = 'armed';
    this.fillObjective();
    this.refreshGateLooks();
  }

  abandonCourse(reason?: string) {
    if (!this.course) return;
    const name = this.course.def.name;
    this.course = null;
    this.objective.state = 'free';
    this.showStartGates();
    if (reason) this.events.emit('courseFail', { name, reason });
  }

  get activeCourseId() {
    return this.course?.def.id ?? null;
  }

  // --- simulation hooks ----------------------------------------------------------
  step(dt: number, ctx: StepContext) {
    const s = this.sample;
    s.x = ctx.pos.x;
    s.y = ctx.pos.y;
    s.z = ctx.pos.z;
    s.px = ctx.prev.x;
    s.py = ctx.prev.y;
    s.pz = ctx.prev.z;
    s.speed = ctx.speed;
    s.agl = ctx.agl;
    s.overWater = ctx.overWater;
    s.upY = ctx.upY;
    s.grounded = ctx.grounded;
    s.rollStarted = ctx.rollStarted;
    s.storm = this.world.weather.current.storm > 0.85;

    this.checkDiscoveries(ctx.pos);
    this.featOut.length = 0;
    this.feats.step(dt, s, this.featOut);
    this.awardFeats();
    this.stepCourse(dt, ctx);

    if (!ctx.grounded) {
      this.pendingStats.flightTime += dt;
      this.pendingStats.distance += ctx.speed * dt;
    }
    this.statTimer += dt;
    if (this.statTimer > 5) this.flushStats();
  }

  onTouchdown(x: number, z: number, sinkRate: number) {
    this.featOut.length = 0;
    this.feats.touchdown(x, z, sinkRate, this.featOut);
    this.awardFeats();
    this.saves.addStats({ landings: 1 });
  }

  onCrash() {
    this.feats.reset();
    this.saves.addStats({ crashes: 1 });
    if (this.course) this.abandonCourse(this.objective.state === 'running' ? 'crashed' : undefined);
  }

  flushStats() {
    this.statTimer = 0;
    if (this.pendingStats.flightTime === 0) return;
    this.saves.addStats(this.pendingStats);
    this.pendingStats.flightTime = 0;
    this.pendingStats.distance = 0;
  }

  private findCourse(id: string) {
    const c = this.gates.courses.find((x) => x.def.id === id);
    if (!c) throw new Error(`unknown course ${id}`);
    return c;
  }

  private checkDiscoveries(p: Vector3) {
    for (const poi of this.pois) {
      if (this.saves.hasDiscovered(poi.id)) continue;
      const dx = p.x - poi.x;
      const dz = p.z - poi.z;
      let inside: boolean;
      if (poi.shape === 'sphere') {
        const dy = p.y - poi.y;
        inside = dx * dx + dy * dy + dz * dz < poi.r * poi.r;
      } else inside = dx * dx + dz * dz < poi.r * poi.r && (poi.maxAlt === undefined || p.y < poi.maxAlt);
      if (inside && this.saves.discover(poi.id, poi.xp, poi.credits)) {
        this.events.emit('discovery', { id: poi.id, name: poi.name, blurb: poi.blurb, xp: poi.xp, credits: poi.credits, hidden: !!poi.hidden });
      }
    }
  }

  private awardFeats() {
    for (const id of this.featOut) {
      if (this.saves.hasFeat(id)) continue;
      const def = FEATS.find((f) => f.id === id);
      if (def && this.saves.unlockFeat(id, def.xp, def.credits)) this.events.emit('feat', { id, name: def.name, xp: def.xp, credits: def.credits });
    }
  }

  private stepCourse(dt: number, ctx: StepContext) {
    if (!this.course) {
      // free flight: flying through any start gate begins that course
      for (const c of this.gates.courses) {
        if (crossesGate(c.gates[0], ctx.prev, ctx.pos)) {
          this.armCourse(c.def.id);
          break;
        }
      }
      if (!this.course) return;
    }
    const c = this.course;
    if (this.objective.state === 'running') this.objective.time += dt;
    const gate = c.gates[this.next];
    if (!crossesGate(gate, ctx.prev, ctx.pos)) return;
    if (this.next === 0) {
      this.objective.state = 'running';
      this.objective.time = 0;
      this.events.emit('courseStart', { name: c.def.name });
    }
    this.next++;
    this.objective.gate = this.next;
    if (this.next >= c.gates.length) this.finishCourse();
    else this.refreshGateLooks();
  }

  private finishCourse() {
    const c = this.course!;
    const time = Math.round(this.objective.time * 100) / 100;
    const medal = time <= c.par.gold ? 'gold' : time <= c.par.silver ? 'silver' : time <= c.par.bronze ? 'bronze' : null;
    const r = this.saves.recordCourse(c.def.id, time, medal, c.rewards);
    this.course = null;
    this.objective.state = 'free';
    this.showStartGates();
    this.events.emit('courseEnd', { courseId: c.def.id, name: c.def.name, time, medal, par: c.par, newBest: r.newBest, prevBest: r.prevBest, xp: r.xp, credits: r.credits });
  }

  private fillObjective() {
    const c = this.course!;
    const o = this.objective;
    o.courseId = c.def.id;
    o.name = c.def.name;
    o.gate = 0;
    o.total = c.gates.length;
    o.time = 0;
    o.best = this.saves.profile.bestTimes[c.def.id] ?? null;
    o.gold = c.par.gold;
  }

  private refreshGateLooks() {
    this.gates.hideAll();
    const c = this.course;
    if (!c) return;
    this.gates.setLook(c.gates[this.next], 'active');
    if (this.next + 1 < c.gates.length) this.gates.setLook(c.gates[this.next + 1], 'upcoming');
  }

  private showStartGates() {
    this.gates.hideAll();
    for (const c of this.gates.courses) this.gates.setLook(c.gates[0], 'start');
  }

  // --- per-frame presentation ----------------------------------------------------
  update(time: number, camera: PerspectiveCamera, player: Vector3, showWorldMarkers: boolean) {
    this.gates.update(time);
    this.updateBlips();
    let n = 0;
    const add = (kind: MarkerKind, label: string, p: Vector3, edge: boolean) => {
      if (n >= MAX_MARKERS) return;
      const m = this.markers[n];
      m.kind = kind;
      m.label = label;
      m.dist = p.distanceTo(player);
      _v.copy(p).project(camera);
      const behind = _v.z > 1;
      let x = _v.x;
      let y = _v.y;
      if (behind) {
        x = -x;
        y = -y;
      }
      const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.88;
      if (off && !edge) {
        m.visible = false;
        return;
      }
      if (off) {
        const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.88, 1e-3);
        x /= k;
        y /= k;
        if (behind && Math.abs(y) < 0.88 && Math.abs(x) < 0.92) y = -0.88; // straight behind: pin to bottom
      }
      m.sx = (x + 1) / 2;
      m.sy = (1 - y) / 2;
      m.offscreen = off;
      m.visible = true;
      n++;
    };
    if (showWorldMarkers) {
      for (const x of this.extraMarkers) add(x.kind, x.label, x.pos, true);
    }
    if (showWorldMarkers && !this.quiet) {
      if (this.course) {
        const g = this.course.gates[this.next];
        add('gate', this.next === 0 ? 'START' : this.next === this.course.gates.length - 1 ? 'FINISH' : `${this.next + 1}/${this.course.gates.length}`, g.pos, true);
      } else {
        for (const c of this.gates.courses) {
          const g = c.gates[0];
          if (g.pos.distanceTo(player) < 2200) add('start', c.def.name, g.pos, false);
        }
      }
      for (const poi of this.course ? [] : this.pois) {
        if (poi.hidden || this.saves.hasDiscovered(poi.id)) continue;
        _v.set(poi.x, poi.y + 40, poi.z);
        if (_v.distanceTo(player) < 3200) add('poi', 'Uncharted', _v.clone(), false);
      }
    }
    for (let i = n; i < MAX_MARKERS; i++) this.markers[i].visible = false;
  }

  private updateBlips() {
    const b = this.blips;
    b.length = 0;
    for (const x of this.extraMarkers) b.push({ x: x.pos.x, z: x.pos.z, kind: x.kind === 'friendly' ? 'friendly' : 'gate' });
    for (const poi of this.pois) {
      const found = this.saves.hasDiscovered(poi.id);
      if (poi.hidden && !found) continue;
      b.push({ x: poi.x, z: poi.z, kind: poi.id === 'ironreef' ? 'hostile' : found ? 'poi' : 'poi-new' });
    }
    if (this.quiet) return;
    if (this.course) {
      const c = this.course;
      for (let i = this.next; i < Math.min(c.gates.length, this.next + 3); i++) b.push({ x: c.gates[i].pos.x, z: c.gates[i].pos.z, kind: i === this.next ? 'gate' : 'start' });
    } else for (const c of this.gates.courses) b.push({ x: c.gates[0].pos.x, z: c.gates[0].pos.z, kind: 'start' });
  }

  dispose() {
    this.flushStats();
    this.scene.remove(this.gates.group);
    this.gates.dispose();
    this.events.clear();
  }
}
