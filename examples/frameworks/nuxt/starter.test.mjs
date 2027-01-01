import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { checkEdits, checkPreview, prepareStatic } from '../static-starter.mjs'

test('build a static Nuxt site and recover from a broken rule in development', { timeout: 300000 }, async t => {
  const output = '.output/public'
  const app = await prepareStatic(t, {
    template: 'nuxt', output, component: 'app/app.vue', call: 'seating(guests.value)',
  })
  const html = await readFile(join(app.root, output, 'index.html'), 'utf8')
  assert.match(html, /<input [^>]*id="guests"[^>]* disabled[ >]/)
  assert.match(html, /<output for="guests">Loading…<\/output>/)

  const { runCommand } = await app.load('@nuxt/cli')
  const { result: server } = await runCommand('dev', [
    app.root, '--host', '127.0.0.1', '--port', '0', '--no-fork', '--no-tui', '--no-takeover',
  ])
  try {
    await checkEdits(app, server.listener.url)
  } finally {
    await server.close()
  }

  const { preview } = await app.load('vite')
  const site = await preview({
    root: app.root, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 },
  })
  try {
    await checkPreview(app, site.resolvedUrls.local[0])
  } finally {
    await site.close()
  }
})
