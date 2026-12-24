// Mission definitions. Phase 3 has the 1D hover mission; Phase 8 adds the full set.

export type VerticalTarget = { z: number };

export type VerticalMission = {
  id: string;
  name: string;
  duration_s: number;
  /** Setpoint at time t. */
  target(t: number): VerticalTarget;
};

/** hover-1d: take off to 2 m, hold 10 s, come down at 0.5 m/s, sit on the ground. */
export const HOVER_1D: VerticalMission = {
  id: 'hover-1d',
  name: 'Hover 1D: take off to 2 m, hold 10 s, land',
  duration_s: 20,
  target(t) {
    const HOLD_Z = 2;
    const HOLD_END = 13; // 3 s to climb, then 10 s hold
    const DESCENT_RATE = 0.5;
    if (t < HOLD_END) return { z: HOLD_Z };
    return { z: Math.max(0, HOLD_Z - DESCENT_RATE * (t - HOLD_END)) };
  },
};

export const VERTICAL_MISSIONS: Record<string, VerticalMission> = {
  [HOVER_1D.id]: HOVER_1D,
};
