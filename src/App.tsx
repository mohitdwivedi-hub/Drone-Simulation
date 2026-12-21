import { useState } from 'react'
import { WorkshopTab } from './ui/workshop/WorkshopTab'
import { CodeTab } from './ui/editor/CodeTab'
import { FlyTab } from './ui/flight/FlyTab'
import './App.css'

const TABS = [
  { id: 'workshop', label: 'Workshop', Component: WorkshopTab },
  { id: 'code', label: 'Code', Component: CodeTab },
  { id: 'fly', label: 'Fly', Component: FlyTab },
] as const

type TabId = (typeof TABS)[number]['id']

export default function App() {
  const [active, setActive] = useState<TabId>('workshop')
  const current = TABS.find((t) => t.id === active) ?? TABS[0]

  return (
    <div className="app">
      <header className="app-header">
        <h1>Drone Workshop</h1>
        <nav className="tabs" role="tablist" aria-label="Main sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={t.id === active}
              aria-controls={`panel-${t.id}`}
              className={t.id === active ? 'tab active' : 'tab'}
              onClick={() => setActive(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main id={`panel-${current.id}`} role="tabpanel" aria-labelledby={`tab-${current.id}`} className="panel">
        <current.Component />
      </main>
    </div>
  )
}
