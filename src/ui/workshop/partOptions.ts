import { catalogue } from '../../sim/parts'
import type { Build } from '../../sim/parts'
import type { PartOption } from './PartPicker'

export const PART_SECTIONS: { title: string; partKey: keyof Build; options: PartOption[] }[] = [
  {
    title: 'Frame',
    partKey: 'frameId',
    options: catalogue.frames.map((f) => ({ ...f, spec: `props up to ${f.maxPropIn}"` })),
  },
  {
    title: 'Motors (x4)',
    partKey: 'motorId',
    options: catalogue.motors.map((m) => ({
      ...m,
      spec: `${m.maxThrust_g_at_nominal} g thrust · ${m.nominalCells}S · ${m.refPropIn}" prop`,
    })),
  },
  {
    title: 'Props (x4)',
    partKey: 'propId',
    options: catalogue.props.map((p) => ({ ...p, spec: `${p.diameter_in}" diameter` })),
  },
  {
    title: 'Battery',
    partKey: 'batteryId',
    options: catalogue.batteries.map((b) => ({ ...b, spec: `${b.cells}S · ${b.capacity_mAh} mAh` })),
  },
  {
    title: 'Payload',
    partKey: 'payloadId',
    options: catalogue.payloads.map((p) => ({ ...p, spec: p.mass_g === 0 ? 'nothing carried' : 'carried under the frame' })),
  },
]
