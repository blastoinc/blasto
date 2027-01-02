import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)

test('retry a missing or stalled seating download without leaving the page', { timeout: 180000 }, async t => {
  const scratch = await mkdtemp(join(tmpdir(), 'Browser starter '))
  t.after(() => rm(scratch, { recursive: true, force: true }))
  const root = join(scratch, 'seating')
  const compiler = process.env.BLASTO || 'blasto'
  execFileSync(compiler, ['create', root, '--template', 'browser'])
  execFileSync(compiler, ['build', join(root, 'src/main.blasto'), '--emit=browser',
    '--release', '--function', 'seating', '-o', join(root, 'public/kit')])
  const site = await preview({
    root, configFile: false, publicDir: false, build: { outDir: 'public' },
    preview: { host: '127.0.0.1', port: 0 },
  })
  t.after(() => site.close())
  const url = site.resolvedUrls.local[0]

  for (const name of selected) {
    assert.ok(Object.hasOwn(engines, name), 'Choose chromium, firefox or webkit')
    await t.test(name, async t => {
      const browser = await engines[name].launch({
        executablePath: process.env[name.toUpperCase() + '_PATH'],
        ...(name === 'chromium' && { chromiumSandbox: true }),
      })
      t.after(() => browser.close())
      t.diagnostic(name + ' ' + browser.version())
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      const slider = page.getByRole('slider')
      const retry = page.getByRole('button', { name: 'Try again' })
      const output = page.locator('output')
      const failed = () => output.filter({ hasText: 'Could not load seating.' }).waitFor()

      // Start with a missing file. Leave the next response open until the page times out.
      let requests = 0
      let stalled
      await page.route('**/program.wasm', route => {
        requests++
        if (requests === 1) return route.fulfill({ status: 404 })
        if (requests === 2) {
          stalled = route
          return
        }
        return route.continue()
      })
      await page.goto(url)
      await failed()
      const start = await page.evaluate(() => performance.timeOrigin)
      assert.ok(await slider.isDisabled())
      await retry.press('Enter')
      await output.filter({ hasText: 'Loading…' }).waitFor()
      assert.ok(await retry.isDisabled())
      assert.ok(await slider.isDisabled())
      await failed()
      assert.equal(requests, 2)
      await stalled.abort()
      assert.ok(await retry.evaluate(button => button === document.activeElement))
      await retry.press('Enter')
      await output.filter({ hasText: 'One row' }).waitFor()
      assert.ok(await retry.isHidden())
      assert.ok(await slider.evaluate(input => input === document.activeElement))
      await page.keyboard.press('ArrowRight')
      await output.filter({ hasText: 'Two rows' }).waitFor()
      assert.equal(await slider.inputValue(), '5')
      assert.equal(await page.evaluate(() => performance.timeOrigin), start)
      assert.equal(requests, 3)

      // Unlike Wasm, a failed module import can be cached until reload.
      await page.route('**/blasto.mjs', route => route.abort())
      await page.reload()
      await output.filter({ hasText: 'Reload the page' }).waitFor()
      assert.ok(await retry.isHidden())
      assert.ok(await slider.isDisabled())
      assert.equal(requests, 3)
      await page.unroute('**/blasto.mjs')
      await page.reload()
      await output.filter({ hasText: 'One row' }).waitFor()
      assert.ok(await slider.isEnabled())
      assert.equal(requests, 4)
      assert.deepEqual(errors, [])
    })
  }
})
