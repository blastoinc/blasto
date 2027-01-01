// Serve exported files directly from disk through Playwright. No Expo server.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'

const files = new Map()
for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (file.isFile()) {
    const path = join(file.parentPath, file.name)
    files.set('/' + relative('dist', path).split(sep).join('/'), path)
  }
}
assert.ok(files.has('/index.html'), 'Run npm run build first')

const origin = 'https://restaurant.test'
const engines = { chromium, firefox, webkit }
const engine = process.argv[2] || 'chromium'
assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')
const browser = await engines[engine].launch({
  executablePath: process.env[engine.toUpperCase() + '_PATH'],
  ...(engine === 'chromium' && { chromiumSandbox: true }),
})
console.log(engine, browser.version())
try {
  for (const width of [320, 1024]) {
    const touch = width === 320
    const page = await browser.newPage({
      viewport: { width, height: 740 }, hasTouch: touch, serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const path = files.get(url.pathname === '/' ? '/index.html' : url.pathname)
      if (url.origin === origin && path) return route.fulfill({ path })
      errors.push(url.href)
      return route.abort()
    })

    const button = name => page.getByRole('button', { name, exact: true })
    const choose = name => touch ? button(name).tap() : button(name).press('Enter')
    const visible = text => page.getByText(text, { exact: true }).waitFor()
    const party = count => count === 1 ? '1 guest' : count + ' guests'
    const message = 'OpenTable would confirm your reservation. This preview makes no booking.'
    async function checkPreview(open) {
      const toggle = button(open ? 'Close preview' : 'Reserve')
      await toggle.waitFor()
      assert.equal(await toggle.getAttribute('aria-expanded'), String(open))
      assert.equal(await toggle.getAttribute('aria-controls'), open ? 'booking-preview' : null)
      if (open) {
        await visible(message)
        assert.equal(await page.locator('#booking-preview').textContent(), message)
      } else {
        assert.equal(await page.getByText(message).count(), 0)
      }
    }
    async function checkChoices(day, guests, link) {
      const active = page.getByRole('button', { pressed: true })
      const inactive = page.locator('[aria-pressed="false"]')
      const price = day === 'Tonight' ? 98 : 100
      await visible('Food subtotal $' + price * guests)
      assert.deepEqual(await active.allTextContents(), [day, party(guests), link])
      assert.equal(await inactive.count(), 9)
    }
    await page.goto(origin)
    await visible('Alder & Ember')
    await visible('Charred asparagus')
    await visible('$16')
    await checkChoices('Tonight', 2, 'Verified')
    await page.context().setOffline(true)
    await checkPreview(false)
    await choose('Reserve')
    await checkPreview(true)
    await choose('6 guests')
    await checkChoices('Tonight', 6, 'Verified')
    await checkPreview(false)
    await choose('Reserve')
    await checkPreview(true)
    await choose('Tomorrow')
    await visible('Wild mushrooms')
    await visible('$18')
    await visible('Dinner · 5 – 10 pm')
    await checkChoices('Tomorrow', 6, 'Verified')
    await checkPreview(false)
    for (const label of ['Changed', 'Removed', 'Missing']) {
      await choose('Verified')
      await checkPreview(false)
      await choose('Reserve')
      await checkPreview(true)
      await choose(label)
      await visible('Booking link unavailable')
      await checkChoices('Tomorrow', 6, label)
      assert.equal(await button('Reserve').count(), 0)
      assert.equal(await button('Close preview').count(), 0)
      assert.equal(await page.getByText(message).count(), 0)
      await visible('Wild mushrooms')
    }
    for (const day of ['Tomorrow', 'Tonight']) {
      await choose(day)
      for (let count = 1; count <= 6; count++) {
        await choose(party(count))
        await checkChoices(day, count, 'Missing')
        assert.equal(await button('Reserve').count(), 0)
      }
    }
    await choose('Verified')
    await visible('Charred asparagus')
    await visible('$16')
    await checkPreview(false)
    await choose('Reserve')
    await checkPreview(true)
    // Space closes the same focused button that Enter opened.
    if (touch) await choose('Close preview')
    else await page.keyboard.press('Space')
    await checkPreview(false)
    if (!touch) assert.ok(await button('Reserve').evaluate(node => node === document.activeElement))
    await checkChoices('Tonight', 6, 'Verified')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Expo Web checked all 12 subtotals at ' + width + 'px with ' + (touch ? 'touch' : 'keyboard'))
  }
} finally {
  await browser.close()
}
