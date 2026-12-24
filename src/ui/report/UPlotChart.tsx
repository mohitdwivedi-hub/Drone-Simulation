import { useEffect, useRef } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'

export type ChartSeries = { label: string; stroke: string; dash?: number[] }

type Props = {
  title: string
  unit: string
  data: uPlot.AlignedData
  series: ChartSeries[]
  syncKey: string
  /** Playback time [s] shown as the cursor position. */
  cursorTime?: number
  /** Called when the user clicks the plot at a time. */
  onSeek?: (t: number) => void
  height?: number
}

const AXIS = { stroke: '#98a2ae', grid: { stroke: '#232830' }, ticks: { stroke: '#2a2f37' } }

/** Thin React wrapper around one uPlot chart. Charts with the same syncKey share a cursor. */
export function UPlotChart({ title, unit, data, series, syncKey, cursorTime, onSeek, height = 150 }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)
  const seekRef = useRef(onSeek)
  useEffect(() => {
    seekRef.current = onSeek
  }, [onSeek])

  useEffect(() => {
    const el = host.current
    if (!el) return
    const opts: uPlot.Options = {
      title,
      width: el.clientWidth || 600,
      height,
      cursor: { sync: { key: syncKey }, drag: { x: false, y: false } },
      legend: { show: true },
      scales: { x: { time: false } },
      axes: [
        { ...AXIS, label: 't (s)' },
        { ...AXIS, label: unit, size: 55 },
      ],
      series: [{ label: 't' }, ...series.map((s) => ({ label: s.label, stroke: s.stroke, dash: s.dash, width: 1.5 }))],
    }
    const u = new uPlot(opts, data, el)
    plot.current = u
    const onClick = () => {
      const left = u.cursor.left
      if (left != null && left >= 0) seekRef.current?.(u.posToVal(left, 'x'))
    }
    u.over.addEventListener('click', onClick)
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - u.width) > 1) u.setSize({ width: el.clientWidth, height })
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      u.over.removeEventListener('click', onClick)
      u.destroy()
      plot.current = null
    }
    // Rebuild only when the shape of the chart changes; data updates go through setData.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- data/series updates go through setData
  }, [title, unit, syncKey, height, series.length])

  useEffect(() => {
    plot.current?.setData(data)
  }, [data])

  useEffect(() => {
    const u = plot.current
    if (!u || cursorTime == null) return
    u.setCursor({ left: u.valToPos(cursorTime, 'x'), top: u.cursor.top ?? 0 }, false)
  }, [cursorTime])

  return (
    <div className="chart-card">
      <div ref={host} className="chart" />
    </div>
  )
}
