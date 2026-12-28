// Sign in to MongoDB with an AWS account, a password for LDAP and a
// certificate, from a native program and a Worker.
// Usage: node tests/mongodb_sign_in.mjs <blasto> [mongod]
// The free MongoDB server knows only the certificate, so a small server on this
// computer stands in for the other two. Every key is made up.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-mongodb-sign-in-'))
writeFileSync(join(folder, 'cafe.blasto'), `import { command } from "blasto:mongodb";
function main(text: string): void {
    if (const reply = command(text)) { console.log(reply); } else (const reason) { console.log("!" + reason); }
}
`)
globalThis.blastoTestConnect = ({ hostname, port }, { secureTransport }) => {
  const socket = secureTransport === 'on' ? tls.connect({ host: hostname, port, ca: readFileSync(join(folder, 'ca.pem')) }) : net.connect(port, hostname)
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
const openssl = (...args) => execFileSync('openssl', args, { cwd: folder, stdio: 'pipe' })
openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '2', '-subj', '/CN=Cafe CA')
for (const [name, subject, more] of [['server', '/O=Cafe/CN=localhost', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], ['client', '/O=Cafe guests/CN=sam', 'extendedKeyUsage=clientAuth']]) {
  openssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', subject)
  writeFileSync(join(folder, 'more'), more)
  openssl('x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-days', '2', '-extfile', 'more', '-out', `${name}.crt`)
  writeFileSync(join(folder, `${name}.pem`), readFileSync(join(folder, `${name}.key`), 'utf8') + readFileSync(join(folder, `${name}.crt`), 'utf8'))
}

// The few kinds of BSON value that a sign-in needs.
const int = number => { const bytes = Buffer.alloc(4); bytes.writeInt32LE(number); return bytes }
const bson = fields => {
  const parts = Object.entries(fields).map(([key, value]) => {
    const [type, bytes] = typeof value === 'number' ? [16, int(value)] : typeof value === 'boolean' ? [8, Buffer.from([value ? 1 : 0])]
      : Buffer.isBuffer(value) ? [5, Buffer.concat([int(value.length), Buffer.from([0]), value])]
        : [2, Buffer.concat([int(Buffer.byteLength(value) + 1), Buffer.from(value + '\0')])]
    return Buffer.concat([Buffer.from([type]), Buffer.from(key + '\0'), bytes])
  })
  const body = Buffer.concat(parts)
  return Buffer.concat([int(body.length + 5), body, Buffer.from([0])])
}
const read = bytes => {
  const found = {}
  for (let at = 4; bytes[at];) {
    const type = bytes[at++]
    const end = bytes.indexOf(0, at)
    const key = bytes.toString('utf8', at, end)
    at = end + 1
    const size = [2, 3, 4, 5].includes(type) ? bytes.readInt32LE(at) : 0
    if (type === 2) { found[key] = bytes.toString('utf8', at + 4, at + 3 + size); at += 4 + size }
    else if (type === 3 || type === 4) { found[key] = read(bytes.subarray(at, at + size)); at += size }
    else if (type === 5) { found[key] = Buffer.from(bytes.subarray(at + 5, at + 5 + size)); at += 5 + size }
    else if (type === 8) found[key] = Boolean(bytes[at++])
    else if (type === 16) { found[key] = bytes.readInt32LE(at); at += 4 }
    else if ([1, 9, 17, 18].includes(type)) at += 8
    else if (type === 7) at += 12
    else throw new Error(`BSON type ${type}`)
  }
  return found
}

const key = { id: 'PRACTICEID', secret: 'practice/secret+key' }
const sha = text => createHash('sha256').update(text).digest('hex')
// Follow the steps in Amazon's guide to check a signature.
const signed = ({ a, d, t }, nonce, host) => {
  const [, id, scope, names, signature] = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\S+), ?SignedHeaders=(\S+), ?Signature=([0-9a-f]{64})$/.exec(a)
  const [day, region, service, last] = scope.split('/')
  assert.deepEqual([id, region, service, last], [key.id, host === 'sts.amazonaws.com' ? 'us-east-1' : host.split('.')[1], 'sts', 'aws4_request'])
  assert.match(d, /^\d{8}T\d{6}Z$/)
  assert(d.startsWith(day))
  const body = 'Action=GetCallerIdentity&Version=2011-06-15'
  const headers = { 'content-length': String(body.length), 'content-type': 'application/x-www-form-urlencoded', host, 'x-amz-date': d, 'x-amz-security-token': t, 'x-mongodb-gs2-cb-flag': 'n', 'x-mongodb-server-nonce': nonce.toString('base64') }
  const wanted = Object.keys(headers).filter(name => headers[name] !== undefined)
  assert.deepEqual(names.split(';'), wanted)
  const text = ['POST', '/', '', ...wanted.map(name => `${name}:${headers[name]}`), '', names, sha(body)].join('\n')
  const secret = scope.split('/').reduce((key, part) => createHmac('sha256', key).update(part).digest(), 'AWS4' + key.secret)
  return createHmac('sha256', secret).update(`AWS4-HMAC-SHA256\n${d}\n${scope}\n${sha(text)}`).digest('hex') === signature
}

let host = 'sts.eu-west-1.amazonaws.com'
let trick = ''
let tokens = []
let problem
const talk = socket => {
  socket.on('error', () => {})
  let held = Buffer.alloc(0)
  let nonce
  let welcome = false
  const answer = command => {
    const [name] = Object.keys(command)
    if (/^(hello|ismaster)$/i.test(name)) {
      assert(!('saslSupportedMechs' in command))
      return { helloOk: true, isWritablePrimary: true, ismaster: true, maxBsonObjectSize: 16777216, maxMessageSizeBytes: 48000000, maxWriteBatchSize: 100000, minWireVersion: 0, maxWireVersion: 25, ok: 1 }
    }
    if (name === 'saslStart') {
      assert.equal(command.$db, '$external')
      if (command.mechanism === 'PLAIN') {
        welcome = command.payload.toString() === '\0sam=é\0pa,ss:é'
        return welcome ? { conversationId: 1, done: true, payload: Buffer.alloc(0), ok: 1 } : { ok: 0, code: 18, codeName: 'AuthenticationFailed', errmsg: 'no' }
      }
      assert.equal(command.mechanism, 'MONGODB-AWS')
      const { r, p } = read(command.payload)
      assert.deepEqual([r.length, p], [32, 110])
      nonce = Buffer.concat([trick === 'nonce' ? randomBytes(32) : r, randomBytes(32)])
      return { conversationId: 7, done: false, payload: bson({ s: nonce, h: host }), ok: 1 }
    }
    if (name === 'saslContinue') {
      assert.equal(command.conversationId, 7)
      const proof = read(command.payload)
      tokens.push(proof.t)
      welcome = signed(proof, nonce, host)
      return welcome ? { conversationId: 7, done: true, payload: Buffer.alloc(0), ok: 1 } : { ok: 0, code: 18, codeName: 'AuthenticationFailed', errmsg: 'no' }
    }
    return welcome || name === 'endSessions' ? { drink: 'Tea', ok: 1 } : { ok: 0, code: 13, errmsg: 'sign in first' }
  }
  socket.on('data', data => {
    held = Buffer.concat([held, data])
    while (held.length >= 4 && held.length >= held.readInt32LE(0)) {
      const message = held.subarray(0, held.readInt32LE(0))
      held = held.subarray(message.length)
      // A driver says its first hello in an older form.
      const old = message.readInt32LE(12) === 2004
      let reply
      try {
        reply = bson(answer(read(message.subarray(old ? message.indexOf(0, 20) + 9 : 21))))
      } catch (error) {
        problem = error
        return socket.destroy()
      }
      const around = old ? Buffer.concat([int(8), int(0), int(0), int(0), int(1)]) : Buffer.alloc(5)
      socket.write(Buffer.concat([int(16 + around.length + reply.length), int(1), int(message.readInt32LE(4)), int(old ? 1 : 2013), around, reply]))
    }
  })
}
const listen = server => new Promise(done => server.listen(0, '127.0.0.1', () => done(server.address().port)))
const plain = net.createServer(talk)
const secure = tls.createServer({ key: readFileSync(join(folder, 'server.key')), cert: readFileSync(join(folder, 'server.crt')) }, talk)
const wait = time => new Promise(done => setTimeout(done, time))
let real
try {
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const native = (env, args) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.trimEnd())))
  const worker = async (env, args) => (await run(program, args, env)).trimEnd()
  const [port, securePort] = [await listen(plain), await listen(secure)]
  const say = async (side, uri, more = {}) => {
    problem = undefined
    tokens = []
    const said = await side({ HOME: folder, AWS_EC2_METADATA_DISABLED: 'true', AWS_CONFIG_FILE: join(folder, 'none'), AWS_SHARED_CREDENTIALS_FILE: join(folder, 'none'), MONGODB_URI: uri, MONGODB_DATABASE: 'cafe', ...more }, ['{"drink":1}'])
    assert.equal(problem, undefined, problem?.stack)
    return said
  }
  const refused = '!the database refused the user name or password'
  const aws = `mongodb://127.0.0.1:${port}/?authMechanism=MONGODB-AWS`
  const named = (secret, more = '') => `mongodb://${key.id}:${encodeURIComponent(secret)}@127.0.0.1:${port}/?authMechanism=MONGODB-AWS${more}`
  const keys = { AWS_ACCESS_KEY_ID: key.id, AWS_SECRET_ACCESS_KEY: key.secret }
  const ldap = (password, more) => `mongodb://${encodeURIComponent('sam=é')}:${encodeURIComponent(password)}@localhost:${securePort}/?authMechanism=PLAIN${more}`
  const trust = `&tls=true&tlsCAFile=${encodeURIComponent(join(folder, 'ca.pem'))}`
  for (const [name, side] of Object.entries({ native, worker })) {
    for (host of ['sts.eu-west-1.amazonaws.com', 'sts.amazonaws.com']) {
      assert.match(await say(side, aws, keys), /"drink":"Tea"/, name)
      assert.deepEqual(tokens, [undefined], name)
      assert.match(await say(side, named(key.secret)), /"drink":"Tea"/, name)
    }
    // A short-lived key comes with a token.
    assert.match(await say(side, aws, { ...keys, AWS_SESSION_TOKEN: 'practice//token+1==' }), /"drink":"Tea"/, name)
    assert.deepEqual(tokens, ['practice//token+1=='], name)
    assert.match(await say(side, named(key.secret, '&authMechanismProperties=AWS_SESSION_TOKEN:practice%2Btoken')), /"drink":"Tea"/, name)
    assert.deepEqual(tokens, ['practice+token'], name)
    assert.equal(await say(side, named('wrong')), refused, name)
    // A server that does not repeat the number of this program gets no signature.
    trick = 'nonce'
    assert.equal(await say(side, aws, keys), refused, name)
    assert.deepEqual(tokens, [], name)
    trick = ''
    assert.match(await say(side, ldap('pa,ss:é', trust)), /"drink":"Tea"/, name)
    assert.equal(await say(side, ldap('wrong', trust)), refused, name)
  }
  assert.equal(await say(worker, aws), '!missing environment variable AWS_ACCESS_KEY_ID')
  assert.equal(await say(worker, aws, { AWS_ACCESS_KEY_ID: key.id }), '!missing environment variable AWS_SECRET_ACCESS_KEY')
  assert.equal(await say(worker, ldap('pa,ss:é', '')), '!add tls=true to the address to sign in with PLAIN')

  // A real server checks the certificate of a native program.
  const realPort = await new Promise(done => { const free = net.createServer().listen(0, '127.0.0.1', () => { const { port } = free.address(); free.close(() => done(port)) }) })
  mkdirSync(join(folder, 'data'))
  real = spawn(process.argv[3] ?? 'mongod', ['--port', realPort, '--bind_ip', '127.0.0.1', '--dbpath', join(folder, 'data'), '--auth', '--quiet', '--wiredTigerCacheSizeGB', '0.25',
    '--tlsMode', 'requireTLS', '--tlsCertificateKeyFile', join(folder, 'server.pem'), '--tlsCAFile', join(folder, 'ca.pem')], { stdio: 'ignore' })
  const failed = new Promise((_, reject) => real.on('error', reject))
  failed.catch(() => {})
  const card = `${trust}&tlsCertificateKeyFile=${encodeURIComponent(join(folder, 'client.pem'))}`
  const settings = more => ({ MONGODB_URI: `mongodb://localhost:${realPort}/?directConnection=true${card}${more}`, MONGODB_DATABASE: '$external' })
  const first = JSON.stringify({ createUser: 'boss', pwd: 'practice', roles: ['root'] })
  for (let tries = 0; ; tries++) {
    const said = await Promise.race([failed, native({ ...settings(''), MONGODB_DATABASE: 'admin' }, [first])])
    if (said.includes('"ok":1')) break
    assert(tries < 60, said)
    await wait(500)
  }
  // The name of the user is the subject of the certificate.
  const boss = { ...settings(''), MONGODB_URI: settings('').MONGODB_URI.replace('://', '://boss:practice@') }
  assert.match(await native(boss, [JSON.stringify({ createUser: 'CN=sam,O=Cafe guests', roles: [{ role: 'readWrite', db: 'cafe' }] })]), /"ok":1/)
  const count = '{"count":"orders"}'
  assert.match(await native({ ...settings('&authMechanism=MONGODB-X509'), MONGODB_DATABASE: 'cafe' }, [count]), /"n":0/)
  assert.match(await native({ ...settings(''), MONGODB_DATABASE: 'cafe' }, [count]), /^!/)
  assert.equal(await worker({ ...settings('&authMechanism=MONGODB-X509'), MONGODB_DATABASE: 'cafe' }, [count]),
    '!a Worker cannot sign in to MongoDB with a certificate. Use a user name and password or an AWS account')
  console.log('Every way to sign in to MongoDB passed')
} finally {
  plain.close()
  secure.close()
  if (real) {
    const stopped = new Promise(done => real.on('exit', done))
    real.kill()
    await stopped
  }
  rmSync(folder, { recursive: true, force: true })
}
