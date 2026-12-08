export interface Livery {
  primary: string;
  secondary: string;
  accent: string;
  belly: string;
  canopy: string;
}

/** All flight-feel parameters live here so each aircraft can be tuned independently. */
export interface AircraftStats {
  id: string;
  name: string;
  role: string;
  /** Speed (m/s) at zero throttle in flight. */
  minSpeed: number;
  /** Below this the wings stop producing enough lift. */
  stallSpeed: number;
  maxSpeed: number;
  boostSpeed: number;
  acceleration: number;
  deceleration: number;
  /** Max angular rates (rad/s) at corner speed. */
  pitchRate: number;
  rollRate: number;
  yawRate: number;
  /** How quickly angular rates approach their targets (1/s). Higher = snappier. */
  responsiveness: number;
  /** Speed with best turn authority. */
  cornerSpeed: number;
  /** Heading change rate from bank alone (rad/s at 90° bank). */
  bankTurn: number;
  /** How quickly velocity aligns with the nose (1/s). Lower = more drift. */
  grip: number;
  boostCapacity: number;
  boostDrain: number;
  boostRegen: number;
  maxHealth: number;
  livery: Livery;
}

export const KESTREL: AircraftStats = {
  id: 'kestrel',
  name: 'SF-1 Kestrel',
  role: 'Light fighter',
  minSpeed: 52,
  stallSpeed: 44,
  maxSpeed: 150,
  boostSpeed: 310,
  acceleration: 12,
  deceleration: 18,
  pitchRate: 1.3,
  rollRate: 3.4,
  yawRate: 0.55,
  responsiveness: 5.5,
  cornerSpeed: 110,
  bankTurn: 0.55,
  grip: 3.2,
  boostCapacity: 100,
  boostDrain: 22,
  boostRegen: 11,
  maxHealth: 100,
  livery: {
    primary: '#ebe5d6',
    secondary: '#27344d',
    accent: '#ff6a2b',
    belly: '#b8c2cb',
    canopy: '#1f4a63',
  },
};
