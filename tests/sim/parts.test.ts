import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BUILD,
  catalogue,
  computeStats,
  maxThrustPerMotor_N,
  resolveParts,
  type Build,
} from '../../src/sim/parts';

const fiveInch4S: Build = DEFAULT_BUILD; // 5" frame, 2306 2450KV, 5040, 4S 1500
const codes = (b: Build) => computeStats(b).warnings.map((w) => w.code);

function allBuilds(): Build[] {
  const out: Build[] = [];
  for (const f of catalogue.frames)
    for (const m of catalogue.motors)
      for (const p of catalogue.props)
        for (const b of catalogue.batteries)
          for (const pl of catalogue.payloads)
            out.push({ frameId: f.id, motorId: m.id, propId: p.id, batteryId: b.id, payloadId: pl.id });
  return out;
}

describe('computeStats: guide checks', () => {
  it('a 5 inch 4S build has TWR between 4 and 12', () => {
    const s = computeStats(fiveInch4S);
    expect(s.TWR).toBeGreaterThan(4);
    expect(s.TWR).toBeLessThan(12);
  });

  it("a 10 inch frame with 1404 motors and 6S 5000 mAh has TWR below 1 and a won't-fly warning", () => {
    const s = computeStats({
      frameId: 'frame-10in',
      motorId: 'motor-1404-3800',
      propId: 'prop-1045-bi',
      batteryId: 'bat-6s-5000',
      payloadId: 'payload-none',
    });
    expect(s.TWR).toBeLessThan(1);
    expect(s.warnings.map((w) => w.code)).toContain('wont-fly');
    expect(s.hoverThrottle).toBeNull();
    expect(s.flightTime_min).toBeNull();
  });

  it('hoverThrottle is between 0 and 1 for every flyable build in the catalogue', () => {
    let flyable = 0;
    for (const b of allBuilds()) {
      const s = computeStats(b);
      if (s.TWR <= 1) continue;
      flyable++;
      expect(s.hoverThrottle).not.toBeNull();
      expect(s.hoverThrottle!).toBeGreaterThan(0);
      expect(s.hoverThrottle!).toBeLessThan(1);
      expect(s.flightTime_min!).toBeGreaterThan(0);
    }
    expect(flyable).toBeGreaterThan(100);
  });
});

describe('computeStats: sanity', () => {
  it('the default 5 inch build has believable numbers and no warnings', () => {
    const s = computeStats(fiveInch4S);
    expect(s.allUpMass_kg).toBeGreaterThan(0.4);
    expect(s.allUpMass_kg).toBeLessThan(0.7);
    expect(s.hoverThrottle!).toBeGreaterThan(0.25);
    expect(s.hoverThrottle!).toBeLessThan(0.45);
    expect(s.flightTime_min!).toBeGreaterThan(5);
    expect(s.flightTime_min!).toBeLessThan(20);
    expect(s.warnings).toEqual([]);
  });

  it('a heavier payload raises hover throttle and shortens flight time', () => {
    const light = computeStats(fiveInch4S);
    const heavy = computeStats({ ...fiveInch4S, payloadId: 'payload-parcel' });
    expect(heavy.allUpMass_kg - light.allUpMass_kg).toBeCloseTo(0.25, 6);
    expect(heavy.hoverThrottle!).toBeGreaterThan(light.hoverThrottle!);
    expect(heavy.flightTime_min!).toBeLessThan(light.flightTime_min!);
  });

  it('a 3S battery on 6S motors warns about the mismatch and gives less thrust', () => {
    const base = { frameId: 'frame-5in', motorId: 'motor-2207-1950', propId: 'prop-5040-tri', payloadId: 'payload-none' };
    const sixS = computeStats({ ...base, batteryId: 'bat-6s-1300' });
    const threeS = computeStats({ ...base, batteryId: 'bat-3s-850' });
    expect(codes({ ...base, batteryId: 'bat-3s-850' })).toContain('cell-mismatch');
    expect(threeS.maxThrustPerMotor_N).toBeLessThan(sixS.maxThrustPerMotor_N * 0.5);
  });

  it('overvolting does not raise thrust above the motor rating', () => {
    const { motor, prop } = resolveParts(fiveInch4S);
    const rated = maxThrustPerMotor_N(motor, prop, 4 * 3.7);
    expect(maxThrustPerMotor_N(motor, prop, 6 * 3.7)).toBeCloseTo(rated, 9);
  });

  it('thrust peaks at the reference prop size', () => {
    const { motor } = resolveParts(fiveInch4S); // reference prop is 5 inch
    const thrustFor = (id: string) =>
      maxThrustPerMotor_N(motor, catalogue.props.find((p) => p.id === id)!, 4 * 3.7) /
      catalogue.props.find((p) => p.id === id)!.thrustMult;
    expect(thrustFor('prop-5040-tri')).toBeGreaterThan(thrustFor('prop-4024-bi'));
    expect(thrustFor('prop-5040-tri')).toBeGreaterThan(thrustFor('prop-6030-bi'));
  });

  it('flags props too big for the frame', () => {
    expect(codes({ ...fiveInch4S, propId: 'prop-7040-tri' })).toContain('prop-too-big');
  });

  it('flags a TWR between 1 and 1.6 as dangerous', () => {
    // 5 inch motors on 3 inch props: far below their rated thrust.
    const b: Build = { ...fiveInch4S, propId: 'prop-3018-tri' };
    const s = computeStats(b);
    expect(s.TWR).toBeGreaterThan(1);
    expect(s.TWR).toBeLessThan(1.6);
    expect(s.warnings.map((w) => w.code)).toContain('low-twr');
  });

  it('flags current over the battery C rating', () => {
    const s = computeStats({ ...fiveInch4S, batteryId: 'bat-2s-450' });
    expect(s.maxCurrentDraw_A).toBeGreaterThan(s.batteryMaxCurrent_A);
    expect(s.warnings.map((w) => w.code)).toContain('over-current');
  });

  it('throws on an unknown part id', () => {
    expect(() => computeStats({ ...fiveInch4S, motorId: 'nope' })).toThrow(/motor/);
  });

  it('every catalogue id is unique', () => {
    const ids = Object.values(catalogue).flat().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
