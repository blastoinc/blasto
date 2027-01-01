import test from 'node:test'
import { checkEdits, checkPreview, prepareStatic } from '../static-starter.mjs'

test('build a static Astro site and recover from a broken rule in development', { timeout: 300000 }, async t => {
  const app = await prepareStatic(t, {
    template: 'astro', output: 'dist', component: 'src/seating.ts', call: 'seating(guests.valueAsNumber)',
  })
  const { dev, preview } = await app.load('astro')
  const config = { root: app.root, server: { host: '127.0.0.1', port: 0 } }
  // Start development before preview so the production server cannot affect file watching.
  const server = await dev(config)
  try {
    await checkEdits(app, 'http://127.0.0.1:' + server.address.port)
  } finally {
    await server.stop()
  }

  const site = await preview(config)
  try {
    await checkPreview(app, 'http://127.0.0.1:' + site.port)
  } finally {
    await site.stop()
  }
})
