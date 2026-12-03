import { Euler, Quaternion, Scene, Vector3 } from 'three';
import { Aircraft } from '../aircraft/Aircraft';
import { KESTREL } from '../aircraft/AircraftStats';
import { settleOnGround, type FlightAssist } from '../aircraft/FlightPhysics';
import { CameraManager, type CameraTarget } from '../camera/CameraManager';
import { Effects } from '../effects/Particles';
import { InputManager } from '../input/InputManager';
import { ExplorationManager } from '../exploration/ExplorationManager';
import { buildMapCanvas } from '../exploration/MapImage';
import type { SaveManager } from '../progression/SaveManager';
import { Renderer } from '../rendering/Renderer';
import { WorldManager } from '../world/WorldManager';
import { Emitter } from './Emitter';
import { QUALITY_PROFILES, SPAWN, WORLD, type QualityLevel, type QualityProfile } from './GameConfig';
import { GameLoop } from './GameLoop';
import { clamp, RAD2DEG, wrapAngle } from './math';
import type { EngineSettings } from './Settings';
import { createTelemetry, type CameraMode, type DebugInfo, type Telemetry } from './Telemetry';

export type EngineMode = 'attract' | 'flight';

export interface EngineEvents {
  ready: { buildMs: number };
  telemetry: Telemetry;
  debug: DebugInfo;
  pauseRequest: void;
  toggleDebug: void;
  notice: { text: string; tone: 'info' | 'warn' | 'danger' };
}

const GEAR_HEIGHT = 1.7;
const HIT_RADIUS = 3.2;
const _fwd = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _euler = new Euler();
const _turbQ = new Quaternion();

/**
 * Owns the Three.js runtime: renderer, scene, world, aircraft, cameras, input
 * and the fixed-step loop. React talks to it only through methods and events.
 */
export class GameEngine {
  readonly events = new Emitter<EngineEvents>();
  readonly input: InputManager;
  readonly quality: QualityLevel;
  private profile: QualityProfile;
  private renderer: Renderer;
  private scene = new Scene();
  private world: WorldManager;
  readonly exploration: ExplorationManager;
  /** Pixel chart of the archipelago for the radar and logbook. */
  readonly mapCanvas: HTMLCanvasElement;
  private wasManeuver = false;
  private prevPos = new Vector3();
  private effects: Effects;
  private player: Aircraft;
  private cameras: CameraManager;
  private loop = new GameLoop();
  private telemetry = createTelemetry();
  private camTarget: CameraTarget;
  private assist: FlightAssist = { autoLevel: true, sensitivity: 1 };
  private mode: EngineMode = 'attract';
  private paused = false;
  private renderOnce = true;
  private time = 0;
  private simTime = 0;
  private respawnTimer = 0;
  private lastCollision = 'none';
  private autopilotAngle = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private lastFrameMs = 16.7;
  private resizeObserver: ResizeObserver;
  private container: HTMLElement;

  constructor(canvas: HTMLCanvasElement, container: HTMLElement, settings: EngineSettings, quality: QualityLevel, saves: SaveManager) {
    const t0 = performance.now();
    this.container = container;
    this.quality = quality;
    this.profile = QUALITY_PROFILES[quality];
    this.renderer = new Renderer(canvas, this.profile);
    this.world = new WorldManager(this.scene, this.renderer.gl, this.profile);
    this.exploration = new ExplorationManager(this.scene, this.world, saves);
    this.mapCanvas = buildMapCanvas(this.world.terrain);
    this.effects = new Effects(this.profile.particleBudget);
    this.scene.add(this.effects.smoke.points, this.effects.fire.points);
    this.player = new Aircraft(this.scene, KESTREL);
    this.cameras = new CameraManager(1, (x, z) => this.world.terrain.surfaceAt(x, z));
    this.cameras.setFar(this.profile.drawDistance * 1.25);
    this.input = new InputManager(container, settings);
    this.camTarget = {
      position: this.player.renderPosition,
      quaternion: this.player.renderQuaternion,
      velocity: this.player.state.velocity,
      speed: 0,
      boosting: false,
      maxSpeed: KESTREL.maxSpeed,
      alive: true,
    };
    this.applySettings(settings);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.enterAttract();
    // warm up shader programs before the first visible frame
    this.renderer.gl.compile(this.scene, this.cameras.camera);
    this.events.emit('ready', { buildMs: performance.now() - t0 });
  }

  start() {
    this.renderer.gl.setAnimationLoop(this.frame);
  }

  // --- public API ------------------------------------------------------------
  startFlight() {
    this.mode = 'flight';
    this.exploration.abandonCourse();
    this.respawn();
    this.cameras.setMode('chase');
    this.cameras.snap();
    this.setPaused(false);
  }

  /** Free flight that begins lined up with a course's start gate. */
  startCourse(id: string) {
    this.startFlight();
    const sp = this.exploration.courseSpawn(id);
    this.player.reset(sp.x, sp.y, sp.z, sp.heading, 115);
    this.exploration.armCourse(id);
    this.cameras.snap();
  }

  /** Same course again from its spawn point (after a result or a crash). */
  retryCourse(id: string) {
    this.startCourse(id);
  }

  enterAttract() {
    this.mode = 'attract';
    this.exploration.abandonCourse();
    this.autopilotAngle = 2.2;
    const r = 1900;
    this.player.reset(Math.sin(this.autopilotAngle) * r, 320, Math.cos(this.autopilotAngle) * r, Math.PI / 2 - this.autopilotAngle, 120);
    this.cameras.setMode('cinematic');
    this.cameras.snap();
    this.setPaused(false);
  }

  setPaused(p: boolean) {
    if (this.paused === p) return;
    this.paused = p;
    this.input.reset();
    this.loop.resetClock();
    this.renderOnce = true;
  }

  isPaused() {
    return this.paused;
  }

  setCameraMode(mode: CameraMode) {
    this.cameras.setMode(mode);
    this.player.setCockpitView(mode === 'cockpit');
  }

  cycleCamera() {
    const m = this.cameras.cycle();
    this.player.setCockpitView(m === 'cockpit');
  }

  applySettings(s: EngineSettings) {
    this.assist.autoLevel = s.autoLevel;
    this.assist.sensitivity = clamp(s.sensitivity, 0.4, 1.6);
    this.input.applySettings(s);
    this.cameras.shakeEnabled = s.cameraShake;
    this.renderer.setPixelFilter(s.pixelFilter);
    this.world.weather.setMode(s.weather);
    this.renderOnce = true;
  }

  dispose() {
    this.renderer.gl.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.dispose();
    this.exploration.dispose();
    this.player.dispose();
    this.effects.dispose();
    this.world.dispose();
    this.renderer.dispose();
    this.events.clear();
  }

  // --- internals ---------------------------------------------------------------
  private onVisibility = () => {
    if (document.hidden && this.mode === 'flight' && !this.paused) this.events.emit('pauseRequest', undefined);
  };

  private handleResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.resize(w, h);
    this.cameras.resize(w / Math.max(h, 1));
    this.renderOnce = true;
  }

  private respawn() {
    this.player.reset(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.heading, SPAWN.speed);
    this.respawnTimer = 0;
    this.lastCollision = 'none';
    this.player.setCockpitView(this.cameras.mode === 'cockpit');
    this.cameras.snap();
  }

  private crash(reason: string, water: boolean) {
    const p = this.player.state.position;
    if (water) this.effects.splash(p.x, p.z, 1.4);
    this.effects.explosion(p.x, Math.max(p.y, 1), p.z, 1.3);
    this.player.destroy();
    this.cameras.addShake(2.5);
    this.respawnTimer = 3;
    this.lastCollision = reason;
    if (this.mode === 'flight') this.exploration.onCrash();
    if (this.mode === 'flight') this.events.emit('notice', { text: `Crashed: ${reason}`, tone: 'danger' });
  }

  private autopilot() {
    const s = this.player.state;
    const f = this.input.flight;
    const r = 1900;
    const ang = Math.atan2(s.position.x, s.position.z);
    const targetAng = ang + 0.32;
    const tx = Math.sin(targetAng) * r;
    const tz = Math.cos(targetAng) * r;
    _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
    _right.set(1, 0, 0).applyQuaternion(s.quaternion);
    const heading = Math.atan2(_fwd.x, _fwd.z);
    const want = Math.atan2(tx - s.position.x, tz - s.position.z);
    const dh = wrapAngle(want - heading);
    const bank = Math.asin(clamp(-_right.y, -1, 1));
    const desiredBank = clamp(-dh * 2.2, -0.9, 0.9);
    f.roll = clamp((desiredBank - bank) * 2.5, -1, 1);
    f.pitch = clamp((330 - s.position.y) * 0.008 - s.velocity.y * 0.03 + Math.abs(bank) * 0.35, -0.6, 0.8);
    f.yaw = 0;
    f.throttleAxis = 0;
    f.throttleSet = 0.62;
    f.boost = false;
    f.barrelRoll = 0;
  }

  private simStep = (dt: number) => {
    this.simTime += dt;
    const ac = this.player;
    if (!ac.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        if (this.mode === 'flight') this.respawn();
        else this.enterAttract();
      }
      return;
    }
    if (this.mode === 'attract') this.autopilot();
    this.prevPos.copy(ac.state.position);
    ac.step(this.input.flight, this.mode === 'attract' ? { autoLevel: false, sensitivity: 1 } : this.assist, dt);
    this.input.consumeOneShots();
    this.applyWeather(dt);
    this.resolveCollisions();
    if (this.mode === 'flight' && ac.alive) {
      const s = ac.state;
      const p = s.position;
      _up.set(0, 1, 0).applyQuaternion(s.quaternion);
      const ground = this.world.terrain.heightAt(p.x, p.z);
      const rollStarted = s.maneuver.active && !this.wasManeuver;
      this.wasManeuver = s.maneuver.active;
      this.exploration.step(dt, {
        prev: this.prevPos,
        pos: p,
        speed: s.speed,
        agl: p.y - Math.max(ground, WORLD.seaLevel),
        overWater: ground < 0,
        upY: _up.y,
        grounded: s.grounded,
        rollStarted,
      });
    }
  };

  /** Wind drifts the aircraft; turbulence adds smooth bumps scaled by the weather. */
  private applyWeather(dt: number) {
    const s = this.player.state;
    if (s.grounded) return;
    const w = this.world.weather;
    s.position.x += w.wind.x * dt * 0.35;
    s.position.z += w.wind.z * dt * 0.35;
    const turb = w.turbulence * (this.mode === 'attract' ? 0.3 : 1);
    if (turb < 0.01) return;
    const t = this.simTime;
    const n1 = Math.sin(t * 1.7) * 0.6 + Math.sin(t * 4.3 + 1.2) * 0.4;
    const n2 = Math.sin(t * 2.3 + 0.7) * 0.6 + Math.sin(t * 5.1 + 2.1) * 0.4;
    const n3 = Math.sin(t * 1.1 + 2.9) * 0.5 + Math.sin(t * 3.7) * 0.5;
    _euler.set(n1 * turb * 0.12 * dt, 0, n2 * turb * 0.22 * dt);
    _turbQ.setFromEuler(_euler);
    s.quaternion.multiply(_turbQ);
    s.position.y += n3 * turb * 3.5 * dt;
    if (turb > 0.5 && Math.abs(n3) > 0.85) this.cameras.addShake(turb * 0.05);
  }

  private resolveCollisions() {
    const ac = this.player;
    const s = ac.state;
    const p = s.position;
    const terrainH = this.world.terrain.heightAt(p.x, p.z);
    const onWater = terrainH < 0.4;
    const surface = Math.max(terrainH, WORLD.seaLevel);
    _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
    _up.set(0, 1, 0).applyQuaternion(s.quaternion);

    if (s.grounded) {
      if (onWater || this.world.terrain.slopeAt(p.x, p.z) > 0.25) {
        this.crash(onWater ? 'ditched in the sea' : 'rough terrain', onWater);
        return;
      }
      p.y = surface + GEAR_HEIGHT;
      s.velocity.y = 0;
      settleOnGround(s);
      _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
      if (_fwd.y > 0.03 && s.speed > ac.stats.stallSpeed * 1.05) {
        s.grounded = false;
        if (this.mode === 'flight') this.events.emit('notice', { text: 'Airborne', tone: 'info' });
      }
    } else if (p.y - GEAR_HEIGHT < surface) {
      const gentle =
        !onWater && s.velocity.y > -7 && _up.y > 0.9 && _fwd.y > -0.2 && s.speed < ac.stats.maxSpeed && this.world.terrain.slopeAt(p.x, p.z) < 0.12;
      if (gentle) {
        if (this.mode === 'flight') this.exploration.onTouchdown(p.x, p.z, -s.velocity.y);
        s.grounded = true;
        p.y = surface + GEAR_HEIGHT;
        s.velocity.y = 0;
        settleOnGround(s);
        this.lastCollision = 'landed';
        if (this.mode === 'flight') this.events.emit('notice', { text: 'Touchdown', tone: 'info' });
      } else {
        this.crash(onWater ? 'hit the water' : 'hit terrain', onWater);
        return;
      }
    }

    const hit = this.world.colliders.query(p, HIT_RADIUS);
    if (hit) this.crash(`hit ${hit.name.toLowerCase()}`, false);
  }

  private frame = (now: number) => {
    const dt = this.loop.frameDelta(now);
    const frameStart = performance.now();

    this.input.poll(dt);
    if (this.input.edges.debug) this.events.emit('toggleDebug', undefined);
    if (this.mode === 'flight') {
      if (this.input.edges.pause) this.events.emit('pauseRequest', undefined);
      if (this.input.edges.camera && !this.paused) this.cycleCamera();
    }

    if (this.paused) {
      if (this.renderOnce) {
        this.renderer.gl.render(this.scene, this.cameras.camera);
        this.renderOnce = false;
      }
      return;
    }

    this.time += dt;
    const alpha = this.loop.advance(dt, this.simStep);
    const ac = this.player;
    ac.updateVisual(alpha, dt, this.time, this.cameras.camera.position);

    const ct = this.camTarget;
    ct.speed = ac.state.speed;
    ct.boosting = ac.state.boosting;
    ct.alive = ac.alive;
    this.cameras.update(dt, ct, this.time);
    this.world.update(dt, this.time, this.cameras.camera.position, ac.renderPosition, this.effects);
    this.exploration.update(this.time, this.cameras.camera, ac.renderPosition, this.mode === 'flight' && ac.alive);
    this.effects.setScale(this.renderer.drawingBufferHeight, this.cameras.camera.fov);
    this.effects.update(dt);

    // engine heat haze: small pixel puffs while boosting
    if (ac.alive && ac.state.boosting && Math.random() < 0.6) {
      _fwd.set(0, 0, 8.6).applyQuaternion(ac.renderQuaternion).add(ac.renderPosition);
      this.effects.smoke.spawn({
        x: _fwd.x, y: _fwd.y, z: _fwd.z,
        life: 0.9, size0: 1.2, size1: 3.5,
        color0: [0.85, 0.88, 0.95, 0.55], color1: [0.9, 0.92, 0.96, 0],
      });
    }

    this.renderer.gl.render(this.scene, this.cameras.camera);

    this.updateTelemetry();
    this.lastFrameMs = performance.now() - frameStart;
    this.updateStats(dt);
    if (this.renderer.adapt(dt * 1000, dt)) this.cameras.resize(this.renderer.width / this.renderer.height);
  };

  private updateTelemetry() {
    const t = this.telemetry;
    const s = this.player.state;
    _fwd.set(0, 0, -1).applyQuaternion(s.quaternion);
    _right.set(1, 0, 0).applyQuaternion(s.quaternion);
    _up.set(0, 1, 0).applyQuaternion(s.quaternion);
    const surface = this.world.terrain.surfaceAt(s.position.x, s.position.z);
    t.x = s.position.x;
    t.z = s.position.z;
    t.speed = s.speed;
    t.altitude = s.position.y;
    t.agl = s.position.y - surface - (s.grounded ? GEAR_HEIGHT : 0);
    t.verticalSpeed = s.velocity.y;
    t.heading = (Math.atan2(_fwd.x, -_fwd.z) * RAD2DEG + 360) % 360;
    t.pitch = Math.asin(clamp(_fwd.y, -1, 1)) * RAD2DEG;
    t.bank = Math.atan2(-_right.y, _up.y) * RAD2DEG;
    t.throttle = s.throttle;
    t.boost = s.boost / this.player.stats.boostCapacity;
    t.boosting = s.boosting;
    t.health = this.player.health / this.player.stats.maxHealth;
    t.gLoad = s.gLoad;
    t.stalled = s.stalled;
    t.grounded = s.grounded;
    t.pullUp = this.player.alive && !s.grounded && s.velocity.y < -2 && t.agl < 400 && t.agl / -s.velocity.y < 4.5;
    t.boundary = s.boundary;
    t.ceiling = s.ceiling;
    t.crashed = !this.player.alive;
    t.respawnIn = Math.max(0, this.respawnTimer);
    t.cameraMode = this.cameras.mode;
    t.fovDeg = this.cameras.camera.fov;
    const w = this.world.weather;
    t.weather = w.label;
    t.windSpeed = w.windSpeed;
    t.windFrom = (Math.atan2(-w.wind.x, w.wind.z) * RAD2DEG + 360) % 360;
    t.cloud = this.cameras.mode === 'overhead' ? 0 : this.world.clouds.densityAt(this.cameras.camera.position);
    this.events.emit('telemetry', t);
  }

  private updateStats(dt: number) {
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime < 0.25) return;
    const info = this.renderer.gl.info;
    const p = this.player.state.position;
    const near = this.world.colliders.nearest(p);
    const ground = this.world.terrain.heightAt(p.x, p.z);
    this.events.emit('debug', {
      fps: this.fpsFrames / this.fpsTime,
      frameMs: this.lastFrameMs,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      renderScale: this.renderer.renderScale,
      quality: this.quality,
      x: p.x,
      y: p.y,
      z: p.z,
      speed: this.player.state.speed,
      altitude: p.y,
      groundHeight: ground,
      collision: `${this.lastCollision}${near ? ` · nearest ${near.name} ${near.dist.toFixed(0)}m` : ''}`,
    });
    this.fpsFrames = 0;
    this.fpsTime = 0;
  }
}
