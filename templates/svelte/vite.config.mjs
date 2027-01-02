import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import blasto from '@blasto/vite-plugin'

export default defineConfig({
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { target: 'esnext' },
  plugins: [
    svelte(),
    blasto({
      compiler: process.env.BLASTO,
      loadTimeoutMs: 8000,
      hotErrors: 'event',
      declarations: true,
      modules: { 'src/main.blasto': ['seating'] },
    }),
    {
      name: 'check-svelte',
      apply: 'build',
      // Check the component once the Blasto declaration exists, before writing assets.
      buildEnd(error) {
        if (error) return
        const checker = fileURLToPath(import.meta.resolve('svelte-check/bin/svelte-check'))
        execFileSync(process.execPath, [checker, '--tsconfig', './tsconfig.json'], {
          cwd: new URL('.', import.meta.url), stdio: 'inherit',
        })
      },
    },
  ],
})
