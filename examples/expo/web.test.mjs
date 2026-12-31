// Serve exported files directly from disk through Playwright. No Expo server.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { chromium } from 'playwright'

const files = new Map()
for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (file.isFile()) {
    const path = join(file.parentPath, file.name)
    files.set('/' + relative('dist', path).split(sep).join('/'), path)
  }
}
assert.ok(files.has('/index.html'), 'Run npm run build first')

const origin = 'https://restaurant.test'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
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
    await page.goto(origin)
    await visible('Alder & Ember')
    await visible('Charred asparagus')
    await visible('$16')
    await page.context().setOffline(true)
    await choose('Reserve')
    await visible('OpenTable would confirm your reservation. This preview makes no booking.')
    await choose('Tomorrow')
    await visible('Wild mushrooms')
    await visible('$18')
    await visible('Dinner · 5 – 10 pm')
    assert.equal(await button('Close preview').count(), 0)
    for (const label of ['Changed', 'Removed', 'Missing']) {
      await choose('Verified')
      await choose('Reserve')
      await choose(label)
      await visible('Booking link unavailable')
      assert.equal(await button('Reserve').count(), 0)
      assert.equal(await button('Close preview').count(), 0)
      await visible('Wild mushrooms')
    }
    await choose('Tonight')
    await choose('Verified')
    await visible('Charred asparagus')
    await visible('$16')
    await choose('Reserve')
    await choose('Close preview')
    await button('Reserve').waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Expo Web passed at ' + width + 'px with ' + (touch ? 'touch' : 'keyboard'))
  }
} finally {
  await browser.close()
}
