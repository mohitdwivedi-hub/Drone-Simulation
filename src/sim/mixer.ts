// X-quad mixer. Motor order (CLAUDE.md): 0 front-right CCW, 1 rear-left CCW,
// 2 front-left CW, 3 rear-right CW.
//
// Inputs are in thrust fractions (0..1 of max thrust per motor), so a yaw or
// roll input moves thrust between motors without changing total lift:
//   +roll  -> more on the left motors (1, 2): rolls right, drifts toward -y
//   +pitch -> more on the rear motors (1, 3): nose down, drifts toward +x
//   +yaw   -> more on the CW motors (2, 3): nose turns left (CCW from above)
// Commands are sqrt of thrust fraction, since thrust = maxThrust * cmd^2.

import type { MotorCmd } from './types';

const ROLL = [-1, 1, 1, -1];
const PITCH = [-1, 1, -1, 1];
const YAW = [-1, -1, 1, 1];

/**
 * @param throttle collective command 0..1 (same meaning as one motor command)
 * @param roll, pitch, yaw differential thrust fractions, typically -0.2..0.2
 * When the request doesn't fit in 0..1, throttle is moved first so roll, pitch
 * and yaw keep their authority; only if the differentials alone span more than
 * the full range are they scaled down.
 */
export function mix(throttle: number, roll: number, pitch: number, yaw: number): MotorCmd {
  const base = Math.max(0, Math.min(1, throttle)) ** 2;
  const diff = [0, 1, 2, 3].map((i) => ROLL[i] * roll + PITCH[i] * pitch + YAW[i] * yaw);
  let lo = Math.min(...diff);
  let hi = Math.max(...diff);
  const spread = hi - lo;
  if (spread > 1) {
    for (let i = 0; i < 4; i++) diff[i] /= spread;
    lo /= spread;
    hi /= spread;
  }
  // Keep base + diff inside 0..1 by shifting the collective.
  const shifted = Math.min(Math.max(base, -lo), 1 - hi);
  const out = diff.map((d) => Math.sqrt(Math.max(0, Math.min(1, shifted + d))));
  return [out[0], out[1], out[2], out[3]];
}
