import { defineConfig } from 'astro/config'
import blasto from '@blasto/vite-plugin'

export default defineConfig({
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1' },
  vite: {
    plugins: [
      blasto({
        compiler: process.env.BLASTO,
        loadTimeoutMs: 8000,
        declarations: true,
        hotErrors: 'event',
        modules: { 'src/main.blasto': ['seating'] },
      }),
    ],
  },
})
