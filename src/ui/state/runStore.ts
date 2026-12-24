import { create } from 'zustand'
import type { Build } from '../../sim/types'
import type { RunResponse } from '../../worker/protocol'
import { runInWorker } from '../run/runClient'

export type RunStatus = 'idle' | 'running' | 'done'

export type LastRun = RunResponse & { build: Build; missionId: string; seed: number }

type RunState = {
  status: RunStatus
  last: LastRun | null
  start: (build: Build, code: string, missionId: string, seed?: number) => Promise<LastRun>
}

export const useRunStore = create<RunState>()((set) => ({
  status: 'idle',
  last: null,
  start: async (build, code, missionId, seed = 1) => {
    set({ status: 'running' })
    const res = await runInWorker({ build, code, missionId, seed })
    const last: LastRun = { ...res, build, missionId, seed }
    set({ status: 'done', last })
    return last
  },
}))
