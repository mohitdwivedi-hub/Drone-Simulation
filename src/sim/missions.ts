// Mission definitions. Phase 8 adds the full set; hover-1d is the first.

import type { Vec3 } from './math';

/** Setpoint the controller is asked to follow. World frame, metres and radians. */
export type Target = { x: number; y: number; z: number; yaw: number };

export type Mission = {
  id: string;
  name: string;
  duration_s: number;
  target(t: number): Target;
  /** Wind velocity at time t [m/s], world frame. Default: calm. */
  wind?(t: number): Vec3;
};

/** Kept for the 1D sim helpers. */
export type VerticalTarget = { z: number };
export type VerticalMission = Mission;

/** hover-1d: take off to 2 m, hold 10 s, come down at 0.5 m/s, sit on the ground. */
export const HOVER_1D: Mission = {
  id: 'hover-1d',
  name: 'Hover 1D: take off to 2 m, hold 10 s, land',
  duration_s: 20,
  target(t) {
    const HOLD_Z = 2;
    const HOLD_END = 13; // 3 s to climb, then 10 s hold
    const DESCENT_RATE = 0.5;
    const z = t < HOLD_END ? HOLD_Z : Math.max(0, HOLD_Z - DESCENT_RATE * (t - HOLD_END));
    return { x: 0, y: 0, z, yaw: 0 };
  },
};

export const MISSIONS: Record<string, Mission> = {
  [HOVER_1D.id]: HOVER_1D,
};

/** @deprecated use MISSIONS */
export const VERTICAL_MISSIONS = MISSIONS;
