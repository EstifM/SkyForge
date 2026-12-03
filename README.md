# SKYFORGE

Browser-based aerial adventure: stylised low-poly aircraft with pixel-art liveries over a 3D tropical archipelago.
Built with React + TypeScript + Three.js (WebGL 2) + Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production bundle in dist/
```

The technical plan, architecture, risks and acceptance tests are in [docs/PLAN.md](docs/PLAN.md).

## Status: Milestone 2 (World and Exploration) complete

Milestone 2 adds:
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
| A / D, ← / → | Roll |
| Z / X | Yaw |
| R or Shift / F | Throttle up / down |
| Space | Afterburner |
| Q / E | Barrel roll |
| C | Cycle camera |
| Esc / P | Pause |

## Not done yet (honest list)
- No combat, enemies, missions or hangar yet (Milestones 3–4). Ironreef's AA sites are scenery until then. Credits
  are earned and saved but there is nothing to spend them on yet. Mouse buttons are not bound yet.
- No audio yet (Milestone 5), including thunder.
- Discovery triggers, feats and courses were verified with scripted flight paths plus manual flying in Chromium.
  Course par times come from path length and have not been tuned by playtesting yet.
- The cloud white-out overlay is not drawn in the overhead camera.
- Only one aircraft (SF-1 Kestrel). Heavy fighter and interceptor come with the hangar.
- Tested in desktop Chromium, including emulated phone-landscape layout and synthetic multitouch.
  Not yet tested: Firefox, Safari, Edge, real iOS and Android devices, and physical gamepads.
- The bundle is one ~960 KB chunk (≈265 KB gzip); code-splitting is a Milestone 5 task.
