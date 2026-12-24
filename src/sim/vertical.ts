// 1D vertical sim: the drone only moves up and down. Used to build and test
// the controller pipeline before the full 6-DOF model. Pure TS, SI units.

import { AIR_DENSITY, GRAVITY, rotorPower_W } from './parts';
import type { MotorCmd, VehicleModel } from './types';

export const FULL_CELL_V = 4.2;
export const EMPTY_CELL_V = 3.3;

export type VerticalState = {
  t: number;
  /** Height above ground [m], z up. */
  z: number;
  vz: number;
  /** Actual thrust of each motor [N], lagging behind the command. */
  motorThrust_N: [number, number, number, number];
  /** Battery terminal voltage under load [V]. */
  batteryV: number;
  current_A: number;
  usedAh: number;
  onGround: boolean;
};

/** Open-circuit pack voltage: full at 4.2 V/cell, linear down to 3.3 V/cell when empty. */
export function openCircuitVolts(model: VehicleModel, usedAh: number): number {
  const frac = Math.min(Math.max(usedAh / model.capacity_Ah, 0), 1);
  return model.cells * (FULL_CELL_V - (FULL_CELL_V - EMPTY_CELL_V) * frac);
}

/**
 * Battery current for a load power P [W] through internal resistance R:
 * P = (Voc - I R) I, so I = (Voc - sqrt(Voc^2 - 4 R P)) / (2 R).
 * If the pack can't deliver P, it gives its maximum-power current Voc / 2R.
 */
export function batteryCurrent(voc: number, resistance_Ohm: number, power_W: number): number {
  if (power_W <= 0) return 0;
  if (resistance_Ohm <= 0) return power_W / voc;
  const disc = voc * voc - 4 * resistance_Ohm * power_W;
  if (disc <= 0) return voc / (2 * resistance_Ohm);
  return (voc - Math.sqrt(disc)) / (2 * resistance_Ohm);
}

export type InitialVertical = {
  z?: number;
  vz?: number;
  /** Start with every motor already spun up to this command (steady state). */
  cmd?: number;
};

export function createVerticalState(model: VehicleModel, init: InitialVertical = {}): VerticalState {
  const voc = openCircuitVolts(model, 0);
  const cmd = init.cmd ?? 0;
  const thrust = cmd * cmd * model.maxThrustPerMotorAt(voc);
  const z = init.z ?? 0;
  return {
    t: 0,
    z,
    vz: init.vz ?? 0,
    motorThrust_N: [thrust, thrust, thrust, thrust],
    batteryV: voc,
    current_A: 0,
    usedAh: 0,
    onGround: z <= 0,
  };
}

/**
 * Advance the state by dt with motor commands already clamped to 0..1.
 * Semi-implicit Euler: update velocity, then position with the new velocity.
 * Mutates and returns s, so the loop allocates nothing per step.
 */
export function stepVertical(s: VerticalState, model: VehicleModel, cmd: MotorCmd, dt: number): VerticalState {
  // Motors: first-order lag toward cmd^2 * max thrust at the present voltage.
  const maxThrust = model.maxThrustPerMotorAt(s.batteryV);
  const alpha = 1 - Math.exp(-dt / model.motorTimeConstant_s);
  let totalThrust = 0;
  let power = 0;
  for (let i = 0; i < 4; i++) {
    const target = cmd[i] * cmd[i] * maxThrust;
    s.motorThrust_N[i] += (target - s.motorThrust_N[i]) * alpha;
    totalThrust += s.motorThrust_N[i];
    power += rotorPower_W(s.motorThrust_N[i], model.propDiameter_m);
  }

  // Battery: current from the load, sag through internal resistance.
  const voc = openCircuitVolts(model, s.usedAh);
  s.current_A = batteryCurrent(voc, model.internalResistance_Ohm, power);
  s.batteryV = voc - s.current_A * model.internalResistance_Ohm;
  s.usedAh += (s.current_A * dt) / 3600;

  // Forces along z: thrust, weight, drag (linear + quadratic, opposing motion).
  const weight = model.mass_kg * GRAVITY;
  const drag = model.linearDrag_Ns_per_m * s.vz + 0.5 * AIR_DENSITY * model.dragArea_m2 * Math.abs(s.vz) * s.vz;
  const az = (totalThrust - weight - drag) / model.mass_kg;

  s.vz += az * dt;
  s.z += s.vz * dt;

  // Ground contact: no sinking, no downward speed while resting on it.
  if (s.z <= 0) {
    s.z = 0;
    if (s.vz < 0) s.vz = 0;
    s.onGround = true;
  } else {
    s.onGround = false;
  }

  s.t += dt;
  return s;
}
