import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** The worker of the mock API is in public/ for development and the demo. The real site gets no copy. */
function withoutMockWorker(): Plugin {
  let worker: string | undefined
  return {
    name: 'without-mock-worker',
    apply: 'build',
    configResolved(config) {
      if (config.env.VITE_DEMO_BUILD !== 'true') worker = path.resolve(config.root, config.build.outDir, 'mockServiceWorker.js')
    },
    closeBundle: async () => {
      if (worker) await rm(worker, { force: true })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), withoutMockWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // All texts of one language in one file, loaded when that language is shown.
            { name: 'language-en', test: /[\\/]locales[\\/]en[\\/]/ },
            { name: 'language-ar', test: /[\\/]locales[\\/]ar[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
    // The first test of a file also loads the lazy pages, which takes a while on a busy computer.
    testTimeout: 20_000,
  },
})
