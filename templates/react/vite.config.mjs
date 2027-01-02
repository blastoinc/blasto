import { defineConfig } from 'vite'
import blastoReact from './blasto/react.mjs'

export default defineConfig({
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  plugins: [blastoReact({
    compiler: process.env.BLASTO,
    loadTimeoutMs: 8000,
    hotErrors: 'event',
    modules: { 'src/main.blasto': ['seating'] },
  })],
})
