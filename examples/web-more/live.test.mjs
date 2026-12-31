import assert from 'node:assert/strict'
import { dev } from 'astro'
import live from './astro/live.mjs'
import { chromium, firefox, webkit } from 'playwright'
import { createServer } from 'vite'
import { liveChecks } from '../frameworks/compat/live.mjs'

liveChecks({
  project: 'web-more',
  createServer,
  engines: { chromium, firefox, webkit },
  starters: {
    angular: ['src/main.ts', 'src/live.js', 'tsconfig.json'],
    solid: ['src/main.jsx'],
    astro: [],
    nuxt: ['nuxt.config.ts'],
  },
  servers: {
    angular: { entry: 'src/index.html' },
    nuxt: {
      entry: 'app/app.vue',
      notice: '#rule-error',
      async start(root) {
        const { start } = await import('./nuxt/live.mjs')
        const server = await start(root, 0)
        const url = server.listener.url
        try {
          // Verify server output before the browser loads Blasto.
          const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000) })
          assert.equal(response.status, 200)
          const html = await response.text()
          assert.match(html, /<input [^>]*id="guests"[^>]* disabled[ >]/)
          assert.match(html, /<output for="guests">Loading…<\/output>/)
          return { resolvedUrls: { local: [url] }, close: () => server.close() }
        } catch (error) {
          await server.close()
          throw error
        }
      },
    },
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
