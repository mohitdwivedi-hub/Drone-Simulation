import { useEffect, useRef } from 'react'
import type { Frame } from '../../sim/runner'
import { frameIndexAt, sampleAt } from './frameAt'

const W = 900
const H = 380
const TRAIL_S = 6 // seconds of history drawn left of the drone
const DRONE_X = W * 0.7

type Props = { frames: Frame[]; time: number }

/** Side view: height on the vertical axis, the last few seconds trailing left. */
export function SideView({ frames, time }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const maxZ = Math.max(3, ...frames.map((f) => f.z), ...frames.map((f) => f.targetZ)) + 0.5

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const ground = H - 30
    const pxPerM = (ground - 20) / maxZ
    const yOf = (z: number) => ground - z * pxPerM
    const xOf = (t: number) => DRONE_X - ((time - t) / TRAIL_S) * (DRONE_X - 50)

    ctx.fillStyle = '#14171c'
    ctx.fillRect(0, 0, W, H)

    // Height grid, one line per metre.
    ctx.font = '12px system-ui, sans-serif'
    for (let m = 0; m <= maxZ; m++) {
      ctx.strokeStyle = m === 0 ? '#5a6470' : '#232830'
      ctx.beginPath()
      ctx.moveTo(40, yOf(m))
      ctx.lineTo(W, yOf(m))
      ctx.stroke()
      ctx.fillStyle = '#7d8793'
      ctx.fillText(`${m} m`, 6, yOf(m) + 4)
    }
    ctx.fillStyle = '#2a2219'
    ctx.fillRect(0, ground, W, H - ground)

    const i1 = frameIndexAt(frames, time)
    const i0 = frameIndexAt(frames, time - TRAIL_S)
    const path = (get: (f: Frame) => number, color: string, dash: number[]) => {
      ctx.strokeStyle = color
      ctx.setLineDash(dash)
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = i0; i <= i1; i++) {
        const f = frames[i]
        if (i === i0) ctx.moveTo(xOf(f.t), yOf(get(f)))
        else ctx.lineTo(xOf(f.t), yOf(get(f)))
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (i1 >= 0) {
      path((f) => f.targetZ, '#3fb950', [6, 5])
      path((f) => f.z, '#7aa7ff', [])
    }

    // The drone: a body with two motor arms, props blur width follows throttle.
    const z = sampleAt(frames, time, (f) => f.z)
    const cmd = sampleAt(frames, time, (f) => (f.cmd[0] + f.cmd[1] + f.cmd[2] + f.cmd[3]) / 4)
    const y = yOf(z) - 8
    ctx.fillStyle = '#9fb3c8'
    ctx.fillRect(DRONE_X - 26, y, 52, 6)
    ctx.fillRect(DRONE_X - 8, y - 4, 16, 10)
    ctx.fillStyle = `rgba(122,167,255,${0.25 + 0.6 * cmd})`
    for (const dx of [-26, 26]) ctx.fillRect(DRONE_X + dx - 14, y - 4, 28, 2)
  }, [frames, time, maxZ])

  return <canvas ref={ref} className="side-view" style={{ width: '100%', maxWidth: W, aspectRatio: `${W} / ${H}` }} />
}
