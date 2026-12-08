# SKYFORGE — Technical Plan

## 1. Reference findings

- **fighter-fly** (a rebuild of the UI8 Forge "fighter" scene; remix.ui8.ai/fly redirects to the same Forge project):
  a pixel-art jet built from stacked sprite slices over a tropical archipelago. The whole frame is rendered
  at low resolution and upscaled. Key traits: turquoise shallows fading to deep blue, voxel "puff" clouds,
  a banded sky gradient with heavy horizon haze, white wingtip trails, and a toggle between top-down and chase views.
  Its controls are minimal: mouse steer, click to roll, hold for thrust, no combat.
- What we take from it: readable silhouettes, banded/dithered colour, voxel clouds, strong water colour by depth.
- What we do differently: SKYFORGE uses real low-poly 3D aircraft with pixel-art textures and outlines rather than
  sprite stacks. It pixelates **selectively** (textures, dithered shading, pixel particles, an optional retro filter)
  and adds a full flight model, cameras, HUD and, later, combat. No code or assets are copied.

## 2. Architecture

```
React (screens, HUD, menus, settings)  ── zustand store (settings persisted, screen state)
        │   events (telemetry, pause, ready)            ▲ commands (start, pause, settings)
        ▼                                               │
GameEngine (plain TS, owns renderer + loop)
  core/       GameEngine, GameLoop (fixed 60 Hz + interpolation), GameConfig (quality, world), Emitter
  input/      Keyboard, Mouse, Touch, Gamepad → InputManager → ControlFrame
  aircraft/   AircraftStats (tunable), FlightPhysics (pure step fn), AircraftModel (mesh), Aircraft
  camera/     CameraManager: chase / cockpit / overhead / cinematic + blended transitions
  world/      Noise, IslandDefs (designed layout), Terrain (heightfield + collision sampling),
              Ocean, Sky, Clouds, Vegetation, Structures, FloatingIslands, Colliders, WorldManager
  rendering/  Renderer (adaptive resolution, quality), RetroShading (dither/quantize patch),
              PixelTextures (procedural pixel art), Outline
  effects/    Particles (pooled, dithered pixel squares), Trails, Afterburner, Explosions
```

- The flight simulation never runs through React state. The HUD subscribes to a telemetry event and writes DOM/canvas directly.
- Simulation runs at a fixed 60 Hz. Rendering interpolates between the previous and current aircraft state.
- `renderer.setAnimationLoop` drives everything. WebGL 2 is the baseline, and rendering code is isolated so a WebGPU path can be added later.
- Physics: custom arcade model plus analytic collision (heightfield triangle sampling, spheres, cylinders and boxes).
  Rapier is not needed until rigid-body interactions exist.

## 3. Technical risks

| Risk | Mitigation |
|---|---|
| Mobile GPU fill-rate | Quality profiles, adaptive render scale, pixel filter doubles as a perf mode, no post-processing passes |
| Draw calls | Instanced trees, clouds and lights; merged static geometry; one outline mesh per aircraft |
| Depth precision (ocean/terrain at shallow angles) | Near plane ≥ 0.5 outside cockpit; shallow shelf terrain design |
| GC stutter | Pre-allocated vectors in hot paths; pooled particles; no per-frame allocations in sim |
| iOS Safari | Touch-action none, pointer events, no autoplay audio, `100dvh`, point-size limits on particles |
| Input feel across devices | Rates smoothed in physics, keyboard axis ramping, sensitivity setting, auto-level assist |
| Variable refresh (120 Hz) | Fixed timestep with interpolation |

## 4. Milestone 1 — Playable Flight Prototype

Scope: app shell, Three.js scene, Kestrel light fighter, tropical archipelago (main volcanic island, airfield,
several smaller islands and landmarks), arcade flight physics, all four cameras, keyboard, mouse-steer option, gamepad,
touch controls, speed/altitude HUD, pause and settings, debug overlay, quality profiles.

### Acceptance tests (M1)

1. `npm run build` passes typecheck; the dev server loads with no console errors.
2. The main menu shows over a live 3D attract scene. "Free Flight" puts the player in the air near the airfield.
3. W/S pitch, A/D roll, Z/X yaw, R/F throttle and Space boost all visibly change the aircraft's attitude and speed. Response ramps in rather than snapping.
4. Speed-dependent handling: turn rate is lower at very low and very high speed. Climbing bleeds speed and diving gains it. A steep climb at low throttle stalls, and the nose drops.
5. Q/E perform a full 360° barrel roll with a lateral sidestep.
6. C cycles chase → cockpit → overhead → cinematic with a smooth blend.
7. HUD shows speed, altitude, heading, throttle, boost, health and camera mode. Warnings (PULL UP, STALL, BOUNDARY) appear when relevant.
8. Hitting terrain, water or a structure causes an explosion and a respawn. A gentle touchdown on flat ground lands the aircraft, and you can take off again.
9. Flying past the world boundary shows a warning and the aircraft is steered back.
10. Esc pauses; settings (quality, pixel filter, invert pitch, sensitivity, auto-level, touch layout, key bindings) persist across reloads.
11. On a touch device, the virtual stick, throttle lever, boost, roll, camera and pause controls work together with multitouch.
12. The debug overlay (F3 or `) shows FPS, frame time, draw calls, triangles, position, speed, altitude and collision info.
13. Holds 60 FPS on a mid-range desktop at HIGH. The LOW profile stays playable on a phone.

## 5. Milestone 2 — World and Exploration

Scope:
- **Weather**: clear, overcast, rain and storm, with smooth transitions. Fog, sky, sun, cloud and ocean colours all change. Overcast adds a cloud deck. Rain adds pixel rain streaks. Storms add lightning, wind drift and turbulence. Flying through clouds whites out the view. Weather is dynamic, or fixed from Settings.
- **World**: Moonwell Atoll (ring reef with a lagoon) and Ironreef Outpost (enemy-held military island, the future combat zone). Also a shipwreck, a sky shrine on a floating island, a waterfall falling off a floating island, sailboats and seabird flocks.
- **Discovery**: 14 named locations, 3 of them hidden. Flying close discovers a location and awards XP and credits.
- **Exploration challenges**: three checkpoint-ring courses (easy, medium, hard) with timer, medals and best times. Start them from the menu or by flying through their start gates in free flight. There are also nine maneuver feats.
- **Radar**: heading-up minimap of the archipelago with locations, gates and the player. On-screen location markers, an objective panel and a logbook screen.
- **Save**: versioned profile (XP, credits, level, discoveries, feats, best times) in IndexedDB, falling back to localStorage.

### Acceptance tests (M2)
1. Weather changes between at least four states with gradual transitions. Rain and lightning appear in storms, and turbulence is felt.
2. Flying into a cloud whites out the view; leaving restores it.
3. Approaching a location shows a marker, discovery triggers a banner and reward, and it persists across reloads.
4. Each course can be started, its gates must be passed in order, and completing it shows time, medal and reward. The best time persists.
5. Crashing during a course fails it with a retry option.
6. The radar rotates with heading and shows islands, locations, the next gate and the player.
7. At least two feats can be triggered by flying (e.g. thread the arch, reach the ceiling).
8. The logbook lists discoveries (hidden ones masked), feats and course records.
9. Everything still holds 60 FPS on HIGH and stays playable on LOW.

### M2 verification (2026-12-03)
All nine tests passed in Chromium (desktop, plus an emulated 812×375 touch layout):
1. Settings → Weather and dynamic mode both move through clear/overcast/rain/storm with smooth blends. Storms showed rain, lightning, 18 m/s wind and 0.85 turbulence.
2. With the camera inside a cloud puff, the cloud value read 1.0 and the overlay faded in; it clears on exit.
3. Lantern Isle and Gull Arch discoveries fired banners with rewards and were still in the profile after a reload.
4. Arch & Stacks ran gate by gate. Gates register only in order and forwards. The result screen showed time, medal and reward, and the best time persisted. Launching a course from Challenges lines the aircraft up so it flies through the start ring on its own.
5. Crashing mid-course showed COURSE FAILED, and Retry re-armed the course.
6. The radar is heading-up with a north marker. It shows the chart, locations (found, unfound, hostile), the next three rings and the player.
7. All 9 feats were triggered: by flying (rolls), by scripted placement, or by forcing the attitude.
8. The Logbook shows the chart, 14 locations (secrets as "???"), the 9 feats and stats. Challenges shows records and medals.
9. HIGH: 60 FPS (vsync), 2.3 ms CPU, 119 draw calls, 636k tris. LOW in a storm: 60 FPS, 42 calls, 122k tris.

## 6. Milestone 3 — Combat

Scope:
- **Weapons**: machine guns (primary), unguided rockets and guided missiles (secondary, switchable). Each has damage, cooldown, ammunition, projectile speed, range and hit detection. Ammo and hull are restored by respawning, or by rolling slowly on the Anchor Field runway (rearm and repair).
- **Projectiles**: pooled tracers (swept-segment hit tests against target spheres and terrain), rockets with splash damage, and missiles with lock-on, pursuit guidance, a turn limit, a proximity fuse and a limited lifetime.
- **Targeting**: nearest-in-front target selection with cycling, a target box with name, range and health bar, a gun lead pipper, missile lock progress and tone, enemy indicators on screen and on radar, and hit and kill markers.
- **Enemies**: three airframes flown by the same flight model as the player, with distinct shapes and an Ironreef livery:
  - Gnat: patrol aircraft that orbit a home point and engage when the player comes close or attacks.
  - Hound: pursuit fighter that hunts the player with lead pursuit and guns.
  - Talon: aggressive fighter that uses guns and missiles, boosts, and dodges incoming missiles.

  The AI is a state machine (patrol → pursue → attack → evade → breakaway) with terrain and boundary avoidance. Behaviours are modular profiles, and difficulty scales accuracy, reaction time and aggression.
- **Ground AA**: Ironreef's four emplacements track and fire at the player, and can be destroyed.
- **Damage**: player and enemy hull, smoke and fire as health drops, explosions and wreck fall, being shot down, red-flash and shake feedback, and missile lock / incoming warnings.
- **Modes**:
  - Free flight: an Ironreef garrison (two Gnats plus AA) that respawns some time after being destroyed.
  - Dogfight: three escalating waves at Easy, Normal or Hard. Being shot down is game over. The results screen shows score, kills, accuracy and rewards.
- **Scoring**: points per kill, multiplied by difficulty and with a combo bonus. XP and credits per kill are saved, and best dogfight scores are kept.
- **Controls**:
  - Desktop: LMB or K for guns, RMB or L for secondary, G to switch, T to cycle targets.
  - Gamepad: RT guns, LT secondary, X switch, B target; throttle moves to the right stick.
  - Touch: FIRE (hold), MSL (tap) and SWAP buttons.

### Acceptance tests (M3)
1. Guns, rockets and missiles fire with their own cooldowns and ammo counts. Ammo runs out and is restored by rearming.
2. Bullets hit and damage an enemy only when the tracers actually pass through it. Misses do nothing, and rounds stop at terrain.
3. Missiles need a lock (shown on the HUD) to track. A locked missile follows a manoeuvring target. Unlocked missiles fly straight.
4. Each enemy type behaves differently: Gnats patrol until provoked, Hounds hunt, Talons fire missiles and dodge.
5. Enemies react to the player: they detect, pursue and shoot (the player takes damage), evade when hit or chased, and break away when badly damaged.
6. Enemies avoid terrain and stay inside the play area.
7. Destroyed enemies explode and award score, XP and credits. Damaged aircraft smoke.
8. The player can be shot down. In Dogfight this ends the run with a results screen.
9. A Dogfight run can be won by clearing all waves.
10. 60 FPS on HIGH with a full wave in combat. LOW stays playable.

### Verification (M3, 2026-12-03)
Run in Chromium with scripted engagements through the live store, plus manual flying.
1. Pass. Guns, rockets and missiles have separate cooldowns and ammo. The HUD counts down. Rolling on the runway at low speed showed REARMING and restored 800 rounds, 6 missiles and full hull.
2. Pass. With a Gnat held 160 m ahead, 10 of 12 rounds hit and destroyed it. Rounds that miss do no damage, and tracers end at terrain (swept segment test against the height field).
3. Pass. Lock took about 1.0 s. A missile fired without lock at an off-axis Hound missed. A locked missile followed a Hound moving sideways and hit for 75.
4. Pass. Wave logs: Gnats patrol, pursue, attack and break away. Hounds attack and switch to evade when the player sat 250 m behind them. Talons fired a missile (MISSILE warning on screen, 1 missile hit) and broke away.
5. Pass. A passive player was first hit after 10.5 s and still had 82% hull after 30 s of wave 1. Wave 3 shot down a passive player in 16 s.
6. Pass. A Gnat aimed at the 517 m peak from 310 m pulled up and cleared it with at least 167 m AGL. A Gnat placed 4.3 km outside the arena turned back (3.3 km after 15 s).
7. Pass. Kills emit explosions and wreck falls, and award score, XP and credits (Gnat: 100 / 40 / 20). Damaged aircraft trail smoke.
8. Pass. Shot down in Dogfight → "SHOT DOWN" results screen after about 2.6 s with score, waves, kills, time and accuracy. There's no respawn countdown in Dogfight. Fly again restarts it.
9. Pass. Clearing all three waves (Gnat ×2; Hound ×2 + Gnat; Talon + Hound ×2) gave VICTORY with wave and victory bonuses, a new best score and +150 XP +100 CR.
10. Pass. HIGH: median 118 FPS (120 Hz display), 5th percentile 65 during a wave. LOW: median 120, 5th percentile 94 on the phone viewport. No console errors. `tsc`, `oxlint` and `npm run build` are clean.

Fixes made during verification:
- The respawn countdown no longer shows in Dogfight.
- The score panel moved below the heading tape, and the phone layout no longer overlaps the ammo readout.
- Mouse buttons can now be rebound in Controls.
- Enemy gun damage and fire rate were lowered after enemies shot down a passive player in about 7 s.

Test progress was reset afterwards.

## 7. Milestone 4 — Game Systems

Scope:
- **Your requests from playtesting**: simple steering by default (left / right turns, no rolling onto the side); a
  twin-engine top-tier aircraft; retractable landing gear that comes down for a runway landing; no landing in
  Dogfight or Survival.
- **Hangar and selection**: Kestrel (light fighter, free), Lance (interceptor, 1,500 CR, level 3) and Bastion
  (twin-engine heavy fighter, 3,000 CR, level 5). Each has distinct handling, armour and loadout, and a 3D preview.
- **Upgrades**: engine, armour and weapons, 3 levels each per aircraft. Prices scale with the airframe.
- **XP, levels and credits**: earned from discoveries, courses, kills, missions, Dogfight and Survival. Spent in the hangar.
- **Missions**: Coastal Patrol (reach coordinates + land), Raid Warning (intercept), Silence Ironreef (destroy
  installations), Supply Run (escort transport) and Last Stand (survive attacks). They unlock in order and include
  a briefing, objective HUD, markers and a results screen.
- **Survival**: endless escalating waves with best score and best wave saved.
- **Save system**: profile v2 (hangar, upgrades, mission records) with migration from v1.

### Acceptance tests (M4)
1. Simple steering: holding left or right turns the aircraft without exceeding about 55° of bank, and the wings level out on release. Full roll is still available.
2. Landing gear extends on a slow approach to the runway, or on B, and retracts after takeoff. A landing with gear down works, and a landing without gear is a crash. In Dogfight and Survival the gear is locked up.
3. The hangar shows all three aircraft. Locked aircraft show their level and credit requirements. Buying deducts credits, and the selected aircraft is the one flown.
4. Aircraft differ in flight: speed, turn rate, armour and loadout. The Bastion visibly has two engines and two afterburner flames.
5. Upgrades cost credits, raise the stats shown and apply to the aircraft in flight.
6. Each mission can be completed and failed. Rewards are paid (full on the first completion, 25% on replays) and the next mission unlocks.
7. Survival waves escalate without end. The run ends on being shot down, with a results screen, and best score and wave are saved.
8. Old (v1) saves load with no loss, and the new fields persist across reloads.
9. 60 FPS on HIGH during missions. No console errors.


### Verification (M4, 2026-12-03)
Run in Chromium with scripted runs through the live store, plus screenshots.
1. Pass. Holding A for 3 s turned the aircraft 130° (090 → 320). Bank peaked at 52°, the wings were level 2 s after release, and altitude held at 240 m. Full roll mode still rolls through 180°.
2. Pass. On a gentle approach the gear came down automatically after 0.3 s ("Gear down"), then "Touchdown" on the runway and REARMING · REPAIRING. In Dogfight, B shows "Gear locked up: no landing in this mode", and touching the runway crashed with "no landing in this mode". The hangar preview shows the extended gear.
3. Pass. Locked aircraft show their price and level. Buying the Bastion deducted 3,000 CR and selected it, and the next flight used it (SF-9 Bastion, 1,100 rounds, 8 missiles).
4. Pass. Stats and loadouts differ per airframe (see AircraftRoster.ts). The Bastion renders two nozzles and two afterburner flames in flight and in the hangar.
5. Pass. Engine and armour upgrades cost 600 CR each at level 1 on the Bastion. The hangar bars show the gain, and hull went from 175 to 201 in flight.
6. Pass. Every mission was run to success: Coastal Patrol (waypoints → scouts → runway landing), Raid Warning, Silence Ironreef, Supply Run and Last Stand (2:00, 10 fighters across 4 waves). Failure paths were also tested: a raider reaching Anchor Field, leaving Anchor Field for 15 s, and the Albatross shot down (left alone it died at 41 s). Rewards paid full on the first completion, the next mission unlocked, and "Next mission" works.
7. Pass. Survival ran 8 waves of growing size, with enemy damage scaling up each wave. Being shot down showed "RUN OVER" with waves cleared 8, +320 XP and +240 CR. Best score and best wave were saved.
8. Pass. The existing v1 profile loaded with all XP, credits, discoveries and feats intact, and saved back as v2 with the new fields, which persisted across a reload.
9. Pass. Supply Run on HIGH: median 119 FPS (120 Hz display), 5th percentile 66. No console errors in the current build. `tsc`, `oxlint` and `npm run build` are clean.

Fixes made during verification:
- Escort raiders overshot the slow transport and flew 1.5 km away after every pass, so it never took real damage. Raiders hunting it now match its speed and break off only briefly. Transport hull is 260.
- Labels on edge markers were cut off at the screen edge.
- On phones the mission panel covered the speed readout. It now sits under the radar.
- The gamepad list in Controls still described the M1 mapping.

The player profile was backed up before testing and restored afterwards (verified in IndexedDB and localStorage).


## 8. Addition after M4 — Ochre Mesa (canyon island)

User request: one big island with a Grand Canyon-style canyon the plane can fly through.

Scope: a separate high-resolution height tile north of the archipelago (`world/CanyonIsland.ts`): a plateau with a
stepped escarpment, the Sunder Gorge (west to east) plus North and South Forks, carved with terraced walls (4 steps)
and a river below sea level so the ocean fills it. The tile is checked first by `Terrain.heightAt/surfaceAt/slopeAt`,
so collision, AGL, AI and gates all see it. The ocean takes a second depth map so the river and the new coast get
shallow water and foam. The play boundary is a capsule around the line (0,0)→(0,−6100) (`playAreaDistance` in
GameConfig), used by flight physics, enemy AI and enemy spawns. The chart is now 9 × 13 km and drawn rectangular.
Content: 3 discoveries and a ring course.

Acceptance:
1. The gorge can be flown end to end below the rim without touching the walls, and each canyon floor is water from one sea mouth to the other.
2. Hitting a canyon wall is a crash (same terrain collision as everywhere else).
3. The boundary turns the aircraft back north of the island and no longer pushes it away from the island.
4. Radar and Logbook chart show the island at the right place.
5. No frame-rate loss on HIGH; no console errors.

### Verification (2026-12-03)
1. Pass. An autopilot flew Sunder Gorge Run in 56.7 s (silver) with no crash; minimum height above ground was 45 m. Along the gate line the walls are at least 84 m to the side and the ground at least 75 m below. The highest point on each of the three river lines is below sea level (−5.9, −4.9, −2.6 m).
2. Pass. Terrain lookups return the tile heights (river −6 m, plateau ~247 m, butte 210 m), and the existing collision code uses them.
3. Pass. Started at (0, −9900) heading north, the aircraft was turned round by boundary 0.6 and was back inside after 10 s.
4. Pass. Logbook screenshot shows the mesa, gorge and forks; markers line up with the POIs.
5. Pass. 120 FPS (display cap) on HIGH looking over the whole mesa; 76 draw calls. `tsc`, `oxlint` and `npm run build` are clean.

Fixes during verification: gates raised to mid-canyon height (the inner gorge is narrow near the river), the hidden butte trigger made smaller so the course doesn't discover it, the butte moved off the North Fork river, the coastline made less boxy, and the plateau recoloured from green to dusty tan.

The player profile was backed up before testing and restored afterwards (verified in IndexedDB and localStorage).
