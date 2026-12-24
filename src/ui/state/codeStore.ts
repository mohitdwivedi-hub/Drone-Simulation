import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_TEMPLATE_ID, TEMPLATES } from '../../data/templates'

type CodeState = {
  code: string
  templateId: string
  setCode: (code: string) => void
  loadTemplate: (id: string) => void
}

const templateCode = (id: string) => (TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]).code

export const useCodeStore = create<CodeState>()(
  persist(
    (set) => ({
      code: templateCode(DEFAULT_TEMPLATE_ID),
      templateId: DEFAULT_TEMPLATE_ID,
      setCode: (code) => set({ code }),
      loadTemplate: (id) => set({ templateId: id, code: templateCode(id) }),
    }),
    { name: 'drone-workshop.code', version: 1, storage: createJSONStorage(() => localStorage) },
  ),
)
