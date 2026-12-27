// Send the same Azure calls from a native program and from a Worker to a local
// server. Then check how a Worker signs in with a client secret.
// Usage: node tests/azure_worker.mjs <blasto>
// Nothing leaves this computer and every credential is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-azure-'))
const call = (name, inputs) => `    if (action === "${name}") {
        if (const text = ${name}(${inputs})) { return text; } else (const reason) { return "!" + reason; }
    }`
const other = (name, code) => call(name, '').replace(`${name}()`, code)
writeFileSync(join(folder, 'cafe.blasto'), `import { blobDelete, blobGet, blobPut, getSecret, queueSend, request, requestBytes } from "blasto:azure";
function answer(action: string, target: string, blob: string, body: string): string {
${call('blobGet', 'target, blob')}
${call('blobPut', 'target, blob, body')}
${call('blobDelete', 'target, blob')}
${call('queueSend', 'target, body')}
${call('getSecret', 'target, { vaultUrlEnv: "CAFE_VAULT" }')}
${other('GET', 'request("GET", target, "")')}
${other('POST', 'request("POST", target, body, { headers: { "Accept": blob } })')}
${other('version', 'request("GET", target, "", { headers: { "x-ms-version": "2026-01-01", "x-ms-date": "now" } })')}
${other('bytes', 'requestBytes("GET", target, "")')}
${other('scoped', 'request("GET", target, "", { scope: "https://cafe.documents.azure.com/.default" })')}
${other('again', 'request("GET", target, "", { maxRetries: 2, timeoutMs: 20000 })')}
    if (action === "twice") { return getSecret(target, { vaultUrlEnv: "CAFE_VAULT" }) + getSecret(target, { vaultUrlEnv: "CAFE_VAULT" }); }
    return "?";
}
function main(action: string, target: string, blob: string, body: string): void {
    console.log(answer(action, target, blob, body));
}`)

let seen = []
const blobs = new Map()
const unescape = text => text.replace(/\r\n?/g, '\n').replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(\w+));/g, (_, number, hex, name) => number ? String.fromCodePoint(number) : hex ? String.fromCodePoint(parseInt(hex, 16)) : { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[name])
// Answer like Azure. The local server and the pretend fetch both use this.
function azure(method, url, headers, body) {
  const { pathname, search } = new URL(url, 'http://local')
  const path = decodeURIComponent(pathname)
  const item = { method, path, sign: headers.authorization, body: body.toString() }
  seen.push(item)
  const fail = (status, code) => [status, `<Error><Code>${code}</Code><Message>practice-detail</Message></Error>`, { 'x-ms-error-code': code }]
  if (path.startsWith('/any')) {
    const date = headers['x-ms-date']
    if (date && date !== 'now') {
      assert(Math.abs(Date.parse(date) - Date.now()) < 5000, date)
      assert.equal(new Date(date).toUTCString(), date)
    }
    Object.assign(item, { version: headers['x-ms-version'], dated: !!date, intent: headers['x-ms-file-request-intent'], type: body.length ? headers['content-type'] : undefined, accept: headers.accept === '*/*' ? undefined : headers.accept })
    if (path.endsWith('/none')) return [404, '']
    if (path.endsWith('/gone')) return [404, '{"error":{"code":"ResourceNotFound","message":"practice-detail"}}']
    if (path.endsWith('/denied')) return fail(403, 'AuthorizationFailed')
    if (path.endsWith('/busy') && seen.length < 3) return fail(503, 'ServerBusy')
    if (path.endsWith('/empty')) return [200, '']
    if (path.endsWith('/bytes')) return [200, Buffer.from([0xff, 0xfe, 0])]
    if (path.endsWith('/moved')) return [302, '', { location: '/any/bytes' }]
    if (path.endsWith('/astray')) return [302, '', { location: '/any/none' }]
    return [200, `reply to ${pathname + search}`]
  }
  if (path.startsWith('/secrets/')) {
    assert.equal(search, '?api-version=2025-07-01')
    const problem = (status, code) => [status, JSON.stringify({ error: { code, message: 'practice-detail' } })]
    if (path.endsWith('/none')) return problem(404, 'SecretNotFound')
    if (path.endsWith('/denied')) return problem(403, 'Forbidden')
    if (path.endsWith('/off')) return problem(400, 'BadParameter')
    if (path.endsWith('/busy') && seen.length < 3) return problem(503, 'Busy')
    if (path.endsWith('/empty')) return [200, '{}']
    if (path.endsWith('/odd')) return [200, 'odd']
    return [200, JSON.stringify({ value: 'pass "wörd"\n', id: 'practice-detail' })]
  }
  assert.match(headers['x-ms-version'], /^20\d\d-\d\d-\d\d$/)
  if (path.endsWith('/messages') && method === 'POST') {
    if (path.startsWith('/none/')) return fail(404, 'QueueNotFound')
    item.body = unescape(/<MessageText>([^]*)<\/MessageText>/.exec(item.body)[1])
    return [201, '<?xml version="1.0" encoding="utf-8"?><QueueMessagesList><QueueMessage><MessageId>message-1</MessageId><InsertionTime>Mon, 28 Dec 2026 00:00:00 GMT</InsertionTime><ExpirationTime>Mon, 04 Jan 2027 00:00:00 GMT</ExpirationTime><PopReceipt>x</PopReceipt><TimeNextVisible>Mon, 28 Dec 2026 00:00:00 GMT</TimeNextVisible></QueueMessage></QueueMessagesList>', { 'content-type': 'application/xml' }]
  }
  if (method === 'PUT') {
    assert.equal(headers['x-ms-blob-type'], 'BlockBlob')
    item.type = headers['x-ms-blob-content-type'] ?? headers['content-type']
    blobs.set(path, body)
    return [201, '']
  }
  if (path.startsWith('/missing/')) return fail(404, 'ContainerNotFound')
  if (path.endsWith('/denied')) return fail(403, 'AuthorizationPermissionMismatch')
  if (path.endsWith('/leased')) return fail(409, 'LeaseIdMissing')
  if (path.endsWith('/moved')) return [302, '', { location: '/cafe-menu/today.txt' }]
  if (!blobs.has(path)) return fail(404, 'BlobNotFound')
  if (method === 'DELETE') return [202, '']
  const data = Buffer.from(blobs.get(path))
  const range = /^bytes=(\d+)-(\d*)$/.exec(headers['x-ms-range'] ?? headers.range ?? '')
  const extra = { etag: '"1"', 'last-modified': 'Mon, 28 Dec 2026 00:00:00 GMT', 'x-ms-blob-type': 'BlockBlob' }
  if (!range) return [200, data, extra]
  const start = Number(range[1])
  if (start >= data.length) return [416, '', { 'x-ms-error-code': 'InvalidRange', 'content-range': `bytes */${data.length}` }]
  const part = data.subarray(start, range[2] ? Number(range[2]) + 1 : undefined)
  return [206, part, { ...extra, 'content-range': `bytes ${start}-${start + part.length - 1}/${data.length}` }]
}
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const [status, reply, headers] = azure(request.method, request.url, request.headers, Buffer.concat(chunks))
  response.writeHead(status, { ...headers, 'content-length': Buffer.byteLength(reply) }).end(reply)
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
  const settings = { AZURE_STORAGE_BLOB_URL: address, AZURE_STORAGE_QUEUE_URL: `${address}/`, CAFE_VAULT: address, AZURE_API_URL: address }
  const targets = {
    native: (args, env) => run(join(folder, 'cafe'), args, { PATH: process.env.PATH, HOME: folder, ...env }),
    worker: (args, env) => host.run(program, args, env),
  }
  const same = async (expected, action, target = '', blob = '', body = '', env = settings) => {
    const calls = {}
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      assert.equal(await start([action, target, blob, body], env), expected, `${name} ${action} ${target} ${blob}`)
      calls[name] = seen
    }
    assert.deepEqual(calls.worker, calls.native, `${action} ${target} ${blob}`)
    return calls.worker
  }

  const text = 'Tea "3" & <Kuchen> für 5 😀\n\\'
  for (const blob of ['today.txt', 'menus/été 1+1=2/~a_b-c.txt', "odd!*'()&?#%[]@:,;$.txt", 'a//b']) {
    const [put] = await same('OK', 'blobPut', 'cafe-menu', blob, text)
    assert.equal(put.path, `/cafe-menu/${blob}`)
    assert.equal(put.body, text)
    assert.equal(put.type, 'text/plain; charset=utf-8')
    assert.equal(put.sign, undefined, 'a local server gets no token')
    await same(text, 'blobGet', 'cafe-menu', blob)
    await same('OK', 'blobDelete', 'cafe-menu', blob)
  }
  blobs.set('/cafe-menu/full', Buffer.from('é'.repeat(524288)))
  blobs.set('/cafe-menu/large', Buffer.from('x'.repeat(1048577)))
  blobs.set('/cafe-menu/bytes', Buffer.from([0xff, 0xfe]))
  blobs.set('/cafe-menu/empty', Buffer.from(''))
  await same('é'.repeat(524288), 'blobGet', 'cafe-menu', 'full')
  await same('!the blob exceeds 1 MiB', 'blobGet', 'cafe-menu', 'large')
  await same('!the blob is not UTF-8 text', 'blobGet', 'cafe-menu', 'bytes')
  // The SDK asks for a range first, which an empty blob does not have.
  for (const start of Object.values(targets)) assert.equal(await start(['blobGet', 'cafe-menu', 'empty', ''], settings), '')
  await same('!no blob has this name in this container', 'blobGet', 'cafe-menu', 'none')
  await same('!no container has this name in this account', 'blobGet', 'missing', 'none')
  await same('!this Azure identity may not do that', 'blobGet', 'cafe-menu', 'denied')
  await same('!Azure rejected the request with code LeaseIdMissing', 'blobDelete', 'cafe-menu', 'leased')
  await same('!Azure rejected the request with HTTP 302', 'blobGet', 'cafe-menu', 'moved')

  const [sent] = await same('message-1', 'queueSend', 'orders', '', text)
  assert.equal(sent.path, '/orders/messages')
  assert.equal(sent.body, text)
  await same('message-1', 'queueSend', 'orders', '', 'x'.repeat(65536))
  await same('!no queue has this name in this account', 'queueSend', 'none', '', 'Tea')
  const [secret] = await same('pass "wörd"\n', 'getSecret', 'menu-key')
  assert.equal(secret.sign, 'Bearer local-token')
  await same('!no secret has this name in this vault', 'getSecret', 'none')
  await same('!this Azure identity may not do that', 'getSecret', 'denied')
  await same('!the secret has no value', 'getSecret', 'empty')
  await same('!Azure sent an unexpected reply', 'getSecret', 'odd')

  // Every other service, with the headers that each one wants.
  const manage = 'https://management.azure.com/any'
  const [listed] = await same('reply to /any?api-version=2022-12-01', 'GET', `${manage}?api-version=2022-12-01`)
  assert.deepEqual([listed.sign, listed.version, listed.dated], ['Bearer local-token', undefined, false])
  const [made] = await same('reply to /any', 'POST', manage, 'application/json', '{"name":"été"}')
  assert.deepEqual([made.type, made.body, made.accept], ['application/json', '{"name":"été"}', 'application/json'])
  const [stored] = await same('reply to /any?comp=list', 'GET', 'https://cafemenu.blob.core.windows.net/any?comp=list')
  assert.deepEqual([stored.version, stored.dated], ['2021-12-02', true])
  const [named] = await same('reply to /any', 'version', 'https://cafemenu.table.core.windows.net/any')
  assert.equal(named.version, '2026-01-01')
  const [shared] = await same('reply to /any', 'GET', 'https://cafemenu.file.core.windows.net/any')
  assert.deepEqual([shared.version, shared.intent], ['2024-11-04', 'backup'])
  const [cosmos] = await same('reply to /any', 'scoped', 'https://cafe.documents.azure.com/any')
  assert.equal(cosmos.sign, 'type%3Daad%26ver%3D1.0%26sig%3Dlocal-token')
  await same('OK', 'GET', `${manage}/empty`)
  await same('//4A', 'bytes', `${manage}/bytes`)
  // A download can move. The token stays behind.
  const hops = await same('//4A', 'bytes', `${manage}/moved`)
  assert.deepEqual(hops.map(hop => hop.sign), ['Bearer local-token', undefined])
  await same('!Azure has nothing at this address', 'bytes', `${manage}/astray`)
  await same('!Azure has nothing at this address', 'GET', `${manage}/none`)
  await same('!Azure rejected the request with code ResourceNotFound', 'GET', `${manage}/gone`)
  await same('!this Azure identity may not do that', 'GET', `${manage}/denied`)
  await same('!Azure is busy. Try again later', 'GET', `${manage}/busy`)
  assert.equal((await same('reply to /any/busy', 'again', `${manage}/busy`)).length, 3)
  await same('!environment variable AZURE_API_URL must be a local http address', 'GET', manage, '', '', { AZURE_API_URL: 'https://cafe.example' })
  await same('!missing environment variable AZURE_TENANT_ID', 'GET', manage, '', '', { AZURE_CLIENT_SECRET: 'x' })

  await same('!missing environment variable AZURE_STORAGE_ACCOUNT', 'blobGet', 'cafe-menu', 'a', '', {})
  await same('!missing environment variable CAFE_VAULT', 'getSecret', 'menu-key', '', '', {})
  await same('!environment variable AZURE_STORAGE_ACCOUNT must hold the name of a storage account', 'blobGet', 'cafe-menu', 'a', '', { AZURE_STORAGE_ACCOUNT: 'cafe.example/' })
  for (const bad of ['https://cafe.example', 'http://cafe.example', 'http://localhost@cafe.example', `${address}/x`]) {
    await same('!environment variable AZURE_STORAGE_BLOB_URL must be a local http address', 'blobGet', 'cafe-menu', 'a', '', { AZURE_STORAGE_BLOB_URL: bad })
    await same('!environment variable CAFE_VAULT must hold an address such as https://cafe.vault.azure.net', 'getSecret', 'menu-key', '', '', { CAFE_VAULT: bad })
  }
  await same('!missing environment variable AZURE_TENANT_ID', 'blobGet', 'cafe-menu', 'a', '', { AZURE_STORAGE_ACCOUNT: 'cafemenu', AZURE_CLIENT_SECRET: 'x' })

  // From here on, only the Worker runs. It signs in and calls the real
  // addresses, but this fetch answers in place of Azure.
  let logins = []
  let hosts = []
  let login = () => ({ access_token: `token-${logins.length}`, expires_in: 3600 })
  let accept = () => true
  globalThis.fetch = async (url, { method, headers, body, redirect }) => {
    body ??= ''
    headers = Object.fromEntries(new Headers(headers))
    assert.equal(redirect, 'manual')
    if (url.includes('/oauth2/')) {
      const form = Object.fromEntries(new URLSearchParams(body))
      logins.push([url, form.scope])
      assert.deepEqual(form, { grant_type: 'client_credentials', client_id: 'cafe-app', client_secret: 'made up+&=', scope: form.scope })
      const reply = login()
      return Response.json(reply, { status: reply.error ? 400 : 200 })
    }
    hosts.push(new URL(url).host)
    if (!accept()) return new Response('', { status: 401 })
    const [status, reply, extra] = azure(method, url, headers, Buffer.from(body))
    return new Response(reply, { status, headers: extra })
  }
  const online = { AZURE_STORAGE_ACCOUNT: 'cafemenu', CAFE_VAULT: 'https://cafe.vault.azure.net/', AZURE_TENANT_ID: 'cafe.example', AZURE_CLIENT_ID: 'cafe-app', AZURE_CLIENT_SECRET: 'made up+&=' }
  const worker = async (expected, args, env = online) => { seen = []; assert.equal(await targets.worker(args, env), expected) }
  const key = ['getSecret', 'menu-key', '', '']

  await worker('pass "wörd"\npass "wörd"\n', ['twice', 'menu-key', '', ''])
  await worker('OK', ['blobPut', 'cafe-menu', 'a/../b', text])
  assert.equal(seen[0].path, '/cafe-menu/a/../b', 'dots stay part of the name')
  await worker(text, ['blobGet', 'cafe-menu', 'a/../b', ''])
  assert.equal(seen[0].sign, 'Bearer token-2')
  await worker('message-1', ['queueSend', 'orders', '', 'One\r\ntwo'])
  assert.equal(seen[0].body, 'One\r\ntwo')
  assert.equal(seen[0].sign, 'Bearer token-2')
  const page = 'https://login.microsoftonline.com/cafe.example/oauth2/v2.0/token'
  assert.deepEqual(logins, [[page, 'https://vault.azure.net/.default'], [page, 'https://storage.azure.com/.default']])
  assert.deepEqual([...new Set(hosts)], ['cafe.vault.azure.net', 'cafemenu.blob.core.windows.net', 'cafemenu.queue.core.windows.net'])
  await worker('!no secret has this name in this vault', ['getSecret', 'none', '', ''])
  await worker('!Azure rejected the request with code BadParameter', ['getSecret', 'off', '', ''])
  await worker('pass "wörd"\n', ['getSecret', 'busy', '', ''])
  assert.equal(seen.length, 3)

  await worker('reply to /any', ['GET', 'https://cafemenu.dfs.core.windows.net/any', '', ''])
  assert.deepEqual([seen[0].sign, logins.length], ['Bearer token-2', 2], 'one token serves every kind of storage')
  await worker('reply to /any', ['scoped', 'https://cafe.documents.azure.com/any', '', ''])
  assert.equal(seen[0].sign, 'type%3Daad%26ver%3D1.0%26sig%3Dtoken-3')
  assert.deepEqual(logins.pop(), [page, 'https://cafe.documents.azure.com/.default'])

  accept = () => false
  await worker('!Azure refused the credentials', key)
  accept = () => true
  await worker('pass "wörd"\n', key)
  assert.equal(logins.length, 3, 'a refused token is not used again')
  const other = { ...online, AZURE_TENANT_ID: 'other' }
  login = () => ({ access_token: 'short', expires_in: 60 })
  await worker('pass "wörd"\n', key, other)
  await worker('pass "wörd"\n', key, other)
  assert.equal(logins.length, 5, 'another sign-in and an old token both need a new token')
  await worker('pass "wörd"\n', key, { ...online, CAFE_VAULT: 'https://cafe.vault.usgovcloudapi.net', AZURE_AUTHORITY_HOST: 'https://login.microsoftonline.us/' })
  assert.deepEqual(logins.at(-1), ['https://login.microsoftonline.us/cafe.example/oauth2/v2.0/token', 'https://vault.usgovcloudapi.net/.default'])
  login = () => ({ error: 'practice-detail' })
  await worker('!could not sign in to Azure. Check the Azure credentials', key, other)
  const count = logins.length
  for (const name of ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET']) await worker(`!missing environment variable ${name}`, key, { ...online, [name]: '' })
  for (const bad of [{ AZURE_AUTHORITY_HOST: 'https://cafe.example' }, { AZURE_TENANT_ID: '../x' }]) await worker('!could not load the Azure credentials. Check the AZURE_ variables', key, { ...online, ...bad })
  assert.equal(logins.length, count, 'the secret goes nowhere else')
  console.log('Azure calls passed as a native program and as a Worker')
} finally {
  globalThis.fetch = real
  server.close()
}
