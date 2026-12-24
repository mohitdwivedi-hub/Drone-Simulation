/**
 * Constant throttle: every motor gets the same fixed command, whatever happens.
 * It ignores the target, so it can't hold 2 m. Try it to see why a drone needs
 * feedback: change the number and watch it shoot up or sit on the ground.
 *
 * @param {State} state  what the drone measures right now
 * @param {Target} target where it should be
 * @param {number} dt    seconds since the last call (0.004 s, 250 Hz)
 * @param {Mem} mem      your own storage, kept between calls
 * @returns {number[]}   4 motor commands from 0 to 1
 */
function controller(state, target, dt, mem) {
  const throttle = 0.4;
  return [throttle, throttle, throttle, throttle];
}
