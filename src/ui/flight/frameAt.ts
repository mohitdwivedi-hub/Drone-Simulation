import type { Frame } from '../../sim/runner'

/** Index of the last frame at or before time t (frames are sorted by t). */
export function frameIndexAt(frames: Frame[], t: number): number {
  let lo = 0
  let hi = frames.length - 1
  if (hi < 0) return -1
  if (t <= frames[0].t) return 0
  if (t >= frames[hi].t) return hi
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (frames[mid].t <= t) lo = mid
    else hi = mid
  }
  return lo
}

/** Linear interpolation of a numeric field between recorded frames. */
export function sampleAt(frames: Frame[], t: number, get: (f: Frame) => number): number {
  const i = frameIndexAt(frames, t)
  if (i < 0) return 0
  const a = frames[i]
  const b = frames[Math.min(i + 1, frames.length - 1)]
  if (b.t === a.t) return get(a)
  const u = Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1)
  return get(a) + (get(b) - get(a)) * u
}
