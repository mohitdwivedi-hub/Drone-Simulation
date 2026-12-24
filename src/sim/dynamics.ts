// 6-DOF rigid-body quadcopter. World frame Z-up, body x forward, y left, z up.
// Motor order and spin (CLAUDE.md): 0 FR CCW, 1 RL CCW, 2 FL CW, 3 RR CW.
//
// Torque signs (body frame), arm tips at (±d, ±d) with d = armLength / sqrt 2:
//   roll  tau_x = sum(y_i * T_i)  = d * (-T0 + T1 + T2 - T3)  left motors up -> roll right
//   pitch tau_y = -sum(x_i * T_i) = d * (-T0 + T1 - T2 + T3)  rear motors up -> nose down
//   yaw   tau_z = k * (-T0 - T1 + T2 + T3)  a CCW prop pushes the body CW, so
//         faster CW motors (2, 3) turn the nose left (+yaw, CCW from above)

import { createRk4 } from './integrator';
import { quatNormalize, rotate, type Quat, type Vec3 } from './math';
import { AIR_DENSITY, GRAVITY, rotorPower_W } from './parts';
import type { MotorCmd, VehicleModel } from './types';
import { batteryCurrent, openCircuitVolts } from './vertical';

/** Angular damping as a fraction of inertia per second (air resistance to spinning). */
export const ANGULAR_DAMPING = 0.5;
/** Central box size relative to arm length (for the inertia estimate). */
const BOX_SIDE = 0.8;
const BOX_HEIGHT = 0.3;

export type Inertia = { xx: number; yy: number; zz: number };

/** Diagonal inertia: central box (frame + battery + payload) plus 4 rotor point masses. */
export function inertiaOf(model: VehicleModel): Inertia {
  const L = model.armLength_m;
  const box = model.coreMass_kg + model.payloadMass_kg;
  const a = BOX_SIDE * L;
  const h = BOX_HEIGHT * L;
  const d2 = (L * L) / 2; // (L / sqrt 2)^2
  const m = model.rotorMass_kg;
  return {
    xx: (box / 12) * (a * a + h * h) + 4 * m * d2,
    yy: (box / 12) * (a * a + h * h) + 4 * m * d2,
    zz: (box / 12) * (a * a + a * a) + 4 * m * L * L,
  };
}

// Flat RK4 state layout.
const PX = 0, VX = 3, QW = 6, WX = 10, N = 13;

export type DroneState = {
  t: number;
  pos: Vec3;
  /** World-frame velocity [m/s]. */
  vel: Vec3;
  /** Attitude, body -> world, [w, x, y, z]. */
  q: Quat;
  /** Body angular rate [rad/s] (what a gyro measures). */
  omega: Vec3;
  motorThrust_N: [number, number, number, number];
  batteryV: number;
  current_A: number;
  usedAh: number;
  onGround: boolean;
};

export type Environment = {
  /** Wind velocity in the world frame [m/s]. */
  wind: Vec3;
};

export type Initial6 = { pos?: Partial<Vec3>; vel?: Partial<Vec3>; q?: Quat; cmd?: number };

export function createDroneState(model: VehicleModel, init: Initial6 = {}): DroneState {
  const voc = openCircuitVolts(model, 0);
  const c = init.cmd ?? 0;
  const thrust = c * c * model.maxThrustPerMotorAt(voc);
  const pos = { x: 0, y: 0, z: 0, ...init.pos };
  return {
    t: 0,
    pos,
    vel: { x: 0, y: 0, z: 0, ...init.vel },
    q: init.q ? [...init.q] : [1, 0, 0, 0],
    omega: { x: 0, y: 0, z: 0 },
    motorThrust_N: [thrust, thrust, thrust, thrust],
    batteryV: voc,
    current_A: 0,
    usedAh: 0,
    onGround: pos.z <= 0,
  };
}

/** Steps one drone. Holds the RK4 buffers; create one per run. */
export function createDynamics(model: VehicleModel) {
  const rk4 = createRk4(N);
  const s = new Float64Array(N);
  let inertia = inertiaOf(model);
  let mass = model.mass_kg;
  const d = model.armLength_m / Math.SQRT2;
  const k = model.torqueRatio_m;
  // Per-step inputs held constant across the RK4 stages.
  let T0 = 0, T1 = 0, T2 = 0, T3 = 0;
  let wind: Vec3 = { x: 0, y: 0, z: 0 };

  const deriv = (x: Float64Array, out: Float64Array) => {
    const q: Quat = [x[QW], x[QW + 1], x[QW + 2], x[QW + 3]];
    const wx = x[WX], wy = x[WX + 1], wz = x[WX + 2];
    // Position.
    out[PX] = x[VX];
    out[PX + 1] = x[VX + 1];
    out[PX + 2] = x[VX + 2];
    // Translation: thrust along body z, gravity, drag against the relative air.
    const [fx, fy, fz] = rotate(q, 0, 0, T0 + T1 + T2 + T3);
    const rx = x[VX] - wind.x, ry = x[VX + 1] - wind.y, rz = x[VX + 2] - wind.z;
    const speed = Math.hypot(rx, ry, rz);
    const c = model.linearDrag_Ns_per_m + 0.5 * AIR_DENSITY * model.dragArea_m2 * speed;
    out[VX] = (fx - c * rx) / mass;
    out[VX + 1] = (fy - c * ry) / mass;
    out[VX + 2] = (fz - c * rz) / mass - GRAVITY;
    // Attitude: q' = 0.5 * q * (0, omega).
    out[QW] = 0.5 * (-q[1] * wx - q[2] * wy - q[3] * wz);
    out[QW + 1] = 0.5 * (q[0] * wx + q[2] * wz - q[3] * wy);
    out[QW + 2] = 0.5 * (q[0] * wy - q[1] * wz + q[3] * wx);
    out[QW + 3] = 0.5 * (q[0] * wz + q[1] * wy - q[2] * wx);
    // Rotation: I w' = tau - w x (I w) - damping.
    const { xx, yy, zz } = inertia;
    const tx = d * (-T0 + T1 + T2 - T3);
    const ty = d * (-T0 + T1 - T2 + T3);
    const tz = k * (-T0 - T1 + T2 + T3);
    out[WX] = (tx - (wy * zz * wz - wz * yy * wy) - ANGULAR_DAMPING * xx * wx) / xx;
    out[WX + 1] = (ty - (wz * xx * wx - wx * zz * wz) - ANGULAR_DAMPING * yy * wy) / yy;
    out[WX + 2] = (tz - (wx * yy * wy - wy * xx * wx) - ANGULAR_DAMPING * zz * wz) / zz;
  };

  return {
    /** Change the payload mass mid-flight (payload drop). */
    setPayloadMass(kg: number) {
      mass = model.mass_kg - model.payloadMass_kg + kg;
      inertia = inertiaOf({ ...model, payloadMass_kg: kg });
    },
    get mass() {
      return mass;
    },
    /** Advance st by dt with commands already clamped to 0..1. */
    step(st: DroneState, cmd: MotorCmd, dt: number, env: Environment): DroneState {
      // Motors and battery (held constant over the RK4 sub-steps).
      const maxThrust = model.maxThrustPerMotorAt(st.batteryV);
      const alpha = 1 - Math.exp(-dt / model.motorTimeConstant_s);
      let power = 0;
      for (let i = 0; i < 4; i++) {
        st.motorThrust_N[i] += (cmd[i] * cmd[i] * maxThrust - st.motorThrust_N[i]) * alpha;
        power += rotorPower_W(st.motorThrust_N[i], model.propDiameter_m);
      }
      const voc = openCircuitVolts(model, st.usedAh);
      st.current_A = batteryCurrent(voc, model.internalResistance_Ohm, power);
      st.batteryV = voc - st.current_A * model.internalResistance_Ohm;
      st.usedAh += (st.current_A * dt) / 3600;
      [T0, T1, T2, T3] = st.motorThrust_N;
      wind = env.wind;

      s[PX] = st.pos.x; s[PX + 1] = st.pos.y; s[PX + 2] = st.pos.z;
      s[VX] = st.vel.x; s[VX + 1] = st.vel.y; s[VX + 2] = st.vel.z;
      s[QW] = st.q[0]; s[QW + 1] = st.q[1]; s[QW + 2] = st.q[2]; s[QW + 3] = st.q[3];
      s[WX] = st.omega.x; s[WX + 1] = st.omega.y; s[WX + 2] = st.omega.z;
      rk4(s, deriv, dt);

      st.pos.x = s[PX]; st.pos.y = s[PX + 1]; st.pos.z = s[PX + 2];
      st.vel.x = s[VX]; st.vel.y = s[VX + 1]; st.vel.z = s[VX + 2];
      st.q[0] = s[QW]; st.q[1] = s[QW + 1]; st.q[2] = s[QW + 2]; st.q[3] = s[QW + 3];
      quatNormalize(st.q);
      st.omega.x = s[WX]; st.omega.y = s[WX + 1]; st.omega.z = s[WX + 2];

      // Ground: no sinking; resting on it stops sliding and spinning.
      if (st.pos.z <= 0) {
        st.pos.z = 0;
        if (st.vel.z < 0) st.vel.z = 0;
        if (st.vel.z === 0) {
          st.vel.x = 0;
          st.vel.y = 0;
          st.omega.x = 0;
          st.omega.y = 0;
          st.omega.z = 0;
        }
        st.onGround = true;
      } else {
        st.onGround = false;
      }
      st.t += dt;
      return st;
    },
  };
}
