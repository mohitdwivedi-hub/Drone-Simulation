// Small vector and quaternion helpers. Quaternions are [w, x, y, z] and rotate
// body-frame vectors into the world frame. Euler angles are ZYX (yaw, pitch,
// roll) and are only for display and the user API.

export type Vec3 = { x: number; y: number; z: number };
export type Quat = [number, number, number, number];
export type Euler = { roll: number; pitch: number; yaw: number };

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export function quatNormalize(q: Quat): Quat {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  q[0] /= n;
  q[1] /= n;
  q[2] /= n;
  q[3] /= n;
  return q;
}

/** Rotate body vector (bx, by, bz) by q into the world frame. */
export function rotate(q: Quat, bx: number, by: number, bz: number): [number, number, number] {
  const [w, x, y, z] = q;
  // v' = v + 2w (u x v) + 2 u x (u x v), u = (x, y, z)
  const tx = 2 * (y * bz - z * by);
  const ty = 2 * (z * bx - x * bz);
  const tz = 2 * (x * by - y * bx);
  return [bx + w * tx + (y * tz - z * ty), by + w * ty + (z * tx - x * tz), bz + w * tz + (x * ty - y * tx)];
}

export function quatToEuler(q: Quat): Euler {
  const [w, x, y, z] = q;
  const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
  const sinp = Math.max(-1, Math.min(1, 2 * (w * y - z * x)));
  const pitch = Math.asin(sinp);
  const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  return { roll, pitch, yaw };
}

export function eulerToQuat(e: Euler): Quat {
  const cr = Math.cos(e.roll / 2);
  const sr = Math.sin(e.roll / 2);
  const cp = Math.cos(e.pitch / 2);
  const sp = Math.sin(e.pitch / 2);
  const cy = Math.cos(e.yaw / 2);
  const sy = Math.sin(e.yaw / 2);
  return [
    cr * cp * cy + sr * sp * sy,
    sr * cp * cy - cr * sp * sy,
    cr * sp * cy + sr * cp * sy,
    cr * cp * sy - sr * sp * cy,
  ];
}

/** Angle between body z and world z [rad]: 0 when level. */
export function tiltAngle(q: Quat): number {
  const upZ = rotate(q, 0, 0, 1)[2];
  return Math.acos(Math.max(-1, Math.min(1, upZ)));
}
