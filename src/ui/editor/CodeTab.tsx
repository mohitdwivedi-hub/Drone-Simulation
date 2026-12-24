import { Suspense, lazy, useState } from 'react'
import { TEMPLATES } from '../../data/templates'
import { useBuildStore } from '../state/buildStore'
import { useCodeStore } from '../state/codeStore'
import { useNavStore } from '../state/navStore'
import { useRunStore } from '../state/runStore'
import { RunErrorBox } from '../run/RunErrorBox'
import './editor.css'

const CodeEditor = lazy(() => import('./CodeEditor'))

const MISSION_ID = 'hover-1d'

export function CodeTab() {
  const code = useCodeStore((s) => s.code)
  const setCode = useCodeStore((s) => s.setCode)
  const templateId = useCodeStore((s) => s.templateId)
  const loadTemplate = useCodeStore((s) => s.loadTemplate)
  const build = useBuildStore((s) => s.build)
  const status = useRunStore((s) => s.status)
  const last = useRunStore((s) => s.last)
  const start = useRunStore((s) => s.start)
  const setTab = useNavStore((s) => s.setTab)
  const [picked, setPicked] = useState(templateId)

  const run = async () => {
    const res = await start(build, code, MISSION_ID)
    if (res.frames.length > 0) setTab('fly')
  }

  return (
    <div className="code-tab">
      <div className="code-toolbar">
        <label>
          Template{' '}
          <select value={picked} onChange={(e) => setPicked(e.target.value)}>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => loadTemplate(picked)} title="Replaces the code in the editor">
          Load template
        </button>
        <span className="code-mission">Mission: hover-1d (take off to 2 m, hold 10 s, land)</span>
        <button type="button" className="primary run-button" onClick={run} disabled={status === 'running'}>
          {status === 'running' ? 'Running…' : 'Run'}
        </button>
      </div>
      {last?.error && last.frames.length === 0 && <RunErrorBox error={last.error} />}
      <p className="code-help">
        Write <code>controller(state, target, dt, mem)</code>. It is called 250 times a second and returns 4 motor
        commands from 0 to 1. Motor order: 0 front-right, 1 rear-left, 2 front-left, 3 rear-right. <code>mix(throttle, roll, pitch, yaw)</code> builds them for you.
      </p>
      <div className="code-editor">
        <Suspense fallback={<div className="editor-loading">Loading editor…</div>}>
          <CodeEditor value={code} onChange={setCode} />
        </Suspense>
      </div>
    </div>
  )
}
