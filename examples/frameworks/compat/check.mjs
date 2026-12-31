// Exercise only the production files built by examples/frameworks.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? Object.keys(engines) : process.argv.slice(2)
for (const name of selected) {
  if (!Object.hasOwn(engines, name)) throw new Error('Choose chromium, firefox or webkit')
}

const apps = ['react', 'vue', 'svelte', 'next'].map(app => {
  const root = resolve(import.meta.dirname, '..', app)
  const outDir = app === 'next' ? 'out' : 'dist'
  if (!existsSync(resolve(root, outDir, 'index.html'))) {
    throw new Error(`Missing ${app}/${outDir}/index.html. Run npm run build in examples/frameworks first.`)
  }
  return { app, root, outDir }
})

async function check(page, url, touch) {
  page.setDefaultTimeout(30000)
  const errors = []
  const modules = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (new URL(response.url()).pathname.endsWith('.wasm')) {
      modules.push([new URL(response.url()).origin, response.status()])
    }
  })

  // Routing disables the cache. Check a fresh Wasm request on each load.
  let missing = false
  await page.route('**/*.wasm', route => missing
    ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Missing' })
    : route.continue())
  const slider = page.getByRole('slider', { name: /Guests/ })
  const output = page.locator('output')
  async function expect(count, rows) {
    await page.getByRole('slider', { name: 'Guests: ' + count, exact: true }).waitFor()
    await output.filter({ hasText: rows }).waitFor()
    assert.equal(await slider.inputValue(), String(count))
    assert.equal(await output.innerText(), rows)
    assert.ok(await slider.isEnabled())
  }

  await page.goto(url)
  await expect(4, 'One row')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  for (const [key, count, rows] of [
    ['ArrowRight', 5, 'Two rows'],
    ['End', 8, 'Two rows'],
    ['Home', 1, 'One row'],
  ]) {
    if (touch) {
      // Tap a point on the real 1–8 track. Leave a small inset at each end.
      const { width, height } = await slider.boundingBox()
      const x = Math.max(4, Math.min(width - 4, width * (count - 1) / 7))
      await slider.tap({ position: { x, y: height / 2 } })
    } else {
      await slider.press(key)
    }
    await expect(count, rows)
  }
  assert.deepEqual(modules, [[url, 200]])

  missing = true
  await page.reload()
  await output.filter({ hasText: 'Could not load seating.' }).waitFor()
  assert.ok(await slider.isDisabled())
  missing = false
  await page.reload()
  await expect(4, 'One row')
  assert.deepEqual(modules, [[url, 200], [url, 404], [url, 200]])
  assert.deepEqual(errors, [])
}

for (const name of selected) {
  test(name, async t => {
    const browser = await engines[name].launch({
      executablePath: process.env[name.toUpperCase() + '_PATH'],
    })
    t.after(() => browser.close())
    t.diagnostic(name + ' ' + browser.version())
    for (const { app, root, outDir } of apps) {
      await t.test(app, async t => {
        const server = await preview({
          configFile: false,
          publicDir: false,
          root,
          build: { outDir },
          preview: { host: '127.0.0.1', port: 0 },
        })
        t.after(() => server.close())
        const url = 'http://127.0.0.1:' + server.httpServer.address().port
        for (const touch of [false, true]) {
          await t.test(touch ? 'touch' : 'keyboard', async t => {
            const page = await browser.newPage(touch ? {
              viewport: { width: 390, height: 844 },
              hasTouch: true,
              // Playwright supports touch in Firefox but not its mobile flag.
              isMobile: name !== 'firefox',
            } : {})
            t.after(() => page.close())
            await check(page, url, touch)
          })
        }
      })
    }
  })
}
