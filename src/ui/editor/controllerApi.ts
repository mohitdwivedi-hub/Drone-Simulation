// Type declarations fed to Monaco so `state.`, `target.`, `mem.` and `mix(`
// autocomplete. Keep in sync with ControllerState and Target in src/sim.

export const CONTROLLER_DTS = `
/** A 3D vector. World frame: x forward, y left, z up. */
interface Vec3 { x: number; y: number; z: number; }

/** Attitude in radians. */
interface Euler {
  /** + = right side down (rolls right, drifts toward -y). */
  roll: number;
  /** + = nose down (drifts forward, toward +x). */
  pitch: number;
  /** + = nose turned left (counter-clockwise from above). */
  yaw: number;
}

/** What the drone measures right now (SI units). */
interface State {
  /** Sim time [s]. */
  t: number;
  /** Position [m], world frame, z up. */
  pos: Vec3;
  /** Velocity [m/s], world frame. */
  vel: Vec3;
  /** Attitude [rad]. */
  euler: Euler;
  /** Body rotation rates [rad/s]: x roll rate, y pitch rate, z yaw rate. */
  gyro: Vec3;
  /** Battery voltage under load [V]. */
  batteryV: number;
  /** Shortcut for pos.z [m]. */
  z: number;
  /** Shortcut for vel.z [m/s]. */
  vz: number;
}

/** Where the mission wants the drone to be. */
interface Target {
  x: number;
  y: number;
  /** Target height [m]. */
  z: number;
  /** Target heading [rad]. */
  yaw: number;
}

/** Your own storage. Anything you put here is kept between calls. */
interface Mem {
  [key: string]: any;
}

/**
 * X-quad mixer. Turns a collective throttle (0..1) and roll/pitch/yaw
 * thrust differentials (about -0.2..0.2) into 4 motor commands.
 * Motor order: 0 front-right, 1 rear-left, 2 front-left, 3 rear-right.
 */
declare function mix(throttle: number, roll: number, pitch: number, yaw: number): [number, number, number, number];
`
