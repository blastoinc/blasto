import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import blasto from './index.mjs'

const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'

test('update captured calculations and reload for a changed signature', { timeout: 300000 },
  t => checkEdits(t))
test('event mode keeps the old API through failed builds and downloads', { timeout: 300000 },
  t => checkEdits(t, 'event'))

async function checkEdits(t, hotErrors) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'blasto hmr ')))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'lib'))
  const unit = value => writeFile(join(root, 'lib/unit.blasto'),
    `export function unit(): u32 { return ${value}; }`)
  const entry = (fee, width = 'u8') => writeFile(join(root, 'price.blasto'), `
    import { unit } from "./lib/unit.blasto";
    export function price(count: u32): u32 { return unit() * count + ${fee}; }
    export function extra(): ${width} { return ${fee}; }
    function main(): void {}
  `)
  await unit(4)
  await entry(0)
  await writeFile(join(root, 'index.html'), `
    <input value="3">
    <button>Calculate</button>
    <output></output>
    <script type="module" src="./main.js"></script>
  `)
  await writeFile(join(root, 'main.js'), `
    import { price, extra } from './price.blasto'
    const input = document.querySelector('input')
    const output = document.querySelector('output')
    // Save both functions before the first edit, like a component callback.
    const quote = price
    const fee = extra
    function render() {
      output.textContent = quote(Number(input.value)) + '/' + fee()
    }
    document.querySelector('button').onclick = render
    render()
    if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', render)
  `)
  const server = await createServer({
    root, configFile: false, logLevel: 'silent', base: '/shop/',
    plugins: [blasto({ compiler, modules: { 'price.blasto': ['price', 'extra'] },
      declarations: true, hotErrors, loadTimeoutMs: 3000 })],
    optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: 0 },
  })
  try {
    await server.listen()
    const browser = await chromium.launch({ chromiumSandbox: true, executablePath: process.env.CHROMIUM_PATH })
    try {
      const page = await browser.newPage()
      page.setDefaultTimeout(60000)
      const expect = text => page.waitForFunction(value => document.querySelector('output')?.textContent === value, text)
      const url = server.resolvedUrls.local[0]
      const wasm = target => target.pathname.endsWith('.wasm') && !target.searchParams.has('url')
      const missing = route => route.fulfill({ status: 404 })
      await page.addInitScript(() => {
        globalThis.events = []
        for (const name of ['blasto:error', 'blasto:recovered']) {
          window.addEventListener(name, e => globalThis.events.push([e.type, e.detail]))
        }
      })
      const events = () => page.evaluate(() => globalThis.events)
      const failed = ['blasto:error', 'price.blasto']
      const recovered = ['blasto:recovered', 'price.blasto']
      if (hotErrors === 'event') {
        // No prior API on first load. The importing app still gets the error.
        await page.route(wasm, missing, { times: 1 })
        const error = page.waitForEvent('pageerror')
        await page.goto(url)
        assert.match((await error).message, /HTTP 404/)
        assert.deepEqual(await events(), [])
      }
      await page.goto(url)
      await expect('12/0')
      const input = page.locator('input')
      await input.fill('5')
      await page.locator('button').click()
      await expect('20/0')
      await page.evaluate(() => { globalThis.originalPage = true })

      await unit(6)
      await expect('30/0')
      await entry(2)
      await expect('32/2')
      assert.equal(await page.evaluate(() => globalThis.originalPage), true)
      assert.equal(await input.inputValue(), '5')

      // A failed compilation must not replace the last working calculation.
      await unit('missing')
      if (hotErrors === 'event') {
        await page.waitForFunction(() => globalThis.events.length === 1)
      } else {
        await page.waitForSelector('vite-error-overlay', { state: 'attached' })
      }
      // Exercise the handler underneath the overlay before fixing the source.
      await page.evaluate(() => {
        document.querySelector('input').value = '6'
        document.querySelector('button').click()
      })
      await expect('38/2')
      await unit(7)
      await expect('44/2')
      assert.equal(await page.evaluate(() => globalThis.originalPage), true)

      if (hotErrors === 'event') {
        assert.deepEqual(await events(), [failed, recovered])
        // Even an incompatible signature cannot trigger a reload until it loads.
        await page.route(wasm, missing, { times: 1 })
        await entry(1, 'u16')
        await page.waitForFunction(() => globalThis.events.length === 3)
        await input.fill('4')
        await page.locator('button').click()
        await expect('30/2')

        let stalled
        await page.route(wasm, route => { stalled = route }, { times: 1 })
        await entry(1)
        await page.waitForFunction(() => globalThis.events.length === 4)
        await stalled.abort()
        assert.deepEqual(await events(), [failed, recovered, failed, failed])
        await entry(3)
        await expect('31/3')
        assert.deepEqual(await events(), [failed, recovered, failed, failed, recovered])
        assert.equal(await page.evaluate(() => globalThis.originalPage), true)
        assert.equal(await input.inputValue(), '4')
      } else {
        assert.deepEqual(await events(), [])
      }

      // TypeScript spells both u8 and u16 as number. The Wasm contract differs.
      await entry(2, 'u16')
      await expect('23/2')
      assert.equal(await page.evaluate(() => globalThis.originalPage), undefined)
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}
