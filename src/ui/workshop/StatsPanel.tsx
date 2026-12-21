import type { BuildStats } from '../../sim/parts'
import { twrBand } from './twrBand'

const G = 9.81

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        {value}
        {hint && <span className="stat-hint">{hint}</span>}
      </dd>
    </div>
  )
}

export function StatsPanel({ stats }: { stats: BuildStats }) {
  const band = twrBand(stats.TWR)
  const twrFill = Math.min(stats.TWR / 4, 1) * 100

  return (
    <section className="stats" aria-label="Build stats">
      <div className={`twr ${band.className}`}>
        <div className="twr-head">
          <span>Thrust-to-weight</span>
          <strong>{stats.TWR.toFixed(2)}</strong>
          <span className="twr-label">{band.label}</span>
        </div>
        <div className="twr-bar" aria-hidden="true">
          <div className="twr-fill" style={{ width: `${twrFill}%` }} />
        </div>
      </div>

      <dl className="stat-grid">
        <Stat label="All-up weight" value={`${(stats.allUpMass_kg * 1000).toFixed(0)} g`} />
        <Stat label="Max thrust" value={`${((stats.maxThrustTotal_N / G) * 1000).toFixed(0)} g`} hint="all 4 motors" />
        <Stat
          label="Hover throttle"
          value={stats.hoverThrottle === null ? '—' : `${(stats.hoverThrottle * 100).toFixed(0)} %`}
        />
        <Stat
          label="Flight time"
          value={stats.flightTime_min === null ? '—' : `${stats.flightTime_min.toFixed(1)} min`}
          hint="hovering, 80% of pack"
        />
        <Stat label="Hover current" value={stats.hoverCurrent_A === null ? '—' : `${stats.hoverCurrent_A.toFixed(1)} A`} />
        <Stat
          label="Peak current"
          value={`${stats.maxCurrentDraw_A.toFixed(0)} A`}
          hint={`battery allows ${stats.batteryMaxCurrent_A.toFixed(0)} A`}
        />
      </dl>

      {stats.warnings.length === 0 ? (
        <p className="no-warnings">No warnings. This build looks healthy.</p>
      ) : (
        <ul className="warnings" aria-label="Warnings">
          {stats.warnings.map((w) => (
            <li key={w.code} className={`warning warning-${w.severity}`}>
              {w.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
