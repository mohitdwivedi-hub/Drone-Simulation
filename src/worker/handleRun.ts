// Runs one request: compile the controller, run the mission, package the result.
// Called inside the Web Worker. Kept separate so tests can call it in Node.

import { VERTICAL_MISSIONS } from '../sim/missions';
import { runSim } from '../sim/runner';
import { compileController } from './compileController';
import type { RunRequest, RunResponse } from './protocol';

export function handleRun(req: RunRequest): RunResponse {
  const mission = VERTICAL_MISSIONS[req.missionId];
  if (!mission) {
    return { frames: [], events: [], endReason: 'not-run', error: { kind: 'crash', message: `Unknown mission: ${req.missionId}` } };
  }
  let controller;
  try {
    controller = compileController(req.code);
  } catch (err) {
    return { frames: [], events: [], endReason: 'not-run', error: { kind: 'compile', message: (err as Error).message } };
  }
  const result = runSim(req.build, controller, mission, req.seed);
  const last = result.events.at(-1);
  const error =
    result.endReason === 'controller-error'
      ? { kind: 'runtime' as const, message: last?.message ?? 'Controller error', t: last?.t }
      : result.endReason === 'bad-command'
        ? { kind: 'bad-command' as const, message: last?.message ?? 'Bad command', t: last?.t }
        : null;
  return { ...result, error };
}
