import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import type { BrowserType, Page } from 'playwright'
import { openStudio } from './server.mts'

async function reserve(page: Page) {
  const result = page.waitForResponse(r => r.url().endsWith('/api/book'))
  await page.getByRole('button', { name: 'Reserve table' }).click()
  return (await result).status()
}

async function assertNoChoice(page: Page) {
  assert.equal(await page.locator('#times [aria-pressed=true]').count(), 0)
  assert.ok(await page.getByRole('button', { name: 'Reserve table' }).isDisabled())
  assert.ok(await page.getByLabel('Group size').isDisabled())
}

async function checkBooking(t: TestContext, engine: BrowserType) {
  const dir = mkdtempSync(join(tmpdir(), 'workshop-'))
  const app = await openStudio(join(dir, 'browser.sqlite'))
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
    ...(engine === chromium ? { chromiumSandbox: true } : {}),
  })
  t.diagnostic(engine.name() + ' ' + browser.version())
  try {
    const pages = [await browser.newPage(), await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true })]
    const errors: string[] = []
    await Promise.all(pages.map(async (page, i) => {
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(app.url)
      await page.getByRole('status').filter({ hasText: 'Choose a time' }).waitFor()
      await assertNoChoice(page)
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
      await assertNoChoice(page)
      await page.reload()
      const taken = page.getByRole('button', { name: '11:00 AM Booked by ' + winner })
      await taken.waitFor()
      assert.equal(await taken.isDisabled(), true)
      await assertNoChoice(page)
    }
    const page = pages[1]
    const morning = page.getByRole('button', { name: /9:00 AM/ })
    await morning.tap()
    assert.ok(await page.locator('#reserve').isEnabled())
    await page.route('**/api/sessions', route => route.abort(), { times: 1 })
    const refresh = page.getByRole('button', { name: 'Refresh' })
    await refresh.click()
    await page.getByRole('status').filter({ hasText: 'Could not load times' }).waitFor()
    await assertNoChoice(page)
    await refresh.click()
    await morning.waitFor()
    await assertNoChoice(page)

    // Both guests select the afternoon. A normal refresh keeps the time and size.
    for (const tab of pages) {
      await tab.getByRole('button', { name: /2:00 PM/ }).click()
      await tab.getByLabel('Group size').selectOption('5')
    }
    await page.getByLabel('Demo guest').selectOption('Owen')
    await refresh.tap()
    await page.getByRole('button', { name: 'Refresh', disabled: false }).waitFor()
    assert.equal(await page.getByRole('button', { pressed: true }).getAttribute('value'), '3')
    assert.equal(await page.getByLabel('Group size').inputValue(), '5')

    // Save the table, then interrupt only the response.
    let saved: number | undefined
    let submitted: unknown
    await page.route('**/api/book', async route => {
      submitted = route.request().postDataJSON()
      saved = (await route.fetch()).status()
      await route.abort()
    }, { times: 1 })
    await page.getByRole('button', { name: 'Reserve table' }).tap()
    await page.getByRole('status').filter({ hasText: 'Could not confirm' }).waitFor()
    assert.deepEqual(submitted, { slot: 3, guest: 'Owen', people: 5 })
    assert.equal(saved, 201)
    await assertNoChoice(page)
    const other = pages[0]
    await other.getByRole('button', { name: 'Refresh' }).click()
    for (const tab of pages) {
      await tab.getByRole('button', { name: '2:00 PM Booked by Owen' }).waitFor()
      await assertNoChoice(tab)
      assert.ok(await tab.getByRole('button', { name: /9:00 AM/ }).isEnabled())
    }

    // An interrupted request may also leave the table open. Recheck before retrying.
    await morning.tap()
    await page.route('**/api/book', route => route.abort(), { times: 1 })
    await page.getByRole('button', { name: 'Reserve table' }).tap()
    await page.getByRole('status').filter({ hasText: 'Could not confirm' }).waitFor()
    await assertNoChoice(page)
    assert.ok(await morning.isEnabled())
    await morning.tap()
    assert.equal(await reserve(page), 201)
    await page.getByRole('status').filter({ hasText: 'Confirmed for' }).waitFor()
    await refresh.tap()
    await page.getByRole('status').filter({ hasText: 'All tables are booked.' }).waitFor()
    await assertNoChoice(page)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}

for (const name of (process.env.BLASTO_TEST_BROWSERS ?? 'chromium').split(',')) {
  const engine = [chromium, firefox, webkit].find(engine => engine.name() === name)
  if (!engine) throw new Error('Choose chromium, firefox or webkit')
  test(name + ' keeps one winner and never selects another time', { timeout: 90000 },
    t => checkBooking(t, engine))
}
