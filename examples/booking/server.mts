import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { Blasto } from './kit/blasto.mjs'
import { openPool } from './pool.mts'
import type { Request } from './worker.mts'

const read = (name: string) => readFileSync(new URL(name, import.meta.url))
const rules = await Blasto.load(await WebAssembly.compile(read('kit/program.wasm')))
const sessions = ['9:00 AM', '11:00 AM', '2:00 PM'].map((time, index) => {
  const slot = index + 1
  return { slot, time, capacity: rules.plan({ slot, guest: 'Maya', people: 1 }).capacity }
})
const pages = new Map([
  ['/', { type: 'text/html', body: read('index.html') }],
  ['/style.css', { type: 'text/css', body: read('style.css') }],
  ['/client.js', { type: 'text/javascript', body: read('client.js') }],
])

function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
}

async function requestBody(req: IncomingMessage): Promise<Request | undefined> {
  const chunks = []
  let size = 0
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    size += part.length
    if (size > 512) return
    chunks.push(part)
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
}

export async function openStudio(path: string, port = 0) {
  const pool = await openPool(path)
  let host: string

  async function route(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return res.writeHead(403).end()
    }
    if (req.method === 'GET') {
      const page = pages.get(req.url ?? '')
      if (page) return res.writeHead(200, { 'Content-Type': page.type + '; charset=utf-8' }).end(page.body)
      if (req.url === '/favicon.ico') return res.writeHead(204).end()
      if (req.url === '/api/sessions') {
        const result = await pool.run({ type: 'list' })
        if (!('rows' in result)) return res.writeHead(503).end()
        return json(res, 200, sessions.map(session => ({
          ...session, booking: result.rows.find(row => row.slot === session.slot) ?? null,
        })))
      }
    }
    if (req.method !== 'POST' || req.url !== '/api/book') return res.writeHead(404).end()
    if (req.headers.origin !== 'http://' + host) return res.writeHead(403).end()
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end()
    const requestId = req.headers['idempotency-key']
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(requestId))) {
      return res.writeHead(400).end()
    }
    let request
    let plan
    try {
      request = await requestBody(req)
      if (request === undefined) {
        req.resume()
        return res.writeHead(413, { Connection: 'close' }).end()
      }
      // The generated loader checks exact keys, field types and integer ranges.
      plan = rules.plan(request)
    } catch {
      return res.writeHead(400).end()
    }
    if (!plan.blocks) return res.writeHead(422).end()
    const { slot, guest, people } = request
    const row = { slot, guest, people, blocks: plan.blocks, createdAt: new Date().toISOString() }
    const result = await pool.run({ type: 'book', row, requestId })
    if ('receipt' in result) return json(res, result.created ? 201 : 200, result.receipt)
    if (!('booked' in result)) return res.writeHead(503).end()
    if (!result.booked) return res.writeHead(409).end()
    return json(res, 201, row)
  }

  const server = createServer({ requestTimeout: 10000 }, (req, res) => {
    route(req, res).catch(() => res.writeHead(503).end())
  })
  server.maxConnections = 32
  server.listen(port, '127.0.0.1')
  try {
    await once(server, 'listening')
  } catch (error) {
    await pool.close()
    throw error
  }
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected a local TCP port.')
  host = '127.0.0.1:' + address.port
  return {
    url: 'http://' + host,
    async close() {
      if (!server.listening) return
      const stopped = once(server, 'close')
      server.close()
      await stopped
      await pool.close()
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('data/', import.meta.url), { recursive: true, mode: 0o700 })
  const app = await openStudio(fileURLToPath(new URL('data/studio.sqlite', import.meta.url)), 3132)
  console.log('Open ' + app.url)
  process.once('SIGINT', () => void app.close())
  process.once('SIGTERM', () => void app.close())
}
