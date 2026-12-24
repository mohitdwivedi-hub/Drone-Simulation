// Runs a mission headlessly: physics at 1 kHz, controller at 250 Hz, a frame
// recorded every 10 ms. Deterministic: same build, controller and seed give
// the same frames. Pure TS, no DOM; the Web Worker calls this in Phase 4.

import type { VerticalMission, VerticalTarget } from './missions';
import { vehicleModel } from './parts';
import type { Build, MotorCmd, SimEvent } from './types';
import { createVerticalState, stepVertical, type InitialVertical } from './vertical';

export const PHYSICS_DT = 0.001; // s
export const CONTROL_EVERY = 4; // physics steps per controller call -> 250 Hz
export const FRAME_EVERY = 10; // physics steps per recorded frame -> 10 ms
/** Height that counts as a liftoff, so ground contact chatter doesn't log events. */
export const LIFTOFF_Z = 0.01; // m

/** What the user's controller sees. A fresh copy each call. */
export type ControllerState = {
  t: number;
  z: number;
  vz: number;
  batteryV: number;
};

/** Plain object the controller can keep values in between calls (integrals, last error). */
export type ControllerMemory = Record<string, unknown>;

export type ControllerFn = (
  state: ControllerState,
  target: VerticalTarget,
  dt: number,
  mem: ControllerMemory,
) => unknown;

export type Frame = {
  t: number;
  z: number;
  vz: number;
  targetZ: number;
  /** Commands after clamping to 0..1. */
  cmd: MotorCmd;
  thrust_N: MotorCmd;
  batteryV: number;
  current_A: number;
  /** A raw command was above 1 or below 0 and got clamped. */
  saturated: boolean;
};

export type EndReason = 'completed' | 'controller-error' | 'bad-command';

export type SimResult = {
  frames: Frame[];
  events: SimEvent[];
  endReason: EndReason;
};

export type RunOptions = {
  initial?: InitialVertical;
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Check and clamp a controller's output. Returns null if it isn't 4 finite numbers. */
function readCommand(raw: unknown, out: MotorCmd): { ok: boolean; saturated: boolean } {
  if (!Array.isArray(raw) || raw.length !== 4) return { ok: false, saturated: false };
  let saturated = false;
  for (let i = 0; i < 4; i++) {
    const v = raw[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return { ok: false, saturated: false };
    if (v > 1 || v < 0) saturated = true;
    out[i] = clamp01(v);
  }
  return { ok: true, saturated };
}

const describe = (raw: unknown) => {
  try {
    return JSON.stringify(raw) ?? String(raw);
  } catch {
    return String(raw);
  }
};

/**
 * @param _seed reserved for wind and sensor noise (seeded RNG in rng.ts). The 1D
 *   model has no randomness yet, but the signature is fixed now.
 */
export function runSim(
  build: Build,
  controller: ControllerFn,
  mission: VerticalMission,
  _seed: number,
  options: RunOptions = {},
): SimResult {
  const model = vehicleModel(build);
  const s = createVerticalState(model, options.initial);
  const frames: Frame[] = [];
  const events: SimEvent[] = [];
  const mem: ControllerMemory = {};
  const cmd: MotorCmd = [0, 0, 0, 0];
  const initCmd = options.initial?.cmd ?? 0;
  cmd.fill(initCmd);

  const totalSteps = Math.round(mission.duration_s / PHYSICS_DT);
  const controlDt = CONTROL_EVERY * PHYSICS_DT;
  let saturated = false;
  let target = mission.target(0);
  let endReason: EndReason = 'completed';
  let airborne = s.z > LIFTOFF_Z;

  const record = () =>
    frames.push({
      t: s.t,
      z: s.z,
      vz: s.vz,
      targetZ: target.z,
      cmd: [cmd[0], cmd[1], cmd[2], cmd[3]],
      thrust_N: [s.motorThrust_N[0], s.motorThrust_N[1], s.motorThrust_N[2], s.motorThrust_N[3]],
      batteryV: s.batteryV,
      current_A: s.current_A,
      saturated,
    });

  for (let step = 0; step < totalSteps; step++) {
    if (step % CONTROL_EVERY === 0) {
      target = mission.target(s.t);
      let raw: unknown;
      try {
        raw = controller({ t: s.t, z: s.z, vz: s.vz, batteryV: s.batteryV }, { ...target }, controlDt, mem);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        events.push({ t: s.t, type: 'controller-error', message: `Controller threw at t = ${s.t.toFixed(3)} s: ${message}` });
        endReason = 'controller-error';
        break;
      }
      const read = readCommand(raw, cmd);
      if (!read.ok) {
        events.push({
          t: s.t,
          type: 'bad-command',
          message: `Controller must return 4 finite numbers; got ${describe(raw)} at t = ${s.t.toFixed(3)} s.`,
        });
        endReason = 'bad-command';
        break;
      }
      if (read.saturated !== saturated) {
        saturated = read.saturated;
        events.push({
          t: s.t,
          type: saturated ? 'saturation-start' : 'saturation-end',
          message: saturated ? 'A motor command went outside 0..1 and was clamped.' : 'Motor commands back inside 0..1.',
        });
      }
    }

    if (step % FRAME_EVERY === 0) record();

    const vzBefore = s.vz;
    stepVertical(s, model, cmd, PHYSICS_DT);
    s.t = (step + 1) * PHYSICS_DT; // exact time, no float drift over long runs
    if (!airborne && s.z > LIFTOFF_Z) {
      airborne = true;
      events.push({ t: s.t, type: 'liftoff', message: 'Left the ground.' });
    } else if (airborne && s.onGround) {
      airborne = false;
      const speed = Math.abs(vzBefore);
      events.push({ t: s.t, type: 'touchdown', message: `Touched down at ${speed.toFixed(2)} m/s.`, value: speed });
    }
  }
  record();

  return { frames, events, endReason };
}
