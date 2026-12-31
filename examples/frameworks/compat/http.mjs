import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'

// Use the files built by tools/http-client/test.mjs. Supply only the page
// and its static assets here. The PUT must reach the running Blasto server.
export async function checkBrowserClient(t, dir, origin, bag) {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch({
      executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
      ...(engine === chromium && { chromiumSandbox: true }),
    })
    try {
      const page = await browser.newPage()
      await page.route(origin + '/', route => route.fulfill({
        contentType: 'text/html', body: '<!doctype html><title>Snack bag</title>',
      }))
      for (const file of ['browser/blasto.mjs', 'browser/program.wasm', 'v2.mjs']) {
        await page.route(origin + '/' + file, route => route.fulfill({
          path: join(dir, file),
          contentType: file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        }))
      }
      const statuses = []
      page.on('response', response => {
        if (response.url() === origin + '/v2/bag' && response.request().method() === 'PUT') {
          statuses.push(response.status())
        }
      })
      await page.goto(origin + '/')
      const result = await page.evaluate(async input => {
        const { Blasto } = await import('/browser/blasto.mjs')
        const { createClient } = await import('/v2.mjs')
        const local = await Blasto.load()
        const call = createClient(location.origin)
        const saved = await call('store', { body: local.pack(input) })
        return local.pack(saved.result)
      }, bag)
      assert.deepEqual(statuses, [200])
      assert.deepEqual(result, bag)
      t.diagnostic(engine.name() + ' ' + browser.version() + ' returned the same bag')
    } finally {
      await browser.close()
    }
  }
}
