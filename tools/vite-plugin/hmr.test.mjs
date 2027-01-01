import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import blasto from './index.mjs'

const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'

test('update captured calculations in place and reload for a changed signature', { timeout: 300000 }, async t => {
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
    plugins: [blasto({ compiler, modules: { 'price.blasto': ['price', 'extra'] }, declarations: true })],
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
      await page.goto(server.resolvedUrls.local[0])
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
      await page.waitForSelector('vite-error-overlay', { state: 'attached' })
      // Exercise the handler underneath the overlay before fixing the source.
      await page.evaluate(() => {
        document.querySelector('input').value = '6'
        document.querySelector('button').click()
      })
      await expect('38/2')
      await unit(7)
      await expect('44/2')
      assert.equal(await page.evaluate(() => globalThis.originalPage), true)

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
})
