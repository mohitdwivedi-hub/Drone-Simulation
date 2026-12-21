# Drone Workshop

Browser app: build a drone from parts, write its controller in JS, fly a mission, get a pass/fail verdict that explains why.

## Stack
Vite + React + TypeScript, three.js via react-three-fiber + drei, zustand, Monaco, uPlot, Vitest.

## Hard rules
- src/sim is pure TypeScript. It must never import React, three.js or anything from src/ui.
- Physics runs at a fixed timestep (default dt = 0.001 s). Rendering only reads sim state; it never steps physics.
- SI units everywhere inside src/sim: metres, kilograms, seconds, newtons, radians. Convert grams and mAh only at the parts loader.
- World frame is Z-up, right-handed. Body frame: x forward, y left, z up. three.js is Y-up: convert only in src/ui/flight.
- Attitude is a quaternion internally. Euler angles only for display and for the user API.
- User controller code runs only inside the Web Worker. Never eval it on the main thread.
- The sim must be deterministic: same build + same code + same seed = same result. Use the seeded RNG in src/sim/rng.ts for wind and noise.

## Conventions
- Motor order for X-quad: 0 front-right (CCW), 1 rear-left (CCW), 2 front-left (CW), 3 rear-right (CW). Document this in types.ts.
- Motor commands are 0..1. The sim clamps them and records saturation.
- Every new physics behaviour needs a Vitest test in tests/sim.

## Workflow
- Before editing, state the plan in a short list and wait for my OK on anything touching src/sim/dynamics.ts.
- Run `npm test` and `npm run build` before saying a task is done.
- Keep components small; no file over ~300 lines.
