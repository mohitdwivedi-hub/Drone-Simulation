/**
 * P only: throttle proportional to the height error.
 * It reacts to the error, but at the target the error is zero, so the throttle
 * would be zero too. It settles below 2 m (droop) and, with no damping, it
 * bounces on the way. Add a D term (use state.vz) and an I term to fix it.
 *
 * @param {State} state
 * @param {Target} target
 * @param {number} dt
 * @param {Mem} mem
 * @returns {number[]}
 */
function controller(state, target, dt, mem) {
  const kp = 0.25;
  const error = target.z - state.z;
  const u = kp * error;
  return [u, u, u, u];
}
