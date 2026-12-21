import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_BUILD, type Build } from '../../sim/parts'
import { sanitizeBuild } from './sanitizeBuild'

type BuildState = {
  build: Build
  setPart: (key: keyof Build, id: string) => void
  reset: () => void
}

export const useBuildStore = create<BuildState>()(
  persist(
    (set) => ({
      build: DEFAULT_BUILD,
      setPart: (key, id) => set((s) => ({ build: { ...s.build, [key]: id } })),
      reset: () => set({ build: DEFAULT_BUILD }),
    }),
    {
      name: 'drone-workshop.build',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ build: s.build }),
      merge: (persisted, current) => ({
        ...current,
        build: sanitizeBuild((persisted as { build?: unknown } | undefined)?.build),
      }),
    },
  ),
)
