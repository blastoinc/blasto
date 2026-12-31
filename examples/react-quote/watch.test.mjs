import assert from 'node:assert/strict'
import { EventEmitter, on } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from './dev.mjs'

test('reload a matching form and API after edits and keep both on failure', { timeout: 420000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'watch quotes-'))
  const source = join(dir, 'menu.blasto')
  const helper = join(dir, 'lunch.blasto')
  const original = readFileSync('menu.ts')
  const menu = 'import { base } from "./lunch.blasto";\n' +
    readFileSync('../../tools/http-client/menu.blasto', 'utf8').replace('return 500;', 'return base();')
  writeFileSync(helper, 'export function base(): u32 { return 500; }\n')
  writeFileSync(source, menu)
  const updates = new EventEmitter()
  const messages = on(updates, 'report', { signal: t.signal })
  async function expect(pattern) {
    const { value } = await messages.next()
    assert.match(value[0], pattern)
  }

  let app
  const browsers = []
  const pages = []
  const errors = []
  try {
    app = await preview(dir, { watch: true, report: text => updates.emit('report', text) })
    for (const name of (process.env.BLASTO_QUOTE_BROWSER || 'chromium').split(',')) {
      const engine = { chromium, firefox, webkit }[name]
      const browser = await engine.launch({
        executablePath: process.env[name.toUpperCase() + '_PATH'],
        ...(engine === chromium && { chromiumSandbox: true }),
      })
      browsers.push(browser)
      t.diagnostic(name + ' ' + browser.version())
      const page = await browser.newPage()
      pages.push(page)
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(app.origin)
    }
    async function quote(max, total) {
      for (const page of pages) {
        await page.locator('main[data-menu="' + app.api + '"]').waitFor()
        assert.equal(page.url(), app.origin + '/')
        assert.equal(await page.getByLabel('Extra cents').getAttribute('max'), String(max))
        const reply = page.waitForResponse(response =>
          response.url().startsWith(app.api + '/v2/menu?') && response.request().method() === 'POST')
        await page.getByRole('button', { name: 'Get quote' }).click()
        assert.equal((await reply).headers()['access-control-allow-origin'], app.origin)
        await page.getByRole('status').filter({ hasText: total }).waitFor()
      }
    }

    const first = app.api
    await quote(200, '$10.50')
    writeFileSync(helper, 'export function base(): u32 { return 600; }\n')
    await expect(/Rebuilding/)
    // Save again during the build. The next check must catch this edit.
    writeFileSync(source, menu.replace('cents: u32', 'total: u32')
      .replace('cents: estimate', 'total: estimate').replace('ticket.cents', 'ticket.total'))
    assert.equal(await (await fetch(app.origin + '/revision')).text(), '1')
    await expect(/Updated/)
    assert.notEqual(app.api, first)
    await assert.rejects(fetch(first + '/v1/menu'), { name: 'TypeError' })
    const second = app.api
    await quote(200, '$12.50')
    await expect(/Rebuilding/)
    await expect(/Property 'cents' does not exist/)
    assert.equal(app.api, second)
    assert.equal(await (await fetch(app.origin + '/revision')).text(), '2')
    assert.match(await (await fetch(app.origin + '/app.js?1')).text(), /location\.reload/)
    await quote(200, '$12.50')

    writeFileSync(source, menu.replace('extra <= 200', 'extra <= 25'))
    await expect(/Rebuilding/)
    await expect(/Updated/)
    await quote(25, '$12.25')
    assert.deepEqual(errors, [])
    assert.deepEqual(readFileSync('menu.ts'), original)
  } finally {
    await messages.return()
    await Promise.all(browsers.map(browser => browser.close()))
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
