import { useMemo } from 'react'
import type uPlot from 'uplot'
import { resolveParts } from '../../sim/parts'
import { computeVerdict } from '../../sim/verdict'
import type { LastRun } from '../state/runStore'
import { UPlotChart, type ChartSeries } from './UPlotChart'
import { VerdictPanel } from './VerdictPanel'
import './report.css'

const MOTOR_COLORS = ['#e5484d', '#3fb950', '#7aa7ff', '#e8c547']
const ALT: ChartSeries[] = [
  { label: 'z', stroke: '#7aa7ff' },
  { label: 'target', stroke: '#3fb950', dash: [6, 4] },
]
const VZ: ChartSeries[] = [{ label: 'vz', stroke: '#c792ea' }]
const MOTORS: ChartSeries[] = [0, 1, 2, 3].map((i) => ({ label: `m${i}`, stroke: MOTOR_COLORS[i] }))
const BATT: ChartSeries[] = [{ label: 'battery', stroke: '#f2994a' }]

type Props = { run: LastRun; time: number; onSeek: (t: number) => void }

export function Report({ run, time, onSeek }: Props) {
  const verdict = useMemo(
    () =>
      computeVerdict({
        missionId: run.missionId,
        frames: run.frames,
        events: run.events,
        error: run.error,
        cells: resolveParts(run.build).battery.cells,
      }),
    [run],
  )

  const data = useMemo(() => {
    const f = run.frames
    const t = f.map((x) => x.t)
    return {
      alt: [t, f.map((x) => x.z), f.map((x) => x.targetZ)] as uPlot.AlignedData,
      vz: [t, f.map((x) => x.vz)] as uPlot.AlignedData,
      motors: [t, ...[0, 1, 2, 3].map((i) => f.map((x) => x.cmd[i]))] as uPlot.AlignedData,
      batt: [t, f.map((x) => x.batteryV)] as uPlot.AlignedData,
    }
  }, [run])

  const common = { syncKey: 'telemetry', cursorTime: time, onSeek }
  return (
    <div className="report">
      <VerdictPanel verdict={verdict} />
      {run.frames.length > 0 && (
        <div className="charts">
          <UPlotChart title="Altitude vs target" unit="m" data={data.alt} series={ALT} {...common} />
          <UPlotChart title="Vertical speed" unit="m/s" data={data.vz} series={VZ} {...common} />
          <UPlotChart title="Motor commands" unit="command" data={data.motors} series={MOTORS} {...common} />
          <UPlotChart title="Battery voltage" unit="V" data={data.batt} series={BATT} {...common} />
        </div>
      )}
    </div>
  )
}
