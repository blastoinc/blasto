import { defineConfig } from 'vite'
import blastoReact from './blasto/react.mjs'

export default defineConfig({
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  plugins: [blastoReact({
    compiler: process.env.BLASTO,
    modules: { 'src/main.blasto': ['seating'] },
  })],
})
