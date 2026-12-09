# SKYFORGE ✈️

**Play it here: [https://skyforge-beta.vercel.app/](https://skyforge-beta.vercel.app/)**

Hey! SKYFORGE is a little flying game I've been building that runs right in your browser, with no download or
install. You fly chunky low-poly jets with pixel-art paint jobs around a bunch of tropical islands. There's a
smoking volcano, floating rock islands in the sky, a lighthouse, a shipwreck, and a giant red canyon you can fly
straight through.

You can just cruise around and explore, race through rings, take on missions, or get into dogfights with the
Ironreef pilots. It works on a laptop with keyboard and mouse, with a gamepad, and on your phone with touch controls.

Give it a go and let me know what you think!

---

## What you can do

- **Free Flight**: fly wherever you want. Find hidden spots around the islands (some are secret), pull off stunts
  for feats, and fly through any cyan ring to start a race.
- **Missions**: five missions that unlock one after another: a coastal patrol, stopping a raid, knocking out the
  Ironreef AA guns, escorting a cargo plane, and a last stand at the airfield.
- **Dogfight**: three waves of enemy fighters on Easy, Normal or Hard.
- **Survival**: endless waves that keep getting bigger and meaner. How long can you last?
- **Challenges**: timed ring courses with bronze, silver and gold medals. The hardest one, **Sunder Gorge Run**,
  sends you down the whole length of the canyon below the rim.
- **Hangar**: three jets to unlock and upgrade.
  - **Kestrel** (free): light and nimble, turns really tight.
  - **Lance**: the fastest, with extra missiles, but it's fragile.
  - **Bastion**: the heavy one, with twin engines, double armour and big guns.
- **Logbook**: your map, everything you've found, feats and stats.

## The world

The **Kahu Archipelago** has a big volcano in the middle, an airfield you can land on, a fishing village, a sea
arch you can thread, floating islands with a waterfall, and the Ironreef enemy outpost.

Up north is **Ochre Mesa**, a huge red plateau split by the **Sunder Gorge**: a canyon with layered rock walls and a
river at the bottom. Two side canyons feed into it, and you can fly in at one end and out the other. There's also a
lone rock tower hiding in there somewhere.

The weather changes too: sunny, cloudy, rain and thunderstorms, with wind that actually pushes you around.

## Controls

### Keyboard and mouse
| Key | What it does |
|---|---|
| W / S or ↑ / ↓ | Nose up / down |
| A / D or ← / → | Turn left / right |
| Z / X | Rudder |
| R or Shift / F | More / less throttle |
| Space | Boost (**double-tap and hold for double boost!**) |
| Q / E | Barrel roll |
| C | Change camera |
| Left mouse or K | Guns |
| Right mouse or L | Rocket or missile |
| G | Switch rockets / missiles |
| T | Next target |
| B | Landing gear |
| Esc or P | Pause |

You can change any key in Controls. A gamepad works as well.

### On your phone
- **Turn your phone sideways.** The game asks you to, and you get way more sky that way.
- Left thumb: drag anywhere on the left to steer.
- Right side: **BOOST** (double-tap for double boost), plus **FIRE** and missiles when there's a fight.
- Thin bar on the right edge: slide up or down for throttle.
- **Swipe left or right** on the open sky for a barrel roll.
- **Two-finger tap** hides almost the whole HUD so you can just fly.
- **⋯ button**: camera, landing gear, next target and **tilt steering**. Turn tilt on and you steer by tilting the
  phone like a steering wheel. Tap "Calibrate" while holding it the way you like. On iPhone, Safari asks permission
  the first time.
- Buttons stay faded until you touch them, so they don't cover the view.

### Little tips
- Boost runs out fast, especially double boost. Let it refill between bursts.
- To land, slow down near the runway and the wheels come out on their own (or press B / GEAR). Land without them
  and you crash. There's no landing in Dogfight or Survival.
- Roll slowly along the runway to repair and reload.
- Missiles need a lock: keep the enemy in the circle for about a second.

## What's not done yet

I'm still working on it, so here's what's missing:
- **No sound yet.** That's next.
- More polish on graphics and animations, plus testing on more browsers and phones. So far it's mostly been tested in
  Chrome, plus my iPhone.
- No boss fights yet, and planes can fly through each other.
- Ochre Mesa doesn't have trees, buildings or enemies yet.
- Mission difficulty and race times still need tuning from real players. That's where you come in!
- Your progress saves in your own browser only, so it won't carry over between devices.

---

## For developers

Built with React, TypeScript, Three.js and Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # checks types and builds into dist/
```

The full build plan, milestones and test notes are in [docs/PLAN.md](docs/PLAN.md).
