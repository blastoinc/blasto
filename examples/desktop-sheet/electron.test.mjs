import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { _electron as electron } from 'playwright'
import { checkEdits } from './exercise.mjs'

test('the sandboxed Electron window runs only the local sheet', { timeout: 90000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'stemline-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const start = () => electron.launch({
    args: ['--user-data-dir=' + dir, '.'], chromiumSandbox: true, timeout: 30000,
  })
  const app = await start()
  try {
    const page = await app.firstWindow()
    await page.waitForURL('sheet://local/index.html')
    const flags = await app.evaluate(({ BrowserWindow }) => {
      const prefs = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
      return [prefs.sandbox, prefs.contextIsolation, prefs.nodeIntegration, prefs.webSecurity]
    })
    assert.deepEqual(flags, [true, true, false, true])
    assert.equal(await page.evaluate(() => [typeof process, typeof require, typeof Buffer].join(',')),
      'undefined,undefined,undefined')
    assert.equal(await page.evaluate(async () => (await fetch('./main.mjs')).status), 404)
    assert.equal(await page.evaluate(() => window.open('./index.html') === null), true)
    await checkEdits(page)
    assert.equal(app.windows().length, 1)
  } finally {
    await app.close()
  }
  // Restoring the sample did not save over the local sheet.
  const reopened = await start()
  try {
    const page = await reopened.firstWindow()
    await page.locator('#save:enabled').waitFor()
    assert.equal(await page.locator('#amount').textContent(), '$237.59')
    assert.equal(await page.locator('#state').textContent(), 'Saved locally')
  } finally {
    await reopened.close()
  }
})
