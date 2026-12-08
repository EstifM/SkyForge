import { ANVIL_BUTTE, CANYON } from '../world/CanyonIsland';
import { LANDMARKS, RUNWAY } from '../world/IslandDefs';

/**
 * Points of interest in the Kahu Archipelago. Flying into a POI's trigger volume
 * discovers it once per profile. Hidden POIs are masked in the logbook and radar
 * until found.
 */
export interface PoiDef {
  id: string;
  name: string;
  blurb: string;
  x: number;
  y: number;
  z: number;
  /** 'column': horizontal radius below maxAlt. 'sphere': 3D distance. */
  shape: 'column' | 'sphere';
  r: number;
  maxAlt?: number;
  hidden?: boolean;
  xp: number;
  credits: number;
}

const fi = LANDMARKS.floatingIslands;

export const POIS: PoiDef[] = [
  { id: 'anchor_field', name: 'Anchor Field', blurb: 'Home airstrip on the lowlands. Runway 09/27.', x: RUNWAY.x, y: RUNWAY.height, z: RUNWAY.z, shape: 'column', r: 450, maxAlt: 600, xp: 40, credits: 20 },
  { id: 'kahu_crater', name: 'Kahu Crater', blurb: 'The smoking heart of the archipelago. Lava glows in the caldera.', x: LANDMARKS.crater.x, y: 600, z: LANDMARKS.crater.z, shape: 'column', r: 380, xp: 80, credits: 40 },
  { id: 'skyhold_isles', name: 'Skyhold Isles', blurb: 'Rock islands that float above the volcano. Nobody agrees why.', x: (fi[0].x + fi[1].x + fi[2].x) / 3, y: 850, z: (fi[0].z + fi[1].z + fi[2].z) / 3, shape: 'sphere', r: 520, xp: 100, credits: 50 },
  { id: 'lantern_isle', name: 'Lantern Isle', blurb: 'A lonely lighthouse guarding the eastern channel.', x: LANDMARKS.lighthouse.x, y: 40, z: LANDMARKS.lighthouse.z, shape: 'column', r: 380, maxAlt: 700, xp: 60, credits: 30 },
  { id: 'gull_arch', name: 'Gull Arch', blurb: 'A sea arch with a crowd of stacks. Pilots dare each other to thread it.', x: LANDMARKS.arch.x, y: 20, z: LANDMARKS.arch.z, shape: 'column', r: 420, maxAlt: 700, xp: 60, credits: 30 },
  { id: 'saltreef', name: 'Saltreef Village', blurb: 'Fishing village on a flat reef. Boats come and go all day.', x: 2150, y: 10, z: 2250, shape: 'column', r: 420, maxAlt: 700, xp: 60, credits: 30 },
  { id: 'spine_relay', name: 'Spine Ridge Relay', blurb: 'Radio mast on the long northern ridge.', x: LANDMARKS.radioMast.x, y: 300, z: LANDMARKS.radioMast.z, shape: 'column', r: 420, maxAlt: 1100, xp: 60, credits: 30 },
  { id: 'palm_cay', name: 'Palm Cay', blurb: 'Round green island west of the field.', x: -2150, y: 60, z: 650, shape: 'column', r: 480, maxAlt: 800, xp: 50, credits: 25 },
  { id: 'cinder_shoal', name: 'Cinder Shoal', blurb: 'A young volcanic cone rising out of the north-west sea.', x: -2900, y: 100, z: -1400, shape: 'column', r: 420, maxAlt: 800, xp: 60, credits: 30 },
  { id: 'moonwell_atoll', name: 'Moonwell Atoll', blurb: 'A ring reef around a turquoise lagoon.', x: -2900, y: 5, z: 1900, shape: 'column', r: 560, maxAlt: 800, xp: 60, credits: 30 },
  { id: 'ironreef', name: 'Ironreef Outpost', blurb: 'Fortified plateau with AA emplacements. Avoid for now.', x: LANDMARKS.ironreef.x, y: 20, z: LANDMARKS.ironreef.z, shape: 'column', r: 520, maxAlt: 900, xp: 80, credits: 40 },
  { id: 'marlin_wreck', name: 'Wreck of the Marlin', blurb: 'A freighter run aground between the Twin Cays. Seen best from low and slow.', x: LANDMARKS.shipwreck.x, y: 0, z: LANDMARKS.shipwreck.z, shape: 'sphere', r: 150, hidden: true, xp: 120, credits: 80 },
  { id: 'sky_shrine', name: 'Sky Shrine', blurb: 'A crystal shrine on the highest floating isle.', x: fi[1].x, y: fi[1].y + 6, z: fi[1].z, shape: 'sphere', r: 120, hidden: true, xp: 150, credits: 100 },
  { id: 'ochre_mesa', name: 'Ochre Mesa', blurb: 'A great red plateau north of Spine Ridge, layered like a cake and split by a gorge.', x: CANYON.cx - 1300, y: CANYON.top, z: CANYON.cz - 900, shape: 'column', r: 1500, maxAlt: 1400, xp: 80, credits: 40 },
  { id: 'sunder_gorge', name: 'Sunder Gorge', blurb: 'The canyon through Ochre Mesa. Only counts if you fly it below the rim.', x: -700, y: 100, z: -6330, shape: 'column', r: 260, maxAlt: 200, xp: 120, credits: 70 },
  { id: 'anvil_butte', name: 'Anvil Butte', blurb: 'A lone rock tower in the gorge amphitheatre. Circle it below its summit.', x: ANVIL_BUTTE.x, y: 120, z: ANVIL_BUTTE.z, shape: 'sphere', r: 150, hidden: true, xp: 120, credits: 80 },
  // position is replaced at runtime with the shoreline site the world computed
  { id: 'smugglers_cove', name: "Smuggler's Cove", blurb: 'A hidden jetty on the far side of Palm Cay.', x: -2150, y: 2, z: 650, shape: 'sphere', r: 150, hidden: true, xp: 120, credits: 80 },
];

export function poiById(id: string) {
  return POIS.find((p) => p.id === id);
}
