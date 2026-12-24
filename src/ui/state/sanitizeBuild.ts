import { DEFAULT_BUILD, catalogue, type Build } from '../../sim/parts'

const LISTS: Record<keyof Build, { id: string }[]> = {
  frameId: catalogue.frames,
  motorId: catalogue.motors,
  propId: catalogue.props,
  batteryId: catalogue.batteries,
  payloadId: catalogue.payloads,
}

/** Keep stored ids that still exist in the catalogue; fall back to the default for the rest. */
export function sanitizeBuild(raw: unknown): Build {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Build, unknown>>
  const out = { ...DEFAULT_BUILD }
  for (const key of Object.keys(LISTS) as (keyof Build)[]) {
    const id = stored[key]
    if (typeof id === 'string' && LISTS[key].some((p) => p.id === id)) out[key] = id
  }
  return out
}
