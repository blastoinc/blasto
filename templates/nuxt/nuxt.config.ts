import { fileURLToPath } from 'node:url'
import blasto from '@blasto/vite-plugin'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  app: {
    head: {
      title: 'Plan the seating',
      htmlAttrs: { lang: 'en' },
      link: [{ rel: 'icon', href: 'data:,' }],
    },
  },
  vite: {
    // Only the browser needs the rule. Resolve src/ from the project root.
    $client: {
      root: fileURLToPath(new URL('.', import.meta.url)),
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
  },
})
