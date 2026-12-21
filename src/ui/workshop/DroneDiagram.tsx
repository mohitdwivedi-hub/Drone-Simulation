import type { ResolvedParts } from '../../sim/parts'

const SIZE = 280
const C = SIZE / 2
/** Fixed world scale so a bigger frame draws bigger: the largest build just fits. */
const PX_PER_M = (SIZE / 2 - 8) / 0.36
const IN_TO_M = 0.0254

// Sim body frame: x forward, y left. Screen: forward is up, left is left.
const toScreen = (x: number, y: number) => ({ sx: C - y * PX_PER_M, sy: C - x * PX_PER_M })

// Motor order and spin from CLAUDE.md: 0 FR CCW, 1 RL CCW, 2 FL CW, 3 RR CW.
const MOTORS = [
  { label: '0', fx: 1, fy: -1, cw: false },
  { label: '1', fx: -1, fy: 1, cw: false },
  { label: '2', fx: 1, fy: 1, cw: true },
  { label: '3', fx: -1, fy: -1, cw: true },
]

type Props = { parts: ResolvedParts; propTooBig: boolean }

/** Top-down sketch of the quad, to scale, front at the top. */
export function DroneDiagram({ parts, propTooBig }: Props) {
  const arm = parts.frame.armLength_m
  const propR = (parts.prop.diameter_in * IN_TO_M * PX_PER_M) / 2
  const motorR = Math.max(4, parts.motor.mass_g / 6)
  const bodyHalf = Math.max(10, arm * PX_PER_M * 0.35)
  const d = arm / Math.SQRT2

  return (
    <svg
      className="drone-diagram"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={`Top view: ${parts.frame.name} with ${parts.prop.diameter_in} inch props`}
    >
      <defs>
        <marker id="spin-arrow" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="#9fb3c8" />
        </marker>
      </defs>
      {MOTORS.map((m) => {
        const { sx, sy } = toScreen(m.fx * d, m.fy * d)
        return <line key={`arm${m.label}`} x1={C} y1={C} x2={sx} y2={sy} className="dd-arm" />
      })}
      <rect x={C - bodyHalf * 0.7} y={C - bodyHalf} width={bodyHalf * 1.4} height={bodyHalf * 2} rx={4} className="dd-body" />
      <path d={`M${C},${C - bodyHalf - 12} l-7,10 h14 z`} className="dd-front" />
      {MOTORS.map((m) => {
        const { sx, sy } = toScreen(m.fx * d, m.fy * d)
        const r = propR * 0.7
        // Spin arrow: a 120° arc ending in an arrowhead, clockwise as seen from above when cw.
        const a0 = -Math.PI / 2
        const a1 = a0 + (m.cw ? 1 : -1) * (2 * Math.PI) / 3
        const p0 = { x: sx + r * Math.cos(a0), y: sy + r * Math.sin(a0) }
        const p1 = { x: sx + r * Math.cos(a1), y: sy + r * Math.sin(a1) }
        return (
          <g key={`m${m.label}`}>
            <circle cx={sx} cy={sy} r={propR} className={propTooBig ? 'dd-prop dd-prop-bad' : 'dd-prop'} />
            <path
              d={`M${p0.x},${p0.y} A${r},${r} 0 0 ${m.cw ? 1 : 0} ${p1.x},${p1.y}`}
              className="dd-spin"
              markerEnd="url(#spin-arrow)"
            />
            <circle cx={sx} cy={sy} r={motorR} className="dd-motor" />
            <text x={sx} y={sy + 4} className="dd-label">{m.label}</text>
          </g>
        )
      })}
    </svg>
  )
}
