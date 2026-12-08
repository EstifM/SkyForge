export type MissionId = 'patrol' | 'intercept' | 'strike' | 'escort' | 'holdout';

export interface MissionDef {
  id: MissionId;
  name: string;
  /** Objective type, shown as a tag in the briefing. */
  type: string;
  brief: string;
  objectives: string[];
  reward: { xp: number; credits: number };
  /** Player start: position, heading (rad, 0 = north) and speed. */
  spawn: { x: number; y: number; z: number; heading: number; speed: number };
}

/** Missions unlock in this order: each needs the one before it completed. */
export const MISSION_ORDER: MissionId[] = ['patrol', 'intercept', 'strike', 'escort', 'holdout'];

export const MISSIONS: Record<MissionId, MissionDef> = {
  patrol: {
    id: 'patrol',
    name: 'Coastal Patrol',
    type: 'Reach coordinates',
    brief:
      'Ironreef scouts have been spotted near the outer islands. Fly the patrol route, deal with anything you find, then bring the aircraft home and land it at Anchor Field.',
    objectives: ['Fly over Saltreef Village', 'Fly over the lighthouse', 'Destroy the Ironreef scouts', 'Land on the Anchor Field runway'],
    reward: { xp: 150, credits: 220 },
    spawn: { x: -420, y: 240, z: 1060, heading: Math.PI / 2, speed: 110 },
  },
  intercept: {
    id: 'intercept',
    name: 'Raid Warning',
    type: 'Intercept hostile aircraft',
    brief:
      'Four Gnat raiders with a Hound escort are heading for Anchor Field from Ironreef. Destroy every raider before it reaches the airfield. The Hounds will try to drag you away.',
    objectives: ['Destroy all 4 raiders before they reach Anchor Field', 'Shoot down the Hound escort'],
    reward: { xp: 200, credits: 260 },
    spawn: { x: 1500, y: 420, z: 900, heading: 0.65, speed: 130 },
  },
  strike: {
    id: 'strike',
    name: 'Silence Ironreef',
    type: 'Destroy enemy installations',
    brief:
      "Ironreef's anti-aircraft guns cover the whole eastern approach. Knock out all four emplacements. Rockets do splash damage, and guns work if you dive in steep. Fighters defend the outpost.",
    objectives: ['Destroy the 4 AA emplacements', 'Destroy the remaining fighters'],
    reward: { xp: 300, credits: 350 },
    spawn: { x: 1700, y: 480, z: -500, heading: 0.72, speed: 125 },
  },
  escort: {
    id: 'escort',
    name: 'Supply Run',
    type: 'Escort transport',
    brief:
      'The Albatross is carrying supplies from Saltreef to Lighthouse Isle. Ironreef wants it down. Stay close, and when raiders go for the transport, shoot them first. If you hit them they turn on you instead.',
    objectives: ['Keep the Albatross alive until it reaches Lighthouse Isle'],
    reward: { xp: 350, credits: 420 },
    spawn: { x: 1050, y: 400, z: 3450, heading: 0.9, speed: 100 },
  },
  holdout: {
    id: 'holdout',
    name: 'Last Stand',
    type: 'Survive enemy attacks',
    brief:
      'Ironreef is throwing everything at Anchor Field. Stay within 2.5 km of the airfield and survive for two minutes while waves of fighters attack. Leaving the area for too long fails the mission.',
    objectives: ['Defend Anchor Field for 2:00'],
    reward: { xp: 450, credits: 520 },
    spawn: { x: 960, y: 480, z: 1600, heading: 0, speed: 120 },
  },
};

export function isMissionId(v: unknown): v is MissionId {
  return typeof v === 'string' && v in MISSIONS;
}
