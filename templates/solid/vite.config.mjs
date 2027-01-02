import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import blasto from '@blasto/vite-plugin'

export default defineConfig({
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  build: { target: 'esnext' },
  plugins: [
    solid(),
    blasto({
      compiler: process.env.BLASTO,
      loadTimeoutMs: 8000,
      hotErrors: 'event',
      declarations: true,
      modules: { 'src/main.blasto': ['seating'] },
    }),
    {
      name: 'check-solid',
      apply: 'build',
      // Check the component once the Blasto declaration exists, before writing assets.
      buildEnd(error) {
        if (error) return
        const checker = fileURLToPath(import.meta.resolve('typescript/bin/tsc'))
        execFileSync(process.execPath, [checker, '--project', './tsconfig.json'], {
          cwd: new URL('.', import.meta.url), stdio: 'inherit',
        })
      },
    },
  ],
})
