import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { openShop } from './server.mjs'

test('a lost confirmation and stale stock across desktop and mobile carts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'local-shop-'))
  let shop, browser
  t.after(async () => {
    await browser?.close()
    await shop?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  shop = await openShop(join(dir, 'orders.sqlite'))
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const desktop = await browser.newPage()
  const phone = await browser.newPage({ viewport: { width: 360, height: 760 }, hasTouch: true })
  const errors = []
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const addBook = page => button(page, 'Add Pocket notebook')
  for (const page of [desktop, phone]) {
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(shop.url)
    await addBook(page).waitFor()
    assert.equal(await page.locator('#checkout').isDisabled(), true)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await addBook(phone).tap()
  await addBook(desktop).click()
  const plus = button(desktop, 'Add one Pocket notebook')
  await plus.click()
  await plus.click()
  assert.ok(await plus.isDisabled())
  await button(desktop, 'Add Paper tape').click()
  await button(desktop, 'Add one Paper tape').click()
  await button(desktop, 'Remove one Paper tape').click()
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')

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
  await desktop.reload()
  await button(desktop, 'Retry same order').waitFor()
  assert.ok(await addBook(desktop).isDisabled())
  const retry = desktop.waitForResponse('**/api/orders')
  await button(desktop, 'Retry same order').click()
  const response = await retry
  assert.equal(response.status(), 200)
  assert.deepEqual(response.request().postDataJSON(), first)
  await desktop.getByText('Receipt #1').waitFor()
  await desktop.reload()
  await desktop.getByText('Receipt #1').waitFor()
  assert.equal(await desktop.locator('#total').textContent(), '$39.75')
  assert.equal(await desktop.locator('.quantity').first().textContent(), '3 × $12.00')
  await button(desktop, 'Shop again').click()
  assert.equal(await desktop.locator('#tape small').textContent(), '3 left')
  assert.ok(await addBook(desktop).isDisabled())

  const rejected = phone.waitForResponse('**/api/orders')
  await button(phone, 'Place demo order').tap()
  assert.equal((await rejected).status(), 409)
  await phone.getByText('Too many notebooks. Reduce the quantity.').waitFor()
  assert.ok(await button(phone, 'Place demo order').isDisabled())
  await button(phone, 'Remove one Pocket notebook').tap()
  assert.equal(await phone.locator('#total').textContent(), '$0.00')
  await button(phone, 'Add Color pencils').tap()
  await button(phone, 'Place demo order').tap()
  await phone.getByText('Receipt #2').waitFor()
  assert.equal(await phone.locator('#total').textContent(), '$6.50')
  assert.deepEqual(errors, [])
})
