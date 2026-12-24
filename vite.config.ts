import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Pre-bundle deps that are only reached after the first render, so the first
  // `npm run dev` load doesn't re-optimize mid-page and load React twice.
  optimizeDeps: {
    include: ['zustand', 'zustand/middleware'],
  },
})
