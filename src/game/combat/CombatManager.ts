import { Vector3, type PerspectiveCamera, type Scene } from 'three';
import type { Aircraft } from '../aircraft/Aircraft';
import { AIManager } from '../ai/AIManager';
import { EnemyController, type AIContext } from '../ai/EnemyController';
import { DIFFICULTY, ENEMIES, type Difficulty, type EnemyKind } from '../ai/EnemyTypes';
import { Emitter } from '../core/Emitter';
import type { Effects } from '../effects/Particles';
import { onRunway } from '../exploration/Feats';
import type { CombatInput } from '../input/InputManager';
import type { SaveManager } from '../progression/SaveManager';
import { LANDMARKS } from '../world/IslandDefs';
import type { WorldManager } from '../world/WorldManager';
import { AASite } from './AASite';
import { createCombatHud, MAX_ENEMY_MARKERS, projectPoint, type CombatHud } from './CombatHud';
import { newCombatantId, type Combatant } from './Combatant';
import { DamageSystem } from './DamageSystem';
import { ProjectileSystem } from './ProjectileSystem';
import { TargetingSystem } from './TargetingSystem';
import { WeaponRack } from './WeaponSystem';
import { playAreaDistance } from '../core/GameConfig';

const _axis = { x: 0, z: 0 };

export type CombatMode = 'off' | 'free' | 'dogfight' | 'survival' | 'mission';

export interface DogfightResult {
  mode: 'dogfight' | 'survival';
  won: boolean;
  difficulty: Difficulty;
  score: number;
  kills: number;
  waves: number;
  waveTotal: number;
  accuracy: number;
  xp: number;
  credits: number;
  best?: number;
  newBest: boolean;
  time: number;
}

export interface CombatEvents {
  notice: { text: string; tone: 'info' | 'warn' | 'danger' };
  kill: { name: string; points: number; xp: number; credits: number; combo: number };
  dogfightEnd: DogfightResult;
}

/** The player's aircraft as a combatant. */
class PlayerCombatant implements Combatant {
  readonly id = newCombatantId();
  readonly name = 'Player';
  readonly faction = 'player' as const;
  readonly kind = 'air' as const;
  readonly radius = 6;
  alive = true;
  private ac: Aircraft;
  private onDown: (source: Combatant | null) => void;
  private onHurt: (amount: number) => void;
  constructor(ac: Aircraft, onHurt: (amount: number) => void, onDown: (source: Combatant | null) => void) {
    this.ac = ac;
    this.onHurt = onHurt;
    this.onDown = onDown;
  }
  get position() {
    return this.ac.state.position;
  }
  get velocity() {
    return this.ac.state.velocity;
  }
  get maxHealth() {
    return this.ac.stats.maxHealth;
  }
  get health() {
    return this.ac.health;
  }
  set health(v: number) {
    this.ac.health = v;
  }
  onDamaged(amount: number) {
    this.onHurt(amount);
  }
  onKilled(source: Combatant | null) {
    this.onDown(source);
  }
}

interface WaveDef {
  enemies: EnemyKind[];
  hardExtra: EnemyKind[];
}

/** Dogfight: three escalating waves. */
const WAVES: WaveDef[] = [
  { enemies: ['gnat', 'gnat'], hardExtra: ['gnat'] },
  { enemies: ['hound', 'hound', 'gnat'], hardExtra: ['hound'] },
  { enemies: ['talon', 'hound', 'hound'], hardExtra: ['talon'] },
];

/** Arena over the southern sea, clear of tall terrain. */
const ARENA = { x: 1100, z: 2500 };
export const DOGFIGHT_SPAWN = { x: -500, y: 450, z: 2900, heading: Math.PI / 2 };

/** Survival: endless waves; more and tougher enemies each round. */
export function survivalWave(n: number): EnemyKind[] {
  const count = Math.min(2 + Math.floor((n - 1) / 2), 7);
  const talons = Math.min(Math.max(0, Math.floor((n - 1) / 3)), 3);
  const hounds = Math.min(count - talons, Math.floor(n / 2) + (n >= 3 ? 1 : 0));
  const list: EnemyKind[] = [];
  for (let i = 0; i < talons; i++) list.push('talon');
  for (let i = 0; i < hounds; i++) list.push('hound');
  while (list.length < count) list.push('gnat');
  return list;
}

const GARRISON_RESPAWN = 150;
const _fwd = new Vector3();
const _tmp = new Vector3();

/**
 * Orchestrates combat: player weapons, projectiles, damage, targeting, enemy AI,
 * Ironreef's AA, the free-flight garrison and Dogfight waves. Writes a HUD snapshot.
 */
export class CombatManager {
  readonly events = new Emitter<CombatEvents>();
  readonly damage = new DamageSystem();
  readonly projectiles: ProjectileSystem;
  readonly ai: AIManager;
  readonly targeting = new TargetingSystem();
  readonly rack = new WeaponRack({ ammo: { guns: 800, rockets: 18, missiles: 6 } });
  readonly hud: CombatHud = createCombatHud();
  readonly player: PlayerCombatant;
  readonly aaSites: AASite[];
  readonly blips: { x: number; z: number; kind: 'enemy' | 'enemy-ground' }[] = [];
  /** Extra combatants that can be hit (e.g. a friendly transport in a mission). */
  readonly extraTargets: Combatant[] = [];
  mode: CombatMode = 'off';
  difficulty: Difficulty = 'normal';
  /** Ironreef's AA emplacements shoot and can be targeted (free flight, some missions). */
  aaActive = false;
  /** Called when enemy fire destroys the player. */
  onPlayerShotDown?: () => void;
  /** Called when the player takes damage (for camera shake). */
  onPlayerHurt?: (amount: number) => void;

  private world: WorldManager;
  private effects: Effects;
  private saves: SaveManager;
  private playerAc: Aircraft;
  private targets: Combatant[] = [];
  private time = 0;
  private garrisonTimer = 0;
  private garrison: Combatant[] = [];
  // dogfight state
  private wave = 0;
  private waveTimer = 0;
  private waveActive = false;
  private runTime = 0;
  private endTimer = -1;
  private ended = false;
  private score = 0;
  private kills = 0;
  private combo = 1;
  private lastKillTime = -100;
  private rearmAcc = 0;

  constructor(scene: Scene, world: WorldManager, effects: Effects, player: Aircraft, saves: SaveManager) {
    this.world = world;
    this.effects = effects;
    this.saves = saves;
    this.playerAc = player;
    this.projectiles = new ProjectileSystem(scene, world.terrain, this.damage, effects);
    this.ai = new AIManager(scene);
    this.player = new PlayerCombatant(
      player,
      (amount) => {
        this.hud.damageFlash = Math.min(0.6, 0.25 + amount * 0.03);
        this.onPlayerHurt?.(amount);
      },
      () => this.onPlayerShotDown?.(),
    );
    this.aaSites = world.landmarks.aaSites.map((o) => new AASite(o));
    this.damage.events.on('hit', (h) => {
      if (h.source === this.player && h.target !== this.player) this.hud.hitFlash = 0.18;
    });
    this.damage.events.on('kill', (k) => this.onKill(k.target, k.source));
  }

  // --- modes -------------------------------------------------------------------
  setMode(mode: CombatMode, difficulty: Difficulty = 'normal') {
    this.mode = mode;
    this.difficulty = mode === 'survival' ? 'normal' : difficulty;
    this.ai.difficulty = mode === 'dogfight' ? difficulty : 'normal';
    this.damage.playerDamageScale = mode === 'dogfight' ? DIFFICULTY[difficulty].damage : 1;
    this.aaActive = mode === 'free';
    this.ai.clear();
    this.projectiles.clear();
    this.targeting.reset();
    this.extraTargets.length = 0;
    this.garrison = [];
    this.garrisonTimer = 0;
    for (const s of this.aaSites) s.revive();
    this.score = 0;
    this.kills = 0;
    this.combo = 1;
    this.wave = 0;
    this.waveActive = false;
    this.waveTimer = 3;
    this.runTime = 0;
    this.endTimer = -1;
    this.ended = false;
    this.projectiles.playerShots = 0;
    this.projectiles.playerHits = 0;
    this.rack.rearm(1);
    this.player.alive = true;
    this.hud.banner = this.waveMode ? 'WAVE 1 INBOUND' : '';
    if (mode === 'free') this.spawnGarrison();
  }

  /** Fresh aircraft after a respawn: full ammo, new combatant life. */
  onPlayerRespawn() {
    this.player.alive = true;
    this.rack.rearm(1);
    this.targeting.reset();
  }

  /** The player crashed or was shot down. */
  onPlayerDown() {
    this.player.alive = false;
    this.combo = 1;
    if (this.waveMode && !this.ended) this.endTimer = 2.5;
  }

  /** Dogfight and Survival: wave arenas where being shot down ends the run. */
  get waveMode() {
    return this.mode === 'dogfight' || this.mode === 'survival';
  }

  /** Modes where the run ends with a results screen instead of a respawn. */
  get awaitingResult() {
    return this.waveMode || this.mode === 'mission';
  }

  private get waveTotal() {
    return this.mode === 'survival' ? 0 : WAVES.length;
  }

  private spawnGarrison() {
    const ir = LANDMARKS.ironreef;
    this.garrison = [];
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI;
      const e = this.ai.spawn('gnat', ir.x + Math.cos(a) * 600, 420 + i * 60, ir.z + Math.sin(a) * 600, a + Math.PI, { patrolRadius: 650 });
      e.home.set(ir.x, 420 + i * 60, ir.z);
      this.garrison.push(e);
    }
    for (const s of this.aaSites) {
      s.revive();
      this.garrison.push(s);
    }
  }

  private spawnWave() {
    let list: EnemyKind[];
    if (this.mode === 'survival') {
      const n = this.wave + 1;
      list = survivalWave(n);
      // later waves hit harder and fly sharper
      this.ai.difficulty = n >= 7 ? 'hard' : 'normal';
      this.damage.playerDamageScale = Math.min(2, 1 + 0.07 * (n - 1));
    } else {
      const def = WAVES[this.wave];
      list = [...def.enemies, ...(this.difficulty === 'hard' ? def.hardExtra : [])];
    }
    // spawn on the far side of the arena from the player, spread out
    const p = this.player.position;
    _tmp.set(ARENA.x - p.x, 0, ARENA.z - p.z);
    if (_tmp.lengthSq() < 1) _tmp.set(1, 0, 0);
    _tmp.normalize();
    const base = Math.atan2(_tmp.z, _tmp.x);
    list.forEach((kind, i) => {
      const a = base + (i - (list.length - 1) / 2) * 0.35;
      const d = 2000 + i * 120;
      let x = p.x + Math.cos(a) * d;
      let z = p.z + Math.sin(a) * d;
      // keep spawns inside the play area
      const r = playAreaDistance(x, z, _axis);
      if (r > 3300) {
        x = _axis.x + ((x - _axis.x) * 3300) / r;
        z = _axis.z + ((z - _axis.z) * 3300) / r;
      }
      const y = Math.max(450 + (i % 2) * 120, this.world.terrain.surfaceAt(x, z) + 250);
      const heading = Math.atan2(p.x - x, -(p.z - z));
      this.ai.spawn(kind, x, y, z, heading, { alerted: true });
    });
    this.waveActive = true;
    this.hud.banner = '';
    const of = this.waveTotal ? `/${this.waveTotal}` : '';
    this.events.emit('notice', { text: `Wave ${this.wave + 1}${of}: ${list.length} hostiles`, tone: 'warn' });
  }

  // --- kills & scoring ---------------------------------------------------------
  private onKill(target: Combatant, source: Combatant | null) {
    if (target === this.player) return;
    const def = target instanceof EnemyController ? ENEMIES[target.def.kind] : null;
    if (target.kind === 'ground') {
      const p = target.position;
      this.effects.explosion(p.x, p.y, p.z, 1.4);
    }
    if (source !== this.player) return;
    const base = def ? def.profile.score : 120;
    const xp = def ? def.profile.xp : 50;
    const credits = def ? def.profile.credits : 25;
    this.combo = this.time - this.lastKillTime < 10 ? Math.min(2, this.combo + 0.25) : 1;
    this.lastKillTime = this.time;
    const survivalMult = this.mode === 'survival' ? 1 + 0.1 * this.wave : 1;
    const points = Math.round(base * DIFFICULTY[this.mode === 'dogfight' ? this.difficulty : 'normal'].score * this.combo * survivalMult);
    this.score += points;
    this.kills++;
    this.hud.killFlash = 0.5;
    this.saves.addReward(xp, credits);
    this.saves.addStats({ kills: 1 });
    this.events.emit('kill', { name: target.name, points, xp, credits, combo: this.combo });
  }

  private finishDogfight(won: boolean) {
    this.ended = true;
    const mult = DIFFICULTY[this.difficulty].score;
    let xp = 0;
    let credits = 0;
    const survival = this.mode === 'survival';
    if (survival) {
      // survival always ends in defeat; pay for every wave survived
      xp = 40 * this.wave;
      credits = 30 * this.wave;
      this.saves.addReward(xp, credits);
      if (this.wave > this.saves.profile.stats.survivalBestWave) this.saves.addStats({ survivalBestWave: this.wave - this.saves.profile.stats.survivalBestWave }, true);
    } else if (won) {
      const bonus = Math.round(500 * mult + (this.playerAc.health / this.playerAc.stats.maxHealth) * 300);
      this.score += bonus;
      xp = Math.round(150 * mult);
      credits = Math.round(100 * mult);
      this.saves.addReward(xp, credits);
      this.saves.addStats({ dogfightsWon: 1 });
    }
    const key = survival ? 'survival' : `dogfight-${this.difficulty}`;
    const best = this.saves.recordScore(key, this.score);
    const shots = this.projectiles.playerShots;
    this.events.emit('dogfightEnd', {
      mode: survival ? 'survival' : 'dogfight',
      won,
      difficulty: this.difficulty,
      score: this.score,
      kills: this.kills,
      waves: won ? WAVES.length : this.wave,
      waveTotal: this.waveTotal,
      accuracy: shots ? this.projectiles.playerHits / shots : 0,
      xp,
      credits,
      best,
      newBest: best === undefined || this.score > best,
      time: this.runTime,
    });
  }

  // --- simulation -----------------------------------------------------------------
  /** One fixed step. `input` is null while the player is dead or in attract mode. */
  step(dt: number, input: CombatInput | null) {
    if (this.mode === 'off') return;
    this.time += dt;
    const ac = this.playerAc;
    const s = ac.state;
    this.rack.tick(dt);

    // player weapons
    if (input && this.player.alive && ac.alive) {
      if (input.switchWeapon) {
        this.rack.switchSecondary();
        this.targeting.lockTime = 0;
      }
      if (input.cycleTarget) this.targeting.cycle(s.position, s.quaternion, this.ai.enemies.filter((e) => e.alive), this.time);
      if (input.guns && !s.grounded) this.rack.fireGuns(dt, this.player, s.quaternion, this.projectiles);
      if ((input.secondary || input.secondaryHeld) && !s.grounded) {
        const missiles = this.rack.secondary === 'missiles';
        const target = missiles && this.targeting.locked ? this.targeting.target : null;
        if (this.rack.fireSecondary(this.player, s.quaternion, this.projectiles, target)) {
          if (missiles && !target) this.events.emit('notice', { text: 'Missile fired without lock', tone: 'warn' });
        }
      }
      // rearm & repair rolling slowly on the home runway
      this.hud.rearming = false;
      if (s.grounded && s.speed < 25 && onRunway(s.position.x, s.position.z)) {
        this.hud.rearming = true;
        this.rearmAcc += dt;
        ac.health = Math.min(ac.stats.maxHealth, ac.health + 15 * dt);
        if (this.rearmAcc > 0.5) {
          this.rearmAcc = 0;
          this.rack.rearm(0.1);
        }
      }
    }

    // targets list: player + live enemies + AA (rebuilt each step, small)
    const t = this.targets;
    t.length = 0;
    t.push(this.player);
    for (const e of this.ai.enemies) if (e.alive) t.push(e);
    for (const x of this.extraTargets) if (x.alive) t.push(x);
    if (this.aaActive) for (const a of this.aaSites) if (a.alive) t.push(a);

    const ctx: AIContext = {
      player: this.player,
      playerQuat: s.quaternion,
      playerGrounded: s.grounded || !ac.alive,
      terrain: this.world.terrain,
      colliders: this.world.colliders,
      projectiles: this.projectiles,
      damage: this.damage,
      effects: this.effects,
      time: this.time,
      difficulty: this.ai.difficulty,
    };
    this.ai.step(dt, ctx);
    if (this.aaActive) for (const a of this.aaSites) a.step(dt, this.player, ctx.playerGrounded, this.projectiles, this.effects);
    this.projectiles.step(dt, t);

    const enemyTargets = t.filter((c) => c.faction === 'enemy');
    this.targeting.update(dt, s.position, s.quaternion, s.speed, enemyTargets, this.rack.secondary === 'missiles', this.time);

    if (this.mode === 'free') this.stepGarrison(dt);
    else if (this.waveMode) this.stepDogfight(dt);
  }

  private stepGarrison(dt: number) {
    if (this.garrison.length && this.garrison.every((c) => !c.alive)) {
      if (this.garrisonTimer === 0) this.events.emit('notice', { text: 'Ironreef garrison neutralised', tone: 'info' });
      this.garrisonTimer += dt;
      if (this.garrisonTimer > GARRISON_RESPAWN && this.player.position.distanceTo(_tmp.set(LANDMARKS.ironreef.x, 0, LANDMARKS.ironreef.z)) > 2500) {
        this.garrisonTimer = 0;
        this.spawnGarrison();
      }
    }
  }

  private stepDogfight(dt: number) {
    if (this.ended) return;
    if (this.player.alive) this.runTime += dt;
    if (this.endTimer >= 0) {
      this.endTimer -= dt;
      if (this.endTimer < 0) this.finishDogfight(this.mode === 'dogfight' && this.wave >= WAVES.length && !this.waveActive);
      return;
    }
    if (this.waveActive) {
      if (this.ai.active === 0) {
        this.waveActive = false;
        this.wave++;
        const bonus = Math.round(250 * this.wave * DIFFICULTY[this.difficulty].score);
        this.score += bonus;
        if (this.mode === 'dogfight' && this.wave >= WAVES.length) {
          this.events.emit('notice', { text: `All waves cleared · +${bonus}`, tone: 'info' });
          this.endTimer = 2;
          return;
        }
        // breather: partial repair and rearm
        const survival = this.mode === 'survival';
        this.playerAc.health = Math.min(this.playerAc.stats.maxHealth, this.playerAc.health + this.playerAc.stats.maxHealth * (survival ? 0.25 : 0.35));
        this.rack.rearm(survival ? 0.4 : 0.5);
        this.events.emit('notice', { text: `Wave cleared · +${bonus} · repaired and rearmed`, tone: 'info' });
        this.waveTimer = 6;
        this.hud.banner = `WAVE ${this.wave + 1} INBOUND`;
      }
    } else {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0 && this.player.alive) this.spawnWave();
    }
  }

  // --- presentation ---------------------------------------------------------------
  updateVisuals(alpha: number, dt: number, time: number, cameraPos: Vector3) {
    this.ai.updateVisuals(alpha, dt, time, cameraPos, this.effects);
    this.projectiles.updateVisuals();
    // player damage smoke
    const ac = this.playerAc;
    if (this.mode !== 'off' && ac.alive && ac.health < ac.stats.maxHealth * 0.5 && Math.random() < (ac.health < ac.stats.maxHealth * 0.25 ? 0.7 : 0.35)) {
      _fwd.set(0, 0.4, 6).applyQuaternion(ac.renderQuaternion).add(ac.renderPosition);
      this.effects.smoke.spawn({ x: _fwd.x, y: _fwd.y, z: _fwd.z, life: 1.4, size0: 1.6, size1: 6, color0: [0.22, 0.22, 0.23, 0.7], color1: [0.5, 0.5, 0.52, 0] });
    }
  }

  updateHud(dt: number, camera: PerspectiveCamera) {
    const h = this.hud;
    h.active = this.mode !== 'off';
    h.mode = this.mode;
    if (!h.active) return;
    const s = this.playerAc.state;
    h.guns = this.rack.ammo.guns;
    h.gunsMax = this.rack.maxAmmo.guns;
    h.secondary = this.rack.secondaryDef.short;
    h.secondaryAmmo = this.rack.ammo[this.rack.secondary];
    h.secondaryMax = this.rack.maxAmmo[this.rack.secondary];
    h.hitFlash = Math.max(0, h.hitFlash - dt);
    h.killFlash = Math.max(0, h.killFlash - dt);
    h.damageFlash = Math.max(0, h.damageFlash - dt);
    h.score = this.score;
    h.kills = this.kills;
    h.combo = this.time - this.lastKillTime < 10 ? this.combo : 1;
    h.wave = this.mode === 'survival' ? this.wave + 1 : Math.min(this.wave + 1, WAVES.length);
    h.waveTotal = this.waveTotal;
    h.enemiesLeft = this.ai.active;

    // warnings
    const inc = this.projectiles.incomingTo(this.player);
    h.warnMissile = inc.count > 0 && this.playerAc.alive;
    h.warnLock = !h.warnMissile && this.playerAc.alive && this.ai.enemies.some((e) => e.alive && e.lock > 0.4);

    // target box, pipper, lock
    const tgt = this.targeting.target;
    const tb = h.target;
    tb.present = !!tgt && this.playerAc.alive;
    if (tgt && tb.present) {
      projectPoint(camera, tgt.position, tb, true);
      tb.name = tgt.name;
      tb.dist = tgt.position.distanceTo(s.position);
      tb.health = tgt.health / tgt.maxHealth;
      // apparent size as a fraction of screen height
      const fovRad = (camera.fov * Math.PI) / 180;
      tb.size = Math.min(0.25, Math.max(0.035, (tgt.radius * 2.4) / Math.max(tb.dist, 1) / fovRad));
    } else tb.visible = false;
    if (this.targeting.leadValid && tb.present) projectPoint(camera, this.targeting.lead, h.pipper, false);
    else h.pipper.visible = false;
    h.lock = this.rack.secondary === 'missiles' ? this.targeting.lockProgress : 0;
    h.locked = this.rack.secondary === 'missiles' && this.targeting.locked;

    // enemy indicators
    let n = 0;
    for (const e of this.targets) {
      if (e.faction !== 'enemy' || !e.alive || n >= MAX_ENEMY_MARKERS) continue;
      const m = h.enemies[n];
      projectPoint(camera, e.position, m, true);
      m.kind = e.kind;
      m.dist = e.position.distanceTo(s.position);
      m.targeted = e === tgt;
      // ground sites only show when reasonably close
      if (e.kind === 'ground' && m.dist > 2500) continue;
      n++;
    }
    h.enemyCount = n;
    for (let i = n; i < MAX_ENEMY_MARKERS; i++) h.enemies[i].visible = false;

    // radar blips
    this.blips.length = 0;
    for (const e of this.ai.enemies) if (e.alive) this.blips.push({ x: e.position.x, z: e.position.z, kind: 'enemy' });
    if (this.aaActive) for (const a of this.aaSites) if (a.alive) this.blips.push({ x: a.position.x, z: a.position.z, kind: 'enemy-ground' });
  }

  dispose() {
    this.ai.clear();
    this.projectiles.dispose();
    this.events.clear();
    this.damage.events.clear();
  }
}
