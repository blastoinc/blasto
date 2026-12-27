// Send the same AWS calls from a native program, which uses the official SDK,
// and from a Worker. A local server checks every signature by itself.
// Usage: node tests/aws_worker.mjs <blasto>
// Nothing leaves this computer and every key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, createHmac } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-aws-'))
const secret = 'practice/secret+key'
const call = (name, inputs, options = '') => `    if (action === "${name}") {
        if (const text = ${name}(${inputs}${options})) { return text; } else (const reason) { return "!" + reason; }
    }`
writeFileSync(join(folder, 'cafe.blasto'), `import { getSecret, s3Delete, s3Get, s3Put, sqsSend } from "blasto:aws";
function answer(action: string, target: string, key: string, body: string): string {
${call('s3Get', 'target, key')}
${call('s3Put', 'target, key, body')}
${call('s3Delete', 'target, key')}
${call('sqsSend', 'target, body')}
${call('getSecret', 'target', ', { regionEnv: "CAFE_REGION" }')}
    return "?";
}
function main(action: string, target: string, key: string, body: string): void {
    console.log(answer(action, target, key, body));
}`)

const hash = data => createHash('sha256').update(data).digest('hex')
const hmac = (key, data) => createHmac('sha256', key).update(data).digest()

// Follow the steps in Amazon's guide to check a signature.
function check(request, body) {
  const [start, ...rest] = request.headers.authorization.split(' ')
  assert.equal(start, 'AWS4-HMAC-SHA256')
  const { Credential, SignedHeaders: names, Signature: signature } = Object.fromEntries(rest.join('').split(',').map(part => part.split('=')))
  const [id, ...place] = Credential.split('/')
  const scope = place.join('/')
  assert.equal(id, 'PRACTICEID')
  for (const name of ['host', 'x-amz-date']) assert(names.split(';').includes(name), name)
  for (const name of Object.keys(request.headers)) if (name.startsWith('x-amz-')) assert(names.split(';').includes(name), name)
  const [path, query = ''] = request.url.split('?')
  const claimed = request.headers['x-amz-content-sha256'] ?? hash(body)
  if (/^[0-9a-f]{64}$/.test(claimed)) assert.equal(claimed, hash(body), 'body')
  const lines = names.split(';').map(name => `${name}:${request.headers[name].trim().replace(/ +/g, ' ')}\n`).join('')
  const text = [request.method, path, query.split('&').sort().join('&'), lines, names, claimed].join('\n')
  const key = scope.split('/').reduce(hmac, 'AWS4' + secret)
  const time = request.headers['x-amz-date']
  assert.equal(signature, hmac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(text)}`).toString('hex'), 'signature')
  const [day, region, service, end] = scope.split('/')
  assert(time.startsWith(day) && end === 'aws4_request')
  return { region, service }
}

let seen = []
let failures = 0
let seenToken
const objects = new Map()
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  let body = Buffer.concat(chunks)
  let where
  try {
    where = check(request, body)
    seenToken = request.headers['x-amz-security-token']
  } catch (error) {
    failures = error
    return response.writeHead(403).end('<Error><Code>SignatureDoesNotMatch</Code></Error>')
  }
  // The SDK can send a file in marked pieces.
  if (/aws-chunked/.test(request.headers['content-encoding'] ?? '')) {
    let rest = body
    body = Buffer.alloc(0)
    for (;;) {
      const end = rest.indexOf('\r\n')
      const size = parseInt(rest.subarray(0, end).toString(), 16)
      if (!size) break
      body = Buffer.concat([body, rest.subarray(end + 2, end + 2 + size)])
      rest = rest.subarray(end + 4 + size)
    }
  }
  const type = request.headers['content-type']
  const target = request.headers['x-amz-target']
  const path = request.url.split('?')[0]
  seen.push({ ...where, call: target ?? `${request.method} ${path}`, body: target ? JSON.parse(body) : body.toString(), type: request.method === 'GET' || request.method === 'DELETE' ? undefined : type })
  const reject = (status, code) => response.writeHead(status).end(target ? JSON.stringify({ __type: `com.amazonaws#${code}`, Message: 'practice-detail' }) : `<?xml version="1.0"?><Error><Code>${code}</Code><Message>practice-detail</Message></Error>`)
  if (target === 'AmazonSQS.SendMessage') {
    const { QueueUrl, MessageBody } = JSON.parse(body)
    if (QueueUrl.endsWith('/none')) return reject(400, 'QueueDoesNotExist')
    if (QueueUrl.endsWith('/busy') && seen.length < 3) return reject(503, 'ServiceUnavailable')
    return response.end(JSON.stringify({ MessageId: 'message-1', MD5OfMessageBody: createHash('md5').update(MessageBody).digest('hex') }))
  }
  if (target === 'secretsmanager.GetSecretValue') {
    const { SecretId } = JSON.parse(body)
    if (SecretId === 'none') return reject(400, 'ResourceNotFoundException')
    if (SecretId === 'denied') return reject(400, 'AccessDeniedException')
    if (SecretId === 'bytes') return response.end(JSON.stringify({ Name: SecretId, SecretBinary: 'AAE=' }))
    return response.end(JSON.stringify({ Name: SecretId, SecretString: 'pass "wörd"\n' }))
  }
  if (request.method === 'PUT') { objects.set(path, body); return response.end() }
  if (request.method === 'DELETE') return response.writeHead(204).end()
  if (path.endsWith('/moved')) return reject(301, 'PermanentRedirect')
  if (path.endsWith('/odd')) return reject(400, 'practice detail')
  if (path.endsWith('/bytes')) return response.end(Buffer.from([0xff, 0xfe]))
  if (path.endsWith('/large')) return response.end('x'.repeat(1048577))
  if (!objects.has(path)) return reject(404, 'NoSuchKey')
  response.end(objects.get(path))
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const settings = {
    AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: secret, AWS_SESSION_TOKEN: 'practice+token/==',
    AWS_REGION: 'us-east-1', CAFE_REGION: 'eu-central-1',
    AWS_ENDPOINT_URL: `http://127.0.0.1:${server.address().port}`,
  }
  const quiet = { PATH: process.env.PATH, HOME: folder, AWS_EC2_METADATA_DISABLED: 'true' }
  const targets = {
    native: (args, env) => run(join(folder, 'cafe'), args, { ...quiet, ...env }),
    worker: (args, env) => host.run(program, args, env),
  }
  const same = async (expected, action, target = '', key = '', body = '', env = settings) => {
    const calls = {}
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      assert.equal(await start([action, target, key, body], env), expected, `${name} ${action} ${target} ${key}`)
      assert.equal(failures, 0, String(failures.stack))
      calls[name] = seen
    }
    if (calls.worker.length) assert.equal(seenToken, settings.AWS_SESSION_TOKEN)
    assert.deepEqual(calls.worker, calls.native, `${action} ${target} ${key}`)
    return calls.worker
  }

  const queue = 'https://sqs.us-east-1.amazonaws.com/123456789012/'
  const text = 'Tea "3", Kuchen für 5 😀\r\n\\'
  for (const key of ['today.txt', 'menus/été 1+1=2/~a_b-c.txt', "odd!*'()&?#%[]@:,;$.txt", '/first//second/', 'back\\slash']) {
    const [put] = await same('OK', 's3Put', 'cafe-menu', key, text)
    assert.equal(put.body, text)
    assert.equal(put.type, 'text/plain; charset=utf-8')
    await same(text, 's3Get', 'cafe-menu', key)
    await same('OK', 's3Delete', 'cafe-menu', key)
  }
  await same('OK', 's3Put', 'cafe-menu', 'empty', '')
  await same('', 's3Get', 'cafe-menu', 'empty')
  await same('OK', 's3Put', 'cafe-menu', 'long', 'é'.repeat(50000))
  objects.set('/cafe-menu/full', Buffer.from('é'.repeat(524288)))
  await same('é'.repeat(524288), 's3Get', 'cafe-menu', 'full')
  await same('!no object is saved under this key', 's3Get', 'cafe-menu', 'none')
  await same('!the bucket is in another region', 's3Get', 'cafe-menu', 'moved')
  await same('!the object is not UTF-8 text', 's3Get', 'cafe-menu', 'bytes')
  await same('!the object exceeds 1 MiB', 's3Get', 'cafe-menu', 'large')
  await same('!AWS rejected the request', 's3Get', 'cafe-menu', 'odd')

  const [sent] = await same('message-1', 'sqsSend', queue + 'orders', '', text)
  assert.deepEqual(sent.body, { QueueUrl: queue + 'orders', MessageBody: text })
  await same('!no queue has this address', 'sqsSend', queue + 'none', '', 'Tea')
  const tries = await same('message-1', 'sqsSend', queue + 'busy', '', 'Tea')
  assert.equal(tries.length, 3)

  const [read] = await same('pass "wörd"\n', 'getSecret', 'cafe/database')
  assert.equal(read.region, 'eu-central-1')
  await same('!no secret has this name in this region', 'getSecret', 'none')
  await same('!these AWS credentials may not do that', 'getSecret', 'denied')
  await same('!the secret is not text', 'getSecret', 'bytes')

  const without = (...names) => Object.fromEntries(Object.entries(settings).filter(([name]) => !names.includes(name)))
  await same('!missing environment variable AWS_REGION', 's3Get', 'cafe-menu', 'today', '', without('AWS_REGION'))
  await same('!missing environment variable CAFE_REGION', 'getSecret', 'menu', '', '', without('CAFE_REGION'))
  await same('!environment variable CAFE_REGION must hold a region such as us-east-1', 'getSecret', 'menu', '', '', { ...settings, CAFE_REGION: 'x.test/' })

  // These differ on purpose. The SDK looks for keys in more places, and fetch
  // cannot ask for a key that looks like a folder above.
  const worker = async (expected, args, env = settings) => assert.equal(await targets.worker(args, env), expected)
  // Temporary keys come with a token. Other keys leave it undefined.
  await worker('OK', ['s3Put', 'cafe-menu', 'a', 'Tea'], { ...settings, AWS_SESSION_TOKEN: undefined })
  assert.equal(seenToken, undefined)
  seen = []
  await worker('!missing environment variable AWS_ACCESS_KEY_ID', ['s3Get', 'cafe-menu', 'a', ''], without('AWS_ACCESS_KEY_ID'))
  await worker('!missing environment variable AWS_SECRET_ACCESS_KEY', ['s3Get', 'cafe-menu', 'a', ''], without('AWS_SECRET_ACCESS_KEY'))
  for (const key of ['a/../b', '..', './a']) await worker('!a Worker cannot use a key with a part that is only dots', ['s3Get', 'cafe-menu', key, ''])
  for (const address of ['http://cafe.example', 'nothing']) {
    assert.match(await targets.worker(['s3Get', 'cafe-menu', 'a', ''], { ...settings, AWS_ENDPOINT_URL: address }), /address/)
  }
  assert.equal(seen.length, 0)

  // Without a test address, requests go to the right place at AWS.
  const real = globalThis.fetch
  try {
    let address
    globalThis.fetch = async url => { address = url; return new Response('Tea') }
    for (const [bucket, region, expected] of [
      ['cafe-menu', 'us-east-1', 'https://cafe-menu.s3.us-east-1.amazonaws.com/a%20b'],
      ['cafe.menu', 'eu-west-1', 'https://s3.eu-west-1.amazonaws.com/cafe.menu/a%20b'],
      ['cafe-menu', 'cn-north-1', 'https://cafe-menu.s3.cn-north-1.amazonaws.com.cn/a%20b'],
    ]) {
      await worker('Tea', ['s3Get', bucket, 'a b', ''], { ...without('AWS_ENDPOINT_URL'), AWS_REGION: region })
      assert.equal(address, expected)
    }
    globalThis.fetch = async url => { address = url; return Response.json({ MessageId: '1', SecretString: '2' }) }
    await worker('1', ['sqsSend', queue + 'orders', '', 'Tea'], without('AWS_ENDPOINT_URL'))
    assert.equal(address, 'https://sqs.us-east-1.amazonaws.com/')
    await worker('2', ['getSecret', 'menu', '', ''], without('AWS_ENDPOINT_URL'))
    assert.equal(address, 'https://secretsmanager.eu-central-1.amazonaws.com/')
  } finally {
    globalThis.fetch = real
  }
  console.log('AWS calls passed as a native program and as a Worker')
} finally {
  server.close()
}
