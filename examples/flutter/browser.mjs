import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'

if (process.argv.length !== 3) throw new Error('Use node browser.mjs PATH_TO_WEB_BUILD')
const root = resolve(process.argv[2])
const origin = 'http://127.0.0.1:4173'
const temp = mkdtempSync(join(tmpdir(), 'price-check-'))
const checks = join(temp, 'check.js')
process.on('exit', () => rmSync(temp, { recursive: true, force: true }))
execFileSync('dart', ['compile', 'js', '-O2', join(import.meta.dirname, 'test/web.dart'), '-o', checks])

for (const engine of [chromium, firefox, webkit]) {
  test(engine.name() + ' checks the Flutter sale', { timeout: 120000 }, async t => {
    const browser = await engine.launch({
      executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
      ...(engine === chromium ? { chromiumSandbox: true } : {}),
    })
    t.after(() => browser.close())
    t.diagnostic(engine.name() + ' ' + browser.version())
    const page = await browser.newPage({
      viewport: { width: 390, height: 740 }, serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    let missing = false
    let loads = 0
    // Read the local build directly and refuse all external requests.
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const path = join(root, url.pathname === '/' ? 'index.html' : url.pathname)
      if (url.origin !== origin || !path.startsWith(root + sep)) {
        errors.push(url.href)
        return route.abort()
      }
      if (url.pathname === '/kit/program.wasm') {
        loads++
        if (missing) return route.fulfill({ status: 404, body: 'Unavailable' })
      }
      return route.fulfill({ path })
    })
    const displayed = []
    async function price(text) {
      // The live announcement can repeat the text in a second node.
      const result = page.locator('flt-semantics').getByText(text, { exact: true })
      await result.waitFor({ state: 'attached' })
      displayed.push(await result.textContent())
    }
    async function open(text) {
      await page.goto(origin)
      // Enable Flutter's accessibility tree before reading the canvas.
      await page.locator('flt-semantics-placeholder').evaluate(node => node.click())
      await price(text)
    }
    await open('400 cents')
    await page.addScriptTag({ path: checks })
    assert.equal(await page.evaluate(() => globalThis.checkedPrices), true)
    const slider = page.getByRole('slider')
    assert.equal(await slider.getAttribute('aria-valuetext'), '20% off')
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    await price('395 cents')
    // The accessible slider follows the thumb. Drag it to the far right.
    const box = await slider.boundingBox()
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(page.viewportSize().width - 5, y, { steps: 8 })
    await page.mouse.up()
    await price('0 cents')
    assert.equal(await slider.getAttribute('aria-valuetext'), '100% off')
    missing = true
    await open('Price unavailable')
    assert.equal(await page.getByRole('slider', { disabled: false }).count(), 0)
    assert.equal(await page.getByText('0 cents', { exact: true }).count(), 0)
    missing = false
    await open('400 cents')
    assert.equal(loads, 3)
    assert.deepEqual(errors, [])
    t.diagnostic(displayed.join(' → '))
  })
}
