// Read the status, the headers and the body of a reply with `requestFull` from
// a native program and from a Worker. Both targets must return the same.
// Usage: node tests/replies.mjs <blasto>
// Nothing leaves this computer and every key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { check, secret } from './aws_signature.mjs'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-replies-'))
// One module of each kind of sender: a shared one, a signed one, one that goes
// through blasto:http, and two with a key in the address.
const modules = { github: 'GITHUB_API_BASE', s3: 'S3_ENDPOINT_URL', figma: 'FIGMA_BASE_URL', gmaps: 'GMAPS_BASE_URL', firebase: 'FIREBASE_URL' }
const names = Object.keys(modules)
for (const name of names) {
  writeFileSync(join(folder, `${name}.blasto`), `import { requestFull } from "blasto:${name}";
export function ${name}(action: string, path: string, body: string): string {
    if (action === "GET") {
        if (const text = requestFull("GET", path, "", { maxRetries: 1 })) { return text; } else (const reason) { return "!" + reason; }
    }
    if (const text = requestFull("POST", path, body, { headers: { "Content-Type": "text/plain" } })) { return text; } else (const reason) { return "!" + reason; }
}
`)
}
writeFileSync(join(folder, 'cafe.blasto'), `${names.map(name => `import { ${name} } from "./${name}.blasto";`).join('\n')}
import { get as field } from "blasto:json";
function main(place: string, action: string, path: string, body: string): void {
${names.map(name => `    if (place === "${name}") { console.log(${name}(action, path, body)); }`).join('\n')}
    if (place === "link") { console.log(field(github("GET", path, ""), "/headers/link") ?? "none"); }
}`)

const photo = Buffer.from([0x89, 0x50, 0, 0xff, 0xfe, 10, 13, 0x80])
const link = '</menu?page=2>; rel="next"'
let seen = []
let problem
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const { method, url, headers } = request
  if (headers['x-amz-date']) {
    try { check(request, body) } catch (error) { problem = error }
  }
  seen.push(`${method} ${url} ${body}`)
  const [path] = url.split('?')
  const say = (status, text, more = {}) => response.writeHead(status, { 'Content-Type': 'text/plain', Date: 'now', Connection: 'close', ...more }).end(text)
  if (path === '/a/menu') return say(200, 'Tea "3"\né 😀', { Link: link, 'X-Left': ['4', '5'] })
  if (path === '/a/wrong') return say(422, '{"message":"write a title"}', { 'X-Request-Id': 'r1' })
  if (path === '/a/denied') return say(403, '<Code>AccessDenied</Code>')
  if (path === '/a/photo') return say(200, photo)
  if (path === '/a/moved') return say(302, 'moved', { Location: '/a/menu' })
  if (path === '/a/empty') return say(204, undefined)
  if (path === '/a/zero') return say(200, 'a\0b')
  if (path === '/a/busy') return seen.length === 1 ? say(503, 'busy') : say(200, 'ready')
  // AWS can also say "slow down" with HTTP 400.
  if (path === '/a/slow') return seen.length === 1 ? say(400, '{"__type":"com.amazonaws.sqs#ThrottlingException"}') : say(200, 'ready')
  // The connection breaks in the middle of a refusal.
  if (path === '/a/cut') { response.writeHead(403, { 'Content-Length': 99 }).write('<Code>Acc'); return setTimeout(() => response.destroy(), 50) }
  if (path === '/a/large') return say(200, 'x'.repeat(2 * 1024 * 1024))
  if (path === '/a/huge') return say(200, 'x'.repeat(17 * 1024 * 1024))
  say(200, body)
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 26 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const local = `http://127.0.0.1:${server.address().port}`
  // An old kind of Firebase key travels in the address.
  const hidden = 'practicekey'.padEnd(40, 'x')
  const env = {
    PATH: process.env.PATH, HOME: folder, AWS_EC2_METADATA_DISABLED: 'true',
    AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: secret, AWS_REGION: 'us-east-1',
    GITHUB_TOKEN: hidden, FIGMA_TOKEN: hidden, GMAPS_KEY: hidden, FIREBASE_TOKEN: hidden,
    ...Object.fromEntries(Object.values(modules).map(name => [name, local])),
  }
  const targets = {
    native: args => run(join(folder, 'cafe'), args, env),
    worker: args => host.run(program, args, env, { maxBytes: 1 << 25 }),
  }
  const same = async (place, action, path, body = '') => {
    const answers = []
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      problem = undefined
      const answer = await start([place, action, path, body])
      assert.equal(problem, undefined, `${name} ${place}: ${problem?.stack}`)
      assert(!answer.includes(hidden), `${name} ${place} shows a key`)
      // fetch leaves out headers that only concern the connection.
      const reply = answer.startsWith('{') ? JSON.parse(answer) : answer
      for (const header of ['connection', 'transfer-encoding', 'content-length', 'keep-alive']) delete reply.headers?.[header]
      if (typeof reply === 'object') assert.deepEqual(Object.keys(reply), ['status', 'headers', 'body', 'bodyBase64'], `${name} ${place}`)
      answers.push(reply)
    }
    assert.deepEqual(answers[1], answers[0], `${place} ${action} ${path}`)
    return answers[0]
  }
  const plain = { 'content-type': 'text/plain', date: 'now' }
  for (const name of names) {
    assert.deepEqual(await same(name, 'GET', '/a/menu'), { status: 200, headers: { ...plain, link, 'x-left': '4, 5' }, body: 'Tea "3"\né 😀', bodyBase64: '' })
    // A refusal keeps its reason, which names what to change.
    assert.deepEqual(await same(name, 'POST', '/a/wrong', 'Tea'), { status: 422, headers: { ...plain, 'x-request-id': 'r1' }, body: '{"message":"write a title"}', bodyBase64: '' })
    assert.deepEqual(await same(name, 'GET', '/a/denied'), { status: 403, headers: plain, body: '<Code>AccessDenied</Code>', bodyBase64: '' })
    // The program sees the other address and decides itself.
    assert.deepEqual(await same(name, 'GET', '/a/moved'), { status: 302, headers: { ...plain, location: '/a/menu' }, body: 'moved', bodyBase64: '' })
    assert.equal((await same(name, 'GET', '/a/photo')).bodyBase64, photo.toString('base64'))
    assert.equal((await same(name, 'GET', '/a/zero')).bodyBase64, Buffer.from('a\0b').toString('base64'))
    assert.deepEqual(await same(name, 'GET', '/a/empty'), { status: 204, headers: plain, body: '', bodyBase64: '' })
    assert.equal((await same(name, 'POST', '/a/echo', 'Tea 3')).body, 'Tea 3')
    assert.equal((await same(name, 'GET', '/a/busy')).body, 'ready')
    // A Worker has less memory, so blasto:http stops there sooner.
    assert.equal((await same(name, 'GET', '/a/large')).body.length, 2 * 1024 * 1024)
    for (const start of Object.values(targets)) assert.match(await start([name, 'GET', '/a/huge', '']), /^!the reply exceeds (4|16) MiB$/)
  }
  assert.equal((await same('s3', 'GET', '/a/slow')).body, 'ready')
  for (const start of Object.values(targets)) assert.match(await start(['s3', 'GET', '/a/cut', '']), /^!/)
  assert.equal(await same('link', '', '/a/menu'), link)
  assert.equal(await same('link', '', '/a/photo'), 'none')
  console.log('Native programs and Workers return the same whole replies.')
} finally {
  server.closeAllConnections()
  server.close()
}
