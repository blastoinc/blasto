// Use a real Redis server from a native program and from a Worker.
// Usage: node tests/redis.mjs <blasto>
// It needs `redis-server` and starts one on this computer only.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-redis-'))
const calls = {
  get: 'get(a)', set: 'set(a, b)', brief: 'set(a, b, { ttlSeconds: 60 })', del: 'del(a)', exists: 'exists(a)', incr: 'incr(a)',
  command: 'command(a, b)', menu: 'command("HSET", ["menu", "tea", 3, a, b])', ping: 'command("PING")', transaction: 'transaction(a)',
  bound: 'get(a, { binding: "SHOP" })', other: 'get(a, { urlEnv: "OTHER_URL" })', instant: 'set(a, b, { ttlSeconds: 5 })',
  getBytes: 'getBytes(a)', setBytes: 'setBytes(a, b, { ttlSeconds: 60 })', files: 'command(a, b, { base64: true })', together: 'transaction(a, { base64: true })',
  boundFile: 'getBytes(a, { binding: "SHOP" })',
}
writeFileSync(join(folder, 'cafe.blasto'), `import { get, set, del, exists, incr, command, transaction, getBytes, setBytes, subscribe, next, nextFull, close } from "blasto:redis";
function main(action: string, a: string, b: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
    if (action === "listen" || action === "match" || action === "brief-listen") {
        const line = action === "match" ? subscribe(a, { pattern: true }) : action === "listen" ? subscribe(a) : subscribe(a, { timeoutMs: 300 });
        console.log("ready");
        for (const step of b.split(",")) {
            if (step === "t") { if (const text = next(line)) { console.log(text); } else (const reason) { console.log("!" + reason); } }
            if (step === "f") { if (const text = nextFull(line)) { console.log(text); } else (const reason) { console.log("!" + reason); } }
            if (step === "c") { console.log(close(line)); }
        }
    }
    if (action === "refused") { if (const text = subscribe(a)) { console.log("open"); } else (const reason) { console.log("!" + reason); } }
}
`)

// Each visitor listens and leaves the subscription open.
writeFileSync(join(folder, 'web.blasto'), `import { subscribe, next } from "blasto:redis";
@GET("/wait")
function wait(): string {
    const line = subscribe(["web"], { timeoutMs: 20 });
    return next(line) ?? "quiet";
}
function main(): void { console.log(wait()); }
`)

// Stand in for the sockets of a Worker, with the same methods.
globalThis.blastoTestConnect = ({ hostname, port }) => {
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
const password = 'pa/ss@:é'
const port = await free()
const server = spawn('redis-server', ['--port', port, '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--requirepass', password], { cwd: folder, stdio: 'ignore' })
let web
const failed = new Promise((_, reject) => server.on('error', reject))
try {
  const build = (file, ...args) => new Promise((done, fail) => execFile(cli, ['build', file, ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.race([failed, Promise.all([build('cafe.blasto', '-o', 'cafe'), build('cafe.blasto', '--emit=worker-module', '-o', 'worker'), build('web.blasto', '--emit=server', '-o', 'web')])])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const url = `redis://:${encodeURIComponent(password)}@127.0.0.1:${port}`
  const settings = { REDIS_URL: url, OTHER_URL: `${url}/3` }
  const native = (args, env = settings) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const worker = async (args, env = settings) => (await run(program, args, env)).replace(/\n$/, '')
  // Start each side from the same place, and check that they agree.
  const same = async (expected, action, a = '', b = '', env) => {
    const args = [action, a, typeof b === 'string' ? b : JSON.stringify(b)]
    const said = [await native(args, env), await worker(args, env)]
    assert.deepEqual(said, [expected, expected], args.join(' ').slice(0, 200))
  }
  const reset = () => native(['command', 'FLUSHALL', '[]'])
  for (let tries = 0; await native(['ping', '', '']) !== 'PONG'; tries++) {
    assert(tries < 50, 'Redis did not start')
    await new Promise(done => setTimeout(done, 100))
  }

  const text = 'Tea "3"\r\nDEL menu\r\n\\ für 5 😀'
  await same('PONG', 'ping')
  await same('!no value is saved for this key', 'get', 'drink')
  await same('OK', 'set', 'été 1', text)
  await same(text, 'get', 'été 1')
  await same('1', 'exists', 'été 1')
  await same('!no value is saved for this key', 'other', 'été 1')
  await same('!the saved value is not a whole number or is too large to count', 'incr', 'été 1')
  assert.equal(await native(['del', 'été 1', '']), '1')
  assert.equal(await worker(['del', 'été 1', '']), '0')
  assert.equal(await native(['incr', 'visits', '']), '1')
  assert.equal(await worker(['incr', 'visits', '']), '2')
  await same('OK', 'brief', 'soon', 'Tea')
  await same('60', 'command', 'TTL', ['soon'])

  // Any command, with every kind of reply.
  assert.equal(await native(['menu', 'cake', '5']), '2')
  await same('0', 'menu', 'cake', '5')
  await same('["tea","3","cake","5"]', 'command', 'hgetall', ['menu'])
  await same('["3",null]', 'command', 'HMGET', ['menu', 'tea', 'none'])
  await same('!no value is saved for this key', 'command', 'HGET', ['menu', 'none'])
  await same(' Tea ', 'command', 'EVAL', ['return redis.status_reply(" Tea ")', 0])
  await same('!the saved value exceeds 1 MiB', 'command', 'EVAL', ['return redis.status_reply(string.rep("x", 1048577))', 0])
  await same('!the reply is not text that Blasto can read', 'command', 'EVAL', ['return redis.status_reply("\\255")', 0])
  await same('[]', 'command', 'KEYS', ['nothing*'])
  await same('[1,"a",["b\\n\\"\\u0001é",null],"OK"]', 'command', 'EVAL', '["return {1,\\"a\\",{\\"b\\\\n\\\\\\"\\\\1\\\\195\\\\169\\",false},redis.status_reply(\\"OK\\")}", 0]')
  assert.equal(await worker(['command', 'INCRBY', '["long", 9007199254740993]']), '9007199254740993')
  await same('9007199254740993', 'command', 'INCRBY', ['long', 0])
  await same('["maxmemory","0"]', 'command', 'CONFIG GET', ['maxmemory'])
  await same('!no value is saved for this key', 'command', 'BLPOP', ['queue', 1])
  await same('!the cache does not know this command', 'command', 'TEA', [])
  await same('!this command needs more or fewer values', 'command', 'GET', [])
  await same('!a value of this command is in the wrong place', 'command', 'SET', ['a', 'b', 'c'])
  await same('!a value is not a whole number or is too large to count', 'command', 'INCRBY', ['a', 'tea'])
  await same('!the key holds a list or another kind of value', 'command', 'GET', ['menu'])
  await same('!the key holds a list or another kind of value', 'get', 'menu')
  await same('!the saved value is not UTF-8 text', 'command', 'EVAL', ['return "\\255"', 0])
  await same('!the reply exceeds 1 MiB', 'command', 'EVAL', ['return {string.rep("x", 700000), string.rep("x", 700000)}', 0])
  await same('!the saved value exceeds 1 MiB', 'command', 'EVAL', ['return string.rep("x", 1048577)', 0])

  // Files, in the value and in the reply.
  const photo = Buffer.from([0x89, 0, 0xff, 13, 10, 0x80])
  const file = photo.toString('base64')
  const code = text => Buffer.from(text).toString('base64')
  await same('OK', 'setBytes', 'photo', file)
  await same(file, 'getBytes', 'photo')
  await same('60', 'command', 'TTL', ['photo'])
  await same('!the saved value is not UTF-8 text', 'get', 'photo')
  await same('!write the file as base64 text', 'setBytes', 'photo', 'tea')
  await same('!no value is saved for this key', 'getBytes', 'none')
  await same('OK', 'files', 'SET', [code('é'), file])
  await same(file, 'files', 'GET', [code('é')])
  await same('6', 'files', 'STRLEN', [code('é')])
  await same(code(photo.subarray(0, 3)), 'files', 'GETRANGE', [code('é'), 0, 2])
  await same(JSON.stringify([file, null]), 'files', 'MGET', [code('é'), code('none')])
  await same(`["OK","${file}"]`, 'together', JSON.stringify([['SET', code('b'), file], ['GET', code('b')]]))
  await same('!write every text in the list as base64 when base64 is true', 'files', 'GET', ['é'])
  // The largest file is too long for one argument of a program, so Redis makes it.
  await same('!the saved value exceeds 1 MiB', 'files', 'EVAL', [code('return string.rep("x", 1048577)'), 0])
  await same(code('x'.repeat(1048576)), 'files', 'EVAL', [code('return string.rep("x", 1048576)'), 0])

  // Messages that other programs publish while this one listens.
  const targets = { native, worker }
  const heard = async (action, channels, steps, publish, env) => {
    const answers = []
    for (const start of Object.values(targets)) {
      const reply = start([action, JSON.stringify(channels), steps.split('').join()], env)
      const count = async () => Number(await native(action === 'match' ? ['command', 'PUBSUB', '["NUMPAT"]'] : ['command', 'PUBSUB', JSON.stringify(['CHANNELS', channels.at(-1)])]).then(text => text === '[]' ? 0 : action === 'match' ? text : 1))
      if (publish) {
        for (let tries = 0; !await count(); tries++) { assert(tries < 100, 'nobody listens'); await new Promise(done => setTimeout(done, 20)) }
        await publish()
      }
      answers.push((await reply).split('\n'))
      for (let tries = 0; await count(); tries++) { assert(tries < 100, 'a subscription stayed open'); await new Promise(done => setTimeout(done, 20)) }
    }
    assert.deepEqual(answers[1], answers[0])
    assert.equal(answers[0].shift(), 'ready')
    return answers[0]
  }
  const say = (channel, value) => native(['command', 'PUBLISH', JSON.stringify([channel, value])])
  const sayFile = channel => native(['files', 'PUBLISH', JSON.stringify([code(channel), file])])
  assert.deepEqual(await heard('listen', ['orders', 'été'], 'tftfct', async () => {
    await say('orders', 'Mint tea 😀')
    await say('nobody', 'lost')
    await say('été', 'Cake "3"')
    await sayFile('orders')
  }), [
    'Mint tea 😀', '{"channel":"été","pattern":"","type":"text","text":"Cake \\"3\\""}',
    '!this message is a file, not text. Read it with nextFull', `{"channel":"orders","pattern":"","type":"bytes","base64":"${file}"}`,
    'OK', '!this subscription is closed',
  ])
  assert.deepEqual(await heard('match', ['order.*'], 'ftt', async () => { await say('order.3', 'Tea'); await say('order.4', ''); await say('order.5', 'Cake') }),
    ['{"channel":"order.3","pattern":"order.*","type":"text","text":"Tea"}', '', 'Cake'])
  assert.deepEqual(await heard('brief-listen', ['quiet'], 'tt'), ['!no message came in time', '!no message came in time'])
  await same('!write the channels as a list of 1 to 100 names, such as ["orders"]', 'refused', '[]')
  await same('!the cache refused the user name or password', 'refused', '["a"]', '', { REDIS_URL: `redis://:wrong@127.0.0.1:${port}` })
  await same('!missing environment variable REDIS_URL', 'refused', '["a"]', '', {})
  // A server that sends a message between two confirmations, then one in
  // pieces with a long pause, and then goes away.
  const wait = ms => new Promise(done => setTimeout(done, ms))
  const slow = net.createServer(socket => {
    socket.on('error', () => {})
    // The Redis package first says its own name.
    socket.on('data', async data => {
      const named = String(data).split('SETINFO').length - 1
      if (named) socket.write('+OK\r\n'.repeat(named))
      if (!data.includes('SUBSCRIBE')) return
      socket.write('*3\r\n$9\r\nsubscribe\r\n$1\r\na\r\n:1\r\n*3\r\n$7\r\nmessage\r\n$1\r\na\r\n$5\r\nearly\r\n*3\r\n$9\r\nsubscribe\r\n$1\r\nb\r\n:2\r\n')
      await wait(100)
      socket.write('*3\r\n$7\r\nmessage\r\n$1\r\nb\r\n$7\r\nMint')
      // Small pieces must not make the wait longer.
      for (let i = 0; i < 3; i++) { await wait(120); socket.write(' ') }
      await wait(20)
      socket.end('\r\n')
    })
  })
  await new Promise(done => slow.listen(0, '127.0.0.1', done))
  for (const start of Object.values(targets)) {
    const said = await start(['brief-listen', '["a","b"]', 't,t,t,t,t'], { REDIS_URL: `redis://127.0.0.1:${slow.address().port}` })
    assert.deepEqual(said.split('\n'), ['ready', 'early', '!no message came in time', 'Mint   ', '!the connection to the cache broke off', '!this subscription is closed'])
  }
  slow.close()

  // A web route closes what it leaves open, so the limit is never reached.
  const webPort = await free()
  web = spawn(join(folder, 'web'), ['--port', String(webPort)], { env: { ...settings, PORT: String(webPort) }, stdio: 'ignore' })
  const visit = async (tries = 100) => {
    try { return await (await fetch(`http://127.0.0.1:${webPort}/wait`)).text() } catch (error) { if (!tries) throw error }
    await wait(50)
    return visit(tries - 1)
  }
  for (let turn = 0; turn < 40; turn++) assert.match(await visit(), /quiet/)
  for (let tries = 0; await native(['command', 'PUBSUB', '["CHANNELS"]']) !== '[]'; tries++) { assert(tries < 100, 'a route left a subscription open'); await wait(20) }

  // A group runs together, and nothing runs if Redis refuses one command.
  await reset()
  assert.equal(await native(['transaction', '[["INCR","n"],["SET","é","Tea"],["LRANGE","none",0,-1],["GET","none"]]', '']), '[1,"OK",[],null]')
  assert.equal(await worker(['transaction', '[["INCR","n"],["SET","é","Tea"],["LRANGE","none",0,-1],["GET","none"]]', '']), '[2,"OK",[],null]')
  await same('!the cache does not know this command', 'transaction', '[["INCR","n"],["TEA"]]')
  await same('2', 'get', 'n')
  await same('!the key holds a list or another kind of value. The other commands took effect', 'transaction', '[["LPUSH","é","a"],["SET","done","yes"]]')
  await same('yes', 'get', 'done')

  // Settings that cannot work send nothing.
  const without = { ...settings, REDIS_URL: `redis://127.0.0.1:${port}` }
  await same('!the cache refused the user name or password', 'ping', '', '', without)
  await same('!the cache refused the user name or password', 'ping', '', '', { REDIS_URL: `redis://:wrong@127.0.0.1:${port}` })
  // A user without a password still has to sign in.
  await same('OK', 'command', 'ACL SETUSER', ['guest', 'on', 'nopass', '~*', '+@all'])
  await same('guest', 'command', 'ACL WHOAMI', [], { REDIS_URL: `redis://guest:@127.0.0.1:${port}` })
  await same('guest', 'command', 'ACL WHOAMI', [], { REDIS_URL: `redis://guest@127.0.0.1:${port}` })
  await same('!environment variable REDIS_URL must start with redis:// or rediss://', 'ping', '', '', { REDIS_URL: 'https://cache.test' })
  await same('!environment variable REDIS_URL is not a valid Redis address', 'ping', '', '', { REDIS_URL: 'redis://127.0.0.1/tea' })
  await same('!missing environment variable REDIS_URL', 'ping', '', '', {})
  await same('!could not connect to the cache', 'ping', '', '', { REDIS_URL: `redis://127.0.0.1:${await free()}` })

  // Workers KV stays the store of a Worker without an address, or of a call
  // that names a binding.
  const store = () => {
    const saved = new Map()
    return { getWithMetadata() {}, saved, get: async (key, kind) => saved.has(key) ? kind === 'stream' ? new Response(saved.get(key)).body : new Response(saved.get(key)).arrayBuffer() : null, put: async (key, value) => { saved.set(key, value) }, delete: async key => { saved.delete(key) } }
  }
  const kv = { CACHE: store() }
  assert.equal(await worker(['set', 'drink', 'Tea'], kv), 'OK')
  assert.equal(await worker(['get', 'drink', ''], kv), 'Tea')
  assert.equal(await worker(['exists', 'drink', ''], kv), '1')
  assert.equal(await worker(['setBytes', 'photo', file], kv), 'OK')
  assert.equal(await worker(['getBytes', 'photo', ''], kv), file)
  assert.equal(await worker(['get', 'photo', ''], kv), '!the saved value is not UTF-8 text')
  assert.equal(await worker(['refused', '["a"]', ''], kv), '!missing environment variable REDIS_URL')
  assert.equal(await worker(['incr', 'drink', ''], kv), '!Workers KV cannot count safely. Set REDIS_URL to count with Redis')
  assert.equal(await worker(['get', '..', ''], kv), '!Workers KV cannot use . or .. as a key')
  assert.equal(await worker(['instant', 'a', 'b'], kv), '!Workers KV needs a ttlSeconds of 60 or more')
  assert.equal(await worker(['ping', '', ''], kv), '!missing environment variable REDIS_URL')
  assert.equal(await worker(['get', 'drink', ''], {}), '!missing KV binding CACHE')
  const shop = store()
  shop.saved.set('drink', 'Shop tea')
  assert.equal(await worker(['bound', 'drink', ''], { ...settings, SHOP: shop }), 'Shop tea')
  console.log('Redis calls passed as a native program and as a Worker')
} finally {
  web?.kill()
  server.kill()
  rmSync(folder, { recursive: true, force: true })
}
