import { useRunStore } from '../state/runStore'
import { useNavStore } from '../state/navStore'
import { RunErrorBox } from '../run/RunErrorBox'
import { Report } from '../report/Report'
import { PlaybackBar } from './PlaybackBar'
import { SideView } from './SideView'
import { usePlayback } from './usePlayback'
import './flight.css'

export function FlyTab() {
  const last = useRunStore((s) => s.last)
  const setTab = useNavStore((s) => s.setTab)

  if (!last) {
    return (
      <section className="fly-empty">
        <h2>Fly</h2>
        <p>No flight yet. Write a controller in the Code tab and press Run.</p>
        <button type="button" className="primary" style={{ width: 'auto' }} onClick={() => setTab('code')}>
          Go to code
        </button>
      </section>
    )
  }
  return <Replay key={`${last.missionId}-${last.frames.length}-${last.frames.at(-1)?.z}`} />
}

function Replay() {
  const last = useRunStore((s) => s.last)!
  const duration = last.frames.at(-1)?.t ?? 0
  const pb = usePlayback(duration)

  return (
    <section className="fly">
      <h2>Fly: {last.missionId}</h2>
      {last.error && <RunErrorBox error={last.error} />}
      {last.frames.length > 0 && (
        <>
          <SideView frames={last.frames} time={pb.time} />
          <PlaybackBar
            time={pb.time}
            duration={duration}
            playing={pb.playing}
            speed={pb.speed}
            onToggle={pb.toggle}
            onSeek={(t) => {
              pb.setPlaying(false)
              pb.seek(t)
            }}
            onSpeed={pb.setSpeed}
          />
        </>
      )}
      <Report
        run={last}
        time={pb.time}
        onSeek={(t) => {
          pb.setPlaying(false)
          pb.seek(t)
        }}
      />
    </section>
  )
}
