import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { createServer } from 'vite'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)
for (const name of selected) {
  if (!Object.hasOwn(engines, name)) throw new Error('Choose chromium, firefox or webkit')
  test(name + ' edits the rule without resetting the React slider', { timeout: 300000 }, t => edit(name, t))
}

async function edit(name, t) {
  // Keep the real starter and its rule untouched. Resolve npm packages from this project.
  const root = await mkdtemp(resolve('.build-live-'))
  let server, browser
  try {
    await mkdir(join(root, 'frameworks/react'), { recursive: true })
    await mkdir(join(root, 'browser/client'), { recursive: true })
    for (const file of ['react/index.html', 'react/main.jsx', 'react/Seating.jsx', 'react/live.js', 'style.css']) {
      await copyFile(file, join(root, 'frameworks', file))
    }
    const rule = join(root, 'browser/client/rows.blasto')
    const source = await readFile('../browser/client/rows.blasto', 'utf8')
    await writeFile(rule, source)
    server = await createServer({
      root, configFile: 'react/vite.live.mjs', server: { port: 0 }, logLevel: 'silent',
    })
    await server.listen()
    browser = await engines[name].launch({
      executablePath: process.env[name.toUpperCase() + '_PATH'],
      ...(name === 'chromium' && { chromiumSandbox: true }),
    })
    t.diagnostic(name + ' ' + browser.version())
    const page = await browser.newPage()
    page.setDefaultTimeout(60000)
    const slider = page.getByRole('slider', { name: /Guests/ })
    const output = page.locator('output')
    async function expect(count, rows) {
      await output.filter({ hasText: rows }).waitFor()
      assert.equal(await output.innerText(), rows)
      assert.equal(await slider.inputValue(), String(count))
      assert.ok(await slider.isEnabled())
    }
    await page.goto(server.resolvedUrls.local[0])
    await expect(4, 'One row')
    await slider.press('ArrowRight')
    await expect(5, 'Two rows')
    await page.evaluate(() => { globalThis.originalPage = true })

    const wider = source.replace('people <= 4', 'people <= 5')
      .replace('seating(5) === "Two rows"', 'seating(5) === "One row"')
    await writeFile(rule, wider)
    await expect(5, 'One row')
    assert.equal(await page.evaluate(() => globalThis.originalPage), true)

    // A rejected edit leaves the last working calculation in place.
    await writeFile(rule, source.replace('people <= 4', 'people <= missing'))
    await page.locator('vite-error-overlay').waitFor({ state: 'attached' })
    await slider.press('ArrowRight')
    await expect(6, 'Two rows')
    await slider.press('ArrowLeft')
    await expect(5, 'One row')
    await writeFile(rule, source)
    await page.locator('vite-error-overlay').waitFor({ state: 'detached' })
    await expect(5, 'Two rows')
    assert.equal(await page.evaluate(() => globalThis.originalPage), true)
  } finally {
    await browser?.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
}
