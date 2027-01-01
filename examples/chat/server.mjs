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

function publicNote({ id, time, author, text }) {
  return { id, time, author, text }
}

function event(response, type, id, data) {
  if (response.writableLength > 16384) return response.destroy()
  response.write(`event: ${type}\nid: ${id}\ndata: ${JSON.stringify(data)}\n\n`)
}

export async function openRoom({ port = 0, folder, shared } = {}) {
  if (shared !== undefined && folder !== undefined) throw new Error('Choose one history mode.')
  const room = shared === undefined ? history(folder) : (await import('./shared.mjs')).sharedHistory(shared)
  const streams = new Map()

  // Use the same cursor for a reconnect, a local write and a peer update.
  // A new reader needs a snapshot. An empty cursor has seen the empty room.
  function deliver(res, notes) {
    const last = streams.get(res)
    const latest = notes.at(-1)?.id ?? ''
    if (last === latest) return
    const index = notes.findIndex(note => note.id === last)
    if (last !== '' && index < 0) {
      event(res, 'snapshot', latest, notes.map(publicNote))
    } else {
      for (const note of notes.slice(index + 1)) event(res, 'note', note.id, publicNote(note))
    }
    streams.set(res, latest)
  }
  function publish(notes) {
    for (const res of streams.keys()) deliver(res, notes)
  }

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
    let notes
    try {
      notes = room.read()
    } catch {
      return res.writeHead(503).end()
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.write('retry: 1500\n\n')
    streams.set(res, req.headers['last-event-id'] || undefined)
    res.on('close', () => streams.delete(res))
    deliver(res, notes)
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
        const { error, note, receipt } = result
        if (error) return ws.send(JSON.stringify({ error }))
        if (receipt) return ws.send(JSON.stringify({ id: receipt }))
        publish(result.notes)
        ws.send(JSON.stringify({ id: note.id }))
      })
    })
  })

  try {
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
  } catch (error) {
    room.close?.()
    throw error
  }
  host = '127.0.0.1:' + server.address().port
  const poll = shared === undefined ? undefined : setInterval(() => {
    if (!streams.size) return
    try {
      publish(room.read())
    } catch {
      // Reconnect from the last delivered ID instead of showing a stale feed.
      for (const res of streams.keys()) res.destroy()
    }
  }, 100)
  const timer = setInterval(() => {
    for (const res of streams.keys()) {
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
      clearInterval(poll)
      room.close?.()
      for (const res of streams.keys()) res.end()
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
  const args = process.argv.slice(2)
  let options = { port: 3131 }
  if (args[0] === '--shared' && (args.length === 2 || args.length === 3)) {
    options = { shared: args[1] }
    if (args.length === 3) {
      const port = Number(args[2])
      if (!/^[0-9]+$/.test(args[2]) || port < 1024 || port > 65535) {
        throw new Error('Choose a port between 1024 and 65535.')
      }
      options.port = port
    }
  } else if (args.length === 1 && args[0] === '--save') {
    options.folder = fileURLToPath(new URL('history/', import.meta.url))
  } else if (args.length) {
    throw new Error('Use --save or --shared /absolute/path/to/private-directory [port].')
  }
  const { url } = await openRoom(options)
  console.log('Open two tabs at ' + url)
}
