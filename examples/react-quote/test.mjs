import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from './dev.mjs'
import { start } from './server.mjs'

test('changing a query limit makes the checked-in client stale', t => {
  const dir = mkdtempSync(join(tmpdir(), 'quote-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'menu.blasto')
  const menu = readFileSync('../../tools/http-client/menu.blasto', 'utf8')
  writeFileSync(file, menu.replace('extra <= 200', 'extra <= 100'))
  assert.throws(() => execFileSync(process.execPath, [
    '../../tools/http-client/generate.mjs', file, 'v2', '--check', 'menu.ts',
  ], { stdio: 'pipe' }), /Generated client is stale for v2/)
})

test('preview checks the form against the changed response type', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'menu shape-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const menu = readFileSync('../../tools/http-client/menu.blasto', 'utf8')
  const original = readFileSync('menu.ts')
  writeFileSync(join(dir, 'menu.blasto'), menu.replace('cents: u32', 'total: u32')
    .replace('cents: estimate', 'total: estimate').replace('ticket.cents', 'ticket.total'))
  await assert.rejects(async () => {
    const unexpected = await preview(dir)
    await unexpected.close()
  }, /Property 'cents' does not exist/)
  assert.deepEqual(readFileSync('menu.ts'), original)
})

async function checkSpecial(page, api) {
  const vegetarian = page.getByRole('checkbox', { name: 'Vegetarian' })
  const spicy = page.getByRole('checkbox', { name: 'Spicy' })
  const suggest = page.getByRole('button', { name: 'Suggest lunch' })
  const dish = page.locator('#special-message')
  const show = text => dish.filter({ hasText: text }).waitFor()
  const url = (veg, heat) => api + '/v2/special?vegetarian=' + veg + '&spicy=' + heat
  const requests = []
  page.on('request', request => {
    if (request.url().startsWith(api + '/v2/special')) requests.push([request.method(), request.url()])
  })

  await suggest.tap()
  await show('Chicken rice bowl')
  await vegetarian.press('Space')
  assert.equal(await dish.textContent(), '')
  await suggest.press('Enter')
  await show('Garden pasta')
  await spicy.tap()
  assert.equal(await dish.textContent(), '')
  await suggest.tap()
  await show('Spicy bean tacos')
  await vegetarian.tap()
  await page.route(url(false, true), route => route.abort(), { times: 1 })
  await suggest.tap()
  await show('Menu unavailable. Try again.')
  assert.ok(await spicy.isChecked())
  await suggest.tap()
  await show('Chilli chicken')
  assert.deepEqual(requests, [
    ['GET', url(false, false)], ['GET', url(true, false)], ['GET', url(true, true)],
    ['GET', url(false, true)], ['GET', url(false, true)],
  ])

  // Finish reading a real response after a newer choice has already won.
  await page.evaluate(() => {
    const original = window.fetch
    window.fetch = async (url, options) => {
      window.fetch = original
      const response = await original(url, options)
      const bytes = new Uint8Array(await response.arrayBuffer())
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, -1))
          window.releaseDish = () => {
            controller.enqueue(bytes.subarray(-1))
            controller.close()
            return options.signal.aborted
          }
        },
      }))
    }
  })
  await suggest.tap()
  await page.waitForFunction(() => window.releaseDish)
  await spicy.press('Space')
  assert.equal(await dish.textContent(), '')
  await suggest.tap()
  await show('Chicken rice bowl')
  assert.equal(await page.evaluate(() => window.releaseDish()), true)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  assert.equal(await dish.textContent(), 'Chicken rice bowl')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
}

async function checkComposition(page, api, searches) {
  const search = page.getByLabel('Find a drink')
  const find = page.getByRole('button', { name: 'Search' })
  const found = page.locator('#search-message')
  const old = api + '/v2/drinks?term=tea'
  const waiting = Promise.withResolvers()
  await page.route(old, route => waiting.resolve(route), { times: 1 })
  await search.fill('tea')
  await search.press('Enter')
  const pending = await waiting.promise
  const cancelled = page.waitForEvent('requestfailed', request => request.url() === old)

  // Simulate the same keyboard events in each engine. A normal fill can
  // finish composition on its own.
  const composing = (type, data = '') => search.evaluate((input, [type, data]) => {
    input.dispatchEvent(new CompositionEvent(type, { bubbles: true, data }))
    if (type === 'compositionstart') input.form.requestSubmit()
  }, [type, data])
  const edit = value => search.evaluate((input, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text)
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: text }))
  }, value)

  const previousSearches = searches.length
  await composing('compositionstart')
  assert.equal(await find.isDisabled(), true)
  await pending.continue()
  await cancelled
  assert.equal(await found.textContent(), '')
  await edit('ちゃ')
  await search.evaluate(input => input.form.requestSubmit())
  assert.equal(await found.textContent(), '')
  assert.equal(await find.isDisabled(), true)
  await edit('え'.repeat(21))
  assert.equal(await search.inputValue(), 'え'.repeat(21))
  assert.equal(await search.getAttribute('aria-invalid'), 'false')
  assert.equal(await found.textContent(), '')
  assert.equal(await page.locator('#size').textContent(), 'Finish typing to search.')
  await composing('compositionend', 'え'.repeat(21))
  assert.equal(await found.textContent(), 'Shorten the search.')
  assert.equal(await search.getAttribute('aria-invalid'), 'true')
  assert.equal(await find.isDisabled(), true)

  // The confirmed character can be just one part of the term.
  await composing('compositionstart')
  await edit('café')
  await composing('compositionend', 'é')
  assert.equal(await page.locator('#size').textContent(), '5 of 60 UTF-8 bytes')
  assert.equal(await search.getAttribute('aria-invalid'), 'false')
  assert.equal(await found.textContent(), '')
  assert.equal(searches.length, previousSearches)
  await find.tap()
  await found.filter({ hasText: 'Café latte' }).waitFor()
  assert.deepEqual(searches.slice(previousSearches), [api + '/v2/drinks?term=caf%C3%A9'])

  await composing('compositionstart')
  await edit('ちゃ')
  await edit('')
  await composing('compositionend')
  assert.equal(await find.isDisabled(), true)
  assert.equal(await page.locator('#size').textContent(), '0 of 60 UTF-8 bytes')
  assert.equal(searches.length, previousSearches + 1)
  assert.equal(await found.textContent(), '')
}

async function checkTimeouts(browser, origin) {
  const page = await browser.newPage()
  await page.clock.install()
  await page.goto(origin)
  // Hold all three requests, even after the page asks to stop them.
  await page.evaluate(() => {
    const original = window.fetch
    window.held = []
    window.fetch = (_, { signal }) => new Promise(resolve => {
      window.held.push({ signal, resolve })
      if (window.held.length === 3) window.fetch = original
    })
  })
  const name = page.getByLabel('Sample name')
  const search = page.getByLabel('Find a drink')
  const vegetarian = page.getByLabel('Vegetarian')
  const suggest = page.getByRole('button', { name: 'Suggest lunch' })
  const get = page.getByRole('button', { name: 'Get quote' })
  const quote = page.getByRole('status')
  const drink = page.locator('#search-message')
  const dish = page.locator('#special-message')
  await vegetarian.check()
  await suggest.click()
  await search.fill('tea')
  await search.press('Enter')
  await name.fill('Mia')
  await name.press('Enter')
  await quote.filter({ hasText: 'Getting quote' }).waitFor()
  assert.equal(await page.evaluate(() => window.held.length), 3)
  await page.clock.fastForward(10_000)
  for (const result of [quote, drink, dish]) {
    await result.filter({ hasText: 'Request timed out. Try again.' }).waitFor({ timeout: 3000 })
  }
  assert.deepEqual(await page.evaluate(() => window.held.map(r => r.signal.aborted)), [true, true, true])
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Get quote')
  assert.equal(await name.inputValue(), 'Mia')
  assert.equal(await search.inputValue(), 'tea')
  assert.ok(await vegetarian.isChecked())

  await get.press('Enter')
  await search.press('Enter')
  await suggest.click()
  await quote.filter({ hasText: 'Lunch for Mia' }).waitFor()
  await drink.filter({ hasText: 'Mint tea' }).waitFor()
  await dish.filter({ hasText: 'Garden pasta' }).waitFor()
  await page.evaluate(() => {
    window.held[0].resolve(Response.json({ dish: 'Late' }))
    window.held[1].resolve(Response.json({ drink: 'Late' }))
    window.held[2].resolve(Response.json({ quote: { name: 'Late', cents: 1 } }))
  })
  await page.clock.fastForward(10_000)
  assert.match(await quote.textContent(), /Lunch for Mia/)
  assert.equal(await drink.textContent(), 'Mint tea')
  assert.equal(await dish.textContent(), 'Garden pasta')
  await page.close()
}

test('submit and cancel lunch quotes from React', { timeout: 300000 }, async t => {
  const app = await start()
  t.after(app.close)
  const engine = process.env.BLASTO_QUOTE_BROWSER || 'chromium'
  const engines = { chromium, firefox, webkit }
  assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')
  const browser = await engines[engine].launch({
    executablePath: process.env[engine.toUpperCase() + '_PATH'],
    ...(engine === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(engine + ' ' + browser.version())
  t.after(() => browser.close())
  await checkTimeouts(browser, app.origin)
  const page = await browser.newPage({ viewport: { width: 360, height: 760 }, hasTouch: true })
  const errors = []
  const posts = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.method() === 'POST') posts.push([request.url(), request.postDataJSON()])
  })

  await page.goto(app.origin)
  const get = page.getByRole('button', { name: 'Get quote' })
  const status = page.getByRole('status')
  const lunches = page.getByLabel('Lunches')
  const extra = page.getByLabel('Extra cents')
  const name = page.getByLabel('Sample name')
  const expect = text => status.filter({ hasText: text }).waitFor()
  const endpoint = app.api + '/v2/menu?extra=50'

  const search = page.getByRole('searchbox', { name: 'Find a drink' })
  const find = page.getByRole('button', { name: 'Search' })
  const found = page.getByRole('search').locator('p')
  const shows = text => found.filter({ hasText: text }).waitFor()
  const searches = []
  page.on('request', request => {
    if (request.url().startsWith(app.api + '/v2/drinks?')) searches.push(request.url())
  })
  assert.equal(await find.isDisabled(), true)
  await search.fill('café')
  await search.press('Enter')
  await shows('Café latte')
  assert.equal(searches[0], app.api + '/v2/drinks?term=caf%C3%A9')
  await search.fill('Tea & pie + 🍵')
  await find.tap()
  await shows('No match')
  assert.equal(searches[1], app.api + '/v2/drinks?term=Tea+%26+pie+%2B+%F0%9F%8D%B5')
  await search.fill('🍵'.repeat(15) + 'x')
  await shows('Shorten the search')
  assert.equal(await find.isDisabled(), true)
  await search.press('Enter')
  assert.equal(searches.length, 2)
  for (const term of ['mint\ttea', 'te\u0085a']) {
    await search.fill(term)
    await shows('Remove tabs')
    assert.equal(await search.getAttribute('aria-invalid'), 'true')
    assert.equal(await search.getAttribute('aria-describedby'), 'size search-message')
    assert.equal(await find.isDisabled(), true)
    await search.press('Enter')
    assert.equal(searches.length, 2)
    await shows('Remove tabs')
  }
  await search.fill('🍵'.repeat(15))
  assert.equal(await search.getAttribute('aria-invalid'), 'false')
  await find.tap()
  await shows('No match')
  assert.equal(searches.length, 3)
  assert.equal(await search.getAttribute('aria-describedby'), 'size')

  // A real request can still fail. Retry without editing the valid search.
  await page.route(app.api + '/v2/drinks?term=mint', route => route.abort(), { times: 1 })
  await search.fill('mint')
  await search.press('Enter')
  await shows('Menu unavailable')
  assert.equal(await search.getAttribute('aria-invalid'), 'false')
  await find.tap()
  await shows('Mint tea')
  assert.equal(searches.length, 5)
  const exposed = {
    'Access-Control-Allow-Origin': app.origin,
    'Access-Control-Expose-Headers': 'Retry-After',
  }
  await page.route(app.api + '/v2/drinks?term=mint', route => route.fulfill({
    status: 429, headers: { ...exposed, 'Retry-After': '9' },
  }), { times: 1 })
  await find.tap()
  await shows('Menu busy. Try again in 9 seconds.')
  assert.equal(searches.length, 6)
  assert.equal(await search.inputValue(), 'mint')
  const slow = Promise.withResolvers()
  const old = app.api + '/v2/drinks?term=tea'
  await page.route(old, route => slow.resolve(route), { times: 1 })
  await search.fill('tea')
  await search.press('Enter')
  const first = await slow.promise
  const stopped = page.waitForEvent('requestfailed', request => request.url() === old)
  await search.fill('café')
  await find.tap()
  await shows('Café latte')
  await first.continue()
  await stopped
  assert.equal(await found.textContent(), 'Café latte')
  await search.fill('')
  assert.equal(await found.textContent(), '')

  await checkComposition(page, app.api, searches)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  // The browser sends JSON across two loopback origins to the compiled API.
  // Inspect a copy in the page. Chromium can drop streamed bodies from its network log.
  await page.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      window.fetch = original
      const response = await original(...args)
      window.firstQuote = response.clone().json()
      return response
    }
  })
  const response = page.waitForResponse(r => r.url() === endpoint && r.request().method() === 'POST')
  await get.tap()
  await expect('$10.50')
  await expect('Lunch for Guest')
  assert.deepEqual(posts, [[endpoint, { guests: 2 }]])
  assert.equal((await response).headers()['access-control-allow-origin'], app.origin)
  assert.deepEqual(await page.evaluate(() => window.firstQuote), { quote: { name: 'Guest', cents: 1050 } })

  await name.fill(' <img src=x> ')
  await name.press('Enter')
  await expect('Lunch for <img src=x>')
  assert.equal(await page.locator('img').count(), 0)
  assert.deepEqual(posts[1], [endpoint, { guests: 2, note: '<img src=x>' }])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  for (const [input, bad, good, hint] of [
    [extra, ['', '-1', '0.5', '201'], '50', '0 to 200'],
    [lunches, ['', '0', '1.5', '256'], '2', '1 to 255'],
  ]) {
    for (const value of bad) {
      await input.fill(value)
      await get.click()
      await expect(hint)
    }
    await input.fill(good)
  }
  assert.equal(posts.length, 2)

  // Hold one POST so cancellation does not depend on local network speed.
  const waiting = Promise.withResolvers()
  await page.route(endpoint, route => waiting.resolve(route), { times: 1 })
  await get.click()
  const route = await waiting.promise
  assert.ok(await get.isDisabled())
  const aborted = page.waitForEvent('requestfailed', request => request.url() === endpoint)
  await page.getByRole('button', { name: 'Cancel' }).tap()
  await expect('Request cancelled.')
  await route.continue()
  await aborted

  // Submit from a field, then use only the keyboard to cancel and retry.
  const cancel = page.getByRole('button', { name: 'Cancel' })
  const focused = locator => locator.evaluate(element => document.activeElement === element)
  const before = posts.length
  const held = Promise.withResolvers()
  await page.route(endpoint, route => held.resolve(route), { times: 1 })
  await name.press('Enter')
  const pending = await held.promise
  await expect('Getting quote')
  assert.ok(await focused(cancel), 'Enter in a field should focus Cancel')
  const cancelled = page.waitForEvent('requestfailed', request => request.url() === endpoint)
  await page.keyboard.press('Space')
  await expect('Request cancelled.')
  assert.ok(await focused(get), 'Cancel should return focus to Get quote')
  assert.equal(await name.inputValue(), ' <img src=x> ')
  await pending.continue()
  await cancelled
  assert.equal(posts.length, before + 1)
  await page.keyboard.press('Enter')
  await expect('$10.50')
  assert.ok(await focused(get), 'A successful quote should return focus')
  assert.deepEqual(posts.slice(before), [posts[1], posts[1]])

  // A late reply should leave someone typing in the other form alone.
  const delayed = Promise.withResolvers()
  await page.route(endpoint, route => delayed.resolve(route), { times: 1 })
  await page.keyboard.press('Enter')
  const later = await delayed.promise
  await expect('Getting quote')
  assert.ok(await focused(cancel))
  await search.fill('tea')
  await later.continue()
  await expect('$10.50')
  assert.ok(await focused(search))
  assert.equal(await search.inputValue(), 'tea')

  await page.route(endpoint, route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': app.origin },
    json: { quote: { name: 'Guest', cents: '1050' } },
  }), { times: 1 })
  await get.press('Enter')
  await expect('Quote unavailable')
  assert.ok(await focused(get), 'A failed quote should return focus')
  // A name can contain several bytes per character. Count the whole JSON reply.
  const quote = Buffer.from(JSON.stringify({ quote: { name: 'Zoë 🍵', cents: 1050 } }))
  const full = Buffer.concat([quote, Buffer.alloc(1024 - quote.length, 32)])
  const damaged = Buffer.from(quote)
  damaged[damaged.indexOf('🍵')] = 0xff
  for (const body of [Buffer.concat([full, Buffer.of(32)]), damaged]) {
    const previous = posts.length
    await page.route(endpoint, route => route.fulfill({
      headers: { 'Access-Control-Allow-Origin': app.origin }, contentType: 'application/json', body,
    }), { times: 1 })
    await get.press('Enter')
    await expect('Quote unavailable')
    assert.equal(posts.length, previous + 1)
    assert.equal(await name.inputValue(), ' <img src=x> ')
    assert.ok(await focused(get))
    await page.route(endpoint, route => route.fulfill({
      headers: { 'Access-Control-Allow-Origin': app.origin }, contentType: 'application/json', body: full,
    }), { times: 1 })
    await get.press('Enter')
    await expect('Lunch for Zoë 🍵')
    assert.equal(posts.length, previous + 2)
  }
  const dated = {
    ...exposed,
    'Access-Control-Expose-Headers': 'Retry-After, Date',
    Date: 'Tue, 29 Feb 2028 23:59:56 GMT',
  }
  for (const [value, message, headers = exposed] of [
    ['1', 'Try again in 1 second.'],
    ['soon', 'Try again later.'],
    ['0', 'You can try again now.'],
    ['Wed, 01 Mar 2028 00:00:05 GMT', 'Try again in 9 seconds.', dated],
    ['Tue, 29 Feb 2028 23:59:55 GMT', 'You can try again now.', dated],
    ['Wed, 01 Mar 2028 00:00:05 GMT', 'Try again later.', { ...exposed, Date: dated.Date }],
  ]) {
    const previous = posts.length
    await page.route(endpoint, route => route.fulfill({
      status: 503, headers: { ...headers, 'Retry-After': value }, body: 'private',
    }), { times: 1 })
    await get.click()
    await expect('Menu busy. ' + message)
    assert.equal(await status.textContent(), 'Menu busy. ' + message)
    assert.equal(posts.length, previous + 1)
    assert.equal(await name.inputValue(), ' <img src=x> ')
  }
  await get.click()
  await expect('$10.50')
  await extra.fill('200')
  await lunches.fill('3')
  await name.fill('Ann')
  await get.click()
  await expect('Lunch for Ann')
  await expect('$17.00')

  await search.fill('tea')
  await find.tap()
  await shows('Mint tea')
  await checkSpecial(page, app.api)
  await shows('Mint tea')
  await expect('$17.00')

  // Preview two changed menus. The generated client and real server need
  // to agree on the limit and the server reads the imported price.
  const dir = mkdtempSync(join(tmpdir(), 'quote-limits-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const src = join(dir, 'menu.blasto')
  const original = readFileSync('menu.ts')
  const menu = 'import { base } from "./lunch.blasto";\n' +
    readFileSync('../../tools/http-client/menu.blasto', 'utf8').replace('return 500;', 'return base();')
  writeFileSync(join(dir, 'lunch.blasto'), 'export function base(): u32 { return 600; }\n')
  for (const max of [100, 25]) {
    writeFileSync(src, menu.replace('extra <= 200', 'extra <= ' + max)
      .replace('term.bytes() <= 60', 'term.bytes() <= 4'))
    const changed = await preview(dir)
    try {
      await page.goto(changed.origin)
      await search.fill('🍵')
      assert.equal(await find.isEnabled(), true)
      await search.fill('🍵x')
      await shows('Shorten the search')
      assert.equal(await find.isDisabled(), true)
      assert.equal(await extra.getAttribute('max'), String(max))
      assert.equal(await extra.inputValue(), String(Math.min(max, 50)))
      assert.equal(await lunches.getAttribute('min'), '1')
      assert.equal(await lunches.getAttribute('max'), '255')
      const previous = posts.length
      await extra.fill(String(max + 1))
      await get.click()
      await expect('0 to ' + max)
      assert.equal(posts.length, previous)
      await extra.fill(String(max))
      await get.click()
      await expect(max === 100 ? '$13.00' : '$12.25')
      assert.equal(posts.length, previous + 1)
    } finally {
      await changed.close()
    }
  }
  assert.deepEqual(readFileSync('menu.ts'), original)
  assert.deepEqual(errors, [])
})
