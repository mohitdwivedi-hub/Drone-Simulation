import { SPEEDS } from './usePlayback'

type Props = {
  time: number
  duration: number
  playing: boolean
  speed: number
  onToggle: () => void
  onSeek: (t: number) => void
  onSpeed: (s: number) => void
}

export function PlaybackBar({ time, duration, playing, speed, onToggle, onSeek, onSpeed }: Props) {
  return (
    <div className="playback">
      <button type="button" onClick={onToggle} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <input
        type="range"
        min={0}
        max={duration}
        step={0.01}
        value={time}
        aria-label="Playback time"
        onChange={(e) => onSeek(Number(e.target.value))}
      />
      <span className="playback-time">
        {time.toFixed(2)} / {duration.toFixed(1)} s
      </span>
      <label>
        Speed{' '}
        <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
