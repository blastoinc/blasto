// Let visitors in over a WebSocket. Node.js plays the visitors, and the native
// server must act the same as a Worker in Cloudflare's own local runtime, both
// when that runtime can pause a program and when it cannot.
// Usage: node tests/websocket_server.mjs <blasto> [wrangler]
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const cli = resolve(process.argv[2])
const wrangler = process.argv[3] && resolve(process.argv[3])
const folder = mkdtempSync(join(tmpdir(), 'blasto-websocket-server-'))
const source = join(folder, 'cafe.blasto')
const wait = ms => new Promise(done => setTimeout(done, ms))

writeFileSync(source, `import { connect, next, nextFull, send, sendBytes, close, closeWith } from "blasto:websocket";

/// Take orders until the visitor leaves.
@WEBSOCKET("/orders")
function orders(visitor: string): void {
    let drink = next(visitor);
    while (drink !== "") {
        console.log(\`order \${drink}\`);
        send(visitor, \`\${drink} is on the stove\`);
        send(visitor, \`\${drink} is ready\`);
        drink = next(visitor);
    }
    console.log("visitor left");
}

@WEBSOCKET("/table", "tea.v1", day >= 1 && day <= 366, seat >= 1 && seat <= 4)
function table(visitor: string, seat: u8, day: u16): void {
    send(visitor, \`Seat \${seat} on day \${day}\`);
    if (const message = nextFull(visitor)) { send(visitor, message); } else (const reason) { console.log(reason); }
    sendBytes(visitor, "iVAA//4K");
    if (const message = nextFull(visitor)) { console.log(message); } else (const reason) { console.log(\`table: \${reason}\`); }
}

@WEBSOCKET("/ways")
function ways(visitor: string): void {
    const way = next(visitor);
    if (way === "close") { close(visitor); }
    if (way === "own") { closeWith(visitor, 4000, "All done"); }
    if (way === "fail") { const zero: u32 = way.length - way.length; send(visitor, \`\${1 / zero}\`); }
    if (way === "flood") { for (let i = 0; i < 900000; i++) { send(visitor, "Tea ".repeat(1000)); } }
    // Work goes on after the visitor is gone.
    console.log(\`after \${way}: \${send(visitor, "more") ?? "gone"}\`);
}

@WEBSOCKET("/relay")
function relay(visitor: string): void {
    const kitchen = connect(next(visitor));
    let drink = next(visitor);
    while (drink !== "") {
        send(kitchen, drink);
        send(visitor, \`\${next(kitchen)}, \${next(kitchen)}\`);
        drink = next(visitor);
    }
}

@GET("/hi", "message")
function hi(): string { return "Hello"; }

function main(): void {}
`)

const doc = args => JSON.parse(execFileSync(cli, args, { encoding: 'utf8' }))
assert.deepEqual(Object.keys(doc(['doc', source, '--openapi']).paths), ['/hi'])
const paths = ['/orders', '/table', '/ways', '/relay', '/hi'].flatMap(path => ['--expect-get', path])
execFileSync(cli, ['check', source, ...paths])
assert.throws(() => execFileSync(cli, ['check', source, ...paths.slice(2)], { encoding: 'utf8', stdio: 'pipe' }), /unexpected public WebSocket \/orders/)

const freePort = () => new Promise(done => {
  const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const running = []
// Start a server and collect what it prints.
async function launch(port, command, args, options = {}) {
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', ...options })
  const server = { child, port, log: '' }
  running.push(server)
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', text => { server.log += text })
  for (let tries = 0; ; tries++) {
    const reply = await fetch(`http://127.0.0.1:${port}/hi`).then(reply => reply.json(), () => null)
    if (reply?.message === 'Hello') return server
    if (tries === 300 || child.exitCode !== null) throw new Error(`The server did not start\n${server.log}`)
    await wait(200)
  }
}
const has = async (server, text, from = 0) => {
  for (let tries = 0; !server.log.slice(from).includes(text); tries++) {
    if (tries === 100) throw new Error(`"${text}" is missing from\n${server.log.slice(from)}`)
    await wait(100)
  }
}

// One visitor. `next` returns a message, and at the end the goodbye.
function visit(server, path, protocols = []) {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}${path}`, protocols)
  socket.binaryType = 'arraybuffer'
  const ready = []
  const waiting = []
  const add = item => waiting.length ? waiting.shift()(item) : ready.push(item)
  const open = new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error(`could not open ${path}`)) })
  socket.onmessage = ({ data }) => add(typeof data === 'string' ? data : Buffer.from(data).toString('base64'))
  socket.onclose = ({ code, reason }) => add([code, reason])
  return { socket, open, send: text => socket.send(text), close: (...how) => socket.close(...how), next: () => ready.length ? Promise.resolve(ready.shift()) : new Promise(done => waiting.push(done)) }
}

const key = 'dGhlIHNhbXBsZSBub25jZQ=='
const usual = { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key }
// Knock with headers of our own. The answer is a status, or an open line.
const knock = (server, path, headers = usual, method = 'GET') => new Promise((done, fail) => {
  const ask = request({ host: '127.0.0.1', port: server.port, path, method, headers, agent: false })
  ask.on('response', reply => { reply.resume(); done({ status: reply.statusCode, headers: reply.headers }) })
  ask.on('upgrade', (reply, socket, head) => { socket.on('error', () => {}); done({ status: 101, headers: reply.headers, socket, head }) })
  ask.on('error', fail)
  ask.end()
})

async function checks(server, name) {
  const { port } = server
  const native = name === 'native'
  // Two visitors at once, and an ordinary request in between.
  const [one, two] = [visit(server, '/orders'), visit(server, '/orders')]
  await Promise.all([one.open, two.open])
  two.send('Cake')
  assert.equal(await two.next(), 'Cake is on the stove')
  one.send('Tea')
  assert.deepEqual([await one.next(), await one.next(), await two.next()], ['Tea is on the stove', 'Tea is ready', 'Cake is ready'])
  assert.equal((await (await fetch(`http://127.0.0.1:${port}/hi`)).json()).message, 'Hello')
  await has(server, 'order Tea')
  one.close(1000)
  assert.deepEqual(await one.next(), [1000, ''])
  await has(server, 'visitor left')

  // The address can carry checked numbers, and the protocol has a name.
  const seat = visit(server, '/table?day=300&seat=4', ['coffee', 'tea.v1'])
  await seat.open
  assert.equal(seat.socket.protocol, 'tea.v1')
  assert.equal(await seat.next(), 'Seat 4 on day 300')
  seat.send(Buffer.from([0, 255, 10]))
  assert.equal(await seat.next(), '{"type":"bytes","base64":"AP8K"}')
  assert.equal(await seat.next(), 'iVAA//4K')
  seat.close(4001, 'Bye é')
  assert.deepEqual(await seat.next(), [4001, 'Bye é'])
  await has(server, '{"type":"close","code":4001,"reason":"Bye é"}')

  // Every ending has its own code.
  for (const [way, code] of [['done', [1000, '']], ['close', [1000, '']], ['own', [4000, 'All done']], ['fail', [1011, '']]]) {
    const guest = visit(server, '/ways')
    await guest.open
    guest.send(way)
    if (way === 'done') assert.equal(await guest.next(), 'more')
    assert.deepEqual(await guest.next(), code, `${name} ${way}`)
  }
  await has(server, 'after own: gone')

  // Someone who disappears without a goodbye does not keep the function busy.
  const from = server.log.length
  const lost = await knock(server, '/table?seat=1&day=1')
  assert.equal(lost.status, 101)
  assert.equal(lost.headers['sec-websocket-accept'], 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=')
  assert.equal(lost.headers['sec-websocket-protocol'], undefined)
  await wait(300)
  lost.socket.destroy()
  await has(server, 'the connection broke off', from)

  // A long message arrives whole, and one that is too long ends the visit.
  const long = visit(server, '/orders')
  await long.open
  // The answer stays under 1 MiB, the most that a program can put together.
  const menu = 'Tea é '.repeat(100000)
  long.send(menu)
  assert.equal(await long.next(), `${menu} is on the stove`)
  await long.next()
  long.send('x'.repeat((native ? 16 : 4) * 1048576 + 1))
  assert.notEqual((await long.next())[0], 1000)

  // Only a WebSocket from the same site gets in.
  const refused = async (status, path, headers, method) => assert.equal((await knock(server, path, headers, method)).status, status, `${name} ${path} ${JSON.stringify(headers)}`)
  const own = `127.0.0.1:${port}`
  await refused(403, '/orders', { ...usual, Origin: 'https://evil.example' })
  await refused(403, '/orders', { ...usual, Origin: 'null' })
  await refused(403, '/orders', { ...usual, Origin: `http://${own}.evil.example` })
  const friend = await knock(server, '/orders', { ...usual, Origin: `http://${own}` })
  assert.equal(friend.status, 101)
  friend.socket.destroy()
  const plain = await knock(server, '/orders', {})
  assert.equal(plain.status, 426)
  // Cloudflare leaves this header out.
  if (native) assert.equal(plain.headers.upgrade, 'websocket')
  await refused(405, '/orders', {}, 'POST')
  await refused(404, '/nothing')
  for (const query of [
    '', '?seat=5&day=1', '?seat=0&day=1', '?seat=1&day=1&x=1',
    '?seat=1&day=0', '?seat=1&day=367', '?seat=1&day=70000',
  ]) await refused(400, `/table${query}`)

  // A function can stay in touch with another service for longer than a
  // request may take.
  const relay = visit(server, '/relay')
  await relay.open
  relay.send(`ws://${own}/orders`)
  for (const drink of ['Tea', 'Cake']) {
    relay.send(drink)
    assert.equal(await relay.next(), `${drink} is on the stove, ${drink} is ready`)
    if (drink === 'Tea') await wait(5000)
  }
  relay.close(1000)
  assert.deepEqual(await relay.next(), [1000, ''])
  if (native) await nativeOnly(server)
  two.close(1000)
  assert.deepEqual(await two.next(), [1000, ''])
}

async function nativeOnly(server) {
  await Promise.all([
    // The server asks a silent visitor for a sign of life, and only lets go of
    // one who never answers.
    (async () => {
      const start = Date.now()
      const [mute, idle] = [await knock(server, '/orders'), visit(server, '/orders')]
      let pings = 0
      mute.socket.on('data', data => { pings += data.length === 2 && data[0] === 0x89 && data[1] === 0 })
      await idle.open
      await new Promise(done => mute.socket.on('close', done))
      const seconds = (Date.now() - start) / 1000
      assert(pings === 3 || pings === 2, `${pings} pings`)
      assert(seconds > 55 && seconds < 70, `${seconds} seconds`)
      idle.send('Tea')
      assert.equal(await idle.next(), 'Tea is on the stove')
      idle.close(1000)
    })(),
    // Everyone has to leave before more than 64 can come. A slow reader does
    // not hold a place forever.
    (async () => {
      const busy = await knock(server, '/ways')
      busy.socket.pause()
      busy.socket.write(Buffer.from([0x81, 0x85, 0, 0, 0, 0, ...Buffer.from('flood')]))
      const guests = []
      let last
      while ((last = await knock(server, '/orders')).status === 101) guests.push(last.socket)
      assert.equal(last.status, 503)
      assert(guests.length > 55 && guests.length < 64, `${guests.length} guests`)
      for (const guest of guests) guest.destroy()
      await wait(500)
      const again = visit(server, '/orders')
      await again.open
      again.close(1000)
      const reports = server.log.split('"event":"panic"').length
      for (let tries = 0; server.log.split('"event":"panic"').length === reports; tries++) {
        assert(tries < 400, 'a slow reader kept its place')
        await wait(100)
      }
      busy.socket.destroy()
    })(),
  ])
  // A report never repeats what a visitor said.
  assert.match(server.log, /"event":"panic","handler":"ways"/)
  assert(!server.log.includes('divide by zero'), server.log)
}

const jobs = [async () => {
  const program = join(folder, process.platform === 'win32' ? 'cafe.exe' : 'cafe')
  execFileSync(cli, ['build', source, '--emit=server', '-o', program], { stdio: 'pipe' })
  const port = await freePort()
  await checks(await launch(port, program, ['--port', port, '--watch-ms', '60000']), 'native')
}]
if (wrangler) {
  for (const kind of ['worker', 'older worker']) {
    // Two local runtimes in one folder would lock each other's files.
    const cwd = join(folder, kind)
    execFileSync(cli, ['build', source, '--emit=worker', '-o', cwd], { stdio: 'pipe' })
    const file = join(cwd, 'worker.mjs')
    const script = readFileSync(file, 'utf8')
    assert(script.includes("typeof WebAssembly.Suspending === 'function'"))
    if (kind !== 'worker') writeFileSync(file, script.replaceAll('WebAssembly.Suspending', 'WebAssembly.Missing'))
    jobs.push(async () => {
      const port = await freePort()
      const args = [wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', port, '--inspector-port', await freePort()]
      const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }
      await checks(await launch(port, process.execPath, args, { cwd, env }), kind)
    })
  }
}
try {
  await Promise.all(jobs.map(job => job()))
  console.log(`Visitors get in over a WebSocket in ${wrangler ? 'native servers and Workers' : 'native servers'}`)
} finally {
  for (const { child } of running) {
    try {
      if (process.platform === 'win32') child.kill()
      else process.kill(-child.pid)
    } catch {}
  }
}
process.exit()
