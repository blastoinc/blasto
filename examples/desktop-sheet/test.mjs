import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { Blasto } from './app/kit/blasto.mjs'
import { checkEdits } from './exercise.mjs'
import { resource } from './resources.mjs'

test('the compiled module bounds row counts, quantities and prices', async () => {
  const api = await Blasto.load(await WebAssembly.compile(readFileSync('./app/kit/program.wasm')))
  const max = { bunches: 999, cents: 99999 }
  const order = api.quote(Array(6).fill(max))
  assert.equal(order.cents, 6 * 999 * 99999)
  assert.equal(order.bunches, 5994)
  assert.deepEqual(order.lines, Array(6).fill(999 * 99999))
  assert.equal(api.quote(Array(7).fill(max)).valid, false)
  assert.equal(api.quote([{ ...max, bunches: 1000 }]).valid, false)
  assert.equal(api.quote([{ ...max, cents: 100000 }]).valid, false)
  assert.throws(() => api.quote([{ ...max, cents: -1 }]))
  assert.equal(api.quote([{ bunches: 3, cents: 29 }]).cents, 87)
})

test('only renderer assets can be read', async () => {
  for (const path of ['/main.mjs', '/../package.json', '/kit/blasto.d.mts', '/index.html?extra']) {
    assert.equal(await resource(path), undefined)
  }
})

test('Chromium handles keyboard edits, validation, persistence and a missing module', { timeout: 90000 }, async t => {
  const server = createServer(async (req, res) => {
    const file = await resource(req.url)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, file.headers).end(file.body)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const browser = await chromium.launch({
    chromiumSandbox: true, executablePath: process.env.CHROMIUM_PATH,
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1060, height: 820 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html')
    await checkEdits(page)
    for (const [cell, invalid] of [['A1', ' '], ['B1', '1000'], ['B1', '-1'], ['B1', '0.6'], ['C1', '1e2'], ['C1', '1000']]) {
      await page.locator('#' + cell).fill(invalid)
      assert.equal(await page.locator('#amount').textContent(), '—')
      assert.equal(await page.locator('#save').isDisabled(), true)
      await page.locator('#restore').click()
    }
    await page.route('**/kit/program.wasm', route => route.fulfill({ status: 404 }), { times: 1 })
    await page.reload()
    await page.locator('#retry').waitFor()
    assert.equal(await page.locator('input:disabled').count(), 18)
    assert.equal(await page.locator('#total').textContent(), '—')
    await page.locator('#retry').click()
    await page.locator('#save:enabled').waitFor()
    assert.equal(await page.locator('#total').textContent(), '$237.59')
    await page.evaluate(() => {
      localStorage.setItem('stemline.sheet.v1', JSON.stringify([['Invalid', '4', '-8']]))
    })
    await page.reload()
    await page.locator('#save:enabled').waitFor()
    assert.equal(await page.locator('#total').textContent(), '$324.50')
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException('No room', 'QuotaExceededError') }
    })
    await page.locator('#B1').fill('0')
    await page.locator('#save').click()
    assert.match(await page.locator('[role=status]').textContent(), /Could not save/)
    assert.equal(await page.locator('#total').textContent(), '$237.50')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
