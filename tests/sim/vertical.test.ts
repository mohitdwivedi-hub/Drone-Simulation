import { describe, expect, it } from 'vitest';
import { HOVER_1D, type VerticalMission } from '../../src/sim/missions';
import { DEFAULT_BUILD, computeStats, vehicleModel, type Build } from '../../src/sim/parts';
import { runSim, type ControllerFn } from '../../src/sim/runner';
import { batteryCurrent, createVerticalState, stepVertical } from '../../src/sim/vertical';

const constant = (c: number): ControllerFn => () => [c, c, c, c];
const mission = (duration_s: number, z = 2): VerticalMission => ({
  id: 'test',
  name: 'test',
  duration_s,
  target: () => ({ x: 0, y: 0, z, yaw: 0 }),
});

/** A plain PID altitude hold with hover feed-forward, used as a known-good controller. */
const pid = (hover: number): ControllerFn => (s, target, dt, mem) => {
  const err = target.z - s.z;
  // Integrate only once airborne, and only near the setpoint, so takeoff does not wind it up.
  const integral = ((mem.i as number | undefined) ?? 0) + (s.z > 0.1 && Math.abs(err) < 0.2 ? err * dt : 0);
  mem.i = integral;
  const u = hover + 0.3 * err + 0.05 * integral - 0.25 * s.vz;
  return [u, u, u, u];
};

describe('1D vertical sim: guide checks', () => {
  it('holds within 5 cm for 5 s at exactly the Workshop hover throttle', () => {
    const hover = computeStats(DEFAULT_BUILD).hoverThrottle!;
    const r = runSim(DEFAULT_BUILD, constant(hover), mission(6), 1, { initial: { pos: { z: 2 }, cmd: hover } });
    const steady = r.frames.filter((f) => f.t >= 1);
    expect(steady.length).toBeGreaterThan(490);
    for (const f of steady) expect(Math.abs(f.z - 2)).toBeLessThan(0.05);
  });

  it('never leaves the ground at zero throttle', () => {
    const r = runSim(DEFAULT_BUILD, constant(0), mission(5), 1);
    for (const f of r.frames) expect(f.z).toBe(0);
    expect(r.events.some((e) => e.type === 'liftoff')).toBe(false);
  });

  it('climbs at full throttle', () => {
    const r = runSim(DEFAULT_BUILD, constant(1), mission(2), 1);
    const at = (t: number) => r.frames.find((f) => f.t >= t)!.z;
    expect(at(0.5)).toBeGreaterThan(0);
    expect(at(1)).toBeGreaterThan(at(0.5));
    expect(at(1.99)).toBeGreaterThan(10);
    expect(r.events[0].type).toBe('liftoff');
  });
});

describe('1D vertical sim: sanity', () => {
  it('is deterministic: same inputs give identical frames', () => {
    const hover = computeStats(DEFAULT_BUILD).hoverThrottle!;
    const a = runSim(DEFAULT_BUILD, pid(hover), HOVER_1D, 7);
    const b = runSim(DEFAULT_BUILD, pid(hover), HOVER_1D, 7);
    expect(a).toEqual(b);
  });

  it('a build with TWR below 1 cannot leave the ground at full throttle', () => {
    const heavy: Build = {
      frameId: 'frame-10in',
      motorId: 'motor-1404-3800',
      propId: 'prop-1045-bi',
      batteryId: 'bat-6s-5000',
      payloadId: 'payload-none',
    };
    expect(computeStats(heavy).TWR).toBeLessThan(1);
    const r = runSim(heavy, constant(1), mission(3), 1);
    for (const f of r.frames) expect(f.z).toBe(0);
  });

  it('motor thrust reaches 63% of a step at one time constant', () => {
    const model = vehicleModel(DEFAULT_BUILD);
    const s = createVerticalState(model);
    const tau = model.motorTimeConstant_s;
    const steps = Math.round(tau / 0.001);
    for (let i = 0; i < steps; i++) stepVertical(s, model, [0.5, 0.5, 0.5, 0.5], 0.001);
    const target = 0.25 * model.maxThrustPerMotorAt(s.batteryV);
    expect(s.motorThrust_N[0] / target).toBeCloseTo(1 - Math.exp(-1), 2);
  });

  it('battery voltage sags under load and drops as charge is used', () => {
    const r = runSim(DEFAULT_BUILD, constant(1), mission(3), 1);
    const full = 4 * 4.2;
    const loaded = r.frames.find((f) => f.t >= 0.5)!;
    expect(loaded.batteryV).toBeLessThan(full - 1); // >100 A through 20 mOhm
    expect(loaded.current_A).toBeGreaterThan(50);
    const late = r.frames[r.frames.length - 1];
    expect(late.batteryV).toBeLessThan(loaded.batteryV);
  });

  it('batteryCurrent solves P = (Voc - I R) I', () => {
    const i = batteryCurrent(16.8, 0.02, 500);
    expect((16.8 - i * 0.02) * i).toBeCloseTo(500, 6);
    expect(batteryCurrent(16.8, 0.02, 1e9)).toBeCloseTo(16.8 / 0.04, 6); // capped at max power
    expect(batteryCurrent(16.8, 0.02, 0)).toBe(0);
  });

  it('a PID controller flies hover-1d: reaches 2 m, holds, lands softly', () => {
    const hover = computeStats(DEFAULT_BUILD).hoverThrottle!;
    const r = runSim(DEFAULT_BUILD, pid(hover), HOVER_1D, 1);
    const hold = r.frames.filter((f) => f.t >= 5 && f.t <= 13);
    for (const f of hold) expect(Math.abs(f.z - 2)).toBeLessThan(0.1);
    const touch = r.events.filter((e) => e.type === 'touchdown');
    expect(touch.length).toBeGreaterThan(0);
    expect(touch[0].value!).toBeLessThan(0.6);
    expect(r.endReason).toBe('completed');
  });

  it('records frames every 10 ms and saturation events', () => {
    const r = runSim(DEFAULT_BUILD, constant(1.5), mission(1), 1);
    expect(r.frames[1].t - r.frames[0].t).toBeCloseTo(0.01, 9);
    expect(r.frames.length).toBeGreaterThanOrEqual(100);
    expect(r.frames[5].cmd).toEqual([1, 1, 1, 1]);
    expect(r.frames[5].saturated).toBe(true);
    expect(r.events.some((e) => e.type === 'saturation-start')).toBe(true);
  });

  it('stops with a clear event when the controller throws or returns NaN', () => {
    const throws = runSim(DEFAULT_BUILD, (s) => {
      if (s.t > 0.5) throw new Error('boom');
      return [0, 0, 0, 0];
    }, mission(2), 1);
    expect(throws.endReason).toBe('controller-error');
    expect(throws.events.at(-1)!.message).toMatch(/boom/);
    expect(throws.events.at(-1)!.t).toBeCloseTo(0.5, 2);

    const nan = runSim(DEFAULT_BUILD, () => [NaN, 0, 0, 0], mission(2), 1);
    expect(nan.endReason).toBe('bad-command');
    expect(nan.events.at(-1)!.message).toMatch(/4 finite numbers/);
  });
});
