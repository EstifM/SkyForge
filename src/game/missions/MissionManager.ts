import { Vector3, type Scene } from 'three';
import type { Aircraft } from '../aircraft/Aircraft';
import type { EnemyController } from '../ai/EnemyController';
import type { EnemyKind } from '../ai/EnemyTypes';
import type { CombatManager } from '../combat/CombatManager';
import { Emitter } from '../core/Emitter';
import type { Effects } from '../effects/Particles';
import { onRunway } from '../exploration/Feats';
import type { ExplorationManager, ExtraMarker } from '../exploration/ExplorationManager';
import type { SaveManager } from '../progression/SaveManager';
import { LANDMARKS, RUNWAY } from '../world/IslandDefs';
import type { Terrain } from '../world/Terrain';
import { FriendlyTransport } from './FriendlyTransport';
import { MISSION_ORDER, MISSIONS, type MissionDef, type MissionId } from './MissionDefs';

/** HUD snapshot for the mission panel (mutated in place). */
export interface MissionObjective {
  active: boolean;
  name: string;
  text: string;
  progress: string;
  /** Objective index (1-based) and count. */
  step: number;
  steps: number;
  time: number;
  warning: string;
}

export interface MissionResult {
  id: MissionId;
  name: string;
  success: boolean;
  reason: string;
  time: number;
  kills: number;
  xp: number;
  credits: number;
  first: boolean;
  newBest: boolean;
  best: number | null;
  next: MissionId | null;
}

export interface MissionEvents {
  notice: { text: string; tone: 'info' | 'warn' | 'danger' };
  missionEnd: MissionResult;
}

/** One objective. `step` returns 'done', a failure reason, or null while in progress. */
interface Stage {
  text: string;
  enter?: () => void;
  step: (dt: number) => 'done' | { fail: string } | null;
  progress?: () => string;
  markers?: (out: ExtraMarker[]) => void;
}

const AIRFIELD = new Vector3(RUNWAY.x, RUNWAY.height + 30, RUNWAY.z);
const _v = new Vector3();

/**
 * Runs scripted missions on top of the combat and exploration systems: spawns
 * enemies and escorts, tracks each objective in order, and pays rewards on success.
 */
export class MissionManager {
  readonly events = new Emitter<MissionEvents>();
  readonly objective: MissionObjective = { active: false, name: '', text: '', progress: '', step: 0, steps: 0, time: 0, warning: '' };
  def: MissionDef | null = null;
  private stages: Stage[] = [];
  private index = 0;
  private time = 0;
  private kills = 0;
  private ended = false;
  private failTimer = -1;
  private failReason = '';
  private transport: FriendlyTransport | null = null;
  private scene: Scene;
  private combat: CombatManager;
  private exploration: ExplorationManager;
  private saves: SaveManager;
  private effects: Effects;
  private terrain: Terrain;
  private player: Aircraft;
  private offKill: () => void;

  constructor(scene: Scene, combat: CombatManager, exploration: ExplorationManager, saves: SaveManager, effects: Effects, terrain: Terrain, player: Aircraft) {
    this.scene = scene;
    this.combat = combat;
    this.exploration = exploration;
    this.saves = saves;
    this.effects = effects;
    this.terrain = terrain;
    this.player = player;
    this.offKill = combat.damage.events.on('kill', (k) => {
      if (this.def && !this.ended && k.source === combat.player) this.kills++;
    });
  }

  get active() {
    return this.def !== null;
  }

  /** A mission can be flown once the previous one in the list has been completed. */
  isUnlocked(id: MissionId) {
    const i = MISSION_ORDER.indexOf(id);
    return i <= 0 || this.saves.missionRecord(MISSION_ORDER[i - 1]).completed;
  }

  /** Called after the engine has placed the player and set combat to 'mission'. */
  start(id: MissionId) {
    this.stop();
    const def = MISSIONS[id];
    this.def = def;
    this.time = 0;
    this.kills = 0;
    this.ended = false;
    this.failTimer = -1;
    this.index = 0;
    this.exploration.quiet = true;
    this.stages = this.buildStages(id);
    const o = this.objective;
    o.active = true;
    o.name = def.name;
    o.steps = this.stages.length;
    o.warning = '';
    this.enterStage();
  }

  /** Leave mission mode (menu, free flight, another mode). */
  stop() {
    this.def = null;
    this.objective.active = false;
    this.exploration.quiet = false;
    this.exploration.extraMarkers.length = 0;
    if (this.transport) {
      this.transport.dispose();
      this.transport = null;
    }
  }

  onPlayerDown() {
    if (this.def && !this.ended) this.fail('Your aircraft was lost');
  }

  private fail(reason: string) {
    if (this.failTimer >= 0 || this.ended) return;
    this.failReason = reason;
    this.failTimer = 2.5;
    this.objective.warning = reason.toUpperCase();
    this.events.emit('notice', { text: `Mission failed: ${reason}`, tone: 'danger' });
  }

  private enterStage() {
    const st = this.stages[this.index];
    this.objective.step = this.index + 1;
    this.objective.text = st.text;
    st.enter?.();
    if (this.index > 0) this.events.emit('notice', { text: `New objective: ${st.text}`, tone: 'info' });
  }

  step(dt: number) {
    if (!this.def || this.ended) return;
    this.transport?.step(dt);
    if (this.failTimer >= 0) {
      this.failTimer -= dt;
      if (this.failTimer < 0) this.finish(false, this.failReason);
      return;
    }
    if (this.player.alive) this.time += dt;
    this.objective.time = this.time;
    const st = this.stages[this.index];
    const r = st.step(dt);
    if (r === 'done') {
      this.index++;
      if (this.index >= this.stages.length) {
        this.events.emit('notice', { text: 'Mission complete', tone: 'info' });
        this.finish(true, 'All objectives complete');
        return;
      }
      this.enterStage();
    } else if (r) this.fail(r.fail);
  }

  private finish(success: boolean, reason: string) {
    const def = this.def!;
    this.ended = true;
    const prevBest = this.saves.missionRecord(def.id).bestTime;
    const rec = this.saves.recordMission(def.id, success, this.time, def.reward);
    const i = MISSION_ORDER.indexOf(def.id);
    const next = success && i + 1 < MISSION_ORDER.length ? MISSION_ORDER[i + 1] : null;
    this.events.emit('missionEnd', {
      id: def.id,
      name: def.name,
      success,
      reason,
      time: this.time,
      kills: this.kills,
      xp: rec.xp,
      credits: rec.credits,
      first: rec.first,
      newBest: rec.newBest,
      best: prevBest,
      next,
    });
  }

  /** Per-frame: HUD text and on-screen markers. */
  update(alpha: number, dt: number, time: number, cameraPos: Vector3) {
    this.transport?.updateVisual(alpha, dt, time, cameraPos);
    if (!this.def) return;
    const st = this.stages[Math.min(this.index, this.stages.length - 1)];
    this.objective.progress = st.progress?.() ?? '';
    const m = this.exploration.extraMarkers;
    m.length = 0;
    if (!this.ended && this.failTimer < 0) st.markers?.(m);
  }

  dispose() {
    this.stop();
    this.offKill();
    this.events.clear();
  }

  // --- building blocks ------------------------------------------------------------

  private spawn(kinds: EnemyKind[], at: { x: number; z: number }, opts: { alerted?: boolean; y?: number; spread?: number; facing?: { x: number; z: number } } = {}) {
    const list: EnemyController[] = [];
    const face = opts.facing ?? this.player.state.position;
    kinds.forEach((k, i) => {
      const a = (i / Math.max(kinds.length, 1)) * Math.PI * 2;
      const r = kinds.length > 1 ? (opts.spread ?? 160) : 0;
      const x = at.x + Math.cos(a) * r;
      const z = at.z + Math.sin(a) * r;
      const y = Math.max(opts.y ?? 480, this.terrain.surfaceAt(x, z) + 220) + (i % 2) * 50;
      const heading = Math.atan2(face.x - x, -(face.z - z));
      list.push(this.combat.ai.spawn(k, x, y, z, heading, { alerted: opts.alerted ?? true }));
    });
    return list;
  }

  /** A point `dist` metres from `from` in a direction away from the player's current heading spread. */
  private around(from: { x: number; z: number }, dist: number, angle: number) {
    return { x: from.x + Math.sin(angle) * dist, z: from.z - Math.cos(angle) * dist };
  }

  private reach(text: string, label: string, p: Vector3, radius = 220): Stage {
    return {
      text,
      step: () => (this.player.state.position.distanceTo(p) < radius ? 'done' : null),
      progress: () => `${(this.player.state.position.distanceTo(p) / 1000).toFixed(1)} km`,
      markers: (out) => out.push({ kind: 'gate', label, pos: p }),
    };
  }

  private destroyAll(text: string, get: () => { alive: boolean; position: Vector3 }[], enter?: () => void, label = 'TARGET'): Stage {
    return {
      text,
      enter,
      step: () => (get().every((e) => !e.alive) ? 'done' : null),
      progress: () => {
        const l = get();
        return `${l.filter((e) => !e.alive).length}/${l.length} destroyed`;
      },
      markers: (out) => {
        // the combat HUD already marks enemy aircraft; label ground targets only
        for (const e of get()) if (e.alive && !('aircraft' in e)) out.push({ kind: 'gate', label, pos: e.position });
      },
    };
  }

  private buildStages(id: MissionId): Stage[] {
    switch (id) {
      case 'patrol': {
        const village = new Vector3(2150, 260, 2250);
        const light = new Vector3(LANDMARKS.lighthouse.x, 300, LANDMARKS.lighthouse.z);
        let scouts: EnemyController[] = [];
        const runway = AIRFIELD.clone();
        return [
          this.reach('Fly over Saltreef Village', 'PATROL 1', village),
          this.reach('Fly over the lighthouse', 'PATROL 2', light),
          this.destroyAll(
            'Destroy the Ironreef scouts',
            () => scouts,
            () => {
              const p = this.player.state.position;
              _v.set(0, 0, -1).applyQuaternion(this.player.state.quaternion);
              scouts = this.spawn(['gnat', 'gnat'], { x: p.x + _v.x * 1700, z: p.z + _v.z * 1700 }, { y: 420 });
              this.events.emit('notice', { text: 'Two scouts ahead!', tone: 'warn' });
            },
          ),
          {
            text: 'Land on the Anchor Field runway',
            step: () => {
              const s = this.player.state;
              return s.grounded && s.speed < 30 && onRunway(s.position.x, s.position.z) ? 'done' : null;
            },
            progress: () => {
              const s = this.player.state;
              if (s.grounded) return 'Brake (throttle down)';
              return s.gear > 0.99 ? 'Gear down · slow, level touchdown' : `${(s.position.distanceTo(runway) / 1000).toFixed(1)} km · approach slowly to lower the gear`;
            },
            markers: (out) => out.push({ kind: 'gate', label: 'RUNWAY', pos: runway }),
          },
        ];
      }

      case 'intercept': {
        let raiders: EnemyController[] = [];
        let escorts: EnemyController[] = [];
        const ir = LANDMARKS.ironreef;
        return [
          {
            text: 'Destroy all 4 raiders before they reach Anchor Field',
            enter: () => {
              raiders = this.spawn(['gnat', 'gnat', 'gnat', 'gnat'], { x: ir.x + 400, z: ir.z - 300 }, { alerted: false, y: 520, spread: 140, facing: AIRFIELD });
              for (const r of raiders) {
                r.home.copy(AIRFIELD).setY(450);
                r.patrolRadius = 220;
              }
              escorts = this.spawn(['hound', 'hound'], { x: ir.x - 200, z: ir.z + 300 }, { alerted: true, y: 600 });
            },
            step: () => {
              for (const r of raiders) {
                if (r.alive && Math.hypot(r.position.x - AIRFIELD.x, r.position.z - AIRFIELD.z) < 900) return { fail: 'A raider reached Anchor Field' };
              }
              return raiders.every((r) => !r.alive) ? 'done' : null;
            },
            progress: () => {
              let nearest = Infinity;
              for (const r of raiders) if (r.alive) nearest = Math.min(nearest, Math.hypot(r.position.x - AIRFIELD.x, r.position.z - AIRFIELD.z));
              const left = raiders.filter((r) => r.alive).length;
              return `${left} left · closest ${(Math.max(0, nearest - 900) / 1000).toFixed(1)} km out`;
            },
            markers: (out) => out.push({ kind: 'friendly', label: 'ANCHOR FIELD', pos: AIRFIELD }),
          },
          this.destroyAll('Shoot down the Hound escort', () => escorts),
        ];
      }

      case 'strike': {
        let defenders: EnemyController[] = [];
        const ir = LANDMARKS.ironreef;
        const aa = this.combat.aaSites;
        return [
          this.destroyAll(
            'Destroy the 4 AA emplacements',
            () => aa,
            () => {
              this.combat.aaActive = true;
              for (const a of aa) a.revive();
              defenders = this.spawn(['gnat', 'gnat', 'hound'], { x: ir.x, z: ir.z }, { alerted: false, y: 460, spread: 600 });
              for (const d of defenders) {
                d.home.set(ir.x, 460, ir.z);
                d.patrolRadius = 650;
              }
            },
            'AA',
          ),
          this.destroyAll('Destroy the remaining fighters', () => defenders),
        ];
      }

      case 'escort': {
        const route = [new Vector3(1250, 360, 3150), new Vector3(2150, 360, 2250), new Vector3(2750, 400, 700), new Vector3(2550, 340, -600)];
        let t = 0;
        const waves: { at: number; kinds: EnemyKind[]; prey: number; done?: boolean }[] = [
          { at: 6, kinds: ['gnat', 'gnat'], prey: 2 },
          { at: 28, kinds: ['gnat', 'gnat', 'hound'], prey: 2 },
          { at: 50, kinds: ['hound', 'hound'], prey: 2 },
        ];
        return [
          {
            text: 'Keep the Albatross alive until it reaches Lighthouse Isle',
            enter: () => {
              const tr = new FriendlyTransport(this.scene, route, this.effects);
              tr.onHurt = () => {
                if (tr.health / tr.maxHealth < 0.35 && Math.random() < 0.05) this.events.emit('notice', { text: 'Albatross: we are hit badly!', tone: 'danger' });
              };
              this.transport = tr;
              this.combat.extraTargets.push(tr);
              t = 0;
            },
            step: (dt) => {
              const tr = this.transport!;
              t += dt;
              for (const w of waves) {
                if (w.done || t < w.at) continue;
                w.done = true;
                // raiders come in from the side of the route, ahead of the transport
                const side = Math.random() < 0.5 ? -1 : 1;
                _v.subVectors(tr.target, tr.position).setY(0).normalize();
                const at = { x: tr.position.x + _v.x * 1400 - _v.z * 900 * side, z: tr.position.z + _v.z * 1400 + _v.x * 900 * side };
                const list = this.spawn(w.kinds, at, { y: 450, facing: tr.position });
                list.slice(0, w.prey).forEach((e) => (e.prey = tr));
                this.events.emit('notice', { text: `${list.length} raiders inbound on the Albatross`, tone: 'warn' });
              }
              if (!tr.alive) return { fail: 'The Albatross was shot down' };
              return tr.arrived ? 'done' : null;
            },
            progress: () => {
              const tr = this.transport;
              if (!tr) return '';
              return `ALBATROSS HULL ${Math.round((tr.health / tr.maxHealth) * 100)}%`;
            },
            markers: (out) => {
              const tr = this.transport;
              if (tr?.alive) out.push({ kind: 'friendly', label: 'ALBATROSS', pos: tr.position });
              out.push({ kind: 'gate', label: 'DESTINATION', pos: route[route.length - 1] });
            },
          },
        ];
      }

      case 'holdout': {
        const DURATION = 120;
        let t = 0;
        let outside = 0;
        const waves: { at: number; kinds: EnemyKind[]; done?: boolean }[] = [
          { at: 0, kinds: ['gnat', 'gnat'] },
          { at: 25, kinds: ['hound', 'hound'] },
          { at: 55, kinds: ['talon', 'gnat', 'gnat'] },
          { at: 85, kinds: ['hound', 'hound', 'talon'] },
        ];
        return [
          {
            text: 'Defend Anchor Field for 2:00',
            enter: () => {
              t = 0;
              outside = 0;
            },
            step: (dt) => {
              t += dt;
              for (const w of waves) {
                if (w.done || t < w.at) continue;
                w.done = true;
                const at = this.around(AIRFIELD, 2300, Math.random() * Math.PI * 2);
                this.spawn(w.kinds, at, { y: 520 });
                this.events.emit('notice', { text: `${w.kinds.length} fighters inbound`, tone: 'warn' });
              }
              const p = this.player.state.position;
              const d = Math.hypot(p.x - AIRFIELD.x, p.z - AIRFIELD.z);
              outside = d > 2500 ? outside + dt : 0;
              this.objective.warning = outside > 0 ? `RETURN TO ANCHOR FIELD · ${Math.ceil(15 - outside)}` : '';
              if (outside > 15) return { fail: 'You left Anchor Field undefended' };
              return t >= DURATION ? 'done' : null;
            },
            progress: () => {
              const left = Math.max(0, DURATION - t);
              return `HOLD ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} · ${this.combat.ai.active} hostiles`;
            },
            markers: (out) => out.push({ kind: 'friendly', label: 'ANCHOR FIELD', pos: AIRFIELD }),
          },
        ];
      }
    }
  }
}
