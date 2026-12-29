// Send the same signed calls to S3, R2, SQS, Spaces and any AWS service from a native
// program and from a Worker. A local server checks every signature by itself.
// Usage: node tests/signed_worker.mjs <blasto>
// Nothing leaves this computer and every key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { check, checkLink, secret } from './aws_signature.mjs'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-signed-'))
const call = (name, code) => `    if (action === "${name}") {
        if (const text = ${code}) { return text; } else (const reason) { return "!" + reason; }
    }`
const file = (name, module, functions, calls) => writeFileSync(join(folder, `${name}.blasto`), `import { ${functions} } from "blasto:${module}";
export function ${name}(action: string, a: string, b: string, c: string): string {
${Object.entries(calls).map(([name, code]) => call(name, code)).join('\n')}
    return "?";
}
`)
const general = {
  GET: 'request("GET", a, "")',
  POST: 'request("POST", a, b, { headers: { "X-Amz-Target": c, "Content-Type": "application/x-amz-json-1.0" } })',
  PUT: 'request("PUT", a, b)',
  bytes: 'requestBytes("GET", a, "")',
}
file('store', 's3', 'get, getBytes, put, delete, link, request, requestBytes', {
  get: 'get(a, b)', put: 'put(a, b, c, { headers: { "Cache-Control": "no-store", "x-amz-meta-note": "two  words" } })', delete: 'delete(a, b)',
  GET: general.GET, PUT: general.PUT, bytes: general.bytes, POST: 'request("POST", a, b)',
  save: 'put(a, b, c, { allowHttp: true })', open: 'getBytes(a, b, { allowHttp: true })',
  read: 'link("GET", a, b)', write: 'link("PUT", a, b, { seconds: 60 })', free: 'link("GET", a, b, { allowHttp: true })',
})
file('bucket', 'r2', 'get, put, delete, request, requestBytes', {
  get: 'get(a)', put: 'put(a, b)', delete: 'delete(a)', GET: general.GET, PUT: general.PUT, bytes: general.bytes,
})
file('queue', 'sqs', 'send, receive, delete, run', {
  send: 'send(a, b)', receive: 'receive(a)', delete: 'delete(a, b)', run: 'run(a, b)', named: 'send(a, b, { urlEnv: "CAFE_REGION" })',
})
file('cloud', 'aws', 'request, requestBytes', { ...general, quick: 'request("GET", a, "", { timeoutMs: 300 })', named: 'request("GET", a, "", { signAs: "tea-shop", regionEnv: "CAFE_REGION" })' })
const spaces = Object.fromEntries(Object.entries({ GET: general.GET, bytes: general.bytes, POST: 'request("POST", a, b)' }).map(([name, code]) => [name, code.replace('request', 'spacesRequest')]))
file('ocean', 'digitalocean', 'spacesGet, spacesPut, spacesDelete, spacesRequest, spacesRequestBytes, apiGet, apiPost, apiDelete', {
  get: 'spacesGet(a, b)', put: 'spacesPut(a, b, c)', delete: 'spacesDelete(a, b)', named: 'spacesGet(a, b, { regionEnv: "CAFE_REGION" })', ...spaces,
  look: 'apiGet(a)', add: 'apiPost(a, b)', drop: 'apiDelete(a)',
})
writeFileSync(join(folder, 'cafe.blasto'), `import { store } from "./store.blasto";
import { bucket } from "./bucket.blasto";
import { queue } from "./queue.blasto";
import { cloud } from "./cloud.blasto";
import { ocean } from "./ocean.blasto";
function main(place: string, action: string, a: string, b: string, c: string): void {
    if (place === "store") { console.log(store(action, a, b, c)); }
    if (place === "bucket") { console.log(bucket(action, a, b, c)); }
    if (place === "queue") { console.log(queue(action, a, b, c)); }
    if (place === "ocean") { console.log(ocean(action, a, b, c)); }
    if (place === "cloud") { console.log(cloud(action, a, b, c)); }
}`)

let seen = []
let slow = 0
let problem
const objects = new Map()
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  if (request.url === '/slow-keys') { slow++; return }
  if (request.url.startsWith('/v2/droplets')) {
    seen.push({ method: request.method, url: request.url, sign: request.headers.authorization, body: body.toString() })
    if (request.url.endsWith('/none')) return response.writeHead(404).end('practice-detail')
    return request.method === 'DELETE' ? response.writeHead(204).end() : response.end('{"droplets":[]}')
  }
  let where
  try {
    where = request.url.includes('X-Amz-Signature=') ? checkLink(request) : check(request, body)
  } catch (error) {
    problem = error
    return response.writeHead(403).end('<Error><Code>SignatureDoesNotMatch</Code></Error>')
  }
  const { method, url, headers } = request
  const target = headers['x-amz-target']
  seen.push({
    ...where, method, url, target, body: body.toString(), md5: headers['content-md5'], token: where.token ?? headers['x-amz-security-token'],
    note: headers['x-amz-meta-note'], cache: headers['cache-control'],
    // fetch names a kind by itself for text without one.
    type: body.length ? headers['content-type'] : undefined,
  })
  const json = (status, value) => response.writeHead(status).end(JSON.stringify(value))
  if (body.includes('/busy') && seen.length < 3) return json(400, { __type: 'com.amazonaws.sqs#RequestThrottled' })
  if (target === 'AmazonSQS.SendMessage') return json(200, { MessageId: 'message-1' })
  if (target === 'AmazonSQS.ReceiveMessage') {
    if (JSON.parse(body).QueueUrl.endsWith('/empty')) return json(200, {})
    if (JSON.parse(body).QueueUrl.endsWith('/large')) return json(200, { Messages: [{ Body: '"'.repeat(600000), ReceiptHandle: 'r' }] })
    return json(200, { Messages: [{ MessageId: '1', Body: 'Tea "é" 😀\n', ReceiptHandle: 'r+1=', Attributes: { Count: '1' } }] })
  }
  if (target === 'AmazonSQS.DeleteMessage') return response.end()
  if (target === 'AmazonSQS.CreateQueue') return json(200, { QueueUrl: 'https://sqs.test/1/orders' })
  if (target === 'AmazonSQS.Missing') return response.writeHead(400, { 'x-amzn-errortype': 'com.amazonaws.sqs#QueueDoesNotExist:http://sample.test/' }).end('{}')
  if (target?.startsWith('Dynamo')) return json(400, { __type: 'com.amazonaws.dynamodb.v20120810#ResourceNotFoundException', message: 'practice-detail' })
  if (target) return json(400, { __type: 'not a code <practice-detail>' })
  const [path, query] = url.split('?')
  if (path.endsWith('/moved')) return response.writeHead(301).end('<Error><Code>PermanentRedirect</Code></Error>')
  if (path.endsWith('/denied')) return response.writeHead(403).end('<Error><Code>AccessDenied</Code><Message>practice-detail</Message></Error>')
  if (path.endsWith('/bytes')) return response.end(Buffer.from([0xff, 0xfe, 0]))
  if (query && !query.includes('X-Amz-Signature=')) return response.end(`<Result>${url}</Result>`)
  if (method === 'PUT') { objects.set(path, body); return response.end() }
  if (method === 'DELETE') { objects.delete(path); return response.writeHead(204).end() }
  if (!objects.has(path)) return response.writeHead(404).end('<?xml version="1.0"?><Error><Code>NoSuchKey</Code></Error>')
  response.end(objects.get(path))
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const local = `http://127.0.0.1:${server.address().port}`
  const settings = {
    AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: secret, AWS_SESSION_TOKEN: 'practice+token/==',
    AWS_REGION: 'us-east-1', CAFE_REGION: 'eu-central-1',
    AWS_ENDPOINT_URL: local, S3_ENDPOINT_URL: local, SQS_ENDPOINT_URL: local,
    DO_SPACES_ENDPOINT: local, DO_API_URL: local, DO_SPACES_REGION: 'nyc3', DO_SPACES_KEY: 'PRACTICEID', DO_SPACES_SECRET: secret, DIGITALOCEAN_TOKEN: 'practice-token',
    R2_ENDPOINT_URL: `${local}/`, R2_BUCKET: 'cafe-menu', R2_ACCESS_KEY_ID: 'PRACTICEID', R2_SECRET_ACCESS_KEY: secret,
  }
  const quiet = { PATH: process.env.PATH, HOME: folder, AWS_EC2_METADATA_DISABLED: 'true' }
  const targets = {
    native: (args, env) => run(join(folder, 'cafe'), args, { ...quiet, ...env }),
    worker: (args, env) => host.run(program, args, env),
  }
  // The answer and the request must be the same on both targets.
  const same = async (expected, [place, action, a = '', b = '', c = ''], env = settings) => {
    const calls = {}
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      problem = undefined
      const answer = await start([place, action, a, b, c], env)
      assert.equal(problem, undefined, `${name} ${place} ${action} ${a}: ${problem?.stack}`)
      assert.equal(answer, expected, `${name} ${place} ${action} ${a} ${b}`)
      calls[name] = seen
    }
    assert.deepEqual(calls.worker, calls.native, `${place} ${action} ${a}`)
    return calls.worker
  }
  const without = (...names) => Object.fromEntries(Object.entries(settings).filter(([name]) => !names.includes(name)))

  const text = 'Tea "3", Kuchen für 5 😀\r\n\\'
  const encode = key => key.split('/').map(part => encodeURIComponent(part).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())).join('/')
  for (const key of ['today.txt', 'menus/été 1+1=2/~a_b-c.txt', "odd!*'()&?#%[]@:,;$.txt", '/first//second/', 'back\\slash']) {
    const [put] = await same('OK', ['store', 'put', 'cafe-menu', key, text])
    assert.equal(put.url, `/cafe-menu/${encode(key)}`)
    assert.equal(put.body, text)
    assert.deepEqual([put.service, put.region, put.token, put.type, put.cache], ['s3', 'us-east-1', 'practice+token/==', 'text/plain; charset=utf-8', 'no-store'])
    await same(text, ['store', 'get', 'cafe-menu', key])
    await same('OK', ['store', 'delete', 'cafe-menu', key])
    const [own] = await same('OK', ['bucket', 'put', key, text])
    assert.deepEqual([own.url, own.region, own.token], [`/cafe-menu/${encode(key)}`, 'auto', undefined])
    await same(text, ['bucket', 'get', key])
    await same('OK', ['bucket', 'delete', key])
  }
  await same('OK', ['store', 'put', 'cafe-menu', 'empty', ''])
  await same('', ['store', 'get', 'cafe-menu', 'empty'])
  await same('', ['bucket', 'get', 'empty'])
  for (const [place, ...start] of [['store', 'get', 'cafe-menu'], ['bucket', 'get']]) {
    await same('!no object is saved under this key', [place, ...start, 'none'])
    await same('!the bucket is in another region', [place, ...start, 'moved'])
    await same('!the reply is not UTF-8 text', [place, ...start, 'bytes'])
    await same(`!these ${place === 'store' ? 'Amazon S3' : 'Cloudflare R2'} keys may not do that`, [place, ...start, 'denied'])
  }
  await same('//4A', ['store', 'bytes', '/cafe-menu/bytes'])
  await same('//4A', ['bucket', 'bytes', '/BUCKET/bytes'])

  // Every part of S3 and R2, with a query in any order.
  await same('<Result>/cafe-menu?list-type=2&prefix=a%20b%2F</Result>', ['store', 'GET', '/cafe-menu?prefix=a%20b/&list-type=2'])
  await same('<Result>/cafe-menu?acl=</Result>', ['store', 'GET', '/cafe-menu?acl'])
  await same('<Result>/cafe-menu?list-type=2</Result>', ['bucket', 'GET', '/BUCKET?list-type=2'])
  const xml = '<Delete><Object><Key>été</Key></Object></Delete>'
  const [gone] = await same('<Result>/cafe-menu?delete=</Result>', ['store', 'POST', '/cafe-menu?delete', xml])
  assert.equal(gone.md5, createHash('md5').update(xml).digest('base64'))
  assert.equal(gone.type, 'application/xml')
  // The dashboard of Cloudflare shows an address that ends with the bucket.
  await same('OK', ['bucket', 'put', 'today.txt', 'Tea'], { ...settings, R2_ENDPOINT_URL: `${local}/cafe-menu` })
  await same('Tea', ['bucket', 'get', 'today.txt'])

  // A link holds the signature, so a file of any size skips the program.
  const film = randomBytes(17 * 1024 * 1024 + 1)
  for (const [target, start] of Object.entries(targets)) {
    seen = []
    const key = "films/été 1+1=2/~a!*'().mp4"
    const link = async (action, env = settings, name = key) => start(['store', action, 'cafe-menu', name, ''], env)
    const [read, write] = [await link('read'), await link('write')]
    assert.equal(seen.length, 0, 'signing sends nothing')
    assert(!read.includes(secret) && !read.includes(encodeURIComponent(secret)))
    assert(read.startsWith(`${local}/cafe-menu/${encode(key)}?`), read)
    assert.equal((await fetch(write, { method: 'PUT', body: film })).status, 200)
    assert(film.equals(objects.get(`/cafe-menu/${encode(key)}`)))
    assert(film.equals(Buffer.from(await (await fetch(read)).arrayBuffer())))
    assert.deepEqual(seen.map(({ region, service, seconds, token }) => [region, service, seconds, token]),
      [['us-east-1', 's3', '60', 'practice+token/=='], ['us-east-1', 's3', '300', 'practice+token/==']])
    // A link fits one method, one file and a short time.
    for (const [address, method] of [[write, 'GET'], [read, 'DELETE'], [read.replace('films', 'menus'), 'GET'], [read.replace('Expires=300', 'Expires=900'), 'GET']]) {
      assert.equal((await fetch(address, { method })).status, 403, `${target} ${method}`)
    }
    const parts = new URL(read)
    assert.throws(() => checkLink({ method: 'GET', url: parts.pathname + parts.search, headers: { host: parts.host } }, Date.now() + 301000), /expired/)
    assert(!(await link('read', without('AWS_SESSION_TOKEN'))).includes('Security-Token'))
    assert.match(await link('read', settings, 'a/../b'), /^!use a key without/)
    assert.equal(await link('read', without('AWS_REGION')), '!missing environment variable AWS_REGION')
    const other = { ...settings, S3_ENDPOINT_URL: 'http://storage:9000/' }
    assert.equal(await link('read', other), '!environment variable S3_ENDPOINT_URL is not a usable web address')
    assert((await link('free', other)).startsWith('http://storage:9000/cafe-menu/films/'))
    assert((await link('read', without('S3_ENDPOINT_URL'))).startsWith('https://s3.us-east-1.amazonaws.com/cafe-menu/films/'))
  }
  problem = undefined

  // DigitalOcean Spaces has keys of its own, and its API takes a token.
  const [filed] = await same('OK', ['ocean', 'put', 'cafe-menu', 'spaces/été 1.txt', text])
  assert.deepEqual([filed.region, filed.url, filed.token], ['nyc3', '/cafe-menu/spaces/%C3%A9t%C3%A9%201.txt', undefined])
  await same(text, ['ocean', 'get', 'cafe-menu', 'spaces/été 1.txt'])
  assert.equal((await same(text, ['ocean', 'named', 'cafe-menu', 'spaces/été 1.txt']))[0].region, 'eu-central-1')
  await same('OK', ['ocean', 'delete', 'cafe-menu', 'spaces/été 1.txt'])
  await same('!no object is saved under this key', ['ocean', 'get', 'cafe-menu', 'spaces/été 1.txt'])
  await same('<Result>/cafe-menu?list-type=2</Result>', ['ocean', 'GET', '/cafe-menu?list-type=2'])
  await same('//4A', ['ocean', 'bytes', '/cafe-menu/bytes'])
  assert.equal((await same('<Result>/cafe-menu?delete=</Result>', ['ocean', 'POST', '/cafe-menu?delete', xml]))[0].md5, gone.md5)
  const [listed] = await same('{"droplets":[]}', ['ocean', 'look', '/v2/droplets?page=2'])
  assert.deepEqual([listed.url, listed.sign], ['/v2/droplets?page=2', 'Bearer practice-token'])
  assert.equal((await same('{"droplets":[]}', ['ocean', 'add', '/v2/droplets', '{"name":"cafe"}']))[0].body, '{"name":"cafe"}')
  await same('OK', ['ocean', 'drop', '/v2/droplets/5'])
  await same('!DigitalOcean found nothing at this path', ['ocean', 'look', '/v2/droplets/none'])

  const orders = 'https://sqs.eu-west-1.amazonaws.com/123456789012/orders'
  const [sent] = await same('message-1', ['queue', 'send', orders, text])
  assert.deepEqual(JSON.parse(sent.body), { QueueUrl: orders, MessageBody: text })
  assert.deepEqual([sent.service, sent.region, sent.type], ['sqs', 'eu-west-1', 'application/x-amz-json-1.0'])
  assert.equal((await same('message-1', ['queue', 'named', orders, 'Tea']))[0].region, 'eu-central-1')
  await same('{"body":"Tea \\"é\\" 😀\\n","receipt":"r+1="}', ['queue', 'receive', orders])
  await same('!no message is waiting', ['queue', 'receive', orders.replace('orders', 'empty')])
  // Marks take twice the room in JSON, so this reply is larger than 1 MiB.
  await same(JSON.stringify({ body: '"'.repeat(600000), receipt: 'r' }), ['queue', 'receive', orders.replace('orders', 'large')])
  // SQS says that it is busy with HTTP 400.
  assert.equal((await same('message-1', ['queue', 'send', orders.replace('orders', 'busy'), 'Tea'])).length, 3)
  await same('OK', ['queue', 'delete', orders, 'r+1='])
  const [made] = await same('{"QueueUrl":"https://sqs.test/1/orders"}', ['queue', 'run', 'CreateQueue', '{"QueueName":"orders"}'])
  assert.equal(made.region, 'us-east-1')
  await same('!no queue has this address', ['queue', 'run', 'Missing', ''])

  // Any service of AWS. Each one signs with its own name.
  const [table] = await same('!AWS rejected the request with code ResourceNotFoundException', ['cloud', 'POST', 'https://dynamodb.REGION.amazonaws.com/', '{"TableName":"menu"}', 'DynamoDB_20120810.DescribeTable'])
  assert.deepEqual([table.service, table.region, table.type], ['dynamodb', 'us-east-1', 'application/x-amz-json-1.0'])
  await same('!AWS rejected the request with HTTP 400', ['cloud', 'POST', 'https://logs.REGION.amazonaws.com/', '{}', 'Logs_20140328.Odd'])
  const [mail] = await same('<Result>/v2/email/identities/a%40b?x=1%2F2</Result>', ['cloud', 'GET', 'https://email.eu-west-2.amazonaws.com/v2/email/identities/a%40b?x=1/2'])
  assert.deepEqual([mail.service, mail.region], ['ses', 'eu-west-2'])
  assert.equal((await same('<Result>/?Action=ListUsers</Result>', ['cloud', 'GET', 'https://iam.amazonaws.com?Action=ListUsers']))[0].service, 'iam')
  const [own] = await same('<Result>/?a=1</Result>', ['cloud', 'named', 'https://new.REGION.amazonaws.com/?a=1'])
  assert.deepEqual([own.service, own.region], ['tea-shop', 'eu-central-1'])
  await same('//4A', ['cloud', 'bytes', 'https://s3.REGION.amazonaws.com/cafe-menu/bytes'])

  // Nothing goes out when a setting is missing or wrong.
  const none = async (expected, args, env) => assert.equal((await same(expected, args, env)).length, 0)
  await none('!missing environment variable R2_SECRET_ACCESS_KEY', ['bucket', 'get', 'a'], without('R2_SECRET_ACCESS_KEY'))
  await none('!missing environment variable DO_SPACES_KEY', ['ocean', 'get', 'cafe-menu', 'a'], without('DO_SPACES_KEY'))
  await none('!missing environment variable DO_SPACES_REGION', ['ocean', 'get', 'cafe-menu', 'a'], without('DO_SPACES_REGION'))
  await none('!environment variable DO_SPACES_REGION must hold a region such as nyc3', ['ocean', 'get', 'cafe-menu', 'a'], { ...settings, DO_SPACES_REGION: 'x.test/' })
  await none('!missing environment variable DIGITALOCEAN_TOKEN', ['ocean', 'look', '/v2/droplets'], without('DIGITALOCEAN_TOKEN'))
  await none('!missing environment variable R2_BUCKET', ['bucket', 'get', 'a'], without('R2_BUCKET'))
  await none('!missing environment variable CLOUDFLARE_ACCOUNT_ID', ['bucket', 'get', 'a'], without('R2_ENDPOINT_URL'))
  await none('!environment variable CLOUDFLARE_ACCOUNT_ID is not a usable id', ['bucket', 'get', 'a'], { ...without('R2_ENDPOINT_URL'), CLOUDFLARE_ACCOUNT_ID: 'x.test/' })
  await none('!environment variable R2_BUCKET is not a usable bucket name', ['bucket', 'get', 'a'], { ...settings, R2_BUCKET: 'a/../b' })
  await none('!environment variable S3_ENDPOINT_URL is not a usable web address', ['store', 'get', 'cafe-menu', 'a'], { ...settings, S3_ENDPOINT_URL: 'http://cafe.example' })
  await none('!missing environment variable AWS_REGION', ['store', 'get', 'cafe-menu', 'a'], without('AWS_REGION'))
  await none('!environment variable AWS_REGION must hold a region such as us-east-1', ['store', 'get', 'cafe-menu', 'a'], { ...settings, AWS_REGION: 'x.test/' })
  assert.equal(await targets.worker(['store', 'get', 'cafe-menu', 'a', ''], without('AWS_ACCESS_KEY_ID')), '!missing environment variable AWS_ACCESS_KEY_ID')

  // Plain http to another computer needs allowHttp. LOCALHOST is this computer
  // under a name that the address check does not know.
  const other = { ...without(), S3_ENDPOINT_URL: local.replace('127.0.0.1', 'LOCALHOST') }
  for (const target of ['native', 'worker']) {
    assert.equal(await targets[target](['store', 'get', 'cafe-menu', 'own', ''], other), '!environment variable S3_ENDPOINT_URL is not a usable web address')
    assert.equal(await targets[target](['store', 'save', 'cafe-menu', 'own', 'Tea'], other), 'OK')
    assert.equal(await targets[target](['store', 'open', 'cafe-menu', 'own', ''], other), 'VGVh')
    assert.equal(await targets[target](['store', 'open', 'cafe-menu', 'missing', ''], other), '!no object is saved under this key')
    const wrong = { ...other, S3_ENDPOINT_URL: 'http://key@storage:9000' }
    assert.equal(await targets[target](['store', 'open', 'cafe-menu', 'own', ''], wrong), '!environment variable S3_ENDPOINT_URL is not a usable web address')
  }

  // Finding the keys counts toward the time limit of a call.
  const started = Date.now()
  const hidden = { ...without('AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN'), AWS_CONTAINER_CREDENTIALS_FULL_URI: `${local}/slow-keys` }
  assert.equal(await targets.native(['cloud', 'quick', 'https://sns.REGION.amazonaws.com/', '', ''], hidden), '!AWS took too long to answer')
  assert(slow > 0 && Date.now() - started < 3000, `${Date.now() - started} ms`)

  // Without a test address, requests go to the right place.
  const real = globalThis.fetch
  try {
    let address
    globalThis.fetch = async url => { address = String(url); return Response.json({ MessageId: '1' }) }
    const far = { ...without('AWS_ENDPOINT_URL', 'S3_ENDPOINT_URL', 'SQS_ENDPOINT_URL', 'R2_ENDPOINT_URL', 'DO_SPACES_ENDPOINT', 'DO_API_URL'), CLOUDFLARE_ACCOUNT_ID: 'a1b2' }
    for (const [args, expected, region] of [
      [['store', 'get', 'cafe.menu', 'a b'], 'https://s3.us-east-1.amazonaws.com/cafe.menu/a%20b'],
      [['store', 'get', 'cafe', 'a'], 'https://s3.cn-north-1.amazonaws.com.cn/cafe/a', 'cn-north-1'],
      [['bucket', 'get', 'a'], 'https://a1b2.r2.cloudflarestorage.com/cafe-menu/a'],
      [['ocean', 'get', 'cafe', 'a'], 'https://nyc3.digitaloceanspaces.com/cafe/a'],
      [['ocean', 'look', '/v2/droplets'], 'https://api.digitalocean.com/v2/droplets'],
      [['queue', 'send', orders, 'Tea'], 'https://sqs.eu-west-1.amazonaws.com/'],
      [['cloud', 'GET', 'https://sns.REGION.amazonaws.com/?a=1'], 'https://sns.us-east-1.amazonaws.com/?a=1'],
    ]) {
      const [place, action, a, b = '', c = ''] = args
      await targets.worker([place, action, a, b, c], region ? { ...far, AWS_REGION: region } : far)
      assert.equal(address, expected)
    }
  } finally {
    globalThis.fetch = real
  }

  // A Worker with an R2 binding needs no key.
  const saved = new Map()
  const R2 = {
    get: async key => saved.has(key) ? { size: saved.get(key).length, text: async () => saved.get(key) } : null,
    put: async (key, value) => { saved.set(key, value) },
    delete: async key => { saved.delete(key) },
  }
  seen = []
  for (const env of [{ R2 }, { R2_BUCKET: R2 }]) {
    assert.equal(await targets.worker(['bucket', 'put', 'a b', 'Tea', ''], env), 'OK')
    assert.equal(await targets.worker(['bucket', 'get', 'a b', '', ''], env), 'Tea')
    assert.equal(await targets.worker(['bucket', 'delete', 'a b', '', ''], env), 'OK')
    assert.equal(await targets.worker(['bucket', 'get', 'a b', '', ''], env), '!no object is saved under this key')
  }
  assert.equal(seen.length, 0)
  console.log('Signed calls passed as a native program and as a Worker')
} finally {
  server.closeAllConnections()
  server.close()
}
