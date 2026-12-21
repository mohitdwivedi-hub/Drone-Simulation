import { useMemo } from 'react'
import { computeStats, resolveParts } from '../../sim/parts'
import { useBuildStore } from '../state/buildStore'
import { useNavStore } from '../state/navStore'
import { DroneDiagram } from './DroneDiagram'
import { PartPicker } from './PartPicker'
import { StatsPanel } from './StatsPanel'
import { PART_SECTIONS } from './partOptions'
import './workshop.css'

export function WorkshopTab() {
  const build = useBuildStore((s) => s.build)
  const reset = useBuildStore((s) => s.reset)
  const setTab = useNavStore((s) => s.setTab)
  const stats = useMemo(() => computeStats(build), [build])
  const parts = useMemo(() => resolveParts(build), [build])

  const blocked = stats.TWR < 1
  const propTooBig = stats.warnings.some((w) => w.code === 'prop-too-big')

  return (
    <div className="workshop">
      <div className="workshop-parts">
        {PART_SECTIONS.map((s) => (
          <PartPicker key={s.partKey} {...s} />
        ))}
        <button type="button" className="link-button" onClick={reset}>
          Reset to the default 5 inch build
        </button>
      </div>

      <aside className="workshop-side">
        <DroneDiagram parts={parts} propTooBig={propTooBig} />
        <StatsPanel stats={stats} />
        <div className="go-code">
          <button
            type="button"
            className="primary"
            disabled={blocked}
            aria-describedby={blocked ? 'go-code-reason' : undefined}
            onClick={() => setTab('code')}
          >
            Go to code
          </button>
          {blocked && (
            <p id="go-code-reason" className="go-code-reason">
              Blocked: thrust-to-weight is {stats.TWR.toFixed(2)}, below 1, so this drone can't lift itself. Use
              stronger motors, props that match them, a higher-voltage battery, or a lighter build.
            </p>
          )}
        </div>
      </aside>
    </div>
  )
}
