import type { Verdict } from '../../sim/verdict'

export function VerdictPanel({ verdict }: { verdict: Verdict }) {
  return (
    <section className={verdict.pass ? 'verdict verdict-pass' : 'verdict verdict-fail'} aria-label="Verdict">
      <h3>{verdict.pass ? 'PASS' : 'FAIL'}: {verdict.headline}</h3>
      {verdict.checks.length > 0 && (
        <ul className="checks">
          {verdict.checks.map((c) => (
            <li key={c.id} className={c.pass ? 'check-pass' : 'check-fail'}>
              <span className="check-mark" aria-label={c.pass ? 'passed' : 'failed'}>
                {c.pass ? '✓' : '✗'}
              </span>
              <span className="check-label">{c.label}</span>
              <span className="check-reason">{c.reason}</span>
            </li>
          ))}
        </ul>
      )}
      {verdict.diagnoses.length > 0 && (
        <div className="diagnoses">
          <h4>What went wrong</h4>
          {verdict.diagnoses.map((d) => (
            <div key={d.id} className="diagnosis">
              <strong>
                {d.title}
                {d.t !== undefined && <span className="diag-time"> at {d.t.toFixed(1)} s</span>}
              </strong>
              <p>{d.cause}</p>
              <p className="diag-fix">Try: {d.fix}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
