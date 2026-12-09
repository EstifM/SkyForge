# SKYFORGE

Browser-based aerial adventure: stylised low-poly aircraft with pixel-art liveries over a 3D tropical archipelago.
Built with React + TypeScript + Three.js (WebGL 2) + Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production bundle in dist/
```

The technical plan, architecture, risks and acceptance tests are in [docs/PLAN.md](docs/PLAN.md).

## Status: Milestone 4 (Game Systems) complete

Milestone 4 adds:
- **Simple steering** (new default): left / right turns the aircraft. It banks to about 50°, turns, and levels out
  when you let go, so it no longer rolls onto its side. The old behaviour is in Settings → Steering → Full roll. On
  the ground, left / right steers the nose wheel.
- **Landing gear**: wheels fold out of the airframe. They come down automatically when you approach slowly and
  descend near the runway (or anywhere when very slow and low), and go up after takeoff. Press B to raise or lower
  them yourself. Touching down without gear is a crash, and the gear adds drag. Dogfight and Survival lock the gear
  up, so there is no landing there.
- **Hangar**: three aircraft with their own handling, weapons and 3D preview.
  - SF-1 Kestrel (light fighter, free): tight turns, fast roll.
  - SF-4 Lance (interceptor, 1,500 CR, level 3): fastest, more missiles, lighter armour, wider turns.
  - SF-9 Bastion (heavy fighter, 3,000 CR, level 5): **twin engines** with two afterburner flames, 175 hull,
    heavier guns and the biggest weapon load, slower roll.

  Each aircraft has engine, armour and weapon upgrades (3 levels each), and the aircraft you pick also flies the
  main-menu fly-by.
- **Missions** (unlock in order, briefing screen, objective panel, markers, results with retry or next mission):
  1. Coastal Patrol: fly to two waypoints, shoot down scouts, land at Anchor Field.
  2. Raid Warning: intercept four raiders before they reach the airfield, then their escort.
  3. Silence Ironreef: destroy the four AA emplacements and their defenders.
  4. Supply Run: escort the Albatross transport. Raiders hunt it, and turn on you once you shoot them.
  5. Last Stand: defend Anchor Field for two minutes and don't leave the area.

  The first completion pays the full reward and replays pay 25%. A crash fails the mission.
- **Survival**: endless waves that grow in size and strength (more Hounds and Talons, harder-hitting guns, ace
  pilots from wave 7). Best score and best wave are saved, and every cleared wave pays XP and credits.
- **Save data v2**: owned aircraft, selection, upgrades and mission records. Older saves are migrated with nothing lost.

Milestone 3 added:
- **Weapons**: guns (800 rounds), unguided rockets (18, splash damage) and guided missiles (6). Each has its own
  cooldown, ammo, projectile speed and range. Tracers use swept hit tests and stop at terrain. Missiles need a lock
  (hold the target in the seeker circle for about a second) and then track with a turn limit and proximity fuse.
  Unlocked missiles fly straight. Roll slowly along the Anchor Field runway to rearm and repair.
- **Targeting HUD**: target box with name, range and health, gun lead pipper, missile lock ring, edge indicators for
  off-screen enemies, red enemy blips on the radar, hit and kill markers, a damage flash, and MISSILE / ENEMY LOCK warnings.
- **Enemies**: three Ironreef airframes flown by the same flight model as the player. Gnats patrol and break off
  when hurt, Hounds hunt with guns and evade when chased, and Talons are armoured, fire missiles and dodge hard.
  The AI moves through patrol, pursue, attack, evade and breakaway, avoids terrain and stays inside the play area.
  Ironreef's four AA emplacements now track and shoot, and can be destroyed.
- **Modes**: in free flight an Ironreef garrison (two Gnats plus AA) defends the outpost and returns a while after
  being cleared. **Dogfight** (main menu) is three escalating waves at Easy, Normal or Hard. Being shot down ends the
  run, and a results screen shows score, kills, accuracy and rewards.
- **Scoring**: points per kill scaled by difficulty, a combo bonus for quick kills, wave and victory bonuses, XP and
  credits per kill, and best Dogfight scores saved per difficulty.

Milestone 2 added:
- **Weather**: clear, overcast, rain and storm, blended over ~35 s, cycling every few minutes ("Auto") or fixed in
  Settings. It changes fog, sky, sun, ocean colour and whitecaps. Overcast adds a cloud deck; rain and storms add pixel
  rain, storms add lightning. Wind drifts the aircraft and storms add turbulence. Flying through a cloud whites out the view.
- **More world**: Moonwell Atoll (ring reef and lagoon) and the Ironreef Outpost (walled military plateau with AA
  emplacements and a rotating radar; static until combat lands). Also the wreck of the Marlin, Smuggler's Cove, a crystal
  shrine and a waterfall on the floating islands, sailboats and seabird flocks.
- **Discovery**: 14 locations (3 secret). Flying into one shows a banner and pays XP and credits once.
- **Ring courses**: Anchor Circuit (easy), Arch & Stacks (medium, threads Gull Arch) and Skyhold Ascent (hard). Start
  them from Challenges or by flying through a cyan start ring. They have a timer, gold/silver/bronze par times, best
  times, and medal rewards paid only for improvements. Crashing fails the run, with Retry.
- **Feats**: 9 flying feats (thread the arch, wave skimming, low pass, smooth landing, 2,400 m, three rolls in 10 s,
  inverted flight, flying under a floating island, 60 s in a storm).
- **Navigation UI**: heading-up radar over a pixel chart of the islands, on-screen markers for the next ring, course
  starts and uncharted places, an objective panel, a Logbook (chart, discoveries with secrets masked, feats, stats) and
  a level/XP/credits chip on the main menu.
- **Save data**: versioned profile in IndexedDB with a localStorage fallback, loaded before the first render.
  Logbook → Reset progress clears it.

Milestone 1 base:
- **Kahu Archipelago**: volcanic main island with crater glow and smoke plume, a runway airfield (hangars, tower,
  fuel tanks, windsock, edge lights), a ridge island with a radio mast, a lighthouse isle, a fishing village, a sea arch
  and stacks, three floating islands, palm and jungle forests, voxel clouds in three layers, and a depth-coloured ocean
  with shore foam
- **Hybrid look**: procedurally painted pixel-art aircraft atlas, screen-space outline, dithered colour quantisation on
  world materials, pixel-square particles, banded sky. There is also an optional retro pixel filter (2×/3×).
- **Flight**: arcade model on a fixed 60 Hz step with render interpolation. It covers speed-dependent authority,
  bank-to-turn, inertia/slip, energy bleed in climbs, stall with nose drop, afterburner energy, barrel rolls with a
  sidestep, an auto-level assist, a soft ceiling and boundary steer-back. All tuning lives in `AircraftStats.ts`.
- **Ground**: landing on flat ground or the runway, rollout braking, and takeoff
- **Collision**: terrain, sea and structure colliders, with crash explosion or splash and respawn
- **Cameras**: chase (default), cockpit, overhead and cinematic fly-by, with blended transitions and speed FOV/shake
- **Input**: rebindable keyboard, optional mouse steering, gamepad (standard mapping) and multitouch controls
  (floating stick, throttle lever, boost, rolls, camera) with a left- or right-handed layout
- **HUD**: speed, altitude, AGL, V/S, G, heading tape, pitch ladder, bank arc, throttle, boost, hull and camera mode,
  plus PULL UP / STALL / BOUNDARY / CEILING warnings
- **Menus**: main menu over a live attract-mode fly-by, pause, settings (persisted, versioned) and controls
- **Quality**: LOW/MEDIUM/HIGH profiles with auto-detect, plus adaptive render resolution
- **Debug overlay** (F3 or `): FPS, CPU frame time, draw calls, triangles, position, speed, altitude, ground height, collision info

### Default keyboard controls
| Key | Action |
|---|---|
| W / S, ↑ / ↓ | Pitch up / down (invertible in Settings) |
| A / D, ← / → | Turn left / right (or roll, with Full roll steering) |
| Z / X | Yaw |
| R or Shift / F | Throttle up / down |
| Space | Afterburner |
| Q / E | Barrel roll |
| C | Cycle camera |
| Left mouse / K | Fire guns |
| Right mouse / L | Fire rocket or missile |
| G | Switch rockets / missiles |
| T | Next target |
| B | Landing gear up / down |
| Esc / P | Pause |

All keys and mouse buttons can be rebound in Controls. Gamepad: RT guns, LT rocket/missile, X switch, B next target,
d-pad down landing gear; throttle is on the right stick. Touch: FIRE (hold), MSL, ⇄ (switch) and TGT buttons appear
when combat is active, and GEAR sits next to CAM.

## Faster boost (added after M4)

Boost now reaches 1,115 km/h on the Kestrel (was 828), 1,330 km/h on the Lance and 1,240 km/h on the Bastion, and
it pushes about 3× harder than normal thrust, so it kicks in quickly. A full tank lasts about 4.5 s. The camera
widens a little more while boosting.

**Double boost**: double-tap the boost key (Space) and hold it. It aims for 1.5× boost speed, pushes about twice as
hard and burns the tank twice as fast (about 2.3 s). The boost bar turns orange and reads BOOST ×2.

## Ochre Mesa and the Sunder Gorge (added after M4)

A large plateau island about 4 km north of Spine Ridge (its own 10–16 m terrain tile, much finer than the
archipelago grid):
- **Sunder Gorge**: a canyon that crosses the whole island west to east, about 470 m wide at the rim and 245 m deep,
  with stepped red-rock walls and a river on the floor. Two narrower forks join it, one from the north coast and one
  from the south coast (the quickest way in from the archipelago). All three open to the sea, so you can fly in at
  one end and out the other.
- An amphitheatre where the North Fork meets the gorge, with a lone butte, and flat-topped mesas on the plateau.
- Discoveries: Ochre Mesa, Sunder Gorge (counts only below 200 m, inside the canyon) and a hidden one.
- Challenge course **Sunder Gorge Run** (hard): 12 rings down the full length of the gorge, below the rim.
- The play area is now a capsule that reaches north to cover the island, and the radar and Logbook chart include it.

## Not done yet (honest list)
- No boss encounters or "protect friendly aircraft" mission beyond the escort. The spec lists both as later content.
- Missions were verified with scripted runs: each objective, success and failure path, rewards and unlocks. They
  have not had a full manual playthrough, so timings and enemy counts may need tuning.
- No separate achievements list beyond the 9 flying feats in the Logbook.
- No audio yet (Milestone 5): no gun, missile-lock or explosion sounds, so the lock tone is visual only for now.
- Combat was verified with scripted engagements in Chromium (gun and missile kills, lock, AI modes, terrain and
  boundary avoidance, shoot-down, a full Dogfight win, rearm) plus short manual sessions. Enemy damage and wave
  difficulty have had one balancing pass and need real playtesting. Wave 3 on Normal is hard for a passive player.
- There are no mid-air collisions between aircraft: enemies do not steer around each other and can pass through one another or the player.
- Discovery triggers, feats and courses were verified with scripted flight paths plus manual flying in Chromium.
  Course par times come from path length and have not been tuned by playtesting yet.
- The cloud white-out overlay is not drawn in the overhead camera.
- Tested in desktop Chromium, including emulated phone-landscape layout and synthetic multitouch.
  Not yet tested: Firefox, Safari, Edge, real iOS and Android devices, and physical gamepads.
- The bundle is one ~1 MB chunk; code-splitting is a Milestone 5 task.
- Ochre Mesa has no trees, buildings or enemies. Free-flight patrols and missions stay around the archipelago.
  The canyon was verified with a scripted fly-through (full course, no collisions) and screenshots, not yet a
  manual playthrough, and tested only on HIGH quality (on LOW the canyon tile uses 16 m cells).
