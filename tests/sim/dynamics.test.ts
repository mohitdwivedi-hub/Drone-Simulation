import { describe, expect, it } from 'vitest';
import { createDroneState, createDynamics, inertiaOf } from '../../src/sim/dynamics';
import { quatToEuler, eulerToQuat } from '../../src/sim/math';
import type { Mission } from '../../src/sim/missions';
import { mix } from '../../src/sim/mixer';
import { DEFAULT_BUILD, computeStats, vehicleModel } from '../../src/sim/parts';
import { runSim, type ControllerFn } from '../../src/sim/runner';
import type { MotorCmd } from '../../src/sim/types';

const model = vehicleModel(DEFAULT_BUILD);
const hover = computeStats(DEFAULT_BUILD).hoverThrottle!;
const calm = { wind: { x: 0, y: 0, z: 0 } };
const hold = (duration_s: number, z = 2): Mission => ({ id: 't', name: 't', duration_s, target: () => ({ x: 0, y: 0, z, yaw: 0 }) });

/** Step the raw dynamics with a fixed command. */
function simulate(cmd: MotorCmd, seconds: number, z0 = 2) {
  const dyn = createDynamics(model);
  const s = createDroneState(model, { pos: { z: z0 }, cmd: hover });
  for (let i = 0; i < seconds * 1000; i++) dyn.step(s, cmd, 0.001, calm);
  return s;
}

/** A simple attitude + altitude hold, used where a test needs stable flight. */
const levelHold = (yawRate = 0): ControllerFn => (s, t, _dt, mem) => {
  const i = ((mem.i as number) ?? 0) + (t.z - s.z) * 0.004;
  mem.i = i;
  const thr = hover + 0.3 * (t.z - s.z) + 0.1 * i - 0.25 * s.vz;
  const roll = -0.3 * s.euler.roll - 0.03 * s.gyro.x;
  const pitch = -0.3 * s.euler.pitch - 0.03 * s.gyro.y;
  const yaw = 0.02 * (yawRate - s.gyro.z);
  return mix(thr, roll, pitch, yaw);
};

describe('6-DOF dynamics: guide checks', () => {
  it('perfect symmetric hover stays level for 5 s', () => {
    const s = simulate([hover, hover, hover, hover], 5);
    const e = quatToEuler(s.q);
    expect(Math.abs(e.roll)).toBeLessThan(1e-9);
    expect(Math.abs(e.pitch)).toBeLessThan(1e-9);
    expect(Math.abs(s.pos.z - 2)).toBeLessThan(0.05);
    expect(Math.hypot(s.pos.x, s.pos.y)).toBeLessThan(1e-9);
  });

  it('+roll command rolls right and moves right (toward -y)', () => {
    const s = simulate(mix(hover, 0.01, 0, 0), 0.3);
    expect(quatToEuler(s.q).roll).toBeGreaterThan(0.05);
    expect(s.vel.y).toBeLessThan(0);
    expect(Math.abs(s.vel.x)).toBeLessThan(1e-6);
  });

  it('+pitch command tilts the nose down and moves forward (+x)', () => {
    const s = simulate(mix(hover, 0, 0.01, 0), 0.3);
    expect(quatToEuler(s.q).pitch).toBeGreaterThan(0.05);
    expect(s.vel.x).toBeGreaterThan(0);
  });

  it('+yaw command turns the nose left without changing altitude by more than 5 cm', () => {
    const early = simulate(mix(hover, 0, 0, 0.01), 0.5);
    expect(quatToEuler(early.q).yaw).toBeGreaterThan(0.05);
    const s = simulate(mix(hover, 0, 0, 0.01), 3);
    expect(s.omega.z).toBeGreaterThan(1); // still spinning CCW after wrapping past pi
    expect(Math.abs(s.pos.z - 2)).toBeLessThan(0.05);
    expect(Math.abs(quatToEuler(s.q).roll)).toBeLessThan(1e-6);
  });

  it('free-falls at 9.81 m/s^2 within 1% with motors off', () => {
    const dyn = createDynamics(model);
    const s = createDroneState(model, { pos: { z: 100 } });
    for (let i = 0; i < 100; i++) dyn.step(s, [0, 0, 0, 0], 0.001, calm);
    expect(-s.vel.z / 0.1).toBeCloseTo(9.81, 0);
    expect(Math.abs(-s.vel.z / 0.1 - 9.81) / 9.81).toBeLessThan(0.01);
  });
});

describe('6-DOF dynamics: sanity checklist', () => {
  it('in-flight hover throttle matches computeStats within 5%', () => {
    const r = runSim(DEFAULT_BUILD, levelHold(), hold(8), 1, { initial: { pos: { z: 2 }, cmd: hover } });
    const late = r.frames.filter((f) => f.t > 5);
    const avg = late.reduce((a, f) => a + (f.cmd[0] + f.cmd[1] + f.cmd[2] + f.cmd[3]) / 4, 0) / late.length;
    expect(Math.abs(avg - hover) / hover).toBeLessThan(0.05);
  });

  it('same build, code and seed give identical frames', () => {
    const a = runSim(DEFAULT_BUILD, levelHold(0.5), hold(5), 3);
    const b = runSim(DEFAULT_BUILD, levelHold(0.5), hold(5), 3);
    expect(a).toEqual(b);
  });

  it('halving dt changes a 10 s hover by less than 1 cm', () => {
    const opts = { initial: { pos: { z: 2 }, cmd: hover } };
    const a = runSim(DEFAULT_BUILD, levelHold(), hold(10), 1, opts).frames.at(-1)!;
    const b = runSim(DEFAULT_BUILD, levelHold(), hold(10), 1, { ...opts, dt: 0.0005 }).frames.at(-1)!;
    expect(Math.abs(a.z - b.z)).toBeLessThan(0.01);
  });

  it('quaternion norm stays at 1 within 1e-9 over a 60 s spinning flight', () => {
    const r = runSim(DEFAULT_BUILD, levelHold(2), hold(60), 1, { initial: { pos: { z: 2 }, cmd: hover } });
    for (const f of r.frames) expect(Math.abs(Math.hypot(...f.quat) - 1)).toBeLessThan(1e-9);
    expect(Math.abs(r.frames.at(-1)!.gyro[2] - 2)).toBeLessThan(0.2);
  });

  it('a NaN from the controller ends the run with a clear error', () => {
    const r = runSim(DEFAULT_BUILD, () => [NaN, 0, 0, 0], hold(2), 1);
    expect(r.endReason).toBe('bad-command');
  });

  it('inertia grows with arm length and is symmetric in roll and pitch', () => {
    const small = inertiaOf(vehicleModel({ ...DEFAULT_BUILD, frameId: 'frame-3in' }));
    const big = inertiaOf(model);
    expect(big.xx).toBeGreaterThan(small.xx);
    expect(big.xx).toBeCloseTo(big.yy, 12);
    expect(big.zz).toBeGreaterThan(big.xx);
    expect(big.xx).toBeGreaterThan(5e-4);
    expect(big.xx).toBeLessThan(5e-3);
  });

  it('euler/quaternion round trip', () => {
    const e = { roll: 0.3, pitch: -0.2, yaw: 1.1 };
    const back = quatToEuler(eulerToQuat(e));
    expect(back.roll).toBeCloseTo(e.roll, 12);
    expect(back.pitch).toBeCloseTo(e.pitch, 12);
    expect(back.yaw).toBeCloseTo(e.yaw, 12);
  });
});

describe('mixer', () => {
  const thrust = (c: MotorCmd) => c.reduce((a, x) => a + x * x, 0);

  it('pure throttle gives equal commands', () => {
    expect(mix(0.4, 0, 0, 0)).toEqual([0.4, 0.4, 0.4, 0.4]);
  });

  it('roll, pitch and yaw keep total thrust unchanged', () => {
    for (const [r, p, y] of [[0.05, 0, 0], [0, 0.05, 0], [0, 0, 0.05], [0.02, -0.03, 0.01]]) {
      expect(thrust(mix(0.5, r, p, y))).toBeCloseTo(4 * 0.25, 12);
    }
  });

  it('sends roll to the left motors, pitch to the rear, yaw to the CW motors', () => {
    const [m0, m1, m2, m3] = mix(0.5, 0.05, 0, 0);
    expect(m1).toBeGreaterThan(m0);
    expect(m2).toBeGreaterThan(m3);
    const p = mix(0.5, 0, 0.05, 0);
    expect(p[1]).toBeGreaterThan(p[0]);
    expect(p[3]).toBeGreaterThan(p[2]);
    const y = mix(0.5, 0, 0, 0.05);
    expect(y[2]).toBeGreaterThan(y[0]);
    expect(y[3]).toBeGreaterThan(y[1]);
  });

  it('at full throttle it lowers the collective to keep roll authority', () => {
    const c = mix(1, 0.1, 0, 0);
    expect(Math.max(...c)).toBeLessThanOrEqual(1);
    expect(c[1] ** 2 - c[0] ** 2).toBeCloseTo(0.2, 9); // full differential kept
  });

  it('at zero throttle it raises the collective so differentials still act', () => {
    const c = mix(0, 0.1, 0, 0);
    expect(Math.min(...c)).toBeGreaterThanOrEqual(0);
    expect(c[1] ** 2 - c[0] ** 2).toBeCloseTo(0.2, 9);
  });
});
