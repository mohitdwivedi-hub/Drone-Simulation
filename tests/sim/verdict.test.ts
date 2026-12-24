import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../src/data/templates';
import { DEFAULT_BUILD, type Build } from '../../src/sim/parts';
import { computeVerdict } from '../../src/sim/verdict';
import { handleRun } from '../../src/worker/handleRun';

const verdictFor = (code: string, build: Build = DEFAULT_BUILD) => {
  const r = handleRun({ build, code, missionId: 'hover-1d', seed: 1 });
  return computeVerdict({ missionId: 'hover-1d', frames: r.frames, events: r.events, error: r.error, cells: 4 });
};
const template = (id: string) => TEMPLATES.find((t) => t.id === id)!.code;
const ids = (v: ReturnType<typeof verdictFor>) => v.diagnoses.map((d) => d.id);

describe('verdict for hover-1d', () => {
  it('passes the PID template on every check', () => {
    const v = verdictFor(template('pid_altitude'));
    expect(v.checks.map((c) => [c.id, c.pass])).toEqual([['reach', true], ['hold', true], ['land', true]]);
    expect(v.pass).toBe(true);
    expect(v.diagnoses).toEqual([]);
  });

  it('fails constant throttle: never holds, never lands', () => {
    const v = verdictFor(template('constant'));
    expect(v.pass).toBe(false);
    expect(v.checks.find((c) => c.id === 'hold')!.pass).toBe(false);
    expect(v.checks.find((c) => c.id === 'land')!.reason).toMatch(/Didn't land/);
    expect(ids(v)[0]).toBe('fly-away');
  });

  it('flags P only as droop or oscillation', () => {
    const v = verdictFor(template('p_only'));
    expect(v.pass).toBe(false);
    expect(ids(v).some((id) => id === 'droop' || id === 'oscillation')).toBe(true);
  });

  it('suggests an I term for a damped controller without one', () => {
    const v = verdictFor('function controller(s, t) { const u = 0.25 + 0.3 * (t.z - s.z) - 0.25 * s.vz; return [u,u,u,u]; }');
    const droop = v.diagnoses.find((d) => d.id === 'droop');
    expect(droop?.fix).toMatch(/I term/);
  });

  it('detects oscillation from an undamped high-gain controller', () => {
    const v = verdictFor('function controller(s, t) { const u = 0.307 + 0.1 * (t.z - s.z); return [u,u,u,u]; }');
    expect(ids(v)).toContain('oscillation');
  });

  it('detects motor saturation', () => {
    const v = verdictFor('function controller(s) { return s.t < 1 ? [1,1,1,1] : [0,0,0,0]; }');
    expect(ids(v)).toContain('saturation');
  });

  it('reports a controller error with its time', () => {
    const v = verdictFor('function controller(s) { if (s.t > 2) throw new Error("oops"); return [0.5,0.5,0.5,0.5]; }');
    expect(v.pass).toBe(false);
    expect(v.diagnoses[0].id).toBe('error-runtime');
    expect(v.diagnoses[0].t).toBeCloseTo(2, 1);
  });

  it('detects battery sag on a tiny pack at full throttle', () => {
    const build = { ...DEFAULT_BUILD, batteryId: 'bat-2s-450' };
    const r = handleRun({ build, code: 'function controller() { return [1,1,1,1]; }', missionId: 'hover-1d', seed: 1 });
    const v = computeVerdict({ missionId: 'hover-1d', frames: r.frames, events: r.events, error: r.error, cells: 2 });
    expect(ids(v)).toContain('battery-sag');
  });
});
