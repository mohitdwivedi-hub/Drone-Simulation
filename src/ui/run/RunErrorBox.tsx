import type { RunError } from '../../worker/protocol'

const TITLES: Record<RunError['kind'], string> = {
  compile: 'Your code has an error',
  runtime: 'Your controller threw an error',
  'bad-command': 'Your controller returned a bad command',
  timeout: 'Your controller took too long',
  crash: 'The simulator crashed',
}

export function RunErrorBox({ error }: { error: RunError }) {
  return (
    <div className="run-error" role="alert">
      <strong>{TITLES[error.kind]}</strong>
      <span>{error.message}</span>
    </div>
  )
}
