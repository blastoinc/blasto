// Use real Memcached servers from a native program.
// Usage: node tests/memcached.mjs <blasto>
// It needs `memcached` and starts it on this computer only. A small server in
// this file stands in for one that speaks the older binary form.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir, userInfo } from 'node:os'
import { join, resolve } from 'node:path'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-memcached-'))
const calls = {
  get: 'get(a)', set: 'set(a, b)', brief: 'set(a, b, { ttlSeconds: 1 })', add: 'add(a, b)', replace: 'replace(a, b)',
  append: 'append(a, b)', prepend: 'prepend(a, b)', del: 'del(a)', incr: 'incr(a)', five: 'incr(a, { amount: 5 })',
  decr: 'decr(a)', four: 'decr(a, { amount: 4 })', touch: 'touch(a, { ttlSeconds: 1 })', keep: 'getAndTouch(a, { ttlSeconds: 60 })',
  many: 'getMany([a, b, "none"])', gets: 'gets(a)', cas: 'cas(a, b, c)', flush: 'flush()', stats: 'stats()', group: 'stats(a)', version: 'version()',
}
const names = ['get', 'set', 'add', 'replace', 'append', 'prepend', 'del', 'incr', 'decr', 'touch', 'getAndTouch', 'getMany', 'gets', 'cas', 'flush', 'stats', 'version']
writeFileSync(join(folder, 'cafe.blasto'), `import { ${names.join(', ')} } from "blasto:memcached";
function main(action: string, a: string, b: string, c: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
    if (action === "reuse") {
        console.log(set(a, b) ?? "failed");
        console.log(add(a, "x") ?? "taken");
        console.log(get(a) ?? "failed");
        console.log(incr(a) ?? "no number");
        console.log(get(a) ?? "failed");
    }
}
`)

const free = () => new Promise(done => {
  const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const wait = time => new Promise(done => setTimeout(done, time))
const servers = []
const failed = []
const start = async (...args) => {
  const port = await free()
  const server = spawn('memcached', ['-l', '127.0.0.1', '-p', port, '-u', userInfo().username, ...args], { stdio: 'ignore' })
  servers.push(server)
  failed.push(new Promise((_, reject) => server.on('error', reject)))
  return port
}

// Answer the older binary form from a small store.
const seen = []
const binary = net.createServer(socket => {
  let held = Buffer.alloc(0)
  let signed = false
  socket.on('error', () => {})
  socket.on('data', part => {
    held = Buffer.concat([held, part])
    while (held.length >= 24 && held.length >= 24 + held.readUInt32BE(8)) {
      const size = held.readUInt32BE(8)
      const [code, keys, extras] = [held[1], held.readUInt16BE(2), held[4]]
      const expected = held.readBigUInt64BE(16)
      const body = held.subarray(24, 24 + size)
      held = held.subarray(24 + size)
      const extra = body.subarray(0, extras)
      const key = body.subarray(extras, extras + keys).toString()
      const value = Buffer.from(body.subarray(extras + keys))
      const send = (status, value = '', { version = 0n, key = '', extra = '' } = {}) => {
        const [k, e, v] = [key, extra, value].map(item => Buffer.from(item))
        const head = Buffer.alloc(24)
        head[0] = 0x81
        head[1] = code
        head.writeUInt16BE(k.length, 2)
        head[4] = e.length
        head.writeUInt16BE(status, 6)
        head.writeUInt32BE(k.length + e.length + v.length, 8)
        head.writeBigUInt64BE(version, 16)
        socket.write(Buffer.concat([head, e, k, v]))
      }
      seen.push(code)
      if (code === 0x21) {
        signed = key === 'PLAIN' && value.toString() === '\0sam\0pa@ss:é1'
        send(signed ? 0 : 0x20)
        continue
      }
      if (!signed) { send(0x20); continue }
      const old = store.get(key)
      const save = value => { store.set(key, { value, version: ++version }); send(0) }
      if (code === 0x00 || code === 0x1d) old ? send(0, old.value, { version: old.version, extra: '\0\0\0\0' }) : send(1, 'Not found')
      else if (code === 0x01) expected && !old ? send(1) : expected && old.version !== expected ? send(2) : save(value)
      else if (code === 0x02) old ? send(2) : save(value)
      else if (code === 0x03) old ? save(value) : send(1)
      else if (code === 0x04) send(store.delete(key) ? 0 : 1)
      else if (code === 0x05 || code === 0x06) {
        assert.equal(extra.readUInt32BE(16), 0xffffffff)
        if (!old) { send(1); continue }
        if (!/^\d+$/.test(old.value)) { send(6); continue }
        const step = extra.readBigUInt64BE(0)
        const number = BigInt(old.value.toString())
        const next = code === 0x05 ? number + step : number > step ? number - step : 0n
        store.set(key, { value: Buffer.from(String(next)), version: ++version })
        const bytes = Buffer.alloc(8)
        bytes.writeBigUInt64BE(next)
        send(0, bytes)
      } else if (code === 0x08) { store.clear(); send(0) }
      else if (code === 0x0b) send(0, '1.6.0')
      else if (code === 0x0e || code === 0x0f) old ? save(Buffer.concat(code === 0x0e ? [old.value, value] : [value, old.value])) : send(5)
      else if (code === 0x10) { send(0, '1.6.0', { key: 'version' }); send(0, String(store.size), { key: 'curr_items' }); send(0) }
      else if (code === 0x1c) send(old ? 0 : 1)
      else send(0x81)
    }
  })
})
const store = new Map()
let version = 0n

try {
  writeFileSync(join(folder, 'people'), 'sam:pa@ss:é1\n')
  const plain = await start()
  const guarded = await start('-Y', join(folder, 'people'))
  await new Promise(done => binary.listen(0, '127.0.0.1', done))
  await Promise.race([...failed, new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', '-o', 'cafe'], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))])
  const call = (url, action, a = '', b = '', c = '') => new Promise((done, fail) => execFile(join(folder, 'cafe'), [action, a, b, c], { env: { MEMCACHED_URL: url }, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))

  const person = 'sam:pa%40ss%3A%C3%A91'
  const places = {
    plain: `memcache://127.0.0.1:${plain}`,
    'text password': `memcache://${person}@127.0.0.1:${guarded}?protocol=ascii`,
    'binary password': `memcache://${person}@127.0.0.1:${binary.address().port}`,
  }
  for (const [place, url] of Object.entries(places)) {
    const is = async (expected, ...words) => assert.equal(await call(url, ...words), expected, `${place}: ${words.join(' ').slice(0, 200)}`)
    for (let tries = 0; !/^\d/.test(await call(url, 'version')); tries++) {
      assert(tries < 50, `${place} did not start: ${await call(url, 'version')}`)
      await wait(100)
    }
    const text = 'Tea "3"\r\nflush_all\r\nEND\r\n\\ für 5 😀'
    const missing = '!no value is saved for this key'
    await is('OK', 'flush')
    await is(missing, 'get', 'été')
    await is(missing, 'replace', 'été', 'x')
    await is(missing, 'append', 'été', 'x')
    await is(missing, 'cas', 'été', 'x', '1')
    await is(missing, 'touch', 'été')
    await is(missing, 'decr', 'été')
    await is('0', 'del', 'été')
    await is('OK', 'add', 'été', text)
    await is('!this key already has a value', 'add', 'été', 'x')
    await is(text, 'get', 'été')
    await is('OK', 'replace', 'été', 'Tea')
    await is('OK', 'append', 'été', ' 3')
    await is('OK', 'prepend', 'été', 'Hot ')
    await is('Hot Tea 3', 'get', 'été')
    await is('OK', 'set', 'empty', '')
    await is('', 'get', 'empty')
    await is('{"été":"Hot Tea 3","empty":""}', 'many', 'été', 'empty')
    await is('{}', 'many', 'x', 'y')
    await is('!the saved value is not a whole number', 'incr', 'été')

    const read = JSON.parse(await call(url, 'gets', 'été'))
    assert.equal(read.value, 'Hot Tea 3')
    assert.match(read.version, /^[1-9]\d*$/)
    await is('OK', 'cas', 'été', 'first', read.version)
    await is('!another program changed this value', 'cas', 'été', 'second', read.version)
    await is('!use the version that gets returned', 'cas', 'été', 'x', '')
    await is('!use the version that gets returned', 'cas', 'été', 'x', '0')
    await is('first', 'get', 'été')

    await is('5', 'five', 'cups')
    await is('6', 'incr', 'cups')
    await is('2', 'four', 'cups')
    await is('0', 'four', 'cups')
    await is('1', 'del', 'cups')
    // Each call in one program uses the same connection.
    await is('OK\ntaken\nTea\nno number\nTea', 'reuse', 'drink', 'Tea')

    const facts = JSON.parse(await call(url, 'stats'))
    assert(Number(facts.curr_items) >= 3 && facts.version, place)
    await is('!use the name of one group, such as items', 'group', 'a b')
    await is('!use a key of 1 to 250 bytes without spaces', 'get', 'a\r\nflush_all')
    const large = 'x'.repeat(100000)
    await is('OK', 'set', 'large', large)
    await is(large, 'get', 'large')
  }
  const url = places.plain
  await call(url, 'brief', 'soon', 'Tea')
  await call(url, 'brief', 'kept', 'Tea')
  await call(url, 'set', 'short', 'Tea')
  assert.equal(await call(url, 'keep', 'kept'), 'Tea')
  assert.equal(await call(url, 'touch', 'short'), 'OK')
  await wait(2500)
  assert.equal(await call(url, 'many', 'soon', 'kept'), '{"kept":"Tea"}')
  assert.equal(await call(url, 'get', 'short'), '!no value is saved for this key')
  assert.match(await call(url, 'group', 'settings'), /"maxbytes":"\d+"/)
  assert(seen.includes(0x21) && seen.includes(0x1c) && seen.includes(0x0f))

  const refused = '!the cache refused the user name or password'
  assert.equal(await call(`memcache://sam:wrong@127.0.0.1:${guarded}?protocol=ascii`, 'get', 'a'), refused)
  assert.equal(await call(`memcache://sam:wrong@127.0.0.1:${binary.address().port}`, 'get', 'a'), refused)
  assert.equal(await call(`memcache://127.0.0.1:${guarded}`, 'get', 'a'), '!the cache needs a user name and password')
  assert.equal(await call(`memcache://127.0.0.1:${await free()}`, 'get', 'a'), '!could not connect to the cache')
  assert.equal(await call('https://cache.test', 'get', 'a'), '!environment variable MEMCACHED_URL must look like memcache://127.0.0.1:11211')
  assert.equal(await call('', 'get', 'a'), '!missing environment variable MEMCACHED_URL')
  console.log('Memcached calls passed with real servers and the older binary form')
} finally {
  for (const server of servers) server.kill()
  binary.close()
  rmSync(folder, { recursive: true, force: true })
}
