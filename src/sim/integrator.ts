// Fixed-step RK4 over a flat state vector. Allocation-free: the scratch
// buffers are created once per integrator.

export type Derivative = (state: Float64Array, out: Float64Array) => void;

export function createRk4(size: number) {
  const k1 = new Float64Array(size);
  const k2 = new Float64Array(size);
  const k3 = new Float64Array(size);
  const k4 = new Float64Array(size);
  const tmp = new Float64Array(size);
  return function rk4(s: Float64Array, f: Derivative, dt: number): void {
    f(s, k1);
    for (let i = 0; i < size; i++) tmp[i] = s[i] + 0.5 * dt * k1[i];
    f(tmp, k2);
    for (let i = 0; i < size; i++) tmp[i] = s[i] + 0.5 * dt * k2[i];
    f(tmp, k3);
    for (let i = 0; i < size; i++) tmp[i] = s[i] + dt * k3[i];
    f(tmp, k4);
    for (let i = 0; i < size; i++) s[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  };
}
