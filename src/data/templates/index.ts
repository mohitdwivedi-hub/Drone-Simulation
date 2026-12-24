import constant from './constant.js?raw'
import pOnly from './p_only.js?raw'
import pidAltitude from './pid_altitude.js?raw'

export type Template = { id: string; name: string; code: string }

export const TEMPLATES: Template[] = [
  { id: 'constant', name: 'Constant throttle (fails)', code: constant },
  { id: 'p_only', name: 'P only (droops and bounces)', code: pOnly },
  { id: 'pid_altitude', name: 'PID altitude hold (works)', code: pidAltitude },
]

export const DEFAULT_TEMPLATE_ID = 'p_only'
