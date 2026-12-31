import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'

const engines = { chromium, firefox, webkit }
const selected = (process.env.BLASTO_TEST_BROWSERS ?? 'chromium').split(',')
for (const name of selected) {
  if (!Object.hasOwn(engines, name)) throw new Error('Choose chromium, firefox or webkit')
}

export async function inBrowsers(t, check) {
  for (const name of selected) {
    await t.test(name, async t => {
      const browser = await engines[name].launch({
        executablePath: process.env[name.toUpperCase() + '_PATH'],
        ...(name === 'chromium' ? { chromiumSandbox: true } : {}),
      })
      t.after(() => browser.close())
      t.diagnostic(name + ' ' + browser.version())
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await check(page)
      assert.deepEqual(errors, [])
    })
  }
}
