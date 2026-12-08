import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type Scene,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Effects } from '../effects/Particles';
import type { Terrain } from '../world/Terrain';
import type { Combatant, Faction } from './Combatant';
import type { DamageSystem } from './DamageSystem';
import { MISSILE, type WeaponDef } from './WeaponDefs';

const MAX_BULLETS = 600;
const MAX_ORDNANCE = 48;
const TRACER_LEN = 0.022; // seconds of travel drawn as a streak

interface Ordnance {
  active: boolean;
  guided: boolean;
  pos: Vector3;
  prev: Vector3;
  vel: Vector3;
  life: number;
  speed: number;
  maxSpeed: number;
  def: WeaponDef;
  faction: Faction;
  shooter: Combatant | null;
  target: Combatant | null;
  smokeTimer: number;
}

const _a = new Vector3();
const _b = new Vector3();
const _d = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3(1, 1, 1);
const FWD = new Vector3(0, 0, -1);

/**
 * Closest-approach test between segment a→b and a sphere. Returns the segment
 * parameter t in [0,1] of the first contact, or -1 if it misses.
 */
export function segmentSphere(a: Vector3, b: Vector3, c: Vector3, r: number): number {
  _d.subVectors(b, a);
  const len2 = _d.lengthSq();
  const fx = a.x - c.x;
  const fy = a.y - c.y;
  const fz = a.z - c.z;
  const bq = fx * _d.x + fy * _d.y + fz * _d.z;
  const cq = fx * fx + fy * fy + fz * fz - r * r;
  if (cq <= 0) return 0; // starts inside
  if (len2 === 0) return -1;
  const disc = bq * bq - len2 * cq;
  if (disc < 0) return -1;
  const t = (-bq - Math.sqrt(disc)) / len2;
  return t >= 0 && t <= 1 ? t : -1;
}

/**
 * Pooled bullets (drawn as tracer line segments) and ordnance (rockets and
 * missiles as instanced meshes with smoke trails). Bullets use swept segment
 * tests so fast rounds cannot tunnel through targets between steps.
 */
export class ProjectileSystem {
  // bullets as struct-of-arrays
  private bPos = new Float32Array(MAX_BULLETS * 3);
  private bVel = new Float32Array(MAX_BULLETS * 3);
  private bLife = new Float32Array(MAX_BULLETS);
  private bDamage = new Float32Array(MAX_BULLETS);
  private bFaction: Faction[] = new Array(MAX_BULLETS).fill('player');
  private bShooter: (Combatant | null)[] = new Array(MAX_BULLETS).fill(null);
  private bCount = 0;
  private tracerGeo = new BufferGeometry();
  private tracerPos = new Float32Array(MAX_BULLETS * 6);
  private tracerCol = new Float32Array(MAX_BULLETS * 6);
  readonly tracers: LineSegments;

  private ordnance: Ordnance[] = [];
  readonly ordnanceMesh: InstancedMesh;

  /** Shots fired / hits landed by the player's guns (accuracy stat). */
  playerShots = 0;
  playerHits = 0;

  private scene: Scene;
  private terrain: Terrain;
  private damage: DamageSystem;
  private effects: Effects;

  constructor(scene: Scene, terrain: Terrain, damage: DamageSystem, effects: Effects) {
    this.scene = scene;
    this.terrain = terrain;
    this.damage = damage;
    this.effects = effects;
    this.tracerGeo.setAttribute('position', new BufferAttribute(this.tracerPos, 3).setUsage(DynamicDrawUsage));
    this.tracerGeo.setAttribute('color', new BufferAttribute(this.tracerCol, 3).setUsage(DynamicDrawUsage));
    this.tracerGeo.setDrawRange(0, 0);
    this.tracers = new LineSegments(this.tracerGeo, new LineBasicMaterial({ vertexColors: true, fog: false }));
    this.tracers.frustumCulled = false;
    this.tracers.name = 'tracers';

    const body = new CylinderGeometry(0.16, 0.16, 2.6, 6);
    body.rotateX(Math.PI / 2);
    const nose = new ConeGeometry(0.16, 0.6, 6);
    nose.rotateX(-Math.PI / 2);
    nose.translate(0, 0, -1.6);
    const fins = new CylinderGeometry(0.42, 0.42, 0.05, 4);
    fins.rotateX(Math.PI / 2);
    fins.translate(0, 0, 1.1);
    const geo = mergeGeometries([body.toNonIndexed(), nose.toNonIndexed(), fins.toNonIndexed()])!;
    this.ordnanceMesh = new InstancedMesh(geo, new MeshBasicMaterial({ color: '#e9e4d6' }), MAX_ORDNANCE);
    this.ordnanceMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.ordnanceMesh.count = 0;
    this.ordnanceMesh.frustumCulled = false;
    this.ordnanceMesh.name = 'ordnance';
    for (let i = 0; i < MAX_ORDNANCE; i++) {
      this.ordnance.push({
        active: false,
        guided: false,
        pos: new Vector3(),
        prev: new Vector3(),
        vel: new Vector3(),
        life: 0,
        speed: 0,
        maxSpeed: 0,
        def: null as unknown as WeaponDef,
        faction: 'player',
        shooter: null,
        target: null,
        smokeTimer: 0,
      });
    }
    scene.add(this.tracers, this.ordnanceMesh);
  }

  fireBullet(pos: Vector3, vel: Vector3, life: number, damage: number, faction: Faction, shooter: Combatant | null) {
    if (this.bCount >= MAX_BULLETS) return;
    const i = this.bCount++;
    this.bPos[i * 3] = pos.x;
    this.bPos[i * 3 + 1] = pos.y;
    this.bPos[i * 3 + 2] = pos.z;
    this.bVel[i * 3] = vel.x;
    this.bVel[i * 3 + 1] = vel.y;
    this.bVel[i * 3 + 2] = vel.z;
    this.bLife[i] = life;
    this.bDamage[i] = damage;
    this.bFaction[i] = faction;
    this.bShooter[i] = shooter;
    if (faction === 'player') this.playerShots++;
  }

  /** Launch a rocket (target null) or missile (target = locked combatant or null for dumb-fire). */
  launch(def: WeaponDef, pos: Vector3, vel: Vector3, faction: Faction, shooter: Combatant | null, target: Combatant | null) {
    const o = this.ordnance.find((x) => !x.active);
    if (!o) return null;
    o.active = true;
    o.def = def;
    o.guided = def.id === 'missiles' && !!target;
    o.target = target;
    o.pos.copy(pos);
    o.prev.copy(pos);
    o.vel.copy(vel);
    o.speed = vel.length();
    o.maxSpeed = def.id === 'missiles' ? def.speed : o.speed;
    o.life = def.id === 'missiles' ? MISSILE.life : def.range / Math.max(o.speed, 1);
    o.faction = faction;
    o.shooter = shooter;
    o.smokeTimer = 0;
    return o;
  }

  /** Missiles currently tracking the given combatant. */
  incomingTo(c: Combatant) {
    let n = 0;
    let nearest = Infinity;
    for (const o of this.ordnance) {
      if (o.active && o.guided && o.target === c) {
        n++;
        nearest = Math.min(nearest, o.pos.distanceTo(c.position));
      }
    }
    return { count: n, nearest };
  }

  step(dt: number, targets: readonly Combatant[]) {
    this.stepBullets(dt, targets);
    this.stepOrdnance(dt, targets);
  }

  private stepBullets(dt: number, targets: readonly Combatant[]) {
    let i = 0;
    while (i < this.bCount) {
      const o = i * 3;
      _a.set(this.bPos[o], this.bPos[o + 1], this.bPos[o + 2]);
      _b.set(_a.x + this.bVel[o] * dt, _a.y + (this.bVel[o + 1] - 4.9 * dt) * dt, _a.z + this.bVel[o + 2] * dt);
      this.bVel[o + 1] -= 9.81 * dt;
      this.bLife[i] -= dt;
      let dead = this.bLife[i] <= 0;
      if (!dead) {
        const faction = this.bFaction[i];
        let bestT = 2;
        let hit: Combatant | null = null;
        for (const t of targets) {
          if (!t.alive || t.faction === faction) continue;
          const tt = segmentSphere(_a, _b, t.position, t.radius);
          if (tt >= 0 && tt < bestT) {
            bestT = tt;
            hit = t;
          }
        }
        if (hit) {
          if (faction === 'player') this.playerHits++;
          this.damage.apply(hit, this.bDamage[i], this.bShooter[i], 'guns');
          _d.lerpVectors(_a, _b, bestT);
          this.effects.fire.spawn({ x: _d.x, y: _d.y, z: _d.z, life: 0.12, size0: 2.5, size1: 5, color0: [1, 0.9, 0.5, 1], color1: [1, 0.4, 0.1, 0] });
          dead = true;
        } else {
          const ground = this.terrain.heightAt(_b.x, _b.z);
          if (_b.y <= Math.max(ground, 0)) {
            if (ground < 0) this.effects.smoke.spawn({ x: _b.x, y: 0.5, z: _b.z, vy: 6, life: 0.6, size0: 1.5, size1: 4, color0: [0.95, 0.98, 1, 0.8], color1: [1, 1, 1, 0] });
            else this.effects.smoke.spawn({ x: _b.x, y: ground + 0.5, z: _b.z, vy: 2, life: 0.7, size0: 1.5, size1: 4, color0: [0.55, 0.47, 0.38, 0.8], color1: [0.6, 0.55, 0.5, 0] });
            dead = true;
          }
        }
      }
      if (dead) {
        // swap-remove with the last live bullet
        const last = --this.bCount;
        if (i !== last) {
          const l = last * 3;
          this.bPos[o] = this.bPos[l];
          this.bPos[o + 1] = this.bPos[l + 1];
          this.bPos[o + 2] = this.bPos[l + 2];
          this.bVel[o] = this.bVel[l];
          this.bVel[o + 1] = this.bVel[l + 1];
          this.bVel[o + 2] = this.bVel[l + 2];
          this.bLife[i] = this.bLife[last];
          this.bDamage[i] = this.bDamage[last];
          this.bFaction[i] = this.bFaction[last];
          this.bShooter[i] = this.bShooter[last];
        }
        this.bShooter[last] = null;
        continue;
      }
      this.bPos[o] = _b.x;
      this.bPos[o + 1] = _b.y;
      this.bPos[o + 2] = _b.z;
      i++;
    }
  }

  private stepOrdnance(dt: number, targets: readonly Combatant[]) {
    for (const o of this.ordnance) {
      if (!o.active) continue;
      o.prev.copy(o.pos);
      o.life -= dt;
      if (o.def.id === 'missiles') {
        o.speed = Math.min(o.maxSpeed, o.speed + 160 * dt);
        _d.copy(o.vel).normalize();
        if (o.guided && o.target && o.target.alive) {
          // lead pursuit: aim where the target will be at the estimated time to go
          const dist = o.pos.distanceTo(o.target.position);
          const tgo = Math.min(dist / Math.max(o.speed, 1), 3);
          _a.copy(o.target.velocity).multiplyScalar(tgo).add(o.target.position).sub(o.pos).normalize();
          const ang = _d.angleTo(_a);
          if (ang > MISSILE.gimbal) {
            o.guided = false; // target escaped the seeker
          } else if (ang > 1e-4) {
            const step = Math.min(1, (MISSILE.turnRate * dt) / ang);
            _d.lerp(_a, step).normalize();
          }
        } else if (o.guided) o.guided = false;
        o.vel.copy(_d).multiplyScalar(o.speed);
      } else {
        o.vel.y -= 9.81 * dt * 0.3; // rockets: slight drop
      }
      o.pos.addScaledVector(o.vel, dt);

      // smoke trail
      o.smokeTimer -= dt;
      if (o.smokeTimer <= 0) {
        o.smokeTimer = 0.025;
        this.effects.smoke.spawn({ x: o.pos.x, y: o.pos.y, z: o.pos.z, life: o.def.id === 'missiles' ? 2.2 : 1.2, size0: 1.6, size1: 6, color0: [0.92, 0.92, 0.9, 0.75], color1: [0.8, 0.82, 0.85, 0], drag: 0.6 });
        this.effects.fire.spawn({ x: o.pos.x, y: o.pos.y, z: o.pos.z, life: 0.06, size0: 1.4, size1: 0.6, color0: [1, 0.8, 0.4, 1], color1: [1, 0.4, 0.1, 0] });
      }

      // impacts: direct hit (swept), proximity fuse for missiles, terrain, lifetime
      let hit: Combatant | null = null;
      for (const t of targets) {
        if (!t.alive || t.faction === o.faction) continue;
        const r = t.radius + (o.def.id === 'missiles' ? MISSILE.fuse : 1);
        if (segmentSphere(o.prev, o.pos, t.position, r) >= 0) {
          hit = t;
          break;
        }
      }
      const ground = this.terrain.heightAt(o.pos.x, o.pos.z);
      const hitGround = o.pos.y <= Math.max(ground, 0);
      if (hit || hitGround || o.life <= 0) {
        if (hit) this.damage.apply(hit, o.def.damage, o.shooter, o.def.id);
        if (hit || hitGround) {
          this.damage.splash(o.pos.x, o.pos.y, o.pos.z, o.def.splashRadius, o.def.splashDamage, targets.filter((t) => t.faction !== o.faction), o.shooter, o.def.id, hit ?? undefined);
          if (hitGround && ground < 0) this.effects.splash(o.pos.x, o.pos.z, 0.5);
          this.effects.explosion(o.pos.x, Math.max(o.pos.y, 1), o.pos.z, 0.45);
        } else {
          // self-destruct puff at end of range
          this.effects.smoke.spawn({ x: o.pos.x, y: o.pos.y, z: o.pos.z, life: 1.5, size0: 4, size1: 14, color0: [0.4, 0.4, 0.42, 0.8], color1: [0.7, 0.7, 0.72, 0] });
        }
        o.active = false;
        o.target = null;
        o.shooter = null;
      }
    }
  }

  /** Writes tracer and ordnance render buffers (once per rendered frame). */
  updateVisuals() {
    const p = this.tracerPos;
    const c = this.tracerCol;
    for (let i = 0; i < this.bCount; i++) {
      const o = i * 3;
      const v = i * 6;
      p[v] = this.bPos[o];
      p[v + 1] = this.bPos[o + 1];
      p[v + 2] = this.bPos[o + 2];
      p[v + 3] = this.bPos[o] - this.bVel[o] * TRACER_LEN;
      p[v + 4] = this.bPos[o + 1] - this.bVel[o + 1] * TRACER_LEN;
      p[v + 5] = this.bPos[o + 2] - this.bVel[o + 2] * TRACER_LEN;
      const player = this.bFaction[i] === 'player';
      c[v] = c[v + 3] = 1;
      c[v + 1] = player ? 0.95 : 0.35;
      c[v + 2] = player ? 0.55 : 0.25;
      c[v + 4] = player ? 0.7 : 0.15;
      c[v + 5] = player ? 0.2 : 0.1;
    }
    this.tracerGeo.setDrawRange(0, this.bCount * 2);
    this.tracerGeo.attributes.position.needsUpdate = true;
    this.tracerGeo.attributes.color.needsUpdate = true;

    let n = 0;
    for (const o of this.ordnance) {
      if (!o.active) continue;
      _d.copy(o.vel).normalize();
      _q.setFromUnitVectors(FWD, _d);
      _m.compose(o.pos, _q, _s);
      this.ordnanceMesh.setMatrixAt(n++, _m);
    }
    this.ordnanceMesh.count = n;
    this.ordnanceMesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.bCount = 0;
    for (const o of this.ordnance) {
      o.active = false;
      o.target = null;
      o.shooter = null;
    }
    this.bShooter.fill(null);
  }

  dispose() {
    this.scene.remove(this.tracers, this.ordnanceMesh);
    this.tracerGeo.dispose();
    (this.tracers.material as LineBasicMaterial).dispose();
    this.ordnanceMesh.geometry.dispose();
    (this.ordnanceMesh.material as MeshBasicMaterial).dispose();
    this.ordnanceMesh.dispose();
  }
}
