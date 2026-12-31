import { dev } from 'astro'
import live from './astro/live.mjs'
import { chromium, firefox, webkit } from 'playwright'
import { createServer } from 'vite'
import { liveChecks } from '../frameworks/compat/live.mjs'

liveChecks({
  project: 'web-more',
  createServer,
  engines: { chromium, firefox, webkit },
  starters: { solid: ['src/main.jsx'], astro: [] },
  servers: {
    astro: {
      entry: 'src/pages/index.astro',
      notice: '#rule-error:not([hidden])',
      async start(root) {
        const config = live(root)
        const server = await dev({ ...config, server: { ...config.server, port: 0 }, logLevel: 'silent' })
        return { resolvedUrls: server.resolvedUrls, close: () => server.stop() }
      },
    },
  },
})
