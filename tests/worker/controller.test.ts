import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../src/data/templates';
import { DEFAULT_BUILD } from '../../src/sim/parts';
import { CompileError, compileController } from '../../src/worker/compileController';
import { handleRun } from '../../src/worker/handleRun';

const code = (id: string) => TEMPLATES.find((t) => t.id === id)!.code;
const run = (src: string) => handleRun({ build: DEFAULT_BUILD, code: src, missionId: 'hover-1d', seed: 1 });
const holdWindow = (r: ReturnType<typeof run>) => r.frames.filter((f) => f.t >= 5 && f.t <= 13);

describe('compileController', () => {
  it('returns the controller function', () => {
    const fn = compileController('function controller(s, t, dt, mem) { return [0.1, 0.2, 0.3, 0.4]; }');
    const state = { t: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, euler: { roll: 0, pitch: 0, yaw: 0 }, gyro: { x: 0, y: 0, z: 0 }, batteryV: 16, z: 0, vz: 0 };
    expect(fn(state, { x: 0, y: 0, z: 2, yaw: 0 }, 0.004, {})).toEqual([0.1, 0.2, 0.3, 0.4]);
  });

  it('reports syntax errors and a missing controller', () => {
    expect(() => compileController('function controller( {')).toThrow(CompileError);
    expect(() => compileController('const x = 1;')).toThrow(/named controller/);
  });
});

describe('templates on hover-1d (Phase 4 done-check)', () => {
  it('PID altitude hold hovers at 2 m', () => {
    const r = run(code('pid_altitude'));
    expect(r.error).toBeNull();
    for (const f of holdWindow(r)) expect(Math.abs(f.z - 2)).toBeLessThan(0.1);
  });

  it('constant throttle drifts away from 2 m', () => {
    const r = run(code('constant'));
    expect(r.error).toBeNull();
    const worst = Math.max(...holdWindow(r).map((f) => Math.abs(f.z - 2)));
    expect(worst).toBeGreaterThan(1);
  });

  it('P only settles below the target (droop)', () => {
    const r = run(code('p_only'));
    const hold = holdWindow(r);
    const meanErr = hold.reduce((a, f) => a + (f.targetZ - f.z), 0) / hold.length;
    expect(meanErr).toBeGreaterThan(0.2);
  });

  it('a runtime error names the sim time', () => {
    const r = run('function controller(s) { if (s.t > 1) null.x; return [0,0,0,0]; }');
    expect(r.error?.kind).toBe('runtime');
    expect(r.error?.t).toBeCloseTo(1, 1);
    expect(r.error?.message).toMatch(/t = 1\.00/);
  });

  it('a compile error comes back without frames', () => {
    const r = run('function controller( {');
    expect(r.error?.kind).toBe('compile');
    expect(r.frames).toEqual([]);
  });
});
