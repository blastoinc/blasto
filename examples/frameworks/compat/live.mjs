import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

// Each starter group supplies its own Vite and Playwright installation.
export function liveChecks({ project, starters, createServer, engines, servers = {} }) {
  const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)
  for (const name of selected) {
    if (!Object.hasOwn(engines, name)) throw new Error('Choose chromium, firefox or webkit')
    for (const starter of Object.keys(starters)) {
      // A nested copy can find npm packages above its root. Also start the
      // real app, where node_modules is *below* the shared Vite root.
      if (name === 'chromium') {
        test('start ' + starter + ' from the checkout', { timeout: 180000 }, t => check(name, starter, t))
      }
      test(name + ' keeps the ' + starter + ' guest count', { timeout: 300000 }, async t => {
        const root = await mkdtemp(resolve('.build-live-'))
        try {
          await check(name, starter, t, root)
        } finally {
          await rm(root, { recursive: true, force: true })
        }
      })
    }
  }

  async function check(name, starter, t, root) {
    const source = await readFile('../browser/client/rows.blasto', 'utf8')
    let rule
    if (root) {
      await mkdir(join(root, 'browser/client'), { recursive: true })
      const entry = servers[starter]?.entry ?? 'index.html'
      const files = [entry, ...starters[starter]].map(file => project + '/' + starter + '/' + file)
      for (const file of [...files, 'frameworks/live.js', project + '/style.css']) {
        const target = join(root, file)
        await mkdir(dirname(target), { recursive: true })
        await copyFile(join('..', file), target)
      }
      rule = join(root, 'browser/client/rows.blasto')
      await writeFile(rule, source)
    }

    let server, browser
    try {
      if (servers[starter]?.start) {
        server = await servers[starter].start(root)
      } else {
        server = await createServer({
          ...(root && { root }), configFile: starter + '/vite.live.mjs', server: { port: 0 }, logLevel: 'silent',
        })
        await server.listen()
      }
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
      if (!rule) return
      await page.evaluate(() => { globalThis.originalPage = true })

      const wider = source.replace('people <= 4', 'people <= 5')
        .replace('seating(5) === "Two rows"', 'seating(5) === "One row"')
      await writeFile(rule, wider)
      await expect(5, 'One row')
      assert.equal(await page.evaluate(() => globalThis.originalPage), true)

      // A rejected edit leaves the last working calculation in place.
      await writeFile(rule, source.replace('people <= 4', 'people <= missing'))
      const notice = page.locator(servers[starter]?.notice ?? 'vite-error-overlay')
      await notice.waitFor({ state: 'attached' })
      await slider.press('ArrowRight')
      await expect(6, 'Two rows')
      await slider.press('ArrowLeft')
      await expect(5, 'One row')
      await writeFile(rule, source)
      await notice.waitFor({ state: 'detached' })
      await expect(5, 'Two rows')
      assert.equal(await page.evaluate(() => globalThis.originalPage), true)
    } finally {
      await browser?.close()
      await server?.close()
    }
  }
}
