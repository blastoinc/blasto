import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, firefox, webkit } from 'playwright'
import { openDashboard } from './server.mjs'

async function checkDashboard(browser) {
  for (const width of [320, 1200]) {
    let now = 0
    const app = await openDashboard(() => now)
    const touch = width === 320
    try {
      const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: touch })
      const errors = []
      let reads = 0
      page.on('request', request => {
        if (request.url().includes('/api/usage?')) reads++
      })
      await page.clock.install({ time: new Date('2026-11-08T12:00:00Z') })
      page.on('pageerror', error => errors.push(error.message))
      const status = text => page.getByRole('status').filter({ hasText: text }).waitFor()
      const choose = name => {
        const button = page.getByRole('button', { name })
        return touch ? button.tap() : button.press('Enter')
      }
      const visible = async (id, text) => {
        const item = page.locator('#' + id)
        assert.ok(await item.isVisible())
        assert.equal(await item.textContent(), text)
      }
      await page.goto(app.url)
      await status('Harbor Studio · Nov 2')
      await visible('used', '780')
      await visible('percent', '78%')
      await visible('remaining', '220')
      assert.equal(await page.getByRole('listitem').count(), 7)
      // A successful HTTP reply can still give the wrong estimate. Keep
      // the report hidden until the selected week's real reply arrives.
      const daily = [1, 2, 3, 4, 5, 6, 7]
      const totals = { used: 28, remaining: 2, extra: 0, cents: 0, percent: 93 }
      let action = 'Previous week'
      for (const change of [{ cents: 12345 }, { used: 29 }, { remaining: 3 }, { extra: 1 }, { percent: 94 }]) {
        const json = { workspace: 'harbor', week: 'previous', daily, included: 30, totals: { ...totals, ...change } }
        await page.route('**/api/usage?workspace=harbor&week=previous', route => route.fulfill({ json }), { times: 1 })
        await choose(action)
        await status('Usage is unavailable.')
        assert.ok(await page.locator('#report').isHidden())
        await visible('retry', 'Try again')
        action = 'Try again'
      }
      await choose('Try again')
      await status('Harbor Studio · Oct 26')
      await visible('used', '1,000')
      await visible('price', '$0.00')
      const workspace = page.getByLabel('Workspace')
      if (touch) await workspace.selectOption('spruce')
      else await workspace.press('ArrowDown')
      await status('Spruce Labs · Oct 26')
      await visible('used', '0')
      await visible('remaining', '600')
      await choose('Latest week')
      await status('Spruce Labs · Nov 2')
      await visible('extra', '100')
      await visible('price', '$8.00')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

      // A failed request must clear the old workspace's estimate.
      await page.route(/\/api\/usage\?/, route => route.fulfill({ status: 503 }), { times: 1 })
      await choose('Previous week')
      await status('Usage is unavailable.')
      assert.equal(await page.locator('#report').isVisible(), false)
      await choose('Try again')
      await status('Spruce Labs · Oct 26')
      await visible('price', '$0.00')

      await page.clock.pauseAt(new Date('2026-11-08T12:01:00Z'))
      // Spend the remaining five reads in Spruce's actual server budget.
      for (let i = 0; i < 5; i++) {
        const result = await page.request.get(app.url + '/api/usage?workspace=spruce&week=latest')
        assert.equal(result.status(), 200)
      }
      await choose('Latest week')
      const retry = page.locator('#retry')
      await status('Too many requests. Please wait.')
      assert.ok(await page.locator('#report').isHidden())
      assert.ok(await retry.isDisabled())
      await visible('retry', 'Try again in 10 seconds')
      const limited = reads

      // A week change shares the wait. Harbor still has its own budget.
      await page.clock.fastForward(3000)
      await choose('Previous week')
      await visible('retry', 'Try again in 7 seconds')
      assert.equal(reads, limited)
      await workspace.selectOption('harbor')
      await status('Harbor Studio · Oct 26')
      await page.clock.fastForward(5000)
      await visible('used', '1,000')
      assert.ok(await retry.isHidden())
      await workspace.selectOption('spruce')
      await visible('retry', 'Try again in 2 seconds')
      await choose('Latest week')
      await page.clock.fastForward(1999)
      await visible('retry', 'Try again in 1 second')
      assert.ok(await retry.isDisabled())
      now = 10000
      await page.clock.fastForward(1)
      await status('You can try again now.')
      assert.ok(await retry.isEnabled())
      assert.equal(reads, limited + 1)
      await choose('Try again')
      await status('Spruce Labs · Nov 2')
      await visible('price', '$8.00')
      assert.equal(reads, limited + 2)

      // A missing or unusable delay should never appear in the message.
      for (const headers of [{}, { 'Retry-After': 'soon' }, { 'Retry-After': '11' }]) {
        await page.route(/\/api\/usage\?/, route => route.fulfill({ status: 429, headers }), { times: 1 })
        await choose('Previous week')
        await status('Too many requests. Please try again later.')
        await visible('retry', 'Try again')
        assert.ok(await retry.isEnabled())
        assert.ok(await page.locator('#report').isHidden())
        await choose('Latest week')
        await status('Spruce Labs · Nov 2')
      }

      // Switch again before the previous week's reply arrives.
      const paused = Promise.withResolvers()
      await page.route(/\/api\/usage\?/, route => paused.resolve(route), { times: 1 })
      await choose('Previous week')
      const late = await Promise.race([paused.promise, delay(15000, null, { ref: false })])
      assert.ok(late, 'Expected a request for the previous week')
      await status('Loading usage')
      assert.equal(await page.locator('#report').isVisible(), false)
      await choose('Latest week')
      await status('Spruce Labs · Nov 2')
      await late.fulfill({ status: 503 })
      await visible('price', '$8.00')
      assert.deepEqual(errors, [])
      await page.close()
      console.log(width + 'px ' + (touch ? 'touch' : 'keyboard') + ' passed')
    } finally {
      await app.close()
    }
  }
}

for (const name of (process.env.BLASTO_TEST_BROWSERS ?? 'chromium').split(',')) {
  const engine = [chromium, firefox, webkit].find(engine => engine.name() === name)
  if (!engine) throw new Error('Choose chromium, firefox or webkit')
  const browser = await engine.launch({
    executablePath: process.env[name.toUpperCase() + '_PATH'],
    ...(engine === chromium ? { chromiumSandbox: true } : {}),
  })
  try {
    console.log(name, browser.version())
    await checkDashboard(browser)
  } finally {
    await browser.close()
  }
}
