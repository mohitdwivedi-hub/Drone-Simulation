// Shared sim types. Everything in src/sim is SI: m, kg, s, N, rad, A, V.
//
// Motor order for the X-quad (seen from above, x forward, y left, z up):
//   0 front-right (CCW)    2 front-left (CW)
//   1 rear-left   (CCW)    3 rear-right (CW)
// Motor commands are 0..1; the sim clamps them and records saturation.

/** A drone build: one id per part category, as stored in src/data/parts.json. */
export type Build = {
  frameId: string;
  motorId: string;
  propId: string;
  batteryId: string;
  payloadId: string;
};

// Raw catalogue records, exactly as written in parts.json (grams, mAh, inches).
// Only src/sim/parts.ts reads these; it converts to SI.

export type FrameSpec = {
  id: string;
  name: string;
  /** Frame plus flight controller, ESCs and wiring. */
  mass_g: number;
  /** Centre of the frame to a motor axis. */
  armLength_m: number;
  /** Largest prop that fits without hitting the frame or the next prop. */
  maxPropIn: number;
  /** Quadratic drag area Cd*A [m^2]: F = 0.5 * rho * Cd*A * v^2. */
  bodyDragCoef: number;
};

export type MotorSpec = {
  id: string;
  name: string;
  mass_g: number;
  kv: number;
  /** Full-throttle thrust of one motor with its reference prop at nominal voltage. */
  maxThrust_g_at_nominal: number;
  /** Prop diameter the rated thrust was measured with. */
  refPropIn: number;
  nominalCells: number;
  maxCurrent_A: number;
  /** First-order spin-up lag of motor + prop. */
  timeConstant_s: number;
};

export type PropSpec = {
  id: string;
  name: string;
  diameter_in: number;
  mass_g: number;
  /** Thrust relative to a typical prop of the same diameter (pitch, blade count). */
  thrustMult: number;
  /** Yaw reaction torque per newton of thrust [m]. */
  torqueRatio: number;
};

export type BatterySpec = {
  id: string;
  name: string;
  cells: number;
  capacity_mAh: number;
  mass_g: number;
  /** Whole-pack internal resistance. */
  internalResistance_mOhm: number;
  maxC: number;
};

export type PayloadSpec = {
  id: string;
  name: string;
  mass_g: number;
};

export type PartsCatalogue = {
  frames: FrameSpec[];
  motors: MotorSpec[];
  props: PropSpec[];
  batteries: BatterySpec[];
  payloads: PayloadSpec[];
};

/** A build converted to SI and ready to simulate. Built by vehicleModel() in parts.ts. */
export type VehicleModel = {
  /** Total mass, payload included. */
  mass_kg: number;
  /** Frame + battery (the central box for inertia). */
  coreMass_kg: number;
  payloadMass_kg: number;
  /** One motor plus its prop (point mass at the arm tip). */
  rotorMass_kg: number;
  armLength_m: number;
  /** Yaw reaction torque per newton of thrust [m]. */
  torqueRatio_m: number;
  motorCount: 4;
  motorTimeConstant_s: number;
  propDiameter_m: number;
  /** Quadratic drag area Cd*A [m^2]. */
  dragArea_m2: number;
  /** Linear drag [N per m/s] (rotor and induced drag, small). */
  linearDrag_Ns_per_m: number;
  cells: number;
  capacity_Ah: number;
  internalResistance_Ohm: number;
  /** Full-throttle thrust of one motor at the given pack voltage [N]. */
  maxThrustPerMotorAt(volts: number): number;
};

/** Four motor commands, 0..1, in the motor order documented above. */
export type MotorCmd = [number, number, number, number];

export type SimEvent = {
  t: number;
  type:
    | 'saturation-start'
    | 'saturation-end'
    | 'liftoff'
    | 'touchdown'
    | 'controller-error'
    | 'bad-command';
  message: string;
  /** Extra numbers, such as touchdown speed [m/s]. */
  value?: number;
};
