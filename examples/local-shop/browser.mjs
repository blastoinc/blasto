import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { openShop } from './server.mjs'

async function checkShop(t, engine) {
  const dir = mkdtempSync(join(tmpdir(), 'local-shop-'))
  let shop, browser
  t.after(async () => {
    await browser?.close()
    await shop?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  shop = await openShop(join(dir, 'orders.sqlite'))
  browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
    ...(engine === chromium ? { chromiumSandbox: true } : {}),
  })
  t.diagnostic(engine.name() + ' ' + browser.version())
  const desktop = await browser.newPage()
  const phone = await browser.newPage({ viewport: { width: 360, height: 760 }, hasTouch: true })
  const errors = []
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const addBook = page => button(page, 'Add Pocket notebook')
  let orders = 0
  desktop.on('request', request => {
    if (request.url().endsWith('/api/orders')) orders++
  })
  async function retryRead(page) {
    const retry = page.getByRole('button', { name: 'Try again', exact: true, disabled: false })
    await retry.waitFor()
    assert.ok(await page.locator('#sum').isHidden())
    assert.ok(await page.locator('#checkout').isHidden())
    assert.equal(await page.locator('#shelf button:enabled').count(), 0)
    if (page === phone) await retry.tap()
    else await retry.press('Enter')
  }

  // Opening the shop can fail before the browser has loaded the rules.
  await phone.route('**/kit/program.wasm', route => route.abort(), { times: 1 })
  for (const page of [desktop, phone]) {
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(shop.url)
    if (page === phone) await retryRead(page)
    await page.locator('#sum').waitFor()
    assert.equal(await page.locator('#shelf h3').count(), 3)
    assert.equal(await page.locator('#checkout').isDisabled(), true)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await addBook(phone).tap()
  await phone.reload()
  await phone.locator('#sum').waitFor()
  assert.equal(await phone.locator('#total').textContent(), '$12.00')
  await addBook(desktop).click()
  const plus = button(desktop, 'Add one Pocket notebook')
  await plus.click()
  await plus.click()
  assert.ok(await plus.isDisabled())
  await button(desktop, 'Add Paper tape').click()
  await button(desktop, 'Add one Paper tape').click()
  await button(desktop, 'Remove one Paper tape').click()
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')

  // Hold the rules download open until the shop offers a retry. Only the
  // retry gets a copy of the program. The draft must survive both reads.
  let held
  await desktop.route('**/kit/program.wasm', route => { held = route }, { times: 1 })
  await desktop.reload()
  await retryRead(desktop)
  await held.abort()
  await desktop.locator('#sum').waitFor()
  assert.equal(await desktop.locator('#shelf h3').count(), 3)
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  assert.equal(orders, 0)

  // Recover an editable draft even if the first stock read fails.
  await desktop.route('**/api/stock', route => route.abort(), { times: 1 })
  await desktop.reload()
  await retryRead(desktop)
  await desktop.locator('#sum').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  assert.equal(orders, 0)
  assert.ok(await button(desktop, 'Place demo order').isEnabled())
  assert.ok(await button(desktop, 'Remove one Pocket notebook').isEnabled())
  assert.equal(await desktop.evaluate(() => sessionStorage.getItem('pending')), null)

  // Allow the actual order to commit, then lose just its response.
  let first, status
  await desktop.route('**/api/orders', async route => {
    first = route.request().postDataJSON()
    status = (await route.fetch()).status()
    await route.abort()
  }, { times: 1 })
  await button(desktop, 'Place demo order').click()
  await button(desktop, 'Retry same order').waitFor()
  assert.equal(status, 201)

  // A failed stock refresh must keep the pending order without submitting it.
  await desktop.evaluate(() => sessionStorage.setItem('stationery.cart.v1',
    JSON.stringify({ book: 0, pencils: 1, tape: 0 })))
  await desktop.route('**/api/stock', route => route.abort(), { times: 1 })
  await desktop.reload()
  await retryRead(desktop)
  await button(desktop, 'Retry same order').waitFor()
  assert.equal(orders, 1)
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  assert.ok(await addBook(desktop).isDisabled())
  const retry = desktop.waitForResponse('**/api/orders')
  await button(desktop, 'Retry same order').click()
  const response = await retry
  assert.equal(response.status(), 200)
  assert.deepEqual(response.request().postDataJSON(), first)
  await desktop.getByText('Receipt #1').waitFor()

  // Keep the receipt address across repeated failures and retry only the reads.
  await desktop.route('**/api/receipts/1', route => route.fulfill({ status: 503 }), { times: 2 })
  await desktop.reload()
  await retryRead(desktop)
  await retryRead(desktop)
  await desktop.getByText('Receipt #1').waitFor()
  assert.equal(new URL(desktop.url()).hash, '#receipt-1')
  assert.equal(orders, 2)
  assert.equal(await desktop.locator('#shelf h3').count(), 3)
  assert.ok(await button(desktop, 'Try again').isHidden())
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  assert.equal(await desktop.locator('.quantity').first().textContent(), '3 × $12.00')
  await button(desktop, 'Shop again').click()
  assert.equal(await desktop.locator('#total').textContent(), '$0.00')
  await desktop.reload()
  await desktop.locator('#sum').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$0.00')
  assert.equal(orders, 2)
  assert.equal(await desktop.locator('#tape small').textContent(), '3 left')
  assert.ok(await addBook(desktop).isDisabled())

  const rejected = phone.waitForResponse('**/api/orders')
  await button(phone, 'Place demo order').tap()
  assert.equal((await rejected).status(), 409)
  await phone.getByText('Too many notebooks. Reduce the quantity.').waitFor()
  await phone.reload()
  await phone.getByText('Too many notebooks. Reduce the quantity.').waitFor()
  assert.ok(await button(phone, 'Place demo order').isDisabled())
  await button(phone, 'Remove one Pocket notebook').tap()
  await phone.reload()
  await phone.locator('#sum').waitFor()
  assert.equal(await phone.locator('#total').textContent(), '$0.00')
  await button(phone, 'Add Color pencils').tap()
  await button(phone, 'Place demo order').tap()
  await phone.getByText('Receipt #2').waitFor()
  assert.equal(await phone.locator('#total').textContent(), '$6.50')

  // Ignore damaged drafts, prices from storage and impossible quantities.
  for (const value of ['{', '{"book":0,"pencils":1,"tape":0,"total":1}', '{"book":0,"pencils":6,"tape":0}']) {
    await desktop.evaluate(raw => sessionStorage.setItem('stationery.cart.v1', raw), value)
    await desktop.reload()
    await desktop.locator('#sum').waitFor()
    assert.equal(await desktop.locator('#total').textContent(), '$0.00')
    assert.ok(await button(desktop, 'Place demo order').isDisabled())
  }

  // A failed write leaves the edit on screen without restoring an older draft.
  await button(desktop, 'Add Paper tape').click()
  await desktop.evaluate(() => { location.hash = 'receipt-1' })
  await desktop.reload()
  await desktop.getByText('Receipt #1').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  await button(desktop, 'Shop again').click()
  assert.equal(await desktop.locator('#total').textContent(), '$3.75')
  await desktop.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'stationery.cart.v1') throw new DOMException('Full', 'QuotaExceededError')
      set.call(this, key, value)
    }
  })
  await button(desktop, 'Add one Paper tape').click()
  await desktop.getByText('Cart changes could not be saved. Keep this page open.').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$7.50')
  await desktop.reload()
  await desktop.locator('#sum').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$0.00')
  assert.equal(orders, 2)
  assert.deepEqual(errors, [])
}

async function checkReceipt(t, engine) {
  const shop = await openShop(':memory:')
  t.after(() => shop.close())
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
    ...(engine === chromium ? { chromiumSandbox: true } : {}),
  })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  const orders = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.url().endsWith('/api/orders')) orders.push(request.postDataJSON())
  })
  await page.goto(shop.url)
  for (const item of ['Pocket notebook', 'Paper tape', 'Paper tape']) {
    await page.getByRole('button', { name: 'Add ' + item, exact: true }).click()
  }

  // Commit once, then damage only the replies reaching the tab.
  const checkout = page.locator('#checkout')
  const pending = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('pending')))
  const draft = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('stationery.cart.v1')))
  const changes = [
    result => { result.receipt.total++ },
    result => { result.receipt.lines[0].cents++ },
    result => { result.receipt.lines[0].unit++ },
    result => { result.receipt.lines[0].title = ' ' },
    result => { result.receipt.id = '1' },
    result => { result.key = crypto.randomUUID() },
    result => { result.stock.book = 4 },
    result => { delete result.stock },
    result => { result.error = 'Order key already used.' },
    result => {
      result.receipt.lines[0].count++
      result.receipt.lines[0].cents += 1200
      result.receipt.total += 1200
    },
  ]
  for (const [index, change] of changes.entries()) {
    await page.route('**/api/orders', async route => {
      const response = await route.fetch()
      const json = await response.json()
      change(json)
      await route.fulfill({ status: response.status(), json })
    }, { times: 1 })
    const reply = page.waitForResponse('**/api/orders')
    await checkout.press('Enter')
    assert.equal((await reply).status(), index === 0 ? 201 : 200)
    await page.getByRole('button', { name: 'Retry same order', disabled: false }).waitFor()
    assert.equal(orders.length, index + 1)
    assert.deepEqual(orders.at(-1), orders[0])
    assert.deepEqual(await pending(), orders[0])
    assert.deepEqual(await draft(), orders[0].cart)
    assert.equal(new URL(page.url()).hash, '')
    assert.equal(await page.locator('#title').textContent(), 'Your cart')
    assert.equal(await page.locator('#total').textContent(), '$19.50')
    assert.equal(await page.locator('#book small').textContent(), '3 left')
    assert.equal(await page.locator('#shelf button:enabled').count(), 0)
  }
  await page.reload()
  await page.getByRole('button', { name: 'Retry same order' }).waitFor()
  assert.equal(orders.length, changes.length)
  await checkout.click()
  await page.getByText('Receipt #1').waitFor()
  assert.deepEqual(orders.at(-1), orders[0])
  assert.equal(await pending(), null)
  assert.equal(await draft(), null)
  assert.equal(await page.locator('#total').textContent(), '$19.50')
  assert.deepEqual(await (await fetch(shop.url + '/api/stock')).json(), { book: 2, pencils: 5, tape: 2 })
  assert.equal((await fetch(shop.url + '/api/receipts/2')).status, 404)

  // A read must match the address and add up at the prices on the receipt.
  const url = shop.url + '/api/receipts/1'
  const saved = await (await fetch(url)).json()
  const retry = page.getByRole('button', { name: 'Try again' })
  for (const bad of [{ ...saved, id: 2 }, { ...saved, total: 1951 }]) {
    await page.route(url, route => route.fulfill({ json: bad }), { times: 1 })
    await page.reload()
    await retry.waitFor()
    assert.equal(new URL(page.url()).hash, '#receipt-1')
    assert.ok(await checkout.isHidden())
    assert.ok(await page.locator('#sum').isHidden())
  }
  const old = { id: 1, total: 500, lines: [{ title: 'Old notebook', count: 2, unit: 250, cents: 500 }] }
  await page.route(url, route => route.fulfill({ json: old }), { times: 1 })
  await retry.click()
  await page.getByText('Receipt #1').waitFor()
  assert.equal(await page.locator('#total').textContent(), '$5.00')
  assert.equal(await page.locator('.quantity').textContent(), '2 × $2.50')
  assert.equal(orders.length, changes.length + 1)
  assert.deepEqual(errors, [])
}

async function checkTabUpdate(t, engine) {
  const shop = await openShop(':memory:')
  t.after(() => shop.close())
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
    ...(engine === chromium ? { chromiumSandbox: true } : {}),
  })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const other = await browser.newPage({ viewport: { width: 360, height: 760 }, hasTouch: true })
  const orders = []
  for (const tab of [page, other]) {
    tab.on('request', request => {
      if (request.url().endsWith('/api/orders')) orders.push(request.postDataJSON())
    })
    await tab.goto(shop.url)
  }

  // Fail both the first removal and a manual retry. Keep all other storage working.
  async function interrupt(tab, key) {
    await tab.evaluate(target => {
      const remove = Storage.prototype.removeItem
      let remaining = 2
      Storage.prototype.removeItem = function (name) {
        if (name === target && remaining-- > 0) throw new Error('Storage unavailable')
        return remove.call(this, name)
      }
    }, key)
  }
  async function recover(tab, expected, message) {
    const button = tab.locator('#checkout')
    await tab.waitForFunction(() => document.querySelector('#checkout').textContent !== 'Saving…')
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal(await button.textContent(), 'Retry tab update')
      assert.match(await tab.locator('#status').textContent(), message)
      assert.equal(await tab.locator('#shelf button:enabled').count(), 0)
      assert.deepEqual(await tab.evaluate(() => JSON.parse(sessionStorage.getItem('pending'))), orders.at(-1))
      await button.press('Enter')
    }
    assert.equal(await tab.evaluate(() => sessionStorage.getItem('pending')), null)
    assert.equal(orders.length, expected)
  }

  await other.getByRole('button', { name: 'Add Pocket notebook' }).tap()
  for (const [i, key] of ['pending', 'stationery.cart.v1'].entries()) {
    await page.getByRole('button', { name: 'Add Pocket notebook' }).click()
    if (i === 1) await page.getByRole('button', { name: 'Add one Pocket notebook' }).click()
    await interrupt(page, key)
    await page.locator('#checkout').click()
    await recover(page, i + 1, /Order saved/)
    assert.equal(await page.locator('#title').textContent(), 'Receipt #' + (i + 1))
    assert.equal(await page.locator('#total').textContent(), i ? '$24.00' : '$12.00')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('stationery.cart.v1')), null)
    await page.reload()
    await page.getByText('Receipt #' + (i + 1)).waitFor()
    await page.getByRole('button', { name: 'Shop again' }).click()
    assert.equal(await page.locator('#total').textContent(), '$0.00')
    assert.equal(orders.length, i + 1)
  }

  // The other cart still has a notebook, but the shelf is now empty.
  await interrupt(other, 'pending')
  await other.locator('#checkout').tap()
  await recover(other, 3, /Too many notebooks/)
  assert.ok(await other.locator('#checkout').isDisabled())
  await other.reload()
  await other.getByText('Too many notebooks. Reduce the quantity.').waitFor()
  await other.getByRole('button', { name: 'Remove one Pocket notebook' }).tap()
  assert.equal(await other.locator('#total').textContent(), '$0.00')
  assert.equal(orders.length, 3)
}

for (const name of (process.env.BLASTO_TEST_BROWSERS ?? 'chromium').split(',')) {
  const engine = [chromium, firefox, webkit].find(engine => engine.name() === name)
  if (!engine) throw new Error('Choose chromium, firefox or webkit')
  test(name + ' recovers the cart and receipt without a second order', { timeout: 120000 },
    t => checkShop(t, engine))
  test(name + ' keeps the same order until the receipt checks pass', { timeout: 60000 },
    t => checkReceipt(t, engine))
  test(name + ' retries a tab update without resending a confirmed or rejected order', { timeout: 60000 },
    t => checkTabUpdate(t, engine))
}
