// Type declarations fed to Monaco so `state.`, `target.` and `mem.` autocomplete.
// Keep in sync with ControllerState / VerticalTarget in src/sim.

export const CONTROLLER_DTS = `
/** What the drone measures right now (SI units). */
interface State {
  /** Sim time [s]. */
  t: number;
  /** Height above ground [m], up is positive. */
  z: number;
  /** Vertical speed [m/s], up is positive. */
  vz: number;
  /** Battery voltage under load [V]. */
  batteryV: number;
}

/** Where the mission wants the drone to be. */
interface Target {
  /** Target height [m]. */
  z: number;
}

/** Your own storage. Anything you put here is kept between calls. */
interface Mem {
  [key: string]: any;
}
`
