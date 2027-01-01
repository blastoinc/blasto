import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Blasto } from './kit/blasto.mjs'

const read = path => readFileSync(new URL(path, import.meta.url))
const files = new Map([
  ['/', ['text/html', read('index.html')]],
  ['/style.css', ['text/css', read('style.css')]],
  ['/client.js', ['text/javascript', read('client.js')]],
  ['/kit/blasto.mjs', ['text/javascript', read('kit/blasto.mjs')]],
  ['/kit/program.wasm', ['application/wasm', read('kit/program.wasm')]],
])
const rules = await Blasto.load(await WebAssembly.compile(files.get('/kit/program.wasm')[1]))
const catalog = rules.catalog()
const products = Object.keys(catalog)
const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function inventory(db) {
  db.exec(`
    PRAGMA busy_timeout = 1000;
    CREATE TABLE IF NOT EXISTS stock (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      book INTEGER NOT NULL CHECK(book BETWEEN 0 AND 255),
      pencils INTEGER NOT NULL CHECK(pencils BETWEEN 0 AND 255),
      tape INTEGER NOT NULL CHECK(tape BETWEEN 0 AND 255)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      token TEXT UNIQUE NOT NULL,
      cart TEXT NOT NULL,
      receipt TEXT NOT NULL
    ) STRICT;
  `)
  db.prepare('INSERT OR IGNORE INTO stock VALUES (1, ?, ?, ?)')
    .run(catalog.book.quantity, catalog.pencils.quantity, catalog.tape.quantity)
  const available = db.prepare('SELECT book, pencils, tape FROM stock WHERE id = 1')
  const find = db.prepare('SELECT id, cart, receipt FROM orders WHERE token = ?')
  const get = db.prepare('SELECT id, receipt FROM orders WHERE id = ?')
  const sell = db.prepare('UPDATE stock SET book = book - ?, pencils = pencils - ?, tape = tape - ? WHERE id = 1')
  const save = db.prepare('INSERT INTO orders (token, cart, receipt) VALUES (?, ?, ?)')
  const receipt = row => row && { id: row.id, ...JSON.parse(row.receipt) }

  // No await between checking the stock and saving the receipt.
  function order({ key, cart }) {
    const stock = available.get()
    let quote
    try {
      // The generated binding checks the exact cart keys and u8 counts.
      quote = rules.quote(cart, stock)
    } catch {
      return [400, { error: 'Invalid cart.' }]
    }
    const counts = products.map(code => cart[code])
    const encoded = JSON.stringify(counts)
    const prior = find.get(key)
    if (prior) {
      if (prior.cart !== encoded) return [409, { stock, error: 'Order key already used.' }]
      return [200, { stock, receipt: receipt(prior) }]
    }
    if (quote.problem) return [quote.total ? 409 : 422, { stock, error: quote.problem }]
    const lines = products.filter(code => cart[code]).map(code => ({
      title: catalog[code].title, count: cart[code], unit: catalog[code].cents, cents: quote[code],
    }))
    const details = { lines, total: quote.total }
    sell.run(cart.book, cart.pencils, cart.tape)
    const { lastInsertRowid } = save.run(key, encoded, JSON.stringify(details))
    return [201, { stock: available.get(), receipt: { id: lastInsertRowid, ...details } }]
  }

  return {
    stock: () => available.get(),
    receipt: id => receipt(get.get(id)),
    checkout(body) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = order(body)
        db.exec('COMMIT')
        return result
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
}

export async function openShop(path, port = 0) {
  const db = new DatabaseSync(path)
  let shop, host
  async function route(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const origin = 'http://' + host
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
      return res.writeHead(403).end()
    }
    if (req.method === 'GET') {
      const file = files.get(req.url)
      if (file) return res.writeHead(200, { 'Content-Type': file[0] }).end(file[1])
      if (req.url === '/favicon.ico') return res.writeHead(204).end()
      if (req.url === '/api/stock') return send(res, 200, shop.stock())
      const match = /^\/api\/receipts\/([1-9]\d{0,8})$/.exec(req.url)
      if (match) {
        const saved = shop.receipt(Number(match[1]))
        return saved ? send(res, 200, saved) : res.writeHead(404).end()
      }
    }
    if (req.method !== 'POST' || req.url !== '/api/orders') return res.writeHead(404).end()
    if (req.headers.origin !== origin) return res.writeHead(403).end()
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end()
    const chunks = []
    let size = 0
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length
      if (size > 512) {
        req.resume()
        return res.writeHead(413, { Connection: 'close' }).end()
      }
      chunks.push(chunk)
    }
    let body
    try {
      body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    } catch {
      return res.writeHead(400).end()
    }
    if (typeof body?.key !== 'string' || !keyPattern.test(body.key) || !body.cart || Object.keys(body).length !== 2) {
      return res.writeHead(400).end()
    }
    const [status, result] = shop.checkout(body)
    // Only the submitting tab needs the key. Keep it off saved receipts.
    send(res, status, { ...result, key: body.key })
  }
  const server = createServer({ requestTimeout: 10000 }, (req, res) => {
    route(req, res).catch(() => res.writeHead(503).end())
  })
  server.maxConnections = 32
  try {
    shop = inventory(db)
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
  } catch (error) {
    db.close()
    throw error
  }
  host = '127.0.0.1:' + server.address().port
  return {
    url: 'http://' + host,
    close: () => new Promise(resolve => server.close(() => { db.close(); resolve() })),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('data/', import.meta.url), { recursive: true, mode: 0o700 })
  const app = await openShop(fileURLToPath(new URL('data/shop.sqlite', import.meta.url)), 3133)
  console.log('Open ' + app.url)
  process.once('SIGINT', app.close)
  process.once('SIGTERM', app.close)
}
