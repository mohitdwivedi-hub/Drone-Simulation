// Turns a recorded run into pass/fail checks and plain-English diagnoses.
// Pure TS: takes frames and events, knows nothing about the UI.

import { EMPTY_CELL_V } from './vertical';
import type { Frame } from './runner';
import type { SimEvent } from './types';

export type CheckResult = { id: string; label: string; pass: boolean; reason: string };

export type Diagnosis = {
  id: string;
  /** When it started [s], if it has a time. */
  t?: number;
  title: string;
  cause: string;
  fix: string;
};

export type Verdict = {
  pass: boolean;
  headline: string;
  checks: CheckResult[];
  diagnoses: Diagnosis[];
};

export type RunError = { kind: string; message: string; t?: number };

export type VerdictInput = {
  missionId: string;
  frames: Frame[];
  events: SimEvent[];
  error: RunError | null;
  /** Battery cell count, for the sag check. */
  cells: number;
};

const SATURATION_S = 0.5;
const OSCILLATION_SIGN_CHANGES = 6;
const DROOP_M = 0.1;
const OSCILLATION_MIN_AMPLITUDE_M = 0.05;
const BIG_SWING_M = 0.25;

/** Hover-1d windows, matching HOVER_1D in missions.ts. */
export const HOVER_1D_SPEC = {
  targetZ: 2,
  reachBy_s: 3,
  reachTol_m: 0.1,
  holdFrom_s: 3,
  holdTo_s: 13,
  holdTol_m: 0.1,
  maxLanding_mps: 0.5,
};

const fmt = (x: number, d = 2) => x.toFixed(d);
/** A distance in cm below 1 m, in m above. */
const cm = (m: number) => (Math.abs(m) < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`);
const FLY_AWAY_M = 3;

function hover1dChecks(frames: Frame[], events: SimEvent[]): CheckResult[] {
  const s = HOVER_1D_SPEC;
  const reached = frames.find((f) => Math.abs(f.z - s.targetZ) <= s.reachTol_m);
  const reach: CheckResult = {
    id: 'reach',
    label: `Reach ${s.targetZ} m within ${s.reachBy_s} s`,
    pass: !!reached && reached.t <= s.reachBy_s,
    reason: !reached
      ? `Never got within ${cm(s.reachTol_m)} of ${s.targetZ} m (highest: ${fmt(Math.max(0, ...frames.map((f) => f.z)))} m).`
      : reached.t <= s.reachBy_s
        ? `Reached ${s.targetZ} m at ${fmt(reached.t, 1)} s.`
        : `Took ${fmt(reached.t, 1)} s to reach ${s.targetZ} m, too slow.`,
  };

  const hold = frames.filter((f) => f.t >= s.holdFrom_s && f.t <= s.holdTo_s);
  const worst = hold.reduce((w, f) => (Math.abs(f.z - s.targetZ) > Math.abs(w.z - s.targetZ) ? f : w), hold[0]);
  const worstErr = worst ? Math.abs(worst.z - s.targetZ) : Infinity;
  const holdCheck: CheckResult = {
    id: 'hold',
    label: `Hold ${s.targetZ} m ± ${cm(s.holdTol_m)} from ${s.holdFrom_s} to ${s.holdTo_s} s`,
    pass: hold.length > 0 && worstErr <= s.holdTol_m,
    reason: !worst
      ? 'The run ended before the hold window.'
      : worstErr <= s.holdTol_m
        ? `Stayed within ${cm(worstErr)} of the target.`
        : `Was ${cm(worstErr)} off at ${fmt(worst.t, 1)} s (z = ${fmt(worst.z)} m).`,
  };

  const touchdowns = events.filter((e) => e.type === 'touchdown' && e.t > s.holdTo_s);
  const lastFrame = frames.at(-1);
  const landedAtEnd = !!lastFrame && lastFrame.z === 0;
  const landSpeed = touchdowns.length ? Math.max(...touchdowns.map((e) => e.value ?? 0)) : null;
  const land: CheckResult = {
    id: 'land',
    label: `Land below ${s.maxLanding_mps} m/s`,
    pass: landedAtEnd && landSpeed !== null && landSpeed < s.maxLanding_mps,
    reason:
      landSpeed === null || !landedAtEnd
        ? `Didn't land: still ${fmt(lastFrame?.z ?? 0)} m up at the end.`
        : landSpeed < s.maxLanding_mps
          ? `Touched down at ${fmt(landSpeed)} m/s.`
          : `Hit the ground at ${fmt(landSpeed)} m/s, too hard.`,
  };
  return [reach, holdCheck, land];
}

/** Longest run of frames where any motor sat at full command. */
function longestSaturation(frames: Frame[]): { start: number; duration: number } | null {
  let best: { start: number; duration: number } | null = null;
  let start: number | null = null;
  for (const f of frames) {
    const sat = f.cmd.some((c) => c >= 0.999);
    if (sat && start === null) start = f.t;
    if ((!sat || f === frames.at(-1)) && start !== null) {
      const duration = f.t - start;
      if (!best || duration > best.duration) best = { start, duration };
      start = null;
    }
  }
  return best;
}

function signChanges(values: number[]): number {
  let n = 0;
  for (let i = 1; i < values.length; i++) if (Math.sign(values[i]) !== Math.sign(values[i - 1]) && values[i] !== 0) n++;
  return n;
}

function diagnose(input: VerdictInput): Diagnosis[] {
  const { frames, error, cells } = input;
  const out: Diagnosis[] = [];

  if (error) {
    const fixes: Record<string, string> = {
      compile: 'Fix the syntax error shown above; the editor underlines it in red.',
      runtime: 'Check the line the error names. Guard against undefined values in mem on the first call.',
      'bad-command': 'Return exactly 4 numbers, for example [u, u, u, u], and avoid dividing by zero.',
      timeout: 'Remove or bound the loop: the controller must return quickly every call.',
      crash: 'Reload the page and run again. If it repeats, this is a simulator bug.',
    };
    out.push({ id: `error-${error.kind}`, t: error.t, title: 'Controller error', cause: error.message, fix: fixes[error.kind] ?? fixes.crash });
  }

  const sat = longestSaturation(frames);
  if (sat && sat.duration > SATURATION_S) {
    out.push({
      id: 'saturation',
      t: sat.start,
      title: 'Motor saturated',
      cause: `A motor was at 100% for ${fmt(sat.duration, 1)} s from t = ${fmt(sat.start, 1)} s, so the controller had no more thrust to give.`,
      fix: 'Lower the P gain so it asks for less, or pick a build with a higher thrust-to-weight ratio.',
    });
  }

  if (input.missionId === 'hover-1d') {
    const s = HOVER_1D_SPEC;
    const hold = frames.filter((f) => f.t >= s.holdFrom_s && f.t <= s.holdTo_s);
    if (hold.length > 10) {
      const errs = hold.map((f) => f.targetZ - f.z);
      const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
      // Oscillation: swings around its own average height (works with or without droop).
      const meanZ = hold.reduce((a, f) => a + f.z, 0) / hold.length;
      const swing = hold.map((f) => f.z - meanZ);
      const amplitude = (Math.max(...swing) - Math.min(...swing)) / 2;
      const changes = amplitude > OSCILLATION_MIN_AMPLITUDE_M ? signChanges(swing) : 0;
      // Flew away: the whole end of the hold window is far above the target.
      const tail = hold.filter((f) => f.t >= s.holdTo_s - 3);
      const flewAway = tail.every((f) => f.z > s.targetZ + FLY_AWAY_M);
      // Big slow swings count even with few sign changes.
      const oscillating =
        changes > OSCILLATION_SIGN_CHANGES || (amplitude > BIG_SWING_M && changes >= 2);
      if (flewAway) {
        const highest = frames.reduce((h, f) => (f.z > h.z ? f : h), frames[0]);
        out.push({
          id: 'fly-away',
          t: frames.find((f) => f.z > s.targetZ + FLY_AWAY_M)!.t,
          title: 'Flew away',
          cause: `It climbed to ${fmt(highest.z, 0)} m: the throttle doesn't react to the height error, so nothing stops the climb.`,
          fix: 'Use feedback: make the throttle depend on target.z - state.z (start from the PID template).',
        });
      } else if (oscillating) {
        out.push({
          id: 'oscillation',
          t: s.holdFrom_s,
          title: 'Oscillation',
          cause: `It swung up and down ${Math.floor(changes / 2)} times by about ${cm(amplitude)} during the hold: the drone keeps overshooting${mean > DROOP_M ? `, and it sits ${cm(mean)} below the target on average` : ''}.`,
          fix: mean > DROOP_M
            ? 'Add damping (subtract kd * state.vz), then an I term or hover feed-forward for the droop.'
            : 'Add damping: subtract kd * state.vz, or lower the P gain.',
        });
      } else if (Math.abs(mean) > DROOP_M) {
        out.push({
          id: 'droop',
          t: s.holdFrom_s,
          title: mean > 0 ? 'Steady-state droop' : 'Steady-state offset',
          cause: `It settled ${cm(Math.abs(mean))} ${mean > 0 ? 'below' : 'above'} the target on average without much oscillation.`,
          fix: 'Add an I term (integrate the error into mem) or a hover feed-forward throttle.',
        });
      }
    }
  }

  const sagLimit = cells * EMPTY_CELL_V;
  const sag = frames.find((f) => f.batteryV < sagLimit);
  if (sag) {
    out.push({
      id: 'battery-sag',
      t: sag.t,
      title: 'Battery sag',
      cause: `Battery fell to ${fmt(sag.batteryV, 1)} V (${fmt(sag.batteryV / cells)} V per cell) at t = ${fmt(sag.t, 1)} s.`,
      fix: 'Use a bigger or higher-C battery, or ask for less full-throttle time.',
    });
  }
  return out;
}

export function computeVerdict(input: VerdictInput): Verdict {
  const checks =
    input.frames.length === 0
      ? []
      : input.missionId === 'hover-1d'
        ? hover1dChecks(input.frames, input.events)
        : [];
  const diagnoses = diagnose(input);
  const pass = !input.error && checks.length > 0 && checks.every((c) => c.pass);
  const failed = checks.filter((c) => !c.pass);
  const headline = input.error
    ? `Failed: ${diagnoses[0]?.title.toLowerCase() ?? 'error'}.`
    : pass
      ? `Passed all ${checks.length} checks.`
      : `Failed ${failed.length} of ${checks.length} checks${diagnoses.length ? `: likely ${diagnoses[0].title.toLowerCase()}` : ''}.`;
  return { pass, headline, checks, diagnoses };
}
