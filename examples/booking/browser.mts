import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { openStudio } from './server.mts'

async function reserve(page: Page) {
  const result = page.waitForResponse(r => r.url().endsWith('/api/book'))
  await page.getByRole('button', { name: 'Reserve table' }).click()
  return (await result).status()
}

test('two guests see one confirmation and one conflict for the same time', { timeout: 90000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'workshop-'))
  const app = await openStudio(join(dir, 'browser.sqlite'))
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const pages = [await browser.newPage(), await browser.newPage({ viewport: { width: 360, height: 800 } })]
    const errors: string[] = []
    await Promise.all(pages.map(async (page, i) => {
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(app.url)
      await page.getByRole('button', { name: /11:00 AM/ }).click()
      await page.getByLabel('Demo guest').selectOption(i ? 'Owen' : 'Maya')
      await page.getByLabel('Group size').selectOption('3')
    }))
    const results = await Promise.all(pages.map(reserve))
    assert.deepEqual([...results].sort(), [201, 409])
    const winner = results[0] === 201 ? 'Maya' : 'Owen'
    for (const [i, page] of pages.entries()) {
      const text = results[i] === 201
        ? 'Confirmed for ' + winner + ' at 11:00 AM. 6 clay blocks set aside.'
        : '11:00 AM was just booked by another guest.'
      await page.getByRole('status').filter({ hasText: text }).waitFor()
      assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true)
      await page.reload()
      const taken = page.getByRole('button', { name: '11:00 AM Booked by ' + winner })
      await taken.waitFor()
      assert.equal(await taken.isDisabled(), true)
    }
    const page = pages[1]
    await page.route('**/api/sessions', route => route.abort(), { times: 1 })
    const refresh = page.getByRole('button', { name: 'Refresh' })
    await refresh.click()
    await page.getByRole('status').filter({ hasText: 'Could not load times' }).waitFor()
    assert.equal(await page.locator('#reserve').isDisabled(), true)
    await refresh.click()
    await page.getByRole('button', { name: /9:00 AM/ }).waitFor()
    assert.equal(await page.locator('#reserve').isEnabled(), true)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
