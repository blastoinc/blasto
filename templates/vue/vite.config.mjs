import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import blasto from '@blasto/vite-plugin'

export default defineConfig({
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { target: 'esnext' },
  plugins: [
    vue(),
    blasto({
      compiler: process.env.BLASTO,
      loadTimeoutMs: 8000,
      hotErrors: 'event',
      declarations: true,
      modules: { 'src/main.blasto': ['seating'] },
    }),
    {
      name: 'check-vue',
      apply: 'build',
      // Check the component once the Blasto declaration exists, before writing assets.
      buildEnd(error) {
        if (error) return
        const checker = fileURLToPath(import.meta.resolve('vue-tsc/bin/vue-tsc.js'))
        execFileSync(process.execPath, [checker, '--noEmit'], {
          cwd: new URL('.', import.meta.url), stdio: 'inherit',
        })
      },
    },
  ],
})
