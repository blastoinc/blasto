import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { openShop } from './server.mjs'

const initial = { book: 3, pencils: 5, tape: 4 }
const zero = { book: 0, pencils: 0, tape: 0 }
const order = cart => ({ key: crypto.randomUUID(), cart })
const get = async (shop, path = '/api/stock') => (await fetch(shop.url + path)).json()
function post(shop, body, origin = shop.url, type = 'application/json') {
  return fetch(shop.url + '/api/orders', {
    method: 'POST', headers: { 'Content-Type': type, Origin: origin },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'local-shop-'))
  const path = join(dir, 'shop.sqlite')
  const apps = []
  async function start() {
    const app = await openShop(path)
    apps.push(app)
    return app
  }
  t.after(async () => {
    for (const app of apps) await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { path, start, shop: await start(), stop: () => apps.pop().close() }
}

test('one order survives a restart and retry, even when its items have sold out', async t => {
  const { shop, start, stop } = await fixture(t)
  const body = order({ book: 3, pencils: 0, tape: 1 })
  const response = await post(shop, body)
  assert.equal(response.status, 201)
  const saved = await response.json()
  assert.deepEqual(saved, {
    key: body.key,
    stock: { book: 0, pencils: 5, tape: 3 },
    receipt: {
      id: 1, total: 3975,
      lines: [{ title: 'Pocket notebook', count: 3, unit: 1200, cents: 3600 }, { title: 'Paper tape', count: 1, unit: 375, cents: 375 }],
    },
  })
  await stop()
  const reopened = await start()
  const retry = await post(reopened, { key: body.key, cart: { tape: 1, book: 3, pencils: 0 } })
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), saved)
  assert.equal((await post(reopened, { key: body.key, cart: { ...zero, tape: 1 } })).status, 409)
  assert.deepEqual(await get(reopened), saved.stock)
  assert.deepEqual(await get(reopened, '/api/receipts/1'), saved.receipt)
  assert.equal((await fetch(reopened.url + '/api/receipts/2')).status, 404)
})

test('competing tabs cannot oversell or deduct part of a failed order', async t => {
  const { shop, start } = await fixture(t)
  const other = await start()
  const cart = { book: 2, pencils: 1, tape: 0 }
  const responses = await Promise.all([post(shop, order(cart)), post(other, order(cart))])
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 409])
  assert.deepEqual(await get(other), { book: 1, pencils: 4, tape: 4 })
})

test('reject tampering, invalid quantities, cross-origin requests and oversized input', async t => {
  const { shop } = await fixture(t)
  const body = order({ ...zero, tape: 1 })
  for (const bad of ['{', { ...body, total: 0 }, { ...body, key: 'wrong' },
    order({ tape: 1 }), order({ ...zero, cents: 1 }), ...[-1, 256, 1.5, '1'].map(book => order({ ...zero, book }))]) {
    assert.equal((await post(shop, bad)).status, 400)
  }
  assert.equal((await post(shop, order(zero))).status, 422)
  assert.equal((await post(shop, order({ ...zero, tape: 5 }))).status, 409)
  assert.equal((await post(shop, body, 'http://localhost')).status, 403)
  assert.equal((await post(shop, body, '')).status, 403)
  assert.equal((await post(shop, body, shop.url, 'text/plain')).status, 415)
  assert.equal((await post(shop, 'x'.repeat(513))).status, 413)
  assert.equal((await fetch(shop.url + '/data/shop.sqlite')).status, 404)
  assert.deepEqual(await get(shop), initial)
})

test('receipt write failure rolls the stock change back', async t => {
  const { shop, path } = await fixture(t)
  const db = new DatabaseSync(path)
  try {
    db.exec("CREATE TRIGGER broken BEFORE INSERT ON orders BEGIN SELECT RAISE(ABORT, 'test failure'); END;")
    const body = order({ ...zero, tape: 1 })
    assert.equal((await post(shop, body)).status, 503)
    assert.deepEqual(await get(shop), initial)
    db.exec('DROP TRIGGER broken')
    assert.equal((await post(shop, body)).status, 201)
    assert.deepEqual(await get(shop), { ...initial, tape: 3 })
  } finally {
    db.close()
  }
})

test('two simultaneous copies of the same order return one receipt', async t => {
  const { shop, start } = await fixture(t)
  const other = await start()
  const body = order({ ...zero, pencils: 2 })
  const replies = await Promise.all([post(shop, body), post(other, body)])
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 201])
  assert.deepEqual(await replies[0].json(), await replies[1].json())
  assert.deepEqual(await get(shop), { ...initial, pencils: 3 })
  assert.equal((await fetch(other.url + '/api/receipts/2')).status, 404)
})
