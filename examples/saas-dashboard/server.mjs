import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { rules } from './rules.mjs'

// Synthetic build minutes from Monday through Sunday.
const workspaces = new Map([
  ['harbor', {
    included: 1000,
    latest: [120, 150, 80, 190, 175, 40, 25],
    previous: [120, 150, 180, 220, 160, 90, 80],
  }],
  ['spruce', {
    included: 600,
    latest: [95, 105, 80, 170, 140, 65, 45],
    previous: [0, 0, 0, 0, 0, 0, 0],
  }],
])

const assets = new Map([
  ['/', 'text/html', 'index.html'],
  ['/style.css', 'text/css', 'style.css'],
  ['/client.js', 'text/javascript', 'client.js'],
].map(([path, type, name]) => [path, { type, body: readFileSync(new URL(name, import.meta.url)) }]))

// Allocate exactly two queues and store at most eight timestamps in each.
// Both weeks draw from the same budget. Rejections never extend the wait.
function limiter() {
  const queues = new Map([...workspaces.keys()].map(id => [id, []]))
  return (id, now) => {
    const times = queues.get(id)
    while (times.length && times[0] <= now - 10000) times.shift()
    if (times.length >= 8) return Math.ceil((times[0] + 10000 - now) / 1000)
    times.push(now)
    return 0
  }
}

export async function openDashboard(now = () => performance.now()) {
  const retryAfter = limiter()
  const server = createServer({ requestTimeout: 5000, maxHeaderSize: 8192 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const host = '127.0.0.1:' + req.socket.localPort
    const { host: hosts, origin } = req.headersDistinct
    if (hosts?.length !== 1 || hosts[0] !== host ||
        (origin && (origin.length !== 1 || origin[0] !== 'http://' + host))) {
      return res.writeHead(403).end()
    }
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET', Connection: 'close' }).end()
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) {
      return res.writeHead(400, { Connection: 'close' }).end()
    }
    const asset = assets.get(req.url)
    if (asset) return res.writeHead(200, { 'Content-Type': asset.type + '; charset=utf-8' }).end(asset.body)
    if (req.url === '/favicon.ico') return res.writeHead(204).end()
    if (req.url.split('?')[0] !== '/api/usage') return res.writeHead(404).end()

    const site = req.headers['sec-fetch-site']
    if (site && site !== 'same-origin' && site !== 'none') return res.writeHead(403).end()
    const match = /^\/api\/usage\?workspace=([a-z]{1,16})&week=(latest|previous)$/.exec(req.url)
    if (!match || !workspaces.has(match[1])) return res.writeHead(400).end()
    const [, workspace, week] = match
    const wait = retryAfter(workspace, now())
    if (wait) return res.writeHead(429, { 'Retry-After': String(wait) }).end()

    const data = workspaces.get(workspace)
    const daily = data[week]
    try {
      const totals = rules.summarize(daily, data.included)
      const body = JSON.stringify({ workspace, week, daily, included: data.included, totals })
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(body)
    } catch {
      res.writeHead(503).end()
    }
  })
  server.maxConnections = 32
  server.setTimeout(5000)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise(resolve => server.close(resolve)),
  }
}

if (import.meta.main) {
  const app = await openDashboard()
  console.log('Open ' + app.url)
  process.once('SIGINT', app.close)
  process.once('SIGTERM', app.close)
}
