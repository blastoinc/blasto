// Sign calls to Apple with a private key file, from a native program and from a
// Worker. A local server checks every signature by itself.
// Usage: node tests/apple.mjs <blasto>
// Nothing leaves this computer. Every name and key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, generateKeyPairSync, verify } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-apple-'))
const show = call => `if (const text = ${call}) { console.log(text); } else (const reason) { console.log("!" + reason); }`
writeFileSync(join(folder, 'cafe.blasto'), `import { lookupOrder } from "blasto:appstore";
import { send } from "blasto:apns";
import { queryRecords, request } from "blasto:cloudkit";

function main(action: string, text: string): void {
    if (action === "order") { ${show('lookupOrder("abc123")')} }
    if (action === "token") { ${show('lookupOrder("abc123", { tokenEnv: "READY" })')} }
    if (action === "other") { ${show('lookupOrder("abc123", { privateKeyEnv: "OTHER_KEY", keyIdEnv: "OTHER_ID" })')} }
    if (action === "both") { ${show('lookupOrder("abc123", { privateKeyEnv: "OTHER_KEY", tokenEnv: "READY" })')} }
    if (action === "push") {
        for (const phone of ["a1", "b2"]) { ${show('send(phone, text)')} }
    }
    if (action === "records") { ${show('queryRecords("iCloud.cafe", text)')} }
    if (action === "read") { ${show('request("GET", "/database/1/iCloud.cafe/development/public/users/caller?a=1", "")')} }
    if (action === "person") { ${show('queryRecords("iCloud.cafe", text, { webAuthTokenEnv: "READY" })')} }
    if (action === "header") { ${show('request("GET", "/a", "", { headers: { "x-apple-cloudkit-request-keyid": "x" } })')} }
    if (action === "file") { ${show('request("POST", "/a", "VGVh", { headers: { "Content-Type": "image/png;base64" } })')} }
}
`)

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const apple = privateKey.export({ type: 'pkcs8', format: 'pem' })
const openssl = '-----BEGIN EC PARAMETERS-----\nBggqhkjOPQMBBw==\n-----END EC PARAMETERS-----\n' + privateKey.export({ type: 'sec1', format: 'pem' })
const wrong = generateKeyPairSync('ec', { namedCurve: 'P-384' }).privateKey.export({ type: 'pkcs8', format: 'pem' })

let log = []
const server = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request) body += chunk
  log.push({ url: request.url, headers: request.headers, body })
  response.end('OK')
})
const claims = ({ headers }) => {
  const [head, body, code] = headers.authorization.replace('Bearer ', '').split('.')
  assert(verify('sha256', `${head}.${body}`, { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(code, 'base64url')))
  return [head, body].map(part => JSON.parse(Buffer.from(part, 'base64url')))
}

try {
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const base = `http://127.0.0.1:${server.address().port}`
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', join(folder, 'cafe.blasto'), ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await build('-o', 'cafe')
  await build('--emit=worker-module', '-o', 'worker')
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const targets = {
    native: (args, env) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env }, (error, out, problem) => error ? fail(new Error(problem)) : done(out))),
    worker: (args, env) => host.run(program, args, env),
  }
  const settings = {
    APPSTORE_BASE_URL: base, APPSTORE_ISSUER_ID: '57246542-96fe-1a63', APPSTORE_KEY_ID: '2X9R4HXF34', APPSTORE_BUNDLE_ID: 'com.example.cafe',
    APNS_BASE_URL: base, APNS_TEAM_ID: 'DEF123GHIJ', APNS_KEY_ID: 'ABC123DEFG', APNS_TOPIC: 'com.example.cafe',
    CLOUDKIT_BASE_URL: base, CLOUDKIT_KEY_ID: '0a1b', READY: 'ready-token', CLOUDKIT_TOKEN: 'cloud-token',
  }
  const keys = file => ({ APPSTORE_PRIVATE_KEY: file, APNS_PRIVATE_KEY: file, CLOUDKIT_PRIVATE_KEY: file })
  for (const [target, start] of Object.entries(targets)) {
    const run = async (args, env) => {
      log = []
      const text = (await start([...args, ''].slice(0, 2), { ...settings, ...env })).trim()
      assert(!text.includes('BEGIN') && !text.includes('ready-token'), `${target}: ${text}`)
      return text
    }
    // One line, with \n for each line break, is common in an environment.
    for (const file of [apple, openssl, apple.replaceAll('\n', '\\n')]) {
      const now = Date.now() / 1000
      assert.equal(await run(['order'], keys(file)), 'OK', target)
      assert.equal(log[0].url, '/inApps/v1/lookup/abc123')
      const [head, { iat, ...rest }] = claims(log[0])
      assert.deepEqual(head, { alg: 'ES256', kid: '2X9R4HXF34', typ: 'JWT' })
      assert.deepEqual(rest, { iss: '57246542-96fe-1a63', exp: iat + 3600, aud: 'appstoreconnect-v1', bid: 'com.example.cafe' })
      assert(iat <= now + 5 && iat > now - 2405, `${iat} ${now}`)

      // Two messages share one token, since Apple limits how often it changes.
      assert.equal(await run(['push', '{"aps":{"alert":"Tea"}}'], keys(file)), 'OK\nOK', target)
      const [phone, second] = log
      assert.equal(phone.headers.authorization, second.headers.authorization)
      const [pushHead, push] = claims(phone)
      assert.deepEqual([pushHead.kid, push.iss, Object.keys(push)], ['ABC123DEFG', 'DEF123GHIJ', ['iss', 'iat']])
      assert.deepEqual([phone.url, phone.headers['apns-topic']], ['/3/device/a1', 'com.example.cafe'])

      // CloudKit signs the time, the body and the path. Try many signatures,
      // because a number can start with a zero.
      for (const [args, path] of [
        [['records', '{"query":{"recordType":"Café"}}'], '/database/1/iCloud.cafe/production/public/records/query'],
        [['read'], '/database/1/iCloud.cafe/development/public/users/caller'],
      ]) {
        for (let turn = 0; turn < (target === 'worker' ? 40 : 3); turn++) {
          assert.equal(await run(args, keys(file)), 'OK', target)
          const { headers, body, url } = log[0]
          const name = 'x-apple-cloudkit-request-'
          const time = headers[`${name}iso8601date`]
          assert.match(time, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
          assert(Math.abs(Date.parse(time) - Date.now()) < 5000, time)
          const hash = createHash('sha256').update(body).digest('base64')
          assert(verify('sha256', `${time}:${hash}:${path}`, publicKey, Buffer.from(headers[`${name}signaturev1`], 'base64')))
          assert.deepEqual([headers[`${name}keyid`], url.split('?')[0], url.includes('ckAPIToken')], ['0a1b', path, false])
        }
      }
    }

    // Visitors who come to a new Worker at the same moment share one token too.
    if (target === 'worker') {
      log = []
      const env = { ...settings, ...keys(apple), APNS_TEAM_ID: 'NEW123TEAM' }
      await Promise.all(Array.from({ length: 10 }, () => start(['push', '{"aps":{"alert":"Tea"}}'], env)))
      assert.deepEqual([log.length, new Set(log.map(({ headers }) => headers.authorization)).size], [20, 1])

      // A token lives for 40 minutes from its own start, also across a round time.
      const clock = Date.now
      const at = async seconds => {
        Date.now = () => seconds * 1000
        await start(['push', '{"aps":{"alert":"Tea"}}'], { ...env, APNS_TEAM_ID: 'OLD123TEAM' })
        return log.at(-1).headers.authorization
      }
      try {
        const round = 2400 * 800000
        const first = await at(round - 1)
        assert.equal(claims(log.at(-1))[1].iat, round - 1)
        assert.equal(await at(round + 1), first)
        assert.equal(await at(round + 2398), first)
        assert.notEqual(await at(round + 2399), first)
      } finally {
        Date.now = clock
      }
    }

    // A token still works, and a named token wins over a key in the environment.
    assert.equal(await run(['order'], { APPSTORE_TOKEN: 'from-env' }), 'OK')
    assert.equal(log[0].headers.authorization, 'Bearer from-env')
    assert.equal(await run(['token'], keys(apple)), 'OK')
    assert.equal(log[0].headers.authorization, 'Bearer ready-token')
    assert.equal(await run(['person', '{}'], keys(apple)), 'OK')
    assert.match(log[0].url, /\?ckAPIToken=cloud-token&ckWebAuthToken=ready-token$/)
    assert.equal(await run(['other'], { OTHER_KEY: apple, OTHER_ID: 'other' }), 'OK')
    assert.equal(claims(log[0])[0].kid, 'other')

    // Nothing goes out when a setting is missing or wrong.
    for (const [expected, args, env] of [
      ['!missing environment variable APPSTORE_TOKEN', ['order'], {}],
      ['!missing environment variable OTHER_KEY', ['other'], { OTHER_ID: 'other' }],
      ['!missing environment variable APPSTORE_KEY_ID', ['order'], { ...keys(apple), APPSTORE_KEY_ID: '' }],
      ['!missing environment variable APPSTORE_BUNDLE_ID', ['order'], { ...keys(apple), APPSTORE_BUNDLE_ID: '' }],
      ['!environment variable APPSTORE_ISSUER_ID must hold only letters, digits, dots and dashes', ['order'], { ...keys(apple), APPSTORE_ISSUER_ID: 'a"b' }],
      ['!choose a token or a private key, not both', ['both'], keys(apple)],
      ['!use https:// when a request carries a secret', ['order'], { ...keys(apple), APPSTORE_BASE_URL: 'http://cafe.example' }],
      ['!leave the X-Apple-CloudKit-Request-KeyID header out. The module adds it', ['header'], keys(apple)],
      ['!send JSON text to CloudKit when you use a private key', ['file'], keys(apple)],
      ...['tea', wrong, '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'].map(file =>
        ['!environment variable CLOUDKIT_PRIVATE_KEY must hold the whole private key file', ['records', '{}'], keys(file)]),
    ]) {
      assert.equal(await run(args, env), expected, target)
      assert.equal(log.length, 0)
    }
  }
  console.log('Signed calls to Apple passed as a native program and as a Worker')
} finally {
  server.closeAllConnections()
  server.close()
}
