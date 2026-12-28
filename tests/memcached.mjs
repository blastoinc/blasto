// Use real Memcached servers from a native program and from a Worker.
// Usage: node tests/memcached.mjs <blasto>
// It needs `memcached` and starts it on this computer only. A small server in
// this file stands in for one that speaks the older binary form, and another one
// adds encryption.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { hostname, tmpdir, userInfo } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-memcached-'))
const calls = {
  get: 'get(a)', set: 'set(a, b)', brief: 'set(a, b, { ttlSeconds: 3 })', add: 'add(a, b)', replace: 'replace(a, b)',
  append: 'append(a, b)', prepend: 'prepend(a, b)', del: 'del(a)', incr: 'incr(a)', five: 'incr(a, { amount: 5 })',
  decr: 'decr(a)', four: 'decr(a, { amount: 4 })', touch: 'touch(a, { ttlSeconds: 1 })', keep: 'getAndTouch(a, { ttlSeconds: 60 })',
  many: 'getMany([a, b, "none"])', gets: 'gets(a)', cas: 'cas(a, b, c)', flush: 'flush()', stats: 'stats()', group: 'stats(a)', version: 'version()',
  file: 'getBytes(a)', save: 'setBytes(a, b)', word: 'command(a)', command: 'command(a, b)', send: 'command(a, b, c)', photo: 'command(a, b, c, { base64: true })',
}
const names = ['get', 'set', 'add', 'replace', 'append', 'prepend', 'del', 'incr', 'decr', 'touch', 'getAndTouch', 'getMany', 'gets', 'cas', 'flush', 'stats', 'version', 'getBytes', 'setBytes', 'command']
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
    if (action === "often") {
        for (let i: u32 = 0; i < 19; i++) { console.log(incr(a) ?? "failed"); }
    }
}
`)

// Stand in for the sockets of a Worker, with the same methods.
let trust
let connected = 0
let left = 0
globalThis.blastoTestConnect = ({ hostname, port }, options) => {
  connected++
  left++
  const socket = options.secureTransport === 'on' ? tls.connect({ host: hostname, port, ca: trust }) : net.connect(port, hostname)
  socket.on('error', () => {})
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
  closed.then(() => { left-- })
  const opened = new Promise((done, fail) => {
    socket.once(options.secureTransport === 'on' ? 'secureConnect' : 'connect', done)
    socket.once('error', fail)
  })
  return { readable, writable, closed, opened, close: async () => { socket.destroy() } }
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})
const certificate = (name, ...extra) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
  '-subj', `/CN=${name}`, '-keyout', `${name}.key`, '-out', `${name}.pem`, ...extra], { cwd: folder, stdio: 'ignore' })
certificate('signer')
certificate('cache', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-addext', 'subjectAltName=IP:127.0.0.1', '-addext', 'basicConstraints=critical,CA:FALSE')
trust = readFileSync(join(folder, 'signer.pem'))

const free = () => new Promise(done => {
  const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const wait = time => new Promise(done => setTimeout(done, time))
const servers = []
const failed = []
const start = async (...args) => {
  const env = typeof args[0] === 'object' ? { ...process.env, ...args.shift() } : process.env
  const port = await free()
  const server = spawn('memcached', ['-l', '127.0.0.1', '-p', port, '-u', userInfo().username, ...args], { stdio: 'ignore', env })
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
      const flags = extras === 8 ? extra.subarray(0, 4) : old?.flags
      const late = extras === 8 && extra.readUInt32BE(4) === 30 * 24 * 60 * 60 + 1
      const save = value => { if (late) store.delete(key); else store.set(key, { value, version: ++version, flags }); send(0) }
      if (code === 0x00 || code === 0x1d) old ? send(0, old.value, { version: old.version, extra: old.flags }) : send(1, 'Not found')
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
        store.set(key, { value: Buffer.from(String(next)), version: ++version, flags })
        const bytes = Buffer.alloc(8)
        bytes.writeBigUInt64BE(next)
        send(0, bytes)
      } else if (code === 0x08) { store.clear(); send(0) }
      else if (code === 0x0b) send(0, '1.6.0')
      else if (code === 0x0e || code === 0x0f) old ? save(Buffer.concat(code === 0x0e ? [old.value, value] : [value, old.value])) : send(5)
      else if (code === 0x10 && key) send(0)
      else if (code === 0x10) { send(0, '1.6.0', { key: 'version' }); send(0, String(store.size), { key: 'curr_items' }); send(0) }
      else if (code === 0x1c) send(old ? 0 : 1)
      else if (code === 0x0a) send(0)
      else send(0x81)
    }
  })
})
const store = new Map()
let secure
let version = 0n

try {
  writeFileSync(join(folder, 'people'), 'sam:pa@ss:é1\n')
  const plain = await start()
  const guarded = await start('-Y', join(folder, 'people'))
  await new Promise(done => binary.listen(0, '127.0.0.1', done))
  // A real server speaks it too, if the tool that saves its password is here.
  const people = join(folder, 'people.db')
  const saved = spawnSync('saslpasswd2', ['-p', '-c', '-f', people, '-a', 'memcached', '-u', hostname(), 'sam'], { input: 'pa@ss:é1' })
  let older
  if (saved.error?.code === 'ENOENT') console.log('Skipped the real server with the older binary form: saslpasswd2 is missing')
  else {
    assert.equal(saved.status, 0, String(saved.stderr))
    writeFileSync(join(folder, 'memcached.conf'), `mech_list: plain\nsasldb_path: ${people}\n`)
    older = await start({ SASL_CONF_PATH: folder }, '-S')
  }
  secure = tls.createServer({ key: readFileSync(join(folder, 'cache.key')), cert: readFileSync(join(folder, 'cache.pem')) }, socket => {
    const inner = net.connect(plain, '127.0.0.1')
    for (const side of [socket, inner]) side.on('error', () => { socket.destroy(); inner.destroy() })
    socket.pipe(inner).pipe(socket)
  }).on('tlsClientError', () => {})
  await new Promise(done => secure.listen(0, '127.0.0.1', done))
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.race([...failed, Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const sides = {
    native: (env, args) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env: { SSL_CERT_FILE: join(folder, 'signer.pem'), ...env }, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1)))),
    worker: async (env, args) => (await run(program, args, env, { maxBytes: 1 << 24 })).replace(/\n$/, ''),
  }

  for (const [side, use] of Object.entries(sides)) {
    const call = (url, action, a = '', b = '', c = '') => use({ MEMCACHED_URL: url }, [action, a, b, c])
    const person = 'sam:pa%40ss%3A%C3%A91'
    const places = {
      plain: `memcache://127.0.0.1:${plain}`,
      'text password': `memcache://${person}@127.0.0.1:${guarded}?protocol=ascii`,
      'binary password': `memcache://${person}@127.0.0.1:${binary.address().port}`,
      ...older && { 'real binary password': `memcache://${person}@127.0.0.1:${older}` },
      encrypted: `memcache+tls://127.0.0.1:${secure.address().port}`,
    }
    for (const [place, url] of Object.entries(places)) {
      const is = async (expected, ...words) => assert.equal(await call(url, ...words), expected, `${side} ${place}: ${words.join(' ').slice(0, 200)}`)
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

      // A file can hold any bytes.
      const photo = Buffer.from([0, 255, 13, 10, 128, ...Buffer.from('END\r\n')]).toString('base64')
      await is('OK', 'save', 'photo', photo)
      await is(photo, 'file', 'photo')
      await is('!the saved value is not UTF-8 text', 'get', 'photo')
      await is('!write the file as base64 text', 'save', 'photo', 'not base64!')
      await is(missing, 'file', 'none')
      // The everyday commands answer the same way in both forms.
      const said = (reply, words = [], more = {}) => JSON.stringify({ reply, words, ...more })
      const list = JSON.stringify
      const word = '!the cache does not understand a word of this command'
      await is(said('STORED'), 'send', 'set', list(['pie', '5', '0']), 'Apple')
      await is(said('NOT_STORED'), 'send', 'add', list(['pie', '0', '0']), 'x')
      await is(said('NOT_STORED'), 'send', 'replace', list(['none', '0', '0']), 'x')
      await is(said('NOT_STORED'), 'send', 'append', list(['none', '0', '0']), 'x')
      await is(said('STORED'), 'send', 'append', list(['pie', '0', '0']), ' 3')
      await is(said('STORED'), 'send', 'prepend', list(['pie', '0', '0']), 'Hot ')
      await is(said('END', [], { values: [{ key: 'pie', flags: 5, value: 'Hot Apple 3' }] }), 'command', 'get', list(['pie', 'none']))
      await is(said('END'), 'command', 'get', list(['none']))
      const [{ version: seen }] = JSON.parse(await call(url, 'command', 'gets', list(['pie']))).values
      await is(said('STORED'), 'send', 'cas', list(['pie', '0', '0', seen]), 'Plum')
      await is(said('EXISTS'), 'send', 'cas', list(['pie', '0', '0', seen]), 'x')
      await is(said('NOT_FOUND'), 'send', 'cas', list(['none', '0', '0', '7']), 'x')
      await is(said('END', [], { values: [{ key: 'pie', flags: 0, value: 'Plum' }] }), 'command', 'gat', list(['60', 'pie']))
      await is(said('STORED'), 'photo', 'set', list(['raw', '4294967295', '0']), photo)
      await is(said('END', [], { values: [{ key: 'raw', flags: 4294967295, valueBase64: photo }] }), 'command', 'get', list(['raw']))
      await is(said('TOUCHED'), 'command', 'touch', list(['pie', '60']))
      await is(said('NOT_FOUND'), 'command', 'touch', list(['none', '60']))
      await is(said('NOT_FOUND'), 'command', 'incr', list(['none', '1']))
      await is('!the saved value is not a whole number', 'command', 'incr', list(['pie', '1']))
      await is(said('STORED'), 'send', 'set', list(['sum', '0', '0']), '7')
      await is(said('10'), 'command', 'incr', list(['sum', '3']))
      await is(said('0'), 'command', 'decr', list(['sum', '30']))
      await is(said('DELETED'), 'command', 'delete', list(['sum']))
      await is(said('NOT_FOUND'), 'command', 'delete', list(['sum']))
      await is(said('STORED'), 'send', 'set', list(['sum', '0', '0']), '7')
      await is(said('DELETED'), 'command', 'delete', list(['sum', '0']))
      await is(said('END'), 'command', 'get', list(['sum']))
      await is(said('STORED'), 'send', 'set', list(['late', '0', '-1']), 'x')
      await is(said('END'), 'command', 'get', list(['late']))
      await is(word, 'command', 'incr', list(['pie', 'x']))
      await is(word, 'send', 'append', list(['pie', 'bad', '0']), 'x')
      await is(word, 'send', 'prepend', list(['pie', '0', 'bad']), 'x')
      await is(said('OK'), 'command', 'stats', list(['detail', 'on']))
      if (place !== 'binary password') {
        await is(said('STORED'), 'send', 'set', list(['cup:tea', '0', '0']), 'x')
        await is(said('STORED'), 'send', 'set', list(['jar:tea', '0', '0']), 'x')
        const { reply, lines } = JSON.parse(await call(url, 'command', 'stats', list(['detail', 'dump'])))
        assert.equal(reply, 'END')
        assert.deepEqual(lines.map(line => line.replace(/ get .*/, '')).sort(), ['PREFIX cup', 'PREFIX jar'])
      }
      await is(said('OK'), 'command', 'stats', list(['detail', 'off']))
      await is(said('RESET'), 'command', 'stats', list(['reset']))
      await is(said('MN'), 'word', 'mn')
      assert.match(await call(url, 'word', 'version'), /^{"reply":"VERSION","words":\["1\.[^"]+"\]}$/)
      assert.match(await call(url, 'word', 'stats'), /"STAT curr_items \d+"/)
      await is(said('END', [], { values: [{ key: 'pie', flags: 0, value: 'Plum' }] }), 'command', 'get', list(['pie']))
      if (place.includes('binary')) {
        await is('!this cache uses the older form, which does not have this command. Try ?protocol=ascii at the end of the address', 'command', 'mg', list(['pie', 'v']))
        await is(said('OK'), 'command', 'flush_all', list(['-1']))
        await is(said('END'), 'command', 'get', list(['pie']))
        await is(said('STORED'), 'send', 'set', list(['pie', '0', '0']), 'Plum')
        await is(said('OK'), 'word', 'flush_all')
        await is(said('END'), 'command', 'get', list(['pie']))
        continue
      }

      // Newer commands and the rest of the text form.
      await is(said('HD'), 'send', 'ms', list(['tea', 'T60', 'F5']), 'Mint tea')
      await is(said('VA', ['f5', 's8'], { value: 'Mint tea' }), 'command', 'mg', list(['tea', 'v', 'f', 's']))
      await is(said('EN'), 'command', 'mg', list(['none', 'v']))
      await is(said('', []), 'command', 'mg', list(['none', 'v', 'q']))
      await is(said('VA', [], { value: 'Mint tea' }), 'command', 'mg', list(['tea', 'v', 'q']))
      await is(said('', []), 'send', 'ms', list(['quiet', 'q']), 'Tea')
      await is(said('HD'), 'photo', 'ms', list(['photo']), photo)
      await is(said('VA', [], { valueBase64: photo }), 'command', 'mg', list(['photo', 'v']))
      await is(said('NS'), 'send', 'ms', list(['tea', 'ME']), 'x')
      await is(said('HD'), 'send', 'ms', list(['tea', 'MA']), ' 3')
      await is(said('END', [], { values: [{ key: 'tea', flags: 5, value: 'Mint tea 3' }] }), 'command', 'get', list(['tea', 'none']))
      await is(said('STORED'), 'send', 'set', list(['sum', '0', '0']), '7')
      await is(said('VA', [], { value: '10' }), 'command', 'ma', list(['sum', 'v', 'D3']))
      await is(said('HD'), 'command', 'md', list(['sum']))
      await is(said('NF'), 'command', 'md', list(['sum']))
      assert.match(await call(url, 'command', 'me', list(['tea'])), /^{"reply":"ME","words":\["tea","exp=/)
      assert.match(await call(url, 'command', 'stats', list(['settings'])), /"STAT maxbytes \d+"/)
      assert.match(await call(url, 'command', 'lru_crawler metadump', list(['all'])), /"key=tea exp=/)
      // Memcached 1.6.14 does not know this one yet. The unit tests read its reply.
      assert.match(await call(url, 'command', 'lru_crawler mgdump', list(['all'])), /"mg tea"|^!the cache does not know this command/)
      await is(said('OK'), 'command', 'verbosity', list(['0']))
      await is('!the cache does not know this command, or it needs more words', 'word', 'brew')
      await is('!write each word of the command on its own, without spaces', 'command', 'mg', list(['tea\r\nflush_all']))
      await is('!this command needs a key', 'command', 'mg', '[]')
      await is('!this command needs a key, and set also needs flags and a time', 'send', 'set', list(['tea']), 'x')
      await is('!only commands that save, such as ms, take a value', 'send', 'mg', list(['tea']), 'x')
      await is('!this command waits for messages, and a call returns only one reply', 'word', 'watch')
      await is('Mint tea 3', 'get', 'tea')
    }
    const url = places.plain
    // Memcached counts whole seconds, so a key saved for one second can be gone
    // at once. Three seconds leave time for the calls before the wait.
    await call(url, 'brief', 'soon', 'Tea')
    await call(url, 'brief', 'kept', 'Tea')
    await call(url, 'set', 'short', 'Tea')
    assert.equal(await call(url, 'keep', 'kept'), 'Tea')
    assert.equal(await call(url, 'touch', 'short'), 'OK')
    await wait(4500)
    assert.equal(await call(url, 'many', 'soon', 'kept'), '{"kept":"Tea"}')
    assert.equal(await call(url, 'get', 'short'), '!no value is saved for this key')
    assert.match(await call(url, 'group', 'settings'), /"maxbytes":"\d+"/)
    await call(url, 'del', 'count')
    assert.equal(await call(url, 'often', 'count'), Array.from({ length: 19 }, (_, i) => i + 1).join('\n'))
    assert(seen.includes(0x21) && seen.includes(0x1c) && seen.includes(0x0f))

    const refused = '!the cache refused the user name or password'
    assert.equal(await call(`memcache://sam:wrong@127.0.0.1:${guarded}?protocol=ascii`, 'get', 'a'), refused)
    assert.equal(await call(`memcache://sam:wrong@127.0.0.1:${binary.address().port}`, 'get', 'a'), refused)
    if (older) assert.equal(await call(`memcache://sam:wrong@127.0.0.1:${older}`, 'get', 'a'), refused)
    assert.equal(await call(`memcache://127.0.0.1:${guarded}`, 'get', 'a'), '!the cache needs a user name and password')
    assert.equal(await call(`memcache://127.0.0.1:${await free()}`, 'get', 'a'), '!could not connect to the cache')
    const looks = side === 'native' ? 'memcache://127.0.0.1:11211' : 'memcache+tls://cache.example.com:11211'
    for (const wrong of ['https://cache.test', 'memcache://', 'memcache://cache.test#main', 'memcache://sam:%zz@cache.test']) {
      assert.equal(await call(wrong, 'get', 'a'), `!environment variable MEMCACHED_URL must look like ${looks}`, wrong)
    }
    assert.equal(await call('', 'get', 'a'), '!missing environment variable MEMCACHED_URL')
    if (side === 'worker') {
      assert.equal(await call('memcache://192.0.2.1:11211', 'get', 'a'), '!use memcache+tls:// for a server away from this computer, so the values stay private')
      connected = 0
      await call(url, 'often', 'count')
      assert.equal(connected, 1)
      trust = undefined
      assert.equal(await call(places.encrypted, 'get', 'a'), '!could not connect to the cache')
      trust = readFileSync(join(folder, 'signer.pem'))
      for (let tries = 0; left && tries < 50; tries++) await wait(20)
      assert.equal(left, 0, 'a connection stayed open')
    } else {
      const reason = await use({ MEMCACHED_URL: places.encrypted, SSL_CERT_FILE: '/dev/null' }, ['get', 'a', '', ''])
      assert.equal(reason, '!could not make a safe connection to the cache')
    }
  }
  console.log('Memcached calls passed with real servers, encryption and the older binary form')
} finally {
  for (const server of servers) server.kill()
  binary.close()
  secure?.close()
  rmSync(folder, { recursive: true, force: true })
}
