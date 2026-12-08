import { CANYON_PATHS, samplePath } from '../world/CanyonIsland';
import { LANDMARKS } from '../world/IslandDefs';
import type { Medal } from '../progression/SaveManager';

/**
 * Authored ring courses. Gate normals are derived from neighbouring gates unless a
 * gate fixes its own (the Gull Arch gate must face along the arch's opening).
 */
export interface GateDef {
  x: number;
  y: number;
  z: number;
  /** Override the course radius for this gate. */
  r?: number;
  /** Fixed facing (unit, horizontal) instead of the path direction. */
  normal?: [number, number];
  /** Skip the terrain clearance clamp (gate placed deliberately low). */
  fixed?: boolean;
}

export interface CourseDef {
  id: string;
  name: string;
  difficulty: 'easy' | 'medium' | 'hard';
  blurb: string;
  radius: number;
  gates: GateDef[];
}

const arch = LANDMARKS.arch;
const archN: [number, number] = [Math.sin(arch.rotation), Math.cos(arch.rotation)];

/** Gates every ~550 m down the middle of the Sunder Gorge, west to east, below the rim. */
function gorgeGates(): GateDef[] {
  const pts = samplePath(CANYON_PATHS[0].points);
  const gates: GateDef[] = [];
  let run = 0;
  let next = 250;
  for (let i = 1; i < pts.length; i++) {
    run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (run >= next) {
      gates.push({ x: pts[i][0], y: 100 + 28 * Math.sin(gates.length * 1.3), z: pts[i][1] });
      next += 550;
    }
  }
  return gates;
}

export const COURSES: CourseDef[] = [
  {
    id: 'anchor_circuit',
    name: 'Anchor Circuit',
    difficulty: 'easy',
    blurb: 'A gentle loop around Anchor Field. Learn to line up rings.',
    radius: 24,
    gates: [
      { x: -100, y: 200, z: 1060 },
      { x: 500, y: 150, z: 900 },
      { x: 1100, y: 120, z: 760 },
      { x: 1650, y: 140, z: 1000 },
      { x: 1720, y: 170, z: 1450 },
      { x: 1100, y: 180, z: 1620 },
      { x: 500, y: 160, z: 1420 },
      { x: 0, y: 180, z: 1150 },
    ],
  },
  {
    id: 'arch_stacks',
    name: 'Arch & Stacks',
    difficulty: 'medium',
    blurb: 'Low over the eastern sea: thread Gull Arch, then weave through the stacks.',
    radius: 18,
    gates: [
      { x: 2350, y: 140, z: -1150 },
      { x: arch.x + archN[0] * 420, y: 45, z: arch.z + archN[1] * 420, normal: archN },
      { x: arch.x, y: 16, z: arch.z, r: 13, normal: archN, fixed: true },
      { x: arch.x - archN[0] * 380, y: 50, z: arch.z - archN[1] * 380 },
      { x: 1120, y: 80, z: -1880 },
      { x: 1725, y: 60, z: -1750 },
      { x: 2150, y: 90, z: -1950 },
      { x: 2420, y: 120, z: -1500 },
    ],
  },
  {
    id: 'skyhold_ascent',
    name: 'Skyhold Ascent',
    difficulty: 'hard',
    blurb: 'Climb under and around the floating isles, then dive across the crater.',
    radius: 14,
    gates: [
      { x: -1000, y: 380, z: 300 },
      { x: -820, y: 520, z: -300 },
      { x: -760, y: 470, z: -620 },
      { x: -520, y: 760, z: -980 },
      { x: -260, y: 800, z: -1250 },
      { x: 120, y: 900, z: -1300 },
      { x: 420, y: 900, z: -1050 },
      { x: 250, y: 780, z: -560 },
      { x: 0, y: 720, z: -80 },
      { x: -350, y: 560, z: 380 },
    ],
  },
  {
    id: 'sunder_run',
    name: 'Sunder Gorge Run',
    difficulty: 'hard',
    blurb: 'Far to the north: race the full length of the canyon through Ochre Mesa, below the rim.',
    radius: 22,
    gates: gorgeGates(),
  },
];

export const DIFFICULTY_MULT = { easy: 1, medium: 1.5, hard: 2.2 } as const;

/** Medal par speeds (m/s along the gate path). */
const PAR_SPEED: Record<Medal, number> = { gold: 130, silver: 110, bronze: 90 };

export function pathLength(gates: { x: number; y: number; z: number }[]) {
  let len = 0;
  for (let i = 1; i < gates.length; i++) {
    len += Math.hypot(gates[i].x - gates[i - 1].x, gates[i].y - gates[i - 1].y, gates[i].z - gates[i - 1].z);
  }
  return len;
}

export function parTimes(length: number): Record<Medal, number> {
  return {
    gold: Math.ceil(length / PAR_SPEED.gold + 2),
    silver: Math.ceil(length / PAR_SPEED.silver + 3),
    bronze: Math.ceil(length / PAR_SPEED.bronze + 5),
  };
}

export function medalFor(time: number, par: Record<Medal, number>): Medal | null {
  if (time <= par.gold) return 'gold';
  if (time <= par.silver) return 'silver';
  if (time <= par.bronze) return 'bronze';
  return null;
}

export function courseRewards(c: CourseDef): Record<Medal, { xp: number; credits: number }> {
  const m = DIFFICULTY_MULT[c.difficulty];
  return {
    bronze: { xp: Math.round(60 * m), credits: Math.round(40 * m) },
    silver: { xp: Math.round(120 * m), credits: Math.round(80 * m) },
    gold: { xp: Math.round(200 * m), credits: Math.round(150 * m) },
  };
}
