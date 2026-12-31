import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { start } from './server.mjs'

test('changing a query limit makes the checked-in client stale', t => {
  const dir = mkdtempSync(join(tmpdir(), 'quote-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'menu.blasto')
  const menu = readFileSync('../../tools/http-client/menu.blasto', 'utf8')
  writeFileSync(file, menu.replace('extra <= 200', 'extra <= 100'))
  assert.throws(() => execFileSync(process.execPath, [
    '../../tools/http-client/generate.mjs', file, 'v2', '--check', 'menu.ts',
  ], { stdio: 'pipe' }), /Generated client is stale for v2/)
})

test('submit and cancel lunch quotes from React', { timeout: 300000 }, async t => {
  const app = await start()
  t.after(app.close)
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 360, height: 760 }, hasTouch: true })
  const errors = []
  const posts = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.method() === 'POST') posts.push([request.url(), request.postDataJSON()])
  })

  await page.goto(app.origin)
  const get = page.getByRole('button', { name: 'Get quote' })
  const status = page.getByRole('status')
  const lunches = page.getByLabel('Lunches')
  const extra = page.getByLabel('Extra cents')
  const name = page.getByLabel('Sample name')
  const expect = text => status.filter({ hasText: text }).waitFor()
  const endpoint = app.api + '/v2/menu?extra=50'

  // The browser sends JSON across two loopback origins to the compiled API.
  const response = page.waitForResponse(r => r.url() === endpoint && r.request().method() === 'POST')
  await get.tap()
  await expect('$10.50')
  await expect('Lunch for Guest')
  assert.deepEqual(posts, [[endpoint, { guests: 2 }]])
  assert.equal((await response).headers()['access-control-allow-origin'], app.origin)
  assert.deepEqual(await (await response).json(), { quote: { name: 'Guest', cents: 1050 } })

  await name.fill(' <img src=x> ')
  await name.press('Enter')
  await expect('Lunch for <img src=x>')
  assert.equal(await page.locator('img').count(), 0)
  assert.deepEqual(posts[1], [endpoint, { guests: 2, note: '<img src=x>' }])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  for (const [input, bad, good, hint] of [
    [extra, ['', '-1', '0.5', '201'], '50', '0 to 200'],
    [lunches, ['', '0', '1.5', '256'], '2', '1 to 255'],
  ]) {
    for (const value of bad) {
      await input.fill(value)
      await get.click()
      await expect(hint)
    }
    await input.fill(good)
  }
  assert.equal(posts.length, 2)

  // Hold one POST so cancellation does not depend on local network speed.
  const waiting = Promise.withResolvers()
  await page.route(endpoint, route => waiting.resolve(route), { times: 1 })
  await get.click()
  const route = await waiting.promise
  assert.ok(await get.isDisabled())
  const aborted = page.waitForEvent('requestfailed', request => request.url() === endpoint)
  await page.getByRole('button', { name: 'Cancel' }).tap()
  await expect('Request cancelled.')
  await route.continue()
  await aborted

  await page.route(endpoint, route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': app.origin },
    json: { quote: { name: 'Guest', cents: '1050' } },
  }), { times: 1 })
  await get.click()
  await expect('Quote unavailable')
  await extra.fill('200')
  await lunches.fill('3')
  await name.fill('Ann')
  await get.click()
  await expect('Lunch for Ann')
  await expect('$17.00')
  assert.deepEqual(errors, [])
})
