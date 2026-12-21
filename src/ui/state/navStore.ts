import { create } from 'zustand'

export type TabId = 'workshop' | 'code' | 'fly'

type NavState = {
  tab: TabId
  setTab: (tab: TabId) => void
}

export const useNavStore = create<NavState>()((set) => ({
  tab: 'workshop',
  setTab: (tab) => set({ tab }),
}))
