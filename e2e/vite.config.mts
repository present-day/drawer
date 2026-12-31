import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: from('./app'),
  // Test what gets published, not the source.
  resolve: {
    alias: [
      {
        find: '@present-day/drawer/back',
        replacement: from('../dist/back.mjs'),
      },
      { find: '@present-day/drawer', replacement: from('../dist/index.mjs') },
    ],
  },
  build: {
    outDir: from('../node_modules/.e2e'),
    emptyOutDir: true,
    target: 'esnext',
  },
})
