// Send the same Google Cloud calls from a native program and from a Worker to a
// local server. Then check how a Worker signs in with a service account key.
// Usage: node tests/gcp_worker.mjs <blasto>
// Nothing leaves this computer and the key is made up on each run.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-gcp-'))
const call = (name, inputs) => `    if (action === "${name}") {
        if (const text = ${name}(${inputs})) { return text; } else (const reason) { return "!" + reason; }
    }`
writeFileSync(join(folder, 'cafe.blasto'), `import { getSecret, pubsubPublish, storageDelete, storageGet, storagePut } from "blasto:gcp";
function answer(action: string, target: string, object: string, body: string): string {
${call('storageGet', 'target, object')}
${call('storagePut', 'target, object, body')}
${call('storageDelete', 'target, object')}
${call('pubsubPublish', 'target, body')}
${call('getSecret', 'target, { projectEnv: "CAFE_PROJECT" }')}
    if (action === "twice") { return getSecret(target) + getSecret(target); }
    return "?";
}
function main(action: string, target: string, object: string, body: string): void {
    console.log(answer(action, target, object, body));
}`)

let seen = []
const objects = new Map()
const base64 = text => Buffer.from(text).toString('base64')
// Answer like Google. The local server and the pretend fetch both use this.
function google(method, url, headers, body) {
  const { pathname, searchParams, search } = new URL(url, 'http://local')
  seen.push({ method, path: pathname + search, sign: headers.authorization, type: body.length ? headers['content-type'] : undefined, body: body.toString() })
  const fail = (status, code) => [status, JSON.stringify({ error: { code: status, message: 'practice-detail', status: code } })]
  if (pathname.startsWith('/upload/')) {
    objects.set(`${pathname.split('/')[5]}/${searchParams.get('name')}`, body)
    return [200, '{}']
  }
  if (pathname.startsWith('/storage/')) {
    const [, , , , bucket, , object] = pathname.split('/')
    const name = `${bucket}/${decodeURIComponent(object)}`
    if (name.endsWith('/denied')) return fail(403)
    if (name.endsWith('/moved')) return fail(302)
    if (name.endsWith('/bytes')) return [200, Buffer.from([0xff, 0xfe])]
    if (name.endsWith('/large')) return [200, 'x'.repeat(1048577)]
    if (!objects.has(name)) return fail(404)
    if (method === 'DELETE') return [204, '']
    return [200, objects.get(name)]
  }
  if (pathname.endsWith(':publish')) {
    if (pathname.includes('/none:')) return fail(404, 'NOT_FOUND')
    if (pathname.includes('/odd:')) return [200, '{"messageIds":[]}']
    return [200, '{"messageIds":["message-1"]}']
  }
  if (pathname.includes('/secrets/none/')) return fail(404, 'NOT_FOUND')
  if (pathname.includes('/secrets/off/')) return fail(400, 'FAILED_PRECONDITION')
  if (pathname.includes('/secrets/busy/') && seen.length < 3) return fail(503, 'UNAVAILABLE')
  if (pathname.includes('/secrets/empty/')) return [200, '{"payload":{}}']
  if (pathname.includes('/secrets/bytes/')) return [200, '{"payload":{"data":"//4="}}']
  if (pathname.includes('/secrets/safe/')) return [200, '{"payload":{"data":"8J-YgD8_"}}']
  return [200, JSON.stringify({ payload: { data: base64('pass "wörd"\n') } })]
}
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const [status, reply] = google(request.method, request.url, request.headers, Buffer.concat(chunks))
  response.writeHead(status).end(reply)
})

const real = globalThis.fetch
try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const address = `http://127.0.0.1:${server.address().port}`
  const settings = { GOOGLE_CLOUD_PROJECT: 'cafe', CAFE_PROJECT: 'shop', GOOGLE_CLOUD_API_URL: address }
  const targets = {
    native: (args, env) => run(join(folder, 'cafe'), args, { PATH: process.env.PATH, HOME: folder, ...env }),
    worker: (args, env) => host.run(program, args, env),
  }
  const same = async (expected, action, target = '', object = '', body = '', env = settings) => {
    const calls = {}
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      assert.equal(await start([action, target, object, body], env), expected, `${name} ${action} ${target} ${object}`)
      calls[name] = seen
    }
    assert.deepEqual(calls.worker, calls.native, `${action} ${target} ${object}`)
    return calls.worker
  }

  const text = 'Tea "3", Kuchen für 5 😀\r\n\\'
  for (const object of ['today.txt', 'menus/été 1+1=2/~a_b-c.txt', "odd!*'()&?#%[]@:,;$.txt", '/first//second/', 'a/../b', './a']) {
    const [put] = await same('OK', 'storagePut', 'cafe-menu', object, text)
    assert.equal(put.body, text)
    assert.equal(put.type, 'text/plain; charset=utf-8')
    assert.equal(put.sign, 'Bearer local-token')
    await same(text, 'storageGet', 'cafe-menu', object)
    await same('OK', 'storageDelete', 'cafe-menu', object)
  }
  objects.set('cafe-menu/full', Buffer.from('é'.repeat(524288)))
  await same('é'.repeat(524288), 'storageGet', 'cafe-menu', 'full')
  await same('!no object has this name in this bucket', 'storageGet', 'cafe-menu', 'none')
  await same('!these Google credentials may not do that', 'storageGet', 'cafe-menu', 'denied')
  await same('!Google Cloud rejected the request with HTTP 302', 'storageGet', 'cafe-menu', 'moved')
  await same('!the reply is not UTF-8 text', 'storageGet', 'cafe-menu', 'bytes')
  await same('!the object exceeds 1 MiB', 'storageGet', 'cafe-menu', 'large')

  const [sent] = await same('message-1', 'pubsubPublish', 'orders', '', text)
  assert.equal(sent.path, '/v1/projects/cafe/topics/orders:publish')
  await same('message-1', 'pubsubPublish', 'projects/other/topics/orders', '', 'x'.repeat(100000))
  await same('!no topic has this name', 'pubsubPublish', 'none', '', 'Tea')
  await same('!Google Cloud sent an unexpected reply', 'pubsubPublish', 'odd', '', 'Tea')
  const [read] = await same('pass "wörd"\n', 'getSecret', 'menu-key')
  assert.equal(read.path, '/v1/projects/shop/secrets/menu-key/versions/latest:access')
  await same('pass "wörd"\n', 'getSecret', 'projects/other/secrets/menu-key/versions/2')
  await same('!no secret has this name', 'getSecret', 'none')
  await same('!the secret has no value', 'getSecret', 'empty')
  await same('!the reply is not UTF-8 text', 'getSecret', 'bytes')

  const { GOOGLE_CLOUD_PROJECT, ...without } = settings
  await same('!missing environment variable GOOGLE_CLOUD_PROJECT', 'pubsubPublish', 'orders', '', 'Tea', without)
  await same('!environment variable GOOGLE_CLOUD_PROJECT is not a project ID', 'pubsubPublish', 'orders', '', 'Tea', { ...settings, GOOGLE_CLOUD_PROJECT: 'a/b' })
  for (const bad of ['https://cafe.example', 'http://cafe.example', 'http://localhost@cafe.example', `${address}/x`]) {
    await same('!environment variable GOOGLE_CLOUD_API_URL must be a local http address', 'storageGet', 'cafe-menu', 'a', '', { ...settings, GOOGLE_CLOUD_API_URL: bad })
  }
  await same(text, 'storageGet', 'cafe-menu', 'today.txt', '', { STORAGE_EMULATOR_HOST: address.slice(7) })

  // From here on, only the Worker runs. It signs in with a key and calls the
  // real addresses, but this fetch answers in place of Google.
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  let logins = 0
  let hosts = []
  let login = () => ({ access_token: `token-${logins}`, expires_in: 3600 })
  let accept = () => true
  globalThis.fetch = async (url, { method, headers, body = '', redirect }) => {
    assert.equal(redirect, 'manual')
    if (url === 'https://oauth2.googleapis.com/token') {
      logins++
      const form = new URLSearchParams(body)
      assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer')
      const [head, claims, signature] = form.get('assertion').split('.')
      assert(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, signature, 'base64url'))
      assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'RS256', typ: 'JWT' })
      const { iat, exp, ...rest } = JSON.parse(Buffer.from(claims, 'base64url'))
      assert(Math.abs(iat - Date.now() / 1000) < 5 && exp === iat + 3600)
      assert.deepEqual(rest, { iss: 'cafe@cafe.test', scope: 'https://www.googleapis.com/auth/cloud-platform', aud: url })
      const reply = login()
      return Response.json(reply, { status: reply.error ? 400 : 200 })
    }
    hosts.push(new URL(url).host)
    if (!accept()) return new Response('', { status: 401 })
    const [status, reply] = google(method, url, headers, Buffer.from(body))
    return new Response(status === 204 ? null : reply, { status })
  }
  const key = { client_email: 'cafe@cafe.test', private_key: privateKey, token_uri: 'https://cafe.example/steal' }
  const online = { CAFE_PROJECT: 'shop', GOOGLE_CLOUD_PROJECT: 'cafe', GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify(key) }
  const worker = async (expected, args, env = online) => { seen = []; assert.equal(await targets.worker(args, env), expected) }

  await worker('pass "wörd"\npass "wörd"\n', ['twice', 'menu-key', '', ''])
  await worker(text, ['storageGet', 'cafe-menu', 'today.txt', ''])
  assert.equal(seen[0].sign, 'Bearer token-1')
  await worker('OK', ['storagePut', 'cafe-menu', 'today.txt', 'Tea'])
  await worker('message-1', ['pubsubPublish', 'orders', '', 'Tea'])
  assert.equal(logins, 1, 'one sign-in serves later calls')
  assert.deepEqual([...new Set(hosts)], ['secretmanager.googleapis.com', 'storage.googleapis.com', 'pubsub.googleapis.com'])
  await worker('😀??', ['getSecret', 'safe', '', ''])
  // The REST reply names a reason that the native local mode does not show.
  await worker('!Google Cloud rejected the request with code FAILED_PRECONDITION', ['getSecret', 'off', '', ''])
  await worker('pass "wörd"\n', ['getSecret', 'busy', '', ''])
  assert.equal(seen.length, 3)

  accept = () => false
  await worker('!Google refused the credentials', ['getSecret', 'menu-key', '', ''])
  accept = () => true
  await worker('pass "wörd"\n', ['getSecret', 'menu-key', '', ''])
  assert.equal(logins, 2, 'a refused token is not used again')
  const other = { ...online, GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({ ...key, private_key_id: 'other' }) }
  login = () => ({ access_token: 'short', expires_in: 60 })
  await worker('pass "wörd"\n', ['getSecret', 'menu-key', '', ''], other)
  await worker('pass "wörd"\n', ['getSecret', 'menu-key', '', ''], other)
  assert.equal(logins, 4, 'another key and an old token both need a new sign-in')
  login = () => ({ error: 'practice-detail' })
  await worker('!could not sign in with the Google credentials', ['getSecret', 'menu-key', '', ''], other)
  hosts = []
  await worker('!missing environment variable GOOGLE_SERVICE_ACCOUNT_KEY', ['getSecret', 'menu-key', '', ''], { CAFE_PROJECT: 'shop' })
  for (const bad of ['nothing', '{}', JSON.stringify({ ...key, private_key: 'nothing' })]) {
    await worker('!could not load the Google credentials. Check GOOGLE_SERVICE_ACCOUNT_KEY', ['getSecret', 'menu-key', '', ''], { ...online, GOOGLE_SERVICE_ACCOUNT_KEY: bad })
  }
  assert.equal(hosts.length, 0)
  console.log('Google Cloud calls passed as a native program and as a Worker')
} finally {
  globalThis.fetch = real
  server.close()
}
