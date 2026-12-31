import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { openDashboard } from './server.mjs'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  for (const width of [320, 1200]) {
    let now = 0
    const app = await openDashboard(() => now)
    const touch = width === 320
    try {
      const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: touch })
      const errors = []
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
      await choose('Previous week')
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

      // Spend the remaining five reads in Spruce's actual server budget.
      for (let i = 0; i < 5; i++) {
        const result = await page.request.get(app.url + '/api/usage?workspace=spruce&week=latest')
        assert.equal(result.status(), 200)
      }
      await choose('Latest week')
      await status('Try again in 10 seconds.')
      assert.equal(await page.locator('#report').isVisible(), false)
      now = 10000
      await choose('Try again')
      await status('Spruce Labs · Nov 2')
      await visible('price', '$8.00')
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
} finally {
  await browser.close()
}
