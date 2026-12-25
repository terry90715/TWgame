import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 專案站台子路徑：https://terry90715.github.io/TWgame/
export default defineConfig({
  plugins: [react()],
  base: '/TWgame/',
})
