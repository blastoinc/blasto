// Exchange messages over a WebSocket from a native program, a Worker and a web
// route. A small server on this computer plays the other side, and the native
// program and the Worker must print the same.
// With the path to Wrangler, Cloudflare's own local runtime must agree as well.
// Usage: node tests/websocket.mjs <blasto> [wrangler]
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, request as ask } from 'node:http'
import { createServer as createSecureServer } from 'node:tls'
import { createRequire } from 'node:module'
import zlib from 'node:zlib'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const wrangler = process.argv[3] && resolve(process.argv[3])
const folder = mkdtempSync(join(tmpdir(), 'blasto-websocket-'))
const wait = ms => new Promise(done => setTimeout(done, ms))
const accept = key => createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
const TEXT = 1, BYTES = 2, CLOSE = 8, PING = 9, PONG = 10

// One side of a WebSocket: write frames and collect whole messages.
function line(socket, client, on, head) {
  let rest = Buffer.alloc(0)
  let parts = []
  let kind
  let marked
  const frame = (type, data = '', last = true) => {
    const body = Buffer.from(data)
    const size = body.length < 126 ? [body.length] : body.length < 65536 ? [126, body.length >> 8, body.length & 255] : [127, 0, 0, 0, 0, ...new Uint8Array(new Uint32Array([body.length]).buffer).reverse()]
    if (client) size[0] |= 128
    const mask = client ? randomBytes(4) : Buffer.alloc(0)
    if (client) for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4]
    socket.write(Buffer.concat([Buffer.from([(last ? 128 : 0) | type, ...size]), mask, body]))
  }
  const read = chunk => {
    rest = Buffer.concat([rest, chunk])
    for (;;) {
      if (rest.length < 2) return
      const first = rest[0]
      const type = first & 15
      const last = rest[0] & 128
      const masked = rest[1] & 128
      let size = rest[1] & 127
      let at = 2
      if (size === 126) { if (rest.length < 4) return; size = rest.readUInt16BE(2); at = 4 }
      if (size === 127) { if (rest.length < 10) return; size = Number(rest.readBigUInt64BE(2)); at = 10 }
      // Only a client hides its messages.
      assert.equal(Boolean(masked), !client)
      const mask = masked ? rest.subarray(at, at += 4) : null
      if (rest.length < at + size) return
      const body = Buffer.from(rest.subarray(at, at + size))
      if (mask) for (let i = 0; i < size; i++) body[i] ^= mask[i % 4]
      rest = rest.subarray(at + size)
      if (type >= 8) { on(type, body); continue }
      if (type) { kind = type; marked = Boolean(first & 64) }
      parts.push(body)
      if (!last) continue
      on(kind, Buffer.concat(parts), marked)
      parts = []
    }
  }
  if (head?.length) socket.unshift(head)
  socket.on('data', read)
  socket.on('error', () => {})
  return frame
}

// Compress like a server that keeps what it learned, or that starts afresh.
const SMALL = 64
function squeezer(fresh) {
  const mark = Buffer.from([0, 0, 255, 255])
  const flush = { finishFlush: zlib.constants.Z_SYNC_FLUSH, windowBits: 10 }
  if (fresh) return { pack: async data => zlib.deflateRawSync(data, flush).subarray(0, -4), unpack: async data => zlib.inflateRawSync(Buffer.concat([data, mark]), { finishFlush: flush.finishFlush }) }
  const run = stream => {
    let last = Promise.resolve()
    return data => last = last.then(() => new Promise((done, fail) => {
      const parts = []
      const add = part => parts.push(part)
      stream.on('data', add).once('error', fail)
      stream.write(data)
      stream.flush(zlib.constants.Z_SYNC_FLUSH, () => { stream.off('data', add).off('error', fail); done(Buffer.concat(parts)) })
    }))
  }
  const [pack, unpack] = [run(zlib.createDeflateRaw()), run(zlib.createInflateRaw())]
  return { pack: async data => (await pack(data)).subarray(0, -4), unpack: data => unpack(Buffer.concat([data, mark])) }
}

const seen = []
const goodbye = (code, reason = '') => Buffer.concat([Buffer.from([code >> 8, code & 255]), Buffer.from(reason)])
const photo = Buffer.from([0x89, 0x50, 0, 0xff, 0xfe, 10])
let tries = 0
let restarts = 0
let active = 0
const server = createServer((request, response) => response.end('plain page'))
server.on('upgrade', (request, socket, head) => {
  const { url, headers } = request
  const [path] = url.split('?')
  const visit = { url, headers, got: [] }
  seen.push(visit)
  const refuse = (status, more = '') => socket.end(`HTTP/1.1 ${status} No\r\nContent-Length: 0\r\nConnection: close\r\n${more}\r\n`)
  if (path === '/denied') return refuse(401)
  if (path === '/moved') return refuse(302, 'Location: /echo\r\n')
  if (path === '/plain') return refuse(200)
  const start = path === '/restart' ? ++restarts % 4 : 0
  if (start === 3) return refuse(503)
  if (path === '/busy' && ++tries % 3) return refuse(503)
  const key = path === '/liar' ? 'wrong' : headers['sec-websocket-key']
  const chosen = path === '/other' ? 'coffee' : headers['sec-websocket-protocol']?.split(', ')[0]
  const asked = headers['sec-websocket-extensions'] === 'permessage-deflate'
  const squeeze = path.startsWith('/squeeze') && asked && squeezer(path === '/squeeze-fresh')
  const extension = path === '/strange' ? 'x-tea' : !squeeze ? '' : 'permessage-deflate' + (path === '/squeeze-fresh' ? '; client_no_context_takeover; server_no_context_takeover; server_max_window_bits=10' : '')
  active++
  socket.on('close', () => active--)
  socket.on('end', () => socket.end())
  let order = Promise.resolve()
  const say = line(socket, false, (type, body, marked) => {
    visit.got.push([type, body])
    if (squeeze && type < CLOSE) {
      const size = body.length
      order = order.then(async () => {
        const text = marked ? await squeeze.unpack(body) : body
        visit.sizes = [...visit.sizes ?? [], [text.length, size]]
        const packed = await squeeze.pack(text)
        // Send it in parts, with a ping in between.
        const half = packed.length >> 1
        say(type | SMALL, packed.subarray(0, half), false)
        say(PING, 'now')
        say(0, packed.subarray(half))
        // A message may also come as it is.
        say(TEXT, 'plain')
      })
      return
    }
    if (type === CLOSE) return socket.end(Buffer.from([0x88, body.length, ...body]))
    if (type === PONG || type === PING) return
    if (path === '/echo') return say(type, body)
    // Break off, say that the server restarts, refuse once and then stay.
    if (path === '/restart') {
      if (String(body) !== 'hello') return
      if (start === 1) { say(TEXT, 'Tea'); return wait(50).then(() => socket.destroy()) }
      say(TEXT, start === 2 ? 'Pie' : 'Jam')
      return say(CLOSE, start === 2 ? goodbye(1012, 'back soon') : goodbye(1000))
    }
    if (path === '/deaf') return visit.got.length === 1 && seen.filter(other => other.url === url).length % 2 ? socket.destroy() : say(type, body)
    if (path === '/orders') {
      say(TEXT, JSON.stringify({ order: String(body), minutes: 3 }))
      if (visit.got.length === 2) say(CLOSE, goodbye(1000, 'closed for today'))
    }
  }, head)
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept(key)}\r\n${chosen ? `Sec-WebSocket-Protocol: ${chosen}\r\n` : ''}${extension ? `Sec-WebSocket-Extensions: ${extension}\r\n` : ''}\r\n`)
  if (path === '/squeeze-huge') return squeeze.pack('x'.repeat(17 << 20)).then(packed => { say(TEXT | SMALL, packed) })
  if (path === '/squeeze-most') return squeeze.pack(randomBytes(16 << 20)).then(packed => { assert(packed.length > 16 << 20); say(BYTES | SMALL, packed) })
  if (path === '/squeeze-wrong') return say(TEXT | SMALL, Buffer.from([255, 255, 1, 2, 3]))
  if (path === '/mixed') {
    say(TEXT, '')
    say(TEXT, 'Tea "für" 5 😀\n')
    say(PING, 'still there?')
    say(BYTES, photo)
    say(TEXT, 'a\0b')
    say(TEXT, 'last')
    return say(CLOSE, goodbye(4001, 'too "slow"'))
  }
  if (path === '/odd') return say(CLOSE, goodbye(4002, 'a\0é'))
  if (path === '/parts') {
    say(TEXT, 'Mint ', false)
    say(PING, 'now')
    say(0, 'tea ', false)
    say(0, 'is ready')
    return say(CLOSE)
  }
  if (path === '/broken') { say(TEXT, 'Tea'); return wait(50).then(() => socket.destroy()) }
  if (path === '/large') { say(TEXT, 'x'.repeat(2 << 20)); return say(CLOSE, goodbye(1000)) }
  if (path === '/huge') return say(TEXT, 'x'.repeat(17 << 20))
  if (path === '/flood') { for (let i = 0; i < 150000; i++) say(TEXT, ''); return }
  if (path === '/late') return wait(900).then(() => say(TEXT, 'Tea at last'))
})

// The part of Cloudflare's fetch that opens a WebSocket. Node.js has no such
// call. Cloudflare closes and answers pings by itself, so this does too.
const usual = globalThis.fetch
globalThis.fetch = (address, options = {}) => {
  if (new Headers(options.headers).get('upgrade') !== 'websocket') return usual(address, options)
  assert.match(address, /^http:/)
  assert.equal(options.redirect, 'manual')
  return new Promise((done, fail) => {
    const key = randomBytes(16).toString('base64')
    const headers = { ...Object.fromEntries(new Headers(options.headers)), Connection: 'Upgrade', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key }
    const call = ask(address, { headers, signal: options.signal })
    call.on('error', fail)
    call.on('response', reply => { reply.resume(); done(new Response(null, { status: reply.statusCode === 200 ? 204 : reply.statusCode, headers: reply.headers })) })
    call.on('upgrade', (reply, socket, head) => {
      if (reply.headers['sec-websocket-accept'] !== accept(key)) { socket.destroy(); return done(new Response(null, { status: 200 })) }
      const hear = { message: [], close: [], error: [] }
      const tell = (name, event) => hear[name].forEach(run => run(event))
      let ended = false
      let frame
      const webSocket = {
        binaryType: 'blob',
        addEventListener: (name, run) => hear[name].push(run),
        accept() {
          frame = line(socket, true, (type, body) => {
            if (type === PING) return frame(PONG, body)
            if (type === TEXT) return tell('message', { data: String(body) })
            if (type === BYTES) return tell('message', { data: webSocket.binaryType === 'arraybuffer' ? body.buffer.slice(body.byteOffset, body.byteOffset + body.length) : new Blob([body]) })
            if (type !== CLOSE) return
            if (!ended) tell('close', { code: body.length ? body.readUInt16BE(0) : 1005, reason: String(body.subarray(2)) })
            ended = true
          }, head)
          socket.on('close', () => { if (!ended) { ended = true; tell('error', {}); tell('close', { code: 1006, reason: '' }) } })
        },
        send(data) {
          if (ended) throw new Error('closed')
          frame(typeof data === 'string' ? TEXT : BYTES, data)
        },
        close(code, reason) {
          frame(CLOSE, code ? goodbye(code, reason) : '')
          ended = true
        },
      }
      done({ status: 101, ok: false, headers: new Headers(reply.headers), body: null, webSocket })
    })
    call.end()
  })
}

writeFileSync(join(folder, 'cafe.blasto'), `import { connect, send, sendBytes, next, nextFull, close, closeWith } from "blasto:websocket";
import { request as push } from "blasto:apns";

function say(reply: string): void { console.log(reply); }
function open(url: string, kind: string): string {
    if (kind === "secret") { return connect(url, { bearerEnv: "CAFE_TOKEN", queryEnv: { key: "CAFE_KEY" }, headers: { "X-Table": "3" }, headersEnv: { "X-Pin": "CAFE_PIN" } }); }
    if (kind === "protocol") { return connect(url, { protocol: "tea.v2, tea.v1" }); }
    if (kind === "retry") { return connect(url, { maxRetries: 2 }); }
    if (kind === "again") { return connect(url, { reconnect: true, startWith: "hello", timeoutMs: 5000 }); }
    if (kind === "small") { return connect(url, { compress: true }); }
    if (kind === "short") { return connect(url, { timeoutMs: 400 }); }
    return connect(url);
}
function read(socket: string): string {
    if (const text = next(socket)) { return text; } else (const reason) { return "!" + reason; }
}
function readFull(socket: string): string {
    if (const text = nextFull(socket)) { return text; } else (const reason) { return "!" + reason; }
}
function main(url: string, kind: string, step: string): void {
    // Apple needs HTTP/2, and a WebSocket needs HTTP/1.1.
    if (step === "push") { say(push("POST", "/3/device/1", "{}")); return; }
    if (step === "open") {
        if (const text = connect(url, { protocol: "tea.v2", compress: kind === "small" })) { say("open"); } else (const reason) { say("!" + reason); }
        return;
    }
    const socket = open(url, kind);
    if (step === "talk") {
        say(send(socket, "Mint tea \\"3\\" 😀"));
        say(read(socket));
        say(sendBytes(socket, "iVAA//4K"));
        say(read(socket));
        say(readFull(socket));
        if (const sent = sendBytes(socket, "?")) { say(sent); } else (const reason) { say("!" + reason); }
        say(send(socket, ""));
        say(readFull(socket));
        say(closeWith(socket, 4000, "all done"));
        say(read(socket));
        say(readFull(socket));
        if (const sent = send(socket, "more")) { say(sent); } else (const reason) { say("!" + reason); }
        say(close(socket));
    }
    if (step === "orders") {
        send(socket, "Tea");
        send(socket, "Cake");
        let text = next(socket);
        while (text !== "") { say(text); text = next(socket); }
        say("closed");
    }
    if (step === "full") {
        let text = readFull(socket);
        while (!text.startsWith("!")) { say(text); text = readFull(socket); }
        say(text);
    }
    if (step === "size") { say(\`\${next(socket).length}\`); say(read(socket)); }
    if (step === "full size") { say(\`\${readFull(socket).length}\`); }
    if (step === "patient") {
        let text = read(socket);
        while (text.startsWith("!no message")) { say(text); text = read(socket); }
        say(text);
    }
    if (step === "busy") {
        // Wait for something else while the messages pile up.
        say(read(connect(url.replace("flood", "late")) ?? ""));
    }
    if (step === "texts") {
        let text = read(socket);
        while (text !== "") { say(text); text = read(socket); }
        say("closed");
    }
    if (step === "resend") {
        // The first connection is gone by now.
        say(read(socket));
        say(send(socket, "Tea"));
        say(read(socket));
    }
    if (step === "squeeze") {
        const menu = "Mint tea, black tea and é. ".repeat(4000);
        for (let time = 0; time < 3; time++) {
            say(send(socket, \`\${time} \${menu}\`));
            if (read(socket) === \`\${time} \${menu}\`) { say("same"); }
            say(read(socket));
        }
        say(send(socket, "short"));
        say(read(socket) + read(socket));
        say(sendBytes(socket, "iVAA//4K".repeat(20000)));
        if (readFull(socket) === "{\\"type\\":\\"bytes\\",\\"base64\\":\\"" + "iVAA//4K".repeat(20000) + "\\"}") { say("same file"); }
        say(read(socket));
        say(close(socket));
    }
    if (step === "leave") { say(send(socket, "Tea")); }
}
`)
writeFileSync(join(folder, 'web.blasto'), `import { connect, send, next } from "blasto:websocket";
import { get as setting } from "blasto:env";
function cook(item: string): string {
    const socket = connect(setting("CAFE_URL") ?? "");
    if (send(socket, item) !== "OK") { return "not sent"; }
    return next(socket);
}
@GET("/cook") function route(count: u32): string { return cook(\`Tea \${count}\`); }
function main(): void {}
`)

let web
let secureServer
let kitchen
let cloud
// Start the same Worker in Cloudflare's local runtime and return its address.
async function startCloud() {
  writeFileSync(join(folder, 'worker.mjs'), `import program from './worker/program.wasm'
import { run } from './worker/host.mjs'
const { Suspending } = WebAssembly
export default {
  async fetch(request) {
    const { args, env, pause } = await request.json()
    WebAssembly.Suspending = pause ? Suspending : undefined
    try {
      return new Response(await run(program, args, env))
    } catch (error) {
      return new Response(error.message, { status: 500 })
    }
  },
}`)
  // With a date after March 2026, a file message is a Blob unless the Worker
  // asks for something else.
  const config = { name: 'blasto-websocket-test', main: 'worker.mjs', compatibility_date: '2026-12-01' }
  writeFileSync(join(folder, 'wrangler.json'), JSON.stringify(config))
  let log = ''
  cloud = spawn(wrangler, ['dev', '--local', '--ip', '127.0.0.1', '--port', '0'], {
    cwd: folder,
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (const output of [cloud.stdout, cloud.stderr]) output.on('data', data => { log += data })
  for (let i = 0; i < 300 && cloud.exitCode === null; i++) {
    const address = /Ready on (http:\/\/127\.0\.0\.1:\d+)\s/.exec(log)?.[1]
    if (address) return address
    await wait(200)
  }
  throw new Error(`the Worker did not start: ${log}`)
}
try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 26 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', ...args], process.env)
  await Promise.all([build('cafe.blasto', '-o', 'cafe'), build('cafe.blasto', '--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const local = `ws://127.0.0.1:${server.address().port}`
  const env = { PATH: process.env.PATH, HOME: folder, CAFE_TOKEN: 'practice', CAFE_KEY: 'a key&more', CAFE_PIN: '1234' }
  const targets = {
    native: args => run(join(folder, 'cafe'), args, env),
    worker: args => host.run(program, args, env),
  }
  // A runtime that can pause a program does so. Try the other way too.
  const { Suspending } = WebAssembly
  if (Suspending) {
    targets.restarted = async args => {
      WebAssembly.Suspending = undefined
      try { return await host.run(program, args, env) } finally { WebAssembly.Suspending = Suspending }
    }
  }
  if (wrangler) {
    const address = await startCloud()
    for (const pause of [true, false]) {
      targets[pause ? 'cloudflare' : 'cloudflare restarted'] = async args => {
        const reply = await usual(address, { method: 'POST', body: JSON.stringify({ args, env, pause }) })
        const text = await reply.text()
        if (!reply.ok) throw new Error(text)
        return text
      }
    }
  }
  const quiet = async name => {
    for (let i = 0; active && i < 300; i++) await wait(10)
    assert.equal(active, 0, `${name}: a connection stayed open`)
  }
  const same = async (expected, path, step, kind = 'usual') => {
    const visits = []
    for (const [name, start] of Object.entries(targets)) {
      const from = seen.length
      const out = await start([local + path, kind, step]).catch(error => '!' + error.message)
      if (expected instanceof RegExp) assert.match(out, expected, `${name} ${path}`)
      else assert.equal(out, expected.join?.('\n') ?? expected, `${name} ${path} ${step}`)
      await quiet(`${name} ${path}`)
      visits.push(seen.slice(from))
    }
    return visits
  }

  const base64 = photo.toString('base64')
  for (const [visit] of await same(['OK', 'Mint tea "3" 😀', 'OK', '!this message is a file, not text. Read it with nextFull', `{"type":"bytes","base64":"${base64}"}`, '!write the message as base64 text', 'OK', '{"type":"text","text":""}', 'OK', '', '!this connection is closed', '!this connection is closed', 'OK'], '/echo', 'talk')) {
    assert.deepEqual(visit.got.map(([type]) => type), [TEXT, BYTES, TEXT, CLOSE])
    assert.deepEqual(visit.got[1][1], photo)
    assert.deepEqual(visit.got[3][1], goodbye(4000, 'all done'))
    assert.equal(visit.headers['user-agent'], 'blasto')
  }
  await same(['{"order":"Tea","minutes":3}', '{"order":"Cake","minutes":3}', 'closed'], '/orders', 'orders')
  const zero = Buffer.from('a\0b').toString('base64')
  for (const [visit] of await same(['{"type":"text","text":""}', '{"type":"text","text":"Tea \\"für\\" 5 😀\\n"}', `{"type":"bytes","base64":"${base64}"}`, `{"type":"bytes","base64":"${zero}"}`, '{"type":"text","text":"last"}', '{"type":"close","code":4001,"reason":"too \\"slow\\""}', '!this connection is closed'], '/mixed', 'full')) {
    assert.equal(String(visit.got.find(([type]) => type === PONG)?.[1]), 'still there?')
  }
  await same(['{"type":"close","code":4002,"reason":"a\\u0000é"}', '!this connection is closed'], '/odd', 'full')
  await same(['{"type":"text","text":"Tea"}', '!the connection broke off'], '/broken', 'full')
  await same([String(2 << 20), ''], '/large', 'size')
  await same(['!no message came in time', '!no message came in time', 'Tea at last'], '/late', 'patient', 'short')
  // A connection that breaks off comes back, and says hello each time.
  for (const visits of await same(['Tea', 'Pie', 'Jam', 'closed'], '/restart', 'texts', 'again')) {
    assert.equal(visits.length, 4)
    for (const at of [0, 1, 3]) assert.equal(String(visits[at].got[0][1]), 'hello')
  }
  await same(['{"type":"text","text":"Tea"}', '{"type":"reconnected"}', '{"type":"text","text":"Pie"}', '{"type":"reconnected"}', '{"type":"text","text":"Jam"}', '{"type":"close","code":1000,"reason":""}', '!this connection is closed'], '/restart', 'full', 'again')
  await same(['hello', 'OK', 'Tea'], '/deaf', 'resend', 'again')
  // The whole server is away for a while.
  let kitchens = []
  const cook = (port, words) => new Promise(ready => {
    const away = createServer()
    away.on('upgrade', (request, socket, head) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept(request.headers['sec-websocket-key'])}\r\n\r\n`)
      const say = line(socket, false, type => { if (type === CLOSE) socket.end() }, head)
      say(TEXT, words)
      if (words === 'back') return say(CLOSE, goodbye(1000))
      setTimeout(() => {
        // Stop listening first, so nobody comes in during the break.
        const same = away.address().port
        away.close(() => setTimeout(() => cook(same, 'back'), 1200))
        socket.destroy()
      }, 50)
    })
    kitchens.push(away)
    away.listen(port, '127.0.0.1', () => ready(away.address().port))
  })
  try {
    for (const [name, start] of Object.entries(targets)) {
      const port = await cook(0, 'here')
      assert.equal(await start([`ws://127.0.0.1:${port}/`, 'again', 'texts']), 'here\nback\nclosed', name)
      kitchens.forEach(one => { one.closeAllConnections(); one.close() })
      kitchens = []
    }
  } finally {
    kitchens.forEach(one => one.close())
  }
  // The end of the program closes what it left open.
  await same('OK', '/echo', 'leave')

  for (const [visit] of await same('OK', '/echo?table=2', 'leave', 'secret')) {
    assert.equal(new URL(visit.url, 'http://x').search, '?table=2&key=a+key%26more')
    assert.equal(visit.headers.authorization, 'Bearer practice')
    assert.equal(visit.headers['x-table'], '3')
    assert.equal(visit.headers['x-pin'], '1234')
  }
  for (const [visit] of await same('OK', '/echo', 'leave', 'protocol')) assert.equal(visit.headers['sec-websocket-protocol'], 'tea.v2, tea.v1')
  await same('open', '/echo', 'open')
  for (const [path, reason] of [
    ['/denied', 'HTTP 401'],
    ['/moved', 'HTTP 302'],
    ['/plain', 'the server did not open a WebSocket'],
    ['/other', 'the server chose a protocol that the program did not offer'],
  ]) await same(`!${reason}`, path, 'open')
  // Cloudflare checks the server's answer itself and has its own reason.
  await same(/^!(the server did not open a WebSocket|HTTP 502)$/, '/liar', 'open')
  for (const visits of await same('OK', '/busy', 'leave', 'retry')) assert.equal(visits.length, 3)
  for (const start of Object.values(targets)) {
    const out = await start([`${local}/huge`, 'usual', 'full'])
    assert.match(out, /^!a message exceeds (16 MiB|4 MiB, the limit in a Worker)$/)
  }

  // Empty messages must not fill up a Worker that is busy.
  const from = seen.length
  assert.equal(await targets.worker([`${local}/flood`, 'usual', 'busy']), 'Tea at last')
  await quiet('flood')
  assert.deepEqual(seen[from].got[0], [CLOSE, goodbye(1009)])
  // Longer messages get smaller on the way. Cloudflare does this by itself.
  const squeezed = [...Array(3).fill(['OK', 'same', 'plain']).flat(), 'OK', 'shortplain', 'OK', 'same file', 'plain', 'OK'].join('\n')
  const real = Object.entries(targets).filter(([name]) => /native|cloudflare/.test(name))
  for (const [name, start] of real) {
    for (const path of ['/squeeze', '/squeeze-fresh']) {
      const at = seen.length
      assert.equal(await start([local + path, 'small', 'squeeze']), squeezed, name + path)
      const sizes = seen[at].sizes
      assert.equal(sizes.length, 5)
      for (const [whole, sent] of [...sizes.slice(0, 3), sizes[4]]) assert(whole > 100000 && sent < whole / 50, `${name} ${path} ${sizes}`)
      // A side that remembers the last message needs even less.
      if (path === '/squeeze') assert(sizes[1][1] < sizes[0][1], `${name} ${sizes}`)
      await quiet(name + path)
    }
  }
  assert.match(await targets.native([`${local}/squeeze-huge`, 'small', 'full']), /^!a message exceeds 16 MiB$/)
  assert.equal(await targets.native([`${local}/squeeze-most`, 'small', 'full size']), String(Math.ceil((16 << 20) / 3) * 4 + '{"type":"bytes","base64":""}'.length))
  assert.equal(await targets.native([`${local}/squeeze-wrong`, 'small', 'full']), '!the connection broke off')
  for (const kind of ['usual', 'small']) assert.equal(await targets.native([`${local}/strange`, kind, 'open']), '!the server chose a kind of compression that the program did not offer')
  // A service that cannot do it still works.
  for (const [visit] of await same('OK', '/echo', 'leave', 'small')) assert.equal(visit.headers['sec-websocket-extensions'], 'permessage-deflate')
  if (wrangler) {
    // Wrangler brings the usual WebSocket server of Node.js along.
    const near = createRequire(createRequire(join(dirname(wrangler), 'x')).resolve('miniflare'))
    const { WebSocketServer } = near('ws')
    for (const more of [{}, { serverNoContextTakeover: true, clientNoContextTakeover: true, serverMaxWindowBits: 10 }]) {
      const other = new WebSocketServer({ port: 0, host: '127.0.0.1', perMessageDeflate: { threshold: 0, ...more } })
      await new Promise(ready => other.on('listening', ready))
      let packed = 0
      other.on('connection', one => one.on('message', (data, binary) => { packed += one.extensions === 'permessage-deflate'; one.send(data, { binary }); one.send('plain') }))
      try {
        for (const [name, start] of real) assert.equal(await start([`ws://127.0.0.1:${other.address().port}/`, 'small', 'squeeze']), squeezed, `${name} with ws`)
        assert.equal(packed, 5 * real.length)
      } finally {
        other.clients.forEach(one => one.terminate())
        other.close()
      }
    }
  }

  // An encrypted connection asks for HTTP/1.1 only. The program does not trust
  // this server, so it stops right after that.
  let offered
  secureServer = createSecureServer({ ALPNCallback: ({ protocols }) => { offered = protocols } })
  secureServer.on('tlsClientError', () => {})
  await new Promise(ready => secureServer.listen(0, '127.0.0.1', ready))
  assert.match(await targets.native([`wss://localhost:${secureServer.address().port}/`, 'usual', 'open']), /^!/)
  assert.deepEqual(offered, ['http/1.1'])

  // The example prints what its guide shows.
  const example = resolve(dirname(fileURLToPath(import.meta.url)), '../examples/websocket')
  await build(join(example, 'order.blasto'), '-o', 'order')
  kitchen = spawn(process.execPath, [join(example, 'kitchen.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise(ready => kitchen.stdout.once('data', ready))
  assert.equal(await run(join(folder, 'order'), ['ws://127.0.0.1:8902', 'Tea'], env), 'OK\nTea is on the stove\nTea is ready')

  // A web route opens one for each visitor and closes it at the end.
  await build('web.blasto', '--emit=server', '-o', 'web')
  web = spawn(join(folder, 'web'), ['--port', '0'], { env: { ...env, CAFE_URL: `${local}/echo`, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
  const place = await new Promise((done, fail) => {
    let text = ''
    const look = chunk => { text += chunk; const found = text.match(/http:\/\/[\d.a-z]+:\d+/); if (found) done(found[0]) }
    web.stdout.on('data', look)
    web.stderr.on('data', look)
    web.on('exit', () => fail(new Error(text)))
  })
  const pages = await Promise.all(Array.from({ length: 20 }, (_, i) => usual(`${place}/cook?count=${i}`).then(page => page.text())))
  pages.forEach((page, i) => assert.match(page, new RegExp(`Tea ${i}"?`)))
  await quiet('web')
  console.log('Messages go both ways from native programs, Workers and web routes.')
} finally {
  web?.kill()
  secureServer?.close()
  kitchen?.kill()
  cloud?.kill()
  server.closeAllConnections()
  server.close()
}
