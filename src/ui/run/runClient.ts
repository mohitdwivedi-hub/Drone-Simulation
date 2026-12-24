import type { RunRequest, RunResponse } from '../../worker/protocol'
import ControllerWorker from '../../worker/controllerWorker.ts?worker'

export const RUN_TIMEOUT_MS = 5000

/**
 * Run a mission in a fresh Web Worker. If it hasn't answered within the
 * timeout (usually an infinite loop in the controller), terminate it.
 */
export function runInWorker(req: RunRequest, timeoutMs = RUN_TIMEOUT_MS): Promise<RunResponse> {
  return new Promise((resolve) => {
    const worker = new ControllerWorker()
    const done = (res: RunResponse) => {
      clearTimeout(timer)
      worker.terminate()
      resolve(res)
    }
    const timer = setTimeout(
      () =>
        done({
          frames: [],
          events: [],
          endReason: 'not-run',
          error: {
            kind: 'timeout',
            message: `Your controller didn't finish within ${timeoutMs / 1000} s, so it was stopped. Look for an infinite loop (a while or for loop that never ends).`,
          },
        }),
      timeoutMs,
    )
    worker.onmessage = (e: MessageEvent<RunResponse>) => done(e.data)
    worker.onerror = (e) => {
      e.preventDefault()
      done({ frames: [], events: [], endReason: 'not-run', error: { kind: 'crash', message: e.message || 'Worker crashed' } })
    }
    worker.postMessage(req)
  })
}
