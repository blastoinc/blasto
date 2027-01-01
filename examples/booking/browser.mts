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

async function openWorkshop(t: TestContext, engine: BrowserType) {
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
  return { browser, app }
}

async function checkReplies(t: TestContext, engine: BrowserType) {
  const { browser, app } = await openWorkshop(t, engine)
  try {
    const page = await browser.newPage()
    const status = page.getByRole('status')
    const retry = page.getByRole('button', { name: 'Retry confirmation for 9:00 AM' })
    const posts: string[] = []
    page.on('request', request => {
      if (request.method() === 'POST') posts.push(request.headers()['idempotency-key'])
    })
    await page.goto(app.url)
    await page.getByRole('button', { name: /9:00 AM/ }).click()
    const changes = [
      { guest: 'Owen' }, { slot: 2 }, { people: 1 }, { blocks: 6 }, { createdAt: null },
      { confirmation: '1' }, { confirmation: 1.5 }, { confirmation: 2 ** 53 },
    ]
    // Change only the reply. The original table and receipt stay in SQLite.
    for (const [index, change] of changes.entries()) {
      await page.route('**/api/book', async route => {
        const response = await route.fetch()
        await route.fulfill({ response, json: { ...await response.json(), ...change } })
      }, { times: 1 })
      const result = page.waitForResponse(r => r.url().endsWith('/api/book'))
      await (index === 0 ? page.locator('#reserve') : retry).click()
      assert.equal((await result).status(), index === 0 ? 201 : 200)
      await page.locator('#refresh:enabled').waitFor()
      assert.match(await status.innerText(), /Could not confirm/)
      assert.ok(await retry.isEnabled())
      await assertNoChoice(page)
    }

    // Leave a schedule read and the reply to a saved reservation pending.
    const other = await browser.newPage()
    await other.route('**/api/sessions', () => {}, { times: 1 })
    await other.goto(app.url)
    await page.route('**/api/book', () => {}, { times: 1 })
    await retry.click()
    await Promise.all([
      other.getByRole('status').filter({ hasText: 'Could not load times' }).waitFor({ timeout: 16000 }),
      page.locator('#retry:enabled').waitFor({ timeout: 16000 }),
    ])
    await other.getByRole('button', { name: 'Refresh' }).click()
    await other.getByRole('button', { name: '9:00 AM Booked by Maya' }).waitFor()
    await assertNoChoice(other)
    assert.match(await status.innerText(), /Could not confirm/)
    assert.equal(posts.length, changes.length + 1)
    await page.reload()
    await retry.click()
    await status.filter({ hasText: 'Confirmed for Maya at 9:00 AM. 4 clay blocks set aside. Confirmation #1.' }).waitFor()
    assert.ok(posts[0])
    assert.deepEqual(posts, Array(changes.length + 2).fill(posts[0]))
    assert.ok(await retry.isHidden())
  } finally {
    await browser.close()
  }
}

async function checkBooking(t: TestContext, engine: BrowserType) {
  const { browser, app } = await openWorkshop(t, engine)
  try {
    const phone = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true })
    const pages = [await browser.newPage(), await phone.newPage()]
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
    let key: string | undefined
    let receipt: unknown
    await page.route('**/api/book', async route => {
      submitted = route.request().postDataJSON()
      key = route.request().headers()['idempotency-key']
      const response = await route.fetch()
      saved = response.status()
      receipt = await response.json()
      await route.abort()
    }, { times: 1 })
    await page.getByRole('button', { name: 'Reserve table' }).tap()
    await page.getByRole('status').filter({ hasText: 'Could not confirm' }).waitFor()
    assert.deepEqual(submitted, { slot: 3, guest: 'Owen', people: 5 })
    assert.equal(saved, 201)
    assert.ok(key)
    await assertNoChoice(page)
    const other = pages[0]
    await other.getByRole('button', { name: 'Refresh' }).click()
    for (const tab of pages) {
      await tab.getByRole('button', { name: '2:00 PM Booked by Owen' }).waitFor()
      await assertNoChoice(tab)
      assert.ok(await tab.getByRole('button', { name: /9:00 AM/ }).isEnabled())
    }

    // A guest in another tab has no request ID, even with the same details.
    const retry = page.getByRole('button', { name: 'Retry confirmation for 2:00 PM' })
    assert.ok(await other.locator('#retry').isHidden())
    assert.ok(await retry.isEnabled())
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true)
    let posts = 0
    page.on('request', request => {
      if (request.method() === 'POST') posts++
    })
    await page.route('**/api/sessions', route => route.abort(), { times: 1 })
    await page.reload()
    await page.getByRole('status').filter({ hasText: 'Could not load times' }).waitFor()
    assert.ok(await page.locator('#retry').isHidden())
    await assertNoChoice(page)
    await refresh.tap()
    await morning.waitFor()
    assert.ok(await retry.isVisible())
    assert.equal(await page.getByLabel('Demo guest').inputValue(), 'Owen')
    await assertNoChoice(page)
    const fresh = await phone.newPage()
    await fresh.goto(app.url)
    await fresh.getByRole('button', { name: '2:00 PM Booked by Owen' }).waitFor()
    assert.ok(await fresh.locator('#retry').isHidden())
    await fresh.close()
    assert.equal(posts, 0)
    const response = page.waitForResponse(r => r.url().endsWith('/api/book'))
    await retry.tap()
    const replay = await response
    assert.equal(replay.status(), 200)
    assert.equal(replay.request().headers()['idempotency-key'], key)
    assert.deepEqual(replay.request().postDataJSON(), submitted)
    assert.deepEqual(await replay.json(), receipt)
    await page.getByRole('status').filter({ hasText: 'Confirmation #2.' }).waitFor()
    assert.equal(posts, 1)
    await page.reload()
    await morning.waitFor()
    await assertNoChoice(page)
    assert.ok(await page.locator('#retry').isHidden())

    // Another tab submits the same name and group size, but never reaches the server.
    await other.getByRole('button', { name: /9:00 AM/ }).click()
    await other.getByLabel('Demo guest').selectOption('Owen')
    await other.route('**/api/book', route => route.abort(), { times: 1 })
    await other.getByRole('button', { name: 'Reserve table' }).click()
    await other.getByRole('status').filter({ hasText: 'Could not confirm' }).waitFor()
    assert.ok(await other.locator('#retry').isHidden())

    // An interrupted request may also leave the table open. Recheck before retrying.
    await page.getByLabel('Demo guest').selectOption('Owen')
    await morning.tap()
    await page.route('**/api/book', route => route.abort(), { times: 1 })
    await page.getByRole('button', { name: 'Reserve table' }).tap()
    await page.getByRole('status').filter({ hasText: 'Could not confirm' }).waitFor()
    await assertNoChoice(page)
    assert.ok(await page.locator('#retry').isHidden())
    assert.ok(await morning.isEnabled())
    await morning.tap()
    assert.equal(await reserve(page), 201)
    await page.getByRole('status').filter({ hasText: 'Confirmed for' }).waitFor()
    await other.reload()
    const conflict = other.waitForResponse(r => r.url().endsWith('/api/book'))
    await other.getByRole('button', { name: 'Retry confirmation for 9:00 AM' }).click()
    assert.equal((await conflict).status(), 409)
    await other.getByRole('status').filter({ hasText: 'just booked by another guest' }).waitFor()
    await other.reload()
    await other.getByRole('status').filter({ hasText: 'All tables are booked.' }).waitFor()
    await assertNoChoice(other)
    assert.ok(await other.locator('#retry').isHidden())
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
  test(name + ' recovers from inconsistent receipts and stalled requests', { timeout: 60000 },
    t => checkReplies(t, engine))
}
