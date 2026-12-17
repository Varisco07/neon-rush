import { defineConfig } from 'vite'
import { updates } from './build/updates.js'
export default defineConfig({
  base: './',
  plugins: [updates()],
  build: {
    outDir: 'docs',
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
})
