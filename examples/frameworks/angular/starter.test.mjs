import test from 'node:test'
import { checkEdits, checkPreview, prepareStatic } from '../static-starter.mjs'

test('build an Angular site and recover from a broken rule in development', { timeout: 300000 }, async t => {
  const output = 'dist/browser'
  const app = await prepareStatic(t, {
    template: 'angular', output, component: 'src/main.ts', call: 'seating(this.guests())',
  })

  const { createServer, preview } = await app.load('vite')
  const server = await createServer({ root: app.root, server: { port: 0 } })
  try {
    await server.listen()
    await checkEdits(app, server.resolvedUrls.local[0])
  } finally {
    await server.close()
  }

  const site = await preview({
    root: app.root, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 },
  })
  try {
    await checkPreview(app, site.resolvedUrls.local[0])
  } finally {
    await site.close()
  }
})
