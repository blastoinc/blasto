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
}
writeFileSync(join(folder, 'cafe.blasto'), `import { get, set, del, exists, incr, command, transaction } from "blasto:redis";
function main(action: string, a: string, b: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
}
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
const failed = new Promise((_, reject) => server.on('error', reject))
try {
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.race([failed, Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])])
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
    return { getWithMetadata() {}, saved, get: async (key, kind) => saved.has(key) ? kind === 'stream' ? new Response(saved.get(key)).body : new TextEncoder().encode(saved.get(key)).buffer : null, put: async (key, value) => { saved.set(key, value) }, delete: async key => { saved.delete(key) } }
  }
  const kv = { CACHE: store() }
  assert.equal(await worker(['set', 'drink', 'Tea'], kv), 'OK')
  assert.equal(await worker(['get', 'drink', ''], kv), 'Tea')
  assert.equal(await worker(['exists', 'drink', ''], kv), '1')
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
  server.kill()
  rmSync(folder, { recursive: true, force: true })
}
