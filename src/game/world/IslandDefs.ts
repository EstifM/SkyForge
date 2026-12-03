/**
 * Hand-designed layout of the first environment: the Kahu Archipelago.
 * Procedural noise only adds detail; island placement, shape and landmarks are authored here.
 */
export type IslandProfile = 'volcano' | 'hill' | 'plateau' | 'ridge' | 'atoll';

export interface IslandDef {
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  profile: IslandProfile;
  stretchX?: number;
  stretchZ?: number;
  rotation?: number;
  roughness?: number;
}

export interface FlattenZone {
  name: string;
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  rotation: number;
  height: number;
  margin: number;
}

export const ISLANDS: IslandDef[] = [
  { name: 'Mount Kahu', x: 0, z: -80, radius: 1500, height: 600, profile: 'volcano', stretchX: 1.05, stretchZ: 0.85, roughness: 1 },
  { name: 'Anchor Lowlands', x: 980, z: 1020, radius: 950, height: 22, profile: 'plateau', stretchX: 1.55, stretchZ: 0.72, rotation: 0.08, roughness: 0.4 },
  { name: 'Spine Ridge', x: -900, z: -2350, radius: 950, height: 330, profile: 'ridge', stretchX: 1.9, stretchZ: 0.48, rotation: 0.45, roughness: 1.2 },
  { name: 'Palm Cay', x: -2150, z: 650, radius: 520, height: 85, profile: 'hill', roughness: 0.6 },
  { name: 'Lantern Isle', x: 2450, z: -700, radius: 300, height: 42, profile: 'hill', roughness: 0.4 },
  { name: 'Saltreef', x: 2150, z: 2250, radius: 420, height: 34, profile: 'plateau', stretchX: 1.2, roughness: 0.3 },
  { name: 'Twin Cays West', x: -1300, z: 2350, radius: 190, height: 14, profile: 'hill', roughness: 0.2 },
  { name: 'Twin Cays East', x: -820, z: 2700, radius: 150, height: 10, profile: 'hill', roughness: 0.2 },
  { name: 'Gull Rock', x: 3000, z: 1100, radius: 140, height: 60, profile: 'hill', roughness: 1.4 },
  { name: 'Cinder Shoal', x: -2900, z: -1400, radius: 360, height: 120, profile: 'volcano', roughness: 0.8 },
  { name: 'Moonwell Atoll', x: -2900, z: 1900, radius: 560, height: 7, profile: 'atoll', stretchX: 1.15, roughness: 0.3 },
  { name: 'Ironreef', x: 3000, z: -2000, radius: 460, height: 30, profile: 'plateau', stretchX: 1.25, stretchZ: 0.9, rotation: -0.3, roughness: 0.5 },
];

export const RUNWAY = {
  x: 960,
  z: 1040,
  length: 1100,
  width: 46,
  height: 14,
  /** Runway axis runs along +X (heading 090 / 270). */
  rotation: 0,
};

export const FLATTEN_ZONES: FlattenZone[] = [
  { name: 'Anchor Field', x: RUNWAY.x, z: RUNWAY.z + 40, halfX: 640, halfZ: 150, rotation: 0, height: RUNWAY.height, margin: 160 },
  { name: 'Saltreef Village', x: 2150, z: 2250, halfX: 210, halfZ: 150, rotation: 0.2, height: 9, margin: 90 },
  { name: 'Ironreef Outpost', x: 3000, z: -2000, halfX: 230, halfZ: 150, rotation: -0.3, height: 18, margin: 110 },
];

export const LANDMARKS = {
  crater: { x: 0, z: -80 },
  lighthouse: { x: 2500, z: -760 },
  arch: { x: 1650, z: -1900, rotation: 0.7 },
  seaStacks: [
    { x: 1500, z: -1720, r: 28, h: 140 },
    { x: 1820, z: -2080, r: 22, h: 105 },
    { x: 1950, z: -1780, r: 18, h: 80 },
    { x: 1380, z: -2120, r: 16, h: 64 },
  ],
  radioMast: { x: -1150, z: -2420 },
  shipwreck: { x: -1150, z: 2520, rotation: 0.9 },
  shrine: { islandIndex: 1 },
  waterfall: { islandIndex: 0, angle: 2.4 },
  cove: { islandX: -2150, islandZ: 650, angle: 2.5 },
  ironreef: {
    x: 3000,
    z: -2000,
    rotation: -0.3,
    aaSites: [
      { x: -170, z: -110 },
      { x: 170, z: -110 },
      { x: -170, z: 110 },
      { x: 170, z: 110 },
    ],
  },
  floatingIslands: [
    { x: -760, y: 760, z: -620, r: 120 },
    { x: -260, y: 980, z: -1250, r: 85 },
    { x: 420, y: 820, z: -1050, r: 70 },
  ],
};
