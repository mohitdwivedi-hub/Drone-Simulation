// Turns user source into a controller function. Imported only by the Web
// Worker (and by tests): user code must never be evaluated on the main thread.

import { mix } from '../sim/mixer';
import type { ControllerFn } from '../sim/runner';

export class CompileError extends Error {}

export function compileController(code: string): ControllerFn {
  let factory: (mixFn: typeof mix) => unknown;
  try {
    // The user's code sees `mix` as a global helper.
    factory = new Function(
      'mix',
      `"use strict";\n${code}\n;return typeof controller === "function" ? controller : undefined;`,
    ) as (mixFn: typeof mix) => unknown;
  } catch (err) {
    throw new CompileError(`Syntax error: ${err instanceof Error ? err.message : String(err)}`);
  }
  let fn: unknown;
  try {
    fn = factory(mix);
  } catch (err) {
    throw new CompileError(`Error while loading your code: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (typeof fn !== 'function') {
    throw new CompileError('Define a function named controller(state, target, dt, mem).');
  }
  return fn as ControllerFn;
}
