// Web Worker sandbox: compiles the user's controller and runs the whole mission
// here, then posts the recorded frames back. An infinite loop only freezes this
// worker; the main thread terminates it after a timeout.

import { handleRun } from './handleRun';
import type { RunRequest, RunResponse } from './protocol';

type WorkerScope = {
  onmessage: ((e: MessageEvent<RunRequest>) => void) | null;
  postMessage(msg: RunResponse): void;
};
const ctx = self as unknown as WorkerScope;

ctx.onmessage = (e) => {
  try {
    ctx.postMessage(handleRun(e.data));
  } catch (err) {
    ctx.postMessage({
      frames: [],
      events: [],
      endReason: 'not-run',
      error: { kind: 'crash', message: `Simulator crashed: ${err instanceof Error ? err.message : String(err)}` },
    });
  }
};
