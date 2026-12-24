/**
 * PID altitude hold.
 *  P: push harder the further you are from the target height.
 *  I: slowly learns the throttle that exactly cancels gravity.
 *  D: brakes using the vertical speed, so it doesn't overshoot.
 * The hover guess is a starting point; the I term corrects it for any build.
 *
 * @param {State} state
 * @param {Target} target
 * @param {number} dt
 * @param {Mem} mem
 * @returns {number[]}
 */
function controller(state, target, dt, mem) {
  const hoverGuess = 0.3;
  const kp = 0.3;
  const ki = 0.08;
  const kd = 0.25;

  const error = target.z - state.z;

  // Integrate only in the air and near the target, so takeoff doesn't wind it up.
  mem.integral = mem.integral || 0;
  if (state.z > 0.1 && Math.abs(error) < 0.3) mem.integral += error * dt;

  const u = hoverGuess + kp * error + ki * mem.integral - kd * state.vz;
  return [u, u, u, u];
}
