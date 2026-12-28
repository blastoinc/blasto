// Use a real Redis Cluster of three servers from a native program and a Worker.
// Usage: node tests/redis_cluster.mjs <blasto>
// It needs `redis-server` 7 and starts the servers on this computer only.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-redis-cluster-'))
const calls = {
  get: 'get(a)', set: 'set(a, b)', del: 'del(a)', incr: 'incr(a)', command: 'command(a, b)', transaction: 'transaction(a)',
  files: 'command(a, b, { base64: true })', both: 'subscribe(a, { sharded: true, pattern: true })', plainShard: 'subscribe(a, { sharded: true })',
}
writeFileSync(join(folder, 'cafe.blasto'), `import { get, set, del, incr, command, transaction, subscribe, next, nextFull, close } from "blasto:redis";
function main(action: string, a: string, b: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
    if (action === "shard" || action === "again") {
        const line = action === "shard" ? subscribe(a, { sharded: true, reconnect: true, timeoutMs: 8000 }) : subscribe(a, { reconnect: true, timeoutMs: 8000 });
        for (const step of b.split(",")) {
            if (const text = nextFull(line)) { console.log(step + text); } else (const reason) { console.log("!" + reason); }
        }
        console.log(close(line));
    }
}
`)
writeFileSync(join(folder, 'web.blasto'), `import { get, incr } from "blasto:redis";
@GET("/drink")
function drink(): string { return get("drink") ?? "none"; }
@GET("/soon")
function soon(): string { return incr("late", { urlEnv: "SOON_URL" }) ?? "none"; }
@GET("/late")
function late(): string {
    if (const text = incr("late", { urlEnv: "LATE_URL" })) { return text; } else (const reason) { return reason; }
}
function main(): void { console.log(drink()); }
`)

let connected = 0
globalThis.blastoTestConnect = ({ hostname, port }) => {
  connected++
  const socket = net.connect(port, hostname)
  socket.on('error', () => {})
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
  return { readable, writable, closed, opened: closed, close: async () => { socket.destroy() } }
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})

const free = () => new Promise(done => {
  const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const wait = time => new Promise(done => setTimeout(done, time))
const until = async (ready, what) => {
  for (let tries = 0; !await ready(); tries++) { assert(tries < 200, what); await wait(50) }
}
const password = 'pa/ss@:é'
// Ask one server directly, without Blasto. The reply stays in its raw form.
const ask = (port, ...words) => new Promise((done, fail) => {
  const socket = net.connect(port, '127.0.0.1')
  const send = words => socket.write(`*${words.length}\r\n${words.map(word => `$${Buffer.byteLength(String(word))}\r\n${word}\r\n`).join('')}`)
  let text = ''
  socket.on('error', fail).on('data', part => { text += part }).on('close', () => done(text.replace(/^\+OK\r\n/, '').replace(/\+OK\r\n$/, '').trim()))
  send(['AUTH', password])
  send(words)
  send(['QUIT'])
})
// A cluster keeps each key in one of 16384 slots.
const slotOf = async key => Number((await ask(ports[0], 'CLUSTER', 'KEYSLOT', key)).slice(1))

const ports = [await free(), await free(), await free()]
const servers = await Promise.all(ports.map(async port => {
  mkdirSync(join(folder, String(port)))
  return spawn('redis-server', ['--port', port, '--cluster-port', await free(), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--requirepass', password,
    '--cluster-enabled', 'yes', '--cluster-require-full-coverage', 'no', '--cluster-allow-reads-when-down', 'yes', '--cluster-node-timeout', '60000'], { cwd: join(folder, String(port)), stdio: 'ignore' })
}))
let web
const failed = new Promise((_, reject) => servers.forEach(server => server.on('error', reject)))
try {
  const build = (file, ...args) => new Promise((done, fail) => execFile(cli, ['build', file, ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.race([failed, Promise.all([build('cafe.blasto', '-o', 'cafe'), build('cafe.blasto', '--emit=worker-module', '-o', 'worker'), build('web.blasto', '--emit=server', '-o', 'web')])])
  const ids = await Promise.all(ports.map(port => ask(port, 'CLUSTER', 'MYID').then(text => text.split('\r\n')[1])))
  for (const [at, port] of ports.entries()) await ask(port, 'CLUSTER', 'ADDSLOTSRANGE', at * 5461, at === 2 ? 16383 : at * 5461 + 5460)
  for (const port of ports.slice(1)) {
    const place = await ask(port, 'CONFIG', 'GET', 'cluster-port')
    await ask(ports[0], 'CLUSTER', 'MEET', '127.0.0.1', port, place.split('\r\n').at(-1))
  }
  await until(async () => (await Promise.all(ports.map(port => ask(port, 'CLUSTER', 'INFO')))).every(text => text.includes('cluster_state:ok') && text.includes('cluster_slots_assigned:16384') && text.includes('cluster_known_nodes:3')), 'the cluster did not start')

  const address = port => `redis://:${encodeURIComponent(password)}@127.0.0.1:${port}`
  // Work with a key that lives away from the server in the address.
  const slot = await slotOf('drink')
  const owner = Math.min(2, Math.floor(slot / 5461))
  const [home, other] = [0, 1, 2].filter(at => at !== owner)
  const env = { REDIS_URL: address(ports[home]) }
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const sides = {
    native: (args, settings = env) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args.map(String), { env: settings }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1)))),
    worker: async (args, settings = env) => (await run(program, args.map(String), settings)).replace(/\n$/, ''),
  }
  const give = to => Promise.all(ports.map(port => ask(port, 'CLUSTER', 'SETSLOT', slot, 'NODE', ids[to])))

  for (const [side, use] of Object.entries(sides)) {
    const is = async (expected, action, a = '', b = '') => assert.equal(await use([action, a, typeof b === 'string' ? b : JSON.stringify(b)]), expected, `${side}: ${action} ${a}`)
    // Keys on all three servers.
    for (let at = 0; at < 12; at++) {
      await is('OK', 'set', `cup-${at}`, `Tea ${at}`)
      await is(`Tea ${at}`, 'get', `cup-${at}`)
      await is('1', 'del', `cup-${at}`)
    }
    await is('1', 'incr', 'drink')
    await is('2', 'incr', 'drink')
    await is('1', 'command', 'HSET', ['menu', 'tea', 3])
    await is('["tea","3"]', 'command', 'HGETALL', ['menu'])
    await is('3', 'command', 'EVAL', ['return redis.call("HGET", KEYS[1], "tea")', 1, 'menu'])
    await is(Buffer.from('2').toString('base64'), 'files', 'GET', [Buffer.from('drink').toString('base64')])
    await is('[2,"OK","Cake"]', 'transaction', '[["RPUSH","{menu}b","x","y"],["SET","{menu}a","Cake"],["GET","{menu}a"]]')
    await is('2', 'command', 'DEL', ['{menu}a', '{menu}b'])
    const apart = '!a cluster can only use these names together if they share a part in braces, such as {menu}'
    await is(apart, 'command', 'MGET', ['drink', 'menu'])
    await is('!the cache does not know this command', 'command', 'BREW', ['drink'])
    await is('1', 'command', 'DEL', ['menu'])

    // A key on its way to another server. The first server sends the question
    // on, and only for keys that it no longer has.
    await is('1', 'command', 'DEL', ['drink'])
    await ask(ports[other], 'CLUSTER', 'SETSLOT', slot, 'IMPORTING', ids[owner])
    await ask(ports[owner], 'CLUSTER', 'SETSLOT', slot, 'MIGRATING', ids[other])
    await is('OK', 'set', 'drink', 'Mint tea')
    await is('Mint tea', 'get', 'drink')
    assert.equal(await ask(ports[owner], 'CLUSTER', 'COUNTKEYSINSLOT', slot), ':0')
    assert.equal(await ask(ports[other], 'CLUSTER', 'COUNTKEYSINSLOT', slot), ':1')
    await is('["OK","Tea"]', 'transaction', '[["SET","drink","Tea"],["GET","drink"]]')
    // Now it has moved for good, and later calls go straight there.
    await give(other)
    await is('Tea', 'get', 'drink')
    if (side === 'worker') {
      connected = 0
      await is('Tea', 'get', 'drink')
      assert.equal(connected, 1, 'the Worker asked the wrong server first')
    }
    await is('1', 'del', 'drink')
    await give(owner)

    // Sharded channels live on the server that holds their slot.
    const channels = ['{drink}s', '{drink}s-2']
    const heard = async (port, channel) => (await ask(port, 'PUBSUB', 'SHARDNUMSUB', channel)).endsWith(':1')
    const lines = use(['shard', JSON.stringify(channels), 'a,b,c'])
    await until(() => heard(ports[owner], channels[1]), 'nobody listens')
    await is('1', 'command', 'SPUBLISH', [channels[1], 'one'])
    // The channel moves, and the program follows it.
    await wait(300)
    await give(other)
    await until(() => heard(ports[other], channels[1]), 'the program did not follow the channel')
    await is('1', 'command', 'SPUBLISH', [channels[0], 'two'])
    // The connection breaks off, and the program connects again.
    await wait(300)
    await ask(ports[other], 'CLIENT', 'KILL', 'TYPE', 'pubsub')
    await until(() => heard(ports[other], channels[0]), 'the program did not come back')
    await is('1', 'command', 'SPUBLISH', [channels[0], 'three'])
    const line = (channel, text) => JSON.stringify({ channel, pattern: '', type: 'text', text })
    assert.deepEqual((await lines).split('\n'), ['a' + line(channels[1], 'one'), 'b' + line(channels[0], 'two'), 'c' + line(channels[0], 'three'), 'OK'], side)
    await give(owner)
    await is(apart, 'plainShard', '["drink","menu"]')
    await is('!a sharded channel needs its whole name. Leave out pattern', 'both', '["drink"]')

    // The same for an ordinary channel, which every server knows.
    const orders = use(['again', '["orders"]', 'a,b'])
    const listens = async () => (await ask(ports[home], 'PUBSUB', 'NUMSUB', 'orders')).endsWith(':1')
    await until(listens, 'nobody listens')
    await is('0', 'command', 'PUBLISH', ['nobody', 'lost'])
    await ask(ports[owner], 'PUBLISH', 'orders', 'Tea')
    await wait(300)
    await ask(ports[home], 'CLIENT', 'KILL', 'TYPE', 'pubsub')
    await until(listens, 'the program did not come back')
    await ask(ports[other], 'PUBLISH', 'orders', 'Pie')
    assert.deepEqual((await orders).split('\n'), ['a' + line('orders', 'Tea'), 'b' + line('orders', 'Pie'), 'OK'], side)

    // The first address does not answer, so the next one does.
    const away = await free()
    assert.equal(await use(['set', 'cup', 'Tea'], { REDIS_URL: `${address(away)}, ${address(ports[2])}` }), 'OK')
    assert.equal(await use(['get', 'cup', ''], { REDIS_URL: address(away) }), '!could not connect to the cache')
    await is('1', 'del', 'cup')

    // A server that never answers does not use up the time of the next one.
    const silent = net.createServer(socket => socket.on('error', () => {}))
    await new Promise(done => silent.listen(0, '127.0.0.1', done))
    assert.equal(await use(['set', 'drink', 'Tea'], { REDIS_URL: `${address(silent.address().port)},${address(ports[home])}` }), 'OK')
    // A Worker call that is already over does not reach a later server. Make its
    // long limits short for this check.
    if (side === 'worker') {
      const { setTimeout } = globalThis
      globalThis.setTimeout = (work, time, ...rest) => setTimeout(work, time >= 5000 ? time / 20 : time, ...rest)
      const many = [...Array(8).fill(address(silent.address().port)), address(ports[home])].join(',')
      assert.equal(await use(['incr', 'late', ''], { REDIS_URL: many }), '!the cache took too long to answer')
      await wait(1500)
      globalThis.setTimeout = setTimeout
      await is('0', 'del', 'late')
    }
    silent.close()

    // A server that leaves out the name means the computer that answered, and
    // not the first address.
    for (const port of ports) await ask(port, 'CONFIG', 'SET', 'cluster-preferred-endpoint-type', 'unknown-endpoint')
    const elsewhere = `redis://:${encodeURIComponent(password)}@127.0.0.2:${away}`
    assert.equal(await use(['get', 'drink', ''], { REDIS_URL: `${elsewhere},${address(ports[home])}` }), 'Tea')
    for (const port of ports) await ask(port, 'CONFIG', 'SET', 'cluster-preferred-endpoint-type', 'ip')
    await is('1', 'del', 'drink')
  }

  // The server that holds a key goes away for good and another one takes over.
  // A program that still remembers the old place finds the new one.
  await sides.native(['set', 'drink', 'Tea'])
  const webPort = await free()
  const silent = net.createServer(socket => socket.on('error', () => {}))
  await new Promise(done => silent.listen(0, '127.0.0.1', done))
  const [SOON_URL, LATE_URL] = [1, 3].map(many => [...Array(many).fill(address(silent.address().port)), address(ports[home])].join(','))
  web = spawn(join(folder, 'web'), ['--port', String(webPort)], { env: { ...env, SOON_URL, LATE_URL, PORT: String(webPort) }, stdio: 'ignore' })
  const visit = async () => { try { return await (await fetch(`http://127.0.0.1:${webPort}/drink`)).text() } catch { return '' } }
  await until(async () => (await visit()).includes('Tea'), 'the web server did not start')
  // A page has 4 seconds. One silent server leaves enough time for the next one.
  // After three of them the page has given up, so nothing counts any more.
  const page = async name => (await fetch(`http://127.0.0.1:${webPort}/${name}`)).text()
  assert.match(await page('soon'), /1/)
  assert.match(await page('late'), /the cache took too long to answer|could not connect to the cache/)
  await wait(4000)
  silent.close()
  assert.equal(await sides.native(['get', 'late', '']), '1')
  const two = { REDIS_URL: `${address(ports[home])},${address(ports[other])}` }
  for (const settings of [env, two]) assert.equal(await sides.worker(['get', 'drink', ''], settings), 'Tea')
  servers[owner].kill('SIGKILL')
  await until(() => ask(ports[owner], 'PING').then(() => false, () => true), 'the server is still there')
  for (const at of [home, other]) await ask(ports[at], 'CLUSTER', 'SETSLOT', slot, 'NODE', ids[other])
  await ask(ports[other], 'SET', 'drink', 'New tea')
  assert.match(await visit(), /New tea/)
  for (const settings of [env, two]) assert.equal(await sides.worker(['get', 'drink', ''], settings), 'New tea')
  console.log('Redis Cluster calls passed as a native program and as a Worker')
} finally {
  web?.kill()
  for (const server of servers) server.kill()
  rmSync(folder, { recursive: true, force: true })
}
