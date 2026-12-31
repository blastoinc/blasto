import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { history } from './history.mjs'

// Only these three files may leave the server.
const assets = new Map([
  ['/', ['text/html', 'index.html']],
  ['/style.css', ['text/css', 'style.css']],
  ['/client.js', ['text/javascript', 'client.js']],
].map(([path, [type, name]]) => [path, { type, body: readFileSync(new URL(name, import.meta.url)) }]))

function event(response, type, id, data) {
  if (response.writableLength > 16384) return response.destroy()
  response.write(`event: ${type}\nid: ${id}\ndata: ${JSON.stringify(data)}\n\n`)
}

export async function openRoom({ port = 0, folder } = {}) {
  const room = history(folder)
  const streams = new Set()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  let host
  const local = req => req.headers.host === host && req.method === 'GET' &&
    (!req.headers.origin || req.headers.origin === 'http://' + host) &&
    (!req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site']))

  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' ws://" + host +
      "; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    if (!local(req)) return res.writeHead(403).end()
    if (req.url === '/favicon.ico') return res.writeHead(204).end()
    const asset = assets.get(req.url)
    if (asset) return res.writeHead(200, { 'Content-Type': asset.type + '; charset=utf-8' }).end(asset.body)
    if (req.url !== '/events') return res.writeHead(404).end()
    if (streams.size >= 8) return res.writeHead(503).end()
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.write('retry: 1500\n\n')
    streams.add(res)
    res.on('close', () => streams.delete(res))
    room.resume(req.headers['last-event-id'], (type, id, data) => event(res, type, id, data))
  })

  server.maxConnections = 32
  server.on('upgrade', (req, socket, head) => {
    if (!local(req) || req.headers.origin !== 'http://' + host || req.url !== '/send') {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    }
    if (sockets.clients.size >= 8) return socket.end('HTTP/1.1 503 Busy\r\nConnection: close\r\n\r\n')
    sockets.handleUpgrade(req, socket, head, ws => {
      let allowance = 8
      let since = Date.now()
      ws.alive = true
      ws.on('pong', () => { ws.alive = true })
      ws.on('error', () => ws.terminate())
      ws.on('message', (bytes, binary) => {
        if (ws.readyState !== ws.OPEN) return
        if (binary) return ws.close(1003, 'Text only')
        if (Date.now() - since >= 1000) {
          allowance = 8
          since = Date.now()
        }
        if (--allowance < 0) return ws.close(1008, 'Slow down')
        let input
        try {
          input = JSON.parse(bytes.toString())
        } catch {
          return ws.send(JSON.stringify({ error: 'Send a JSON note.' }))
        }
        let result
        try {
          result = room.post(input ?? {})
        } catch {
          return ws.send(JSON.stringify({ error: 'Could not save this note.' }))
        }
        const { error, note } = result
        if (error) return ws.send(JSON.stringify({ error }))
        for (const stream of streams) event(stream, 'note', note.id, note)
        ws.send(JSON.stringify({ id: note.id }))
      })
    })
  })

  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  host = '127.0.0.1:' + server.address().port
  const timer = setInterval(() => {
    for (const res of streams) {
      if (!res.write(': keep-alive\n\n')) res.destroy()
    }
    for (const ws of sockets.clients) {
      if (!ws.alive || ws.bufferedAmount > 16384) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15000)
  return {
    url: 'http://' + host,
    close() {
      if (!server.listening) return
      clearInterval(timer)
      for (const res of streams) res.end()
      for (const ws of sockets.clients) ws.terminate()
      sockets.close()
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      return closed
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv.includes('--save') ? fileURLToPath(new URL('history/', import.meta.url)) : undefined
  const { url } = await openRoom({ port: 3131, folder })
  console.log('Open two tabs at ' + url)
}
