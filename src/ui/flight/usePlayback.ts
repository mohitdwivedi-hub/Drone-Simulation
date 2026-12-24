import { useEffect, useRef, useState } from 'react'

export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const

/**
 * Replay clock for recorded frames. It only reads recorded data; it never
 * steps physics. Time advances with real time times the playback speed.
 */
export function usePlayback(duration: number) {
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<number>(1)
  const last = useRef<number | null>(null)

  useEffect(() => {
    setTime(0)
    setPlaying(true)
  }, [duration])

  useEffect(() => {
    if (!playing) {
      last.current = null
      return
    }
    let raf = 0
    const tick = (now: number) => {
      const prev = last.current ?? now
      last.current = now
      setTime((t) => {
        const next = t + ((now - prev) / 1000) * speed
        if (next >= duration) {
          setPlaying(false)
          return duration
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, duration])

  const toggle = () => {
    if (!playing && time >= duration) setTime(0)
    setPlaying((p) => !p)
  }
  const seek = (t: number) => setTime(Math.min(Math.max(t, 0), duration))

  return { time, playing, speed, setSpeed, toggle, seek, setPlaying }
}
