// Parts loader and derived build stats.
// This is the only place grams, mAh and inches are converted to SI.

import catalogueJson from '../data/parts.json';
import type {
  BatterySpec,
  Build,
  FrameSpec,
  MotorSpec,
  PartsCatalogue,
  PayloadSpec,
  PropSpec,
  VehicleModel,
} from './types';

export type { Build } from './types';

export const GRAVITY = 9.81; // m/s^2
export const AIR_DENSITY = 1.225; // kg/m^3, sea level
export const NOMINAL_CELL_V = 3.7; // LiPo nominal volts per cell
export const USABLE_CAPACITY = 0.8; // fraction of pack used before landing
/** Rotor figure of merit: ideal (momentum theory) power / real shaft power. */
export const FIGURE_OF_MERIT = 0.5;
/** Motor + ESC efficiency: shaft power / battery power. */
export const DRIVE_EFFICIENCY = 0.75;
/** Linear drag per kg of drone [N per m/s per kg]: small rotor/induced drag term. */
export const LINEAR_DRAG_PER_KG = 0.05;

const G_TO_KG = 1e-3;
const IN_TO_M = 0.0254;
const MAH_TO_AH = 1e-3;
const MOTOR_COUNT = 4;

export const catalogue: PartsCatalogue = catalogueJson;

export const DEFAULT_BUILD: Build = {
  frameId: 'frame-5in',
  motorId: 'motor-2306-2450',
  propId: 'prop-5040-tri',
  batteryId: 'bat-4s-1500',
  payloadId: 'payload-none',
};

export type ResolvedParts = {
  frame: FrameSpec;
  motor: MotorSpec;
  prop: PropSpec;
  battery: BatterySpec;
  payload: PayloadSpec;
};

function find<T extends { id: string }>(list: T[], id: string, kind: string): T {
  const item = list.find((p) => p.id === id);
  if (!item) throw new Error(`Unknown ${kind} id: ${id}`);
  return item;
}

export function resolveParts(build: Build, cat: PartsCatalogue = catalogue): ResolvedParts {
  return {
    frame: find(cat.frames, build.frameId, 'frame'),
    motor: find(cat.motors, build.motorId, 'motor'),
    prop: find(cat.props, build.propId, 'prop'),
    battery: find(cat.batteries, build.batteryId, 'battery'),
    payload: find(cat.payloads, build.payloadId, 'payload'),
  };
}

/**
 * Full-throttle thrust of one motor [N].
 *
 * Rated thrust T0 is measured with the motor's reference prop (diameter Dm) at
 * nominal voltage. For another prop D and pack voltage V the motor hits one of
 * two limits, and we take the lower:
 *  - speed limit (small prop / low voltage): rpm ~ KV * V, thrust ~ rpm^2 * D^4,
 *    so T0 * (V/Vn)^2 * (D/Dm)^4
 *  - torque/current limit (big prop / overvolting): max torque is fixed by
 *    max current, prop torque ~ thrust * D, so T0 * (Dm/D)
 * Both equal T0 for the reference prop at nominal voltage. The prop's
 * thrustMult then scales for pitch and blade count.
 */
export function maxThrustPerMotor_N(motor: MotorSpec, prop: PropSpec, packVolts: number): number {
  const t0 = motor.maxThrust_g_at_nominal * G_TO_KG * GRAVITY;
  const voltRatio = packVolts / (motor.nominalCells * NOMINAL_CELL_V);
  const sizeRatio = prop.diameter_in / motor.refPropIn;
  const speedLimited = voltRatio ** 2 * sizeRatio ** 4;
  const torqueLimited = 1 / sizeRatio;
  return t0 * prop.thrustMult * Math.min(speedLimited, torqueLimited);
}

/** Convert a build to the SI model the sim steps. */
export function vehicleModel(build: Build, cat: PartsCatalogue = catalogue): VehicleModel {
  const { frame, motor, prop, battery, payload } = resolveParts(build, cat);
  const mass_kg =
    (frame.mass_g + MOTOR_COUNT * (motor.mass_g + prop.mass_g) + battery.mass_g + payload.mass_g) * G_TO_KG;
  return {
    mass_kg,
    coreMass_kg: (frame.mass_g + battery.mass_g) * G_TO_KG,
    payloadMass_kg: payload.mass_g * G_TO_KG,
    rotorMass_kg: (motor.mass_g + prop.mass_g) * G_TO_KG,
    armLength_m: frame.armLength_m,
    torqueRatio_m: prop.torqueRatio,
    motorCount: MOTOR_COUNT,
    motorTimeConstant_s: motor.timeConstant_s,
    propDiameter_m: prop.diameter_in * IN_TO_M,
    dragArea_m2: frame.bodyDragCoef,
    linearDrag_Ns_per_m: LINEAR_DRAG_PER_KG * mass_kg,
    cells: battery.cells,
    capacity_Ah: battery.capacity_mAh * MAH_TO_AH,
    internalResistance_Ohm: battery.internalResistance_mOhm * 1e-3,
    maxThrustPerMotorAt: (volts) => maxThrustPerMotor_N(motor, prop, volts),
  };
}

/** Battery power to make thrust T [N] on one rotor of diameter D [m], from momentum theory. */
export function rotorPower_W(thrust_N: number, propDiameter_m: number): number {
  if (thrust_N <= 0) return 0;
  const diskArea = Math.PI * (propDiameter_m / 2) ** 2;
  const idealPower = thrust_N ** 1.5 / Math.sqrt(2 * AIR_DENSITY * diskArea);
  return idealPower / (FIGURE_OF_MERIT * DRIVE_EFFICIENCY);
}

/**
 * Battery current to hover [A], from momentum theory:
 * ideal power per rotor = T^1.5 / sqrt(2 * rho * A), divided by the rotor's
 * figure of merit and the drive efficiency, summed over 4 motors, over V.
 */
export function hoverCurrent_A(weight_N: number, propDiameter_m: number, packVolts: number): number {
  return (MOTOR_COUNT * rotorPower_W(weight_N / MOTOR_COUNT, propDiameter_m)) / packVolts;
}

export type WarningCode =
  | 'prop-too-big'
  | 'cell-mismatch'
  | 'prop-motor-mismatch'
  | 'wont-fly'
  | 'low-twr'
  | 'over-current';

export type BuildWarning = {
  code: WarningCode;
  severity: 'error' | 'warning';
  message: string;
};

export type BuildStats = {
  allUpMass_kg: number;
  weight_N: number;
  maxThrustPerMotor_N: number;
  maxThrustTotal_N: number;
  /** Thrust-to-weight ratio at full throttle. */
  TWR: number;
  /** Command 0..1 that holds hover (thrust = maxThrust * cmd^2). Null if it can't hover. */
  hoverThrottle: number | null;
  hoverCurrent_A: number | null;
  /** Hover time using USABLE_CAPACITY of the pack. Null if it can't hover. */
  flightTime_min: number | null;
  /** Current all 4 motors draw at full throttle, and what the battery allows. */
  maxCurrentDraw_A: number;
  batteryMaxCurrent_A: number;
  packVoltsNominal: number;
  warnings: BuildWarning[];
};

const fmt = (x: number, digits = 1) => x.toFixed(digits);

export function computeStats(build: Build, cat: PartsCatalogue = catalogue): BuildStats {
  const { frame, motor, prop, battery } = resolveParts(build, cat);

  const allUpMass_kg = vehicleModel(build, cat).mass_kg;
  const weight_N = allUpMass_kg * GRAVITY;

  const packVoltsNominal = battery.cells * NOMINAL_CELL_V;
  const perMotor = maxThrustPerMotor_N(motor, prop, packVoltsNominal);
  const maxThrustTotal_N = MOTOR_COUNT * perMotor;
  const TWR = maxThrustTotal_N / weight_N;

  const canHover = TWR > 1;
  const hoverThrottle = canHover ? Math.sqrt(weight_N / maxThrustTotal_N) : null;
  const hoverI = canHover
    ? hoverCurrent_A(weight_N, prop.diameter_in * IN_TO_M, packVoltsNominal)
    : null;
  const usableAh = battery.capacity_mAh * MAH_TO_AH * USABLE_CAPACITY;
  const flightTime_min = hoverI ? (usableAh / hoverI) * 60 : null;

  const maxCurrentDraw_A = MOTOR_COUNT * motor.maxCurrent_A;
  const batteryMaxCurrent_A = battery.capacity_mAh * MAH_TO_AH * battery.maxC;

  const warnings: BuildWarning[] = [];
  if (prop.diameter_in > frame.maxPropIn) {
    warnings.push({
      code: 'prop-too-big',
      severity: 'error',
      message: `${prop.diameter_in} inch props are too big for this frame (max ${frame.maxPropIn} inch).`,
    });
  }
  if (battery.cells !== motor.nominalCells) {
    const weaker = battery.cells < motor.nominalCells;
    warnings.push({
      code: 'cell-mismatch',
      severity: 'warning',
      message: `Motors are rated for ${motor.nominalCells}S but the battery is ${battery.cells}S: ${
        weaker ? 'less thrust than rated' : 'risk of overheating, thrust limited by motor current'
      }.`,
    });
  }
  const sizeRatio = prop.diameter_in / motor.refPropIn;
  if (sizeRatio < 0.75 || sizeRatio > 1.33) {
    warnings.push({
      code: 'prop-motor-mismatch',
      severity: 'warning',
      message: `These motors are sized for ${motor.refPropIn} inch props; ${prop.diameter_in} inch props waste most of their thrust.`,
    });
  }
  if (TWR < 1) {
    warnings.push({
      code: 'wont-fly',
      severity: 'error',
      message: `Thrust-to-weight is ${fmt(TWR, 2)}: full throttle can't lift ${fmt(allUpMass_kg * 1000, 0)} g. It won't fly.`,
    });
  } else if (TWR < 1.6) {
    warnings.push({
      code: 'low-twr',
      severity: 'warning',
      message: `Thrust-to-weight is ${fmt(TWR, 2)}: barely any spare thrust to correct a tilt or a gust. Dangerous.`,
    });
  }
  if (maxCurrentDraw_A > batteryMaxCurrent_A) {
    warnings.push({
      code: 'over-current',
      severity: 'warning',
      message: `Full throttle draws about ${fmt(maxCurrentDraw_A, 0)} A but the battery is rated for ${fmt(batteryMaxCurrent_A, 0)} A (${battery.maxC}C).`,
    });
  }

  return {
    allUpMass_kg,
    weight_N,
    maxThrustPerMotor_N: perMotor,
    maxThrustTotal_N,
    TWR,
    hoverThrottle,
    hoverCurrent_A: hoverI,
    flightTime_min,
    maxCurrentDraw_A,
    batteryMaxCurrent_A,
    packVoltsNominal,
    warnings,
  };
}
