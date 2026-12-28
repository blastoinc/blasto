// Run the same crypto calls in a native program and a Worker, and compare both
// with Node's own crypto. Every key here is made for this run.
// Usage: node tests/stdlib_crypto.mjs target/release/blasto
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHmac, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const cwd = mkdtempSync(join(tmpdir(), 'blasto crypto-'))

const pairs = {
  rsa: generateKeyPairSync('rsa', { modulusLength: 2048 }),
  other: generateKeyPairSync('rsa', { modulusLength: 2048 }),
  ec: generateKeyPairSync('ec', { namedCurve: 'P-256' }),
  wide: generateKeyPairSync('ec', { namedCurve: 'P-384' }),
  ed: generateKeyPairSync('ed25519'),
}
const pem = (name, type = 'pkcs8') => pairs[name].privateKey.export({ type, format: 'pem' })
const jwk = (name, extra) => ({ ...pairs[name].publicKey.export({ format: 'jwk' }), kid: name, ...extra })
const list = (...keys) => JSON.stringify({ keys })
// Public keys one bit and one byte too short, made from a full-size key.
const cut = bytes => jwk('rsa', { n: Buffer.from(bytes).toString('base64url') })
const modulus = Buffer.from(jwk('rsa').n, 'base64url')
const oneBitShort = cut([modulus[0] & 0x7f, ...modulus.subarray(1)])
const oneByteShort = cut(modulus.subarray(1))
const all = list(jwk('rsa', { use: 'sig', alg: 'RS256' }), jwk('other'), jwk('ec'), jwk('ed'))

const secret = 'sample-secret'
const env = {
  CAFE_SECRET: secret,
  RSA_KEY: pem('rsa'),
  EC_KEY: pem('ec').replaceAll('\n', '\\n'),
  ED_KEY: pem('ed'),
  WIDE_KEY: pem('wide'),
  OLD_KEY: pem('rsa', 'pkcs1'),
}
const mac = (hash, form, text = 'Tea & más') => createHmac(hash, secret).update(text).digest(form)

const now = Math.floor(Date.now() / 1000)
const good = { iss: 'https://login.example', aud: 'cafe', exp: now + 600, name: 'Zoë' }
const b64 = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
function token(name, claims = good, header = {}) {
  const alg = { ec: 'ES256', ed: 'EdDSA' }[name] ?? 'RS256'
  const text = `${b64({ alg, kid: name, ...header })}.${b64(claims)}`
  const key = { key: pairs[name].privateKey, dsaEncoding: 'ieee-p1363' }
  return `${text}.${sign(name === 'ed' ? null : 'sha256', text, key).toString('base64url')}`
}
const without = name => Object.fromEntries(Object.entries(good).filter(([key]) => key !== name))
const [head, body, code] = token('rsa').split('.')
// The oldest trick: use the public key as the shared secret of an HMAC.
const mixed = `${b64({ alg: 'HS256', kid: 'rsa' })}.${body}`
const publicPem = pairs.rsa.publicKey.export({ type: 'spki', format: 'pem' })
const forged = `${mixed}.${createHmac('sha256', publicPem).update(mixed).digest('base64url')}`

const open = (value, keys = all, issuer = good.iss, audience = 'cafe') =>
  `verifyJwt(${[value, keys, issuer, audience].map(item => JSON.stringify(item)).join(', ')})`
const claims = value => JSON.stringify(value)
const changed = 'failed the token was changed or signed by someone else'
const noKey = 'failed no key in the list matches the token'
const method = 'failed the token must be signed with RS256, ES256 or EdDSA'
const damaged = 'failed the token is damaged'
const badKey = name => `failed environment variable ${name} must hold a PKCS#8 private key in PEM`
const hmac = (name, value, key = 'CAFE_SECRET') => `${name}(${value}{ keyEnv: "${key}" })`
const tea = '"Tea & más", '

// A signature and its key can be hex or either kind of base64.
const signature = (text = 'Tea & más', name = 'ed') => sign(null, text, pairs[name].privateKey)
const wrapped = pairs.ed.publicKey.export({ type: 'spki', format: 'der' })
const plainKey = wrapped.subarray(-32)
const checks = (code, key) => `verifyEd25519(${tea}${JSON.stringify(code)}, ${JSON.stringify(key)})`
const badCode = 'failed use a signature of 64 bytes, as hex or base64'
const badPublic = 'failed use an Ed25519 public key, as hex or base64'
const signatures = [
  ...['hex', 'base64', 'base64url'].flatMap(form => [wrapped, plainKey].map(key =>
    [checks(signature().toString(form), key.toString(form)), 'true'])),
  [checks(signature().toString('hex').toUpperCase(), plainKey.toString('hex').toUpperCase()), 'true'],
  [checks(signature('Coffee').toString('hex'), plainKey.toString('hex')), 'false'],
  [checks(signature().toString('hex'), generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'der' }).toString('hex')), 'false'],
  [checks('00'.repeat(64), plainKey.toString('hex')), 'false'],
  [checks('', plainKey.toString('hex')), badCode],
  [checks(signature().toString('hex').slice(2), plainKey.toString('hex')), badCode],
  [checks(signature().toString('hex') + ' ', plainKey.toString('hex')), badCode],
  [checks(signature().toString('hex'), ''), badPublic],
  [checks(signature().toString('hex'), plainKey.subarray(1).toString('hex')), badPublic],
  // A wrapper for another kind of key.
  [checks(signature().toString('hex'), wrapped.toString('hex').replace('032b6570', '032b656e')), badPublic],
]

const cases = [
  [hmac('hmacSha1', tea), mac('sha1', 'hex')],
  [hmac('verifyHmacSha1', `${tea}"${mac('sha1', 'hex')}", `), 'true'],
  [hmac('verifyHmacSha1', `${tea}"${mac('sha1', 'hex').toUpperCase()}", `), 'true'],
  [hmac('verifyHmacSha1', `${tea}"${mac('sha1', 'base64')}", `), 'true'],
  [hmac('verifyHmacSha1', `${tea}"${mac('sha1', 'base64', 'Coffee')}", `), 'false'],
  [hmac('verifyHmacSha1', `${tea}"${mac('sha1', 'hex', 'Coffee')}", `), 'false'],
  [hmac('verifyHmacSha256', `${tea}"${mac('sha256', 'hex')}", `), 'true'],
  [hmac('verifyHmacSha256', `${tea}"${mac('sha256', 'base64')}", `), 'true'],
  [hmac('verifyHmacSha256', `${tea}"${mac('sha256', 'base64', 'Coffee')}", `), 'false'],
  ...signatures,
  // The last letter before "=" holds spare bits that must be zero.
  [hmac('verifyHmacSha256', `${tea}"${'A'.repeat(42)}B=", `), 'failed the code is not valid base64'],
  [hmac('hmacSha1', tea, 'NOT_SET'), 'failed missing environment variable NOT_SET'],

  [open(token('rsa')), claims(good)],
  [open(token('ec')), claims(good)],
  [open(token('ed')), claims(good)],
  [open(token('rsa', { ...good, aud: ['till', 'cafe'] })), claims({ ...good, aud: ['till', 'cafe'] })],
  [open(token('rsa', good, { kid: undefined })), claims(good)],
  [open(token('rsa', { ...good, exp: now - 5 })), claims({ ...good, exp: now - 5 })],

  [open(forged), method],
  [open(`${b64({ alg: 'none' })}.${body}.`), method],
  [open(token('rsa', good, { alg: 'toString' })), method],
  [open(token('rsa', good, { crit: ['b64'] })), 'failed the token needs a feature that is not supported'],
  [open(`${head}.${b64({ ...good, name: 'Mallory' })}.${code}`), changed],
  [open(token('other', good, { kid: 'rsa' })), changed],
  [open(token('ec', good, { kid: 'ed' })), noKey],
  [open(token('rsa'), list(oneBitShort)), noKey],
  [open(token('rsa'), list(oneByteShort)), noKey],
  [open(token('rsa', good, { kid: 'unknown' })), noKey],
  [open(token('rsa'), list(jwk('rsa', { use: 'enc' }))), noKey],
  [open(token('rsa'), list(jwk('rsa', { alg: 'RS512' }))), noKey],
  [open(token('rsa'), '{}'), 'failed the key list must be JSON with a list named keys'],
  [open(token('rsa'), all, 'https://evil.example'), 'failed the token came from a different issuer'],
  [open(token('rsa', without('iss'))), 'failed the token came from a different issuer'],
  [open(token('rsa'), all, good.iss, 'till'), 'failed the token is for a different audience'],
  [open(token('rsa', without('aud'))), 'failed the token is for a different audience'],
  [open(token('rsa', { ...good, exp: now - 61 })), 'failed the token has expired'],
  [open(token('rsa', without('exp'))), 'failed the token has no end time'],
  [open(token('rsa', { ...good, exp: String(now + 600) })), 'failed the token has no end time'],
  [open(token('rsa', { ...good, nbf: now + 600 })), 'failed the token is not valid yet'],
  [open(token('rsa', { ...good, nbf: 'soon' })), 'failed the token is not valid yet'],
  [open(token('rsa', '[1]')), damaged],
  [open(`${head}.${body}.${code}=`), damaged],
  [open(`not json.${body}.${code}`), damaged],

  [hmac('signJwt', '"{}", "", ', 'RSA_KEY'), 'failed write the claims as a JSON object with an exp number'],
  ...['CAFE_SECRET', 'WIDE_KEY', 'OLD_KEY'].map(name => [
    hmac('signJwt', `${JSON.stringify(claims(good))}, "", `, name), badKey(name),
  ]),
]
// ES256 signatures differ each time, so check these with Node instead.
const signing = [['RSA_KEY', 'RS256', 'rsa'], ['EC_KEY', 'ES256', 'ec'], ['ED_KEY', 'EdDSA', 'ed']]
const signed = signing.map(([name]) => hmac('signJwt', `${JSON.stringify(claims(good))}, "tea-1", `, name))

const calls = [...cases.map(([call]) => call), ...signed]
const source = `import { hmacSha1, verifyEd25519, verifyHmacSha1, verifyHmacSha256, signJwt, verifyJwt } from "blasto:crypto";

@GET("/case", "reply", n <= ${calls.length - 1}) function run(n: u32): string {
${calls.map((call, n) => `  if (n === ${n}) { if (const reply = ${call}) { return reply; } else (const reason) { return "failed " + reason; } }`).join('\n')}
  return "no such case";
}

function main(): void {
  for (let n: u32 = 0; n < ${calls.length}; n += 1) { console.log(run(n)); }
}
`

function check(place, replies) {
  cases.forEach(([call, expected], n) => assert.equal(replies[n], expected, `${place}: ${call.slice(0, 80)}`))
  signing.forEach(([, alg, name], n) => {
    const [header, text, signature] = replies[cases.length + n].split('.')
    assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), { alg, typ: 'JWT', kid: 'tea-1' })
    assert.equal(Buffer.from(text, 'base64url').toString(), claims(good))
    const key = { key: createPublicKey(pairs[name].privateKey), dsaEncoding: 'ieee-p1363' }
    const bytes = Buffer.from(signature, 'base64url')
    assert(verify(name === 'ed' ? null : 'sha256', `${header}.${text}`, key, bytes), `${place}: ${alg}`)
  })
  for (const reply of replies) assert(!reply.includes('PRIVATE'), place)
}

try {
  writeFileSync(join(cwd, 'cafe.blasto'), source)
  execFileSync(cli, ['build', 'cafe.blasto', '-o', 'cafe'], { cwd, stdio: 'inherit' })
  const output = execFileSync(join(cwd, 'cafe'), { env: { ...process.env, ...env }, encoding: 'utf8' })
  check('native', output.split(/\r?\n/).slice(0, calls.length))

  execFileSync(cli, ['build', 'cafe.blasto', '--emit=worker', '-o', 'worker'], { cwd, stdio: 'inherit' })
  const wasm = JSON.stringify(join(cwd, 'worker', 'program.wasm'))
  const script = readFileSync(join(cwd, 'worker', 'worker.mjs'), 'utf8').replace(
    "import program from './program.wasm'",
    `import { readFileSync } from 'node:fs'\nconst program = new WebAssembly.Module(readFileSync(${wasm}))`,
  )
  writeFileSync(join(cwd, 'local.mjs'), script)
  const worker = await import(pathToFileURL(join(cwd, 'local.mjs')))
  const replies = []
  for (let n = 0; n < calls.length; n++) {
    const response = await worker.default.fetch(new Request(`http://worker.test/case?n=${n}`), env)
    assert.equal(response.status, 200)
    replies.push((await response.json()).reply)
  }
  check('Worker', replies)
  console.log(`${calls.length} crypto calls match on native and Worker builds`)
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
