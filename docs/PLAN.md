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
