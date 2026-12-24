// Messages between the main thread and the controller worker.

import type { Build, SimEvent } from '../sim/types';
import type { EndReason, Frame } from '../sim/runner';

export type RunRequest = {
  build: Build;
  code: string;
  missionId: string;
  seed: number;
};

export type RunError = {
  kind: 'compile' | 'runtime' | 'bad-command' | 'timeout' | 'crash';
  message: string;
  /** Sim time of the error [s], when it happened during the run. */
  t?: number;
};

export type RunResponse = {
  frames: Frame[];
  events: SimEvent[];
  endReason: EndReason | 'not-run';
  error: RunError | null;
};
