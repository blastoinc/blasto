import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'

// Use the files built by tools/http-client/test.mjs. Supply only the page
// and its static assets here. The PUT must reach the running Blasto server.
export async function checkBrowserClient(t, dir, origin, bag) {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch({
      executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
      ...(engine === chromium && { chromiumSandbox: true }),
    })
    try {
      const page = await browser.newPage()
      await page.route(origin + '/', route => route.fulfill({
        contentType: 'text/html', body: '<!doctype html><title>Snack bag</title>',
      }))
      for (const file of ['browser/blasto.mjs', 'browser/program.wasm', 'v2.mjs']) {
        await page.route(origin + '/' + file, route => route.fulfill({
          path: join(dir, file),
          contentType: file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        }))
      }
      const statuses = []
      const soupRequests = []
      const pageRequests = []
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/v2/soup') soupRequests.push(new URL(request.url()).search)
        if (new URL(request.url()).pathname === '/v2/page') pageRequests.push(request.url())
      })
      page.on('response', response => {
        if (response.url() === origin + '/v2/bag' && response.request().method() === 'PUT') {
          statuses.push(response.status())
        }
      })
      await page.goto(origin + '/')
      const result = await page.evaluate(async input => {
        const { Blasto } = await import('/browser/blasto.mjs')
        const { createClient, integerLimits, listLimit } = await import('/v2.mjs')
        const local = await Blasto.load()
        const call = createClient(location.origin)
        const box = document.createElement('input')
        box.type = 'checkbox'
        const soups = []
        for (const checked of [false, true, false]) {
          box.checked = checked
          const { item } = await call('soup', { query: { vegetarian: box.checked } })
          if (item !== local.soup(box.checked)) throw new Error('The soup choices differ')
          soups.push(item)
        }
        const refusedFlag = await call('soup', { query: { vegetarian: 'false' } })
          .then(() => false, error => error instanceof TypeError)
        if (!refusedFlag) throw new Error('Expected a boolean')
        const { min, max } = integerLimits('store', 'body', 'snacks', '*', 'count')
        const labelsMax = listLimit('store', 'body', 'snacks', '*', 'labels')
        const labels = Array.from({ length: labelsMax + 1 }, (_, i) => 'Label ' + i)
        const crowded = { ...input, snacks: [{ ...input.snacks[0], labels }] }
        const tooMany = await call('store', { body: crowded }).then(() => false, e => e instanceof TypeError)
        if (labelsMax !== 1024 || !tooMany) throw new Error('Expected the declared label limit')
        labels.pop()
        const full = await call('store', { body: local.pack(crowded) })
        const returned = local.pack(full.result).snacks[0].labels
        if (returned.length !== labelsMax || !returned.every((label, i) => label === 'Label ' + i)) {
          throw new Error('Expected a full list of labels')
        }
        const bad = { ...input, snacks: [{ name: 'Tea', count: max + 1 }] }
        const rejected = await call('store', { body: bad }).then(() => false, e => e instanceof TypeError)
        const saved = await call('store', { body: local.pack(input) })
        const term = local.search('Tea & pie + 🍵')
        const search = await call('search', { query: { term } })
        const tooLong = await call('search', { query: { term: '🍵'.repeat(5) } })
          .then(() => false, e => e instanceof TypeError)
        const query = { page: 3, term: '🍵🍵', size: 20 }
        const { label } = await call('pageLabel', { query })
        const same = label === local.pageLabel(query.page, query.term, query.size)
        for (const change of [{ page: 4 }, { term: '🍵🍵x' }, { size: 21 }]) {
          const bad = { ...query, ...change }
          const refused = await call('pageLabel', { query: bad }).then(() => false, e => e instanceof TypeError)
          if (!refused) throw new Error('Expected client rejection')
          try {
            local.pageLabel(bad.page, bad.term, bad.size)
            throw new Error('Expected local rejection')
          } catch (error) {
            if (!(error instanceof RangeError)) throw error
          }
        }
        return { bag: local.pack(saved.result), soups, min, max, rejected, search, tooLong, label, same }
      }, bag)
      assert.deepEqual(statuses, [200, 200])
      assert.equal(pageRequests.length, 1)
      assert.deepEqual(soupRequests, ['?vegetarian=false', '?vegetarian=true', '?vegetarian=false'])
      assert.deepEqual(result, { bag, soups: ['Chicken soup', 'Bean soup', 'Chicken soup'], min: 0, max: 255, rejected: true, search: { term: 'Tea & pie + 🍵' }, tooLong: true, label: '🍵🍵 #41', same: true })
      t.diagnostic(engine.name() + ' ' + browser.version() + ' returned the same bag')
    } finally {
      await browser.close()
    }
  }
}
