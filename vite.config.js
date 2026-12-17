import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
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
