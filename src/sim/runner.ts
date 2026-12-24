// Runs a mission headlessly with the 6-DOF model: physics at 1 kHz (RK4),
// controller at 250 Hz, a frame recorded every 10 ms. Deterministic: same build,
// controller and seed give the same frames. Pure TS; the Web Worker calls this.

import { createDroneState, createDynamics, type Initial6 } from './dynamics';
import { quatToEuler, type Euler, type Quat, type Vec3 } from './math';
import type { Mission, Target } from './missions';
import { mix } from './mixer';
import { vehicleModel } from './parts';
import type { Build, MotorCmd, SimEvent } from './types';

export const PHYSICS_DT = 0.001; // s
export const CONTROL_DT = 0.004; // s -> 250 Hz
export const FRAME_DT = 0.01; // s
/** Height that counts as a liftoff, so ground contact chatter doesn't log events. */
export const LIFTOFF_Z = 0.01; // m

/** What the user's controller sees. A fresh copy each call. SI units. */
export type ControllerState = {
  t: number;
  pos: Vec3;
  vel: Vec3;
  /** roll (+ = right side down), pitch (+ = nose down), yaw (+ = nose left) [rad]. */
  euler: Euler;
  /** Body rates [rad/s]: x roll rate, y pitch rate, z yaw rate. */
  gyro: Vec3;
  batteryV: number;
  /** Shortcuts for pos.z and vel.z. */
  z: number;
  vz: number;
};

/** Plain object the controller can keep values in between calls (integrals, last error). */
export type ControllerMemory = Record<string, unknown>;

export type ControllerFn = (state: ControllerState, target: Target, dt: number, mem: ControllerMemory) => unknown;

export type Frame = {
  t: number;
  pos: [number, number, number];
  vel: [number, number, number];
  quat: Quat;
  euler: [number, number, number];
  gyro: [number, number, number];
  target: [number, number, number, number];
  /** Shortcuts for pos[2], vel[2], target[2]. */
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

export type SimResult = { frames: Frame[]; events: SimEvent[]; endReason: EndReason };

export type RunOptions = {
  initial?: Initial6;
  /** Physics step [s]; the control and frame rates stay the same. */
  dt?: number;
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const CALM: Vec3 = { x: 0, y: 0, z: 0 };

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

export { mix };

/**
 * @param _seed reserved for wind and sensor noise (seeded RNG in rng.ts).
 */
export function runSim(
  build: Build,
  controller: ControllerFn,
  mission: Mission,
  _seed: number,
  options: RunOptions = {},
): SimResult {
  const model = vehicleModel(build);
  const dyn = createDynamics(model);
  const s = createDroneState(model, options.initial);
  const dt = options.dt ?? PHYSICS_DT;
  const controlEvery = Math.max(1, Math.round(CONTROL_DT / dt));
  const frameEvery = Math.max(1, Math.round(FRAME_DT / dt));
  const frames: Frame[] = [];
  const events: SimEvent[] = [];
  const mem: ControllerMemory = {};
  const cmd: MotorCmd = [0, 0, 0, 0];
  cmd.fill(options.initial?.cmd ?? 0);
  const env = { wind: CALM };

  const totalSteps = Math.round(mission.duration_s / dt);
  let saturated = false;
  let target = mission.target(0);
  let endReason: EndReason = 'completed';
  let airborne = s.pos.z > LIFTOFF_Z;

  const record = () => {
    const e = quatToEuler(s.q);
    frames.push({
      t: s.t,
      pos: [s.pos.x, s.pos.y, s.pos.z],
      vel: [s.vel.x, s.vel.y, s.vel.z],
      quat: [s.q[0], s.q[1], s.q[2], s.q[3]],
      euler: [e.roll, e.pitch, e.yaw],
      gyro: [s.omega.x, s.omega.y, s.omega.z],
      target: [target.x, target.y, target.z, target.yaw],
      z: s.pos.z,
      vz: s.vel.z,
      targetZ: target.z,
      cmd: [cmd[0], cmd[1], cmd[2], cmd[3]],
      thrust_N: [s.motorThrust_N[0], s.motorThrust_N[1], s.motorThrust_N[2], s.motorThrust_N[3]],
      batteryV: s.batteryV,
      current_A: s.current_A,
      saturated,
    });
  };

  for (let step = 0; step < totalSteps; step++) {
    if (step % controlEvery === 0) {
      target = mission.target(s.t);
      const state: ControllerState = {
        t: s.t,
        pos: { ...s.pos },
        vel: { ...s.vel },
        euler: quatToEuler(s.q),
        gyro: { ...s.omega },
        batteryV: s.batteryV,
        z: s.pos.z,
        vz: s.vel.z,
      };
      let raw: unknown;
      try {
        raw = controller(state, { ...target }, controlEvery * dt, mem);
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

    if (step % frameEvery === 0) record();

    env.wind = mission.wind ? mission.wind(s.t) : CALM;
    const vzBefore = s.vel.z;
    dyn.step(s, cmd, dt, env);
    s.t = (step + 1) * dt; // exact time, no float drift over long runs
    if (!airborne && s.pos.z > LIFTOFF_Z) {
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
