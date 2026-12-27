// Send files and upload forms with `request` from a native program and from a
// Worker. A local server reads each one and both targets must send the same.
// Usage: node tests/uploads.mjs <blasto>
// Nothing leaves this computer and every key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { check, secret } from './aws_signature.mjs'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-uploads-'))
// One module of each kind of sender: a shared one, a signed one, one that goes
// through blasto:http, and two with rules of their own for a body.
const modules = { discord: 'DISCORD_API_BASE', s3: 'S3_ENDPOINT_URL', figma: 'FIGMA_BASE_URL', dropbox: 'DROPBOX_API_URL', stripe: 'STRIPE_API_BASE' }
for (const name of Object.keys(modules)) {
  writeFileSync(join(folder, `${name}.blasto`), `import { request, requestBytes } from "blasto:${name}";
export function ${name}(action: string, path: string, body: string, kind: string): string {
    if (action === "POST") {
        if (const text = request("POST", path, body, { headers: { "Content-Type": kind } })) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "PUT") {
        if (const text = request("PUT", path, body, { headers: { "content-type": kind } })) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "GET") {
        if (const text = request("GET", path, body, { headers: { "Content-Type": kind } })) { return text; } else (const reason) { return "!" + reason; }
    }
    if (const text = requestBytes("POST", path, body, { headers: { "Content-Type": kind } })) { return text; } else (const reason) { return "!" + reason; }
}
`)
}
const names = Object.keys(modules)
writeFileSync(join(folder, 'cafe.blasto'), `import { put } from "blasto:s3";
import { put as save } from "blasto:r2";
${names.map(name => `import { ${name} } from "./${name}.blasto";`).join('\n')}
function main(place: string, action: string, path: string, body: string, kind: string): void {
${names.map(name => `    if (place === "${name}") { console.log(${name}(action, path, body, kind)); }`).join('\n')}
    if (place === "put") {
        if (const text = put("cafe-menu", path, body, { headers: { "Content-Type": kind } })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }
    if (place === "r2") {
        if (const text = save(path, body, { headers: { "Content-Type": kind } })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }
}`)

let seen = []
let problem
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  // A slow run can outlast an idle connection, so never use one twice.
  response.setHeader('Connection', 'close')
  const { method, url, headers } = request
  if (headers['x-amz-date']) {
    try {
      check(request, body)
    } catch (error) {
      problem = error
      return response.writeHead(403).end()
    }
  }
  seen.push({ method, url, type: headers['content-type'], md5: headers['content-md5'], body: body.toString('latin1') })
  if (url.endsWith('/photo')) return response.end(body)
  response.end('{"saved":true}')
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 26 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const local = `http://127.0.0.1:${server.address().port}`
  const env = {
    PATH: process.env.PATH, HOME: folder, AWS_EC2_METADATA_DISABLED: 'true',
    AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: secret, AWS_REGION: 'us-east-1',
    DISCORD_BOT_TOKEN: 'practice', FIGMA_TOKEN: 'practice', DROPBOX_ACCESS_TOKEN: 'practice', STRIPE_SECRET_KEY: 'practice',
    R2_ACCESS_KEY_ID: 'PRACTICEID', R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: 'cafe-menu', R2_ENDPOINT_URL: local,
    ...Object.fromEntries(Object.values(modules).map(name => [name, local])),
  }
  const targets = {
    native: args => run(join(folder, 'cafe'), args, env),
    worker: args => host.run(program, args, env),
  }
  const same = async (expected, [place, action, path = '', body = '', kind = '']) => {
    const calls = {}
    for (const [name, start] of Object.entries(targets)) {
      seen = []
      problem = undefined
      const answer = await start([place, action, path, body, kind])
      assert.equal(problem, undefined, `${name} ${place}: ${problem?.stack}`)
      assert.equal(answer, expected, `${name} ${place} ${action} ${path} ${body.slice(0, 80)}`)
      calls[name] = seen
    }
    assert.deepEqual(calls.worker, calls.native, `${place} ${action} ${path}`)
    return calls.worker
  }

  // Bytes that are not text, with a zero byte.
  const photo = Buffer.from([0x89, 0x50, 0, 0xff, 0xfe, 10, 13, 0x80])
  const path = { dropbox: '/2/files/upload', s3: '/cafe-menu/tea.png' }
  const form = JSON.stringify([
    { name: 'note', value: 'Tea "für" 5 😀' },
    { name: 'file', filename: 'tea "1".png', contentType: 'image/png', base64: photo.toString('base64') },
  ])
  const line = Buffer.from('--blasto-0\r\nContent-Disposition: form-data; name="note"\r\n\r\nTea "für" 5 😀\r\n--blasto-0\r\nContent-Disposition: form-data; name="file"; filename="tea %221%22.png"\r\nContent-Type: image/png\r\n\r\n')
  const whole = Buffer.concat([line, photo, Buffer.from('\r\n--blasto-0--\r\n')])
  for (const name of names) {
    const at = path[name] ?? '/v1/files'
    for (const [action, kind] of [['POST', 'image/png;base64'], ['PUT', ' image/png ; BASE64 ']]) {
      const [call] = await same('{"saved":true}', [name, action, at, photo.toString('base64'), kind])
      assert.equal(call.body, photo.toString('latin1'), name)
      assert.equal(call.type, 'image/png')
      assert.equal(call.md5, name === 's3' ? createHash('md5').update(photo).digest('base64') : undefined)
    }
    const [call] = await same('{"saved":true}', [name, 'POST', at, form, 'multipart/form-data'])
    assert.equal(call.type, 'multipart/form-data; boundary=blasto-0')
    assert.equal(call.body, whole.toString('latin1'))
    // The reply can hold bytes too.
    if (name !== 'dropbox') await same(photo.toString('base64'), [name, 'bytes', '/a/photo', photo.toString('base64'), 'image/png;base64'])
    // A mistake never reaches the service.
    for (const [reason, ...call] of [
      ['write the file as base64 text', 'POST', at, 'not base64!', 'image/png;base64'],
      ['name the kind of file, as in image/png;base64', 'POST', at, 'AAAA', ';base64'],
      ['write the parts as a JSON array of objects with a name and a value or base64', 'POST', at, '{"name":"note"}', 'multipart/form-data'],
      ['write each file as base64 text', 'POST', at, '[{"name":"file","base64":"?"}]', 'multipart/form-data'],
    ]) assert.deepEqual(await same(`!${reason}`, [name, ...call]), [], name)
    // Other kinds of text stay as they are.
    if (name !== 'dropbox') {
      const [plain] = await same('{"saved":true}', [name, 'POST', at, 'a,b\n1,2', 'text/csv; charset=utf-8'])
      assert.deepEqual([plain.body, plain.type], ['a,b\n1,2', 'text/csv; charset=utf-8'])
    }
  }
  for (const name of ['discord', 's3', 'figma']) {
    assert.deepEqual(await same(name === 'figma' ? '!a GET or HEAD request cannot have a body' : '!a GET request has no body. Put its values in the path', [name, 'GET', '/a', 'AAAA', 'image/png;base64']), [])
  }
  const [own] = await same('OK', ['put', '', 'tea.png', photo.toString('base64'), 'image/png;base64'])
  assert.deepEqual([own.body, own.type, own.url], [photo.toString('latin1'), 'image/png', '/cafe-menu/tea.png'])

  // An empty file is still a file of its kind.
  for (const name of names.filter(name => name !== 'dropbox')) {
    const [empty] = await same('{"saved":true}', [name, 'POST', path[name] ?? '/v1/files', '', 'image/png;base64'])
    assert.deepEqual([empty.body, empty.type], ['', 'image/png'], name)
  }

  // R2 saves the same file with a signed request and through a binding.
  const [signed] = await same('OK', ['r2', '', 'tea.png', photo.toString('base64'), 'image/png;base64'])
  assert.deepEqual([signed.body, signed.type], [photo.toString('latin1'), 'image/png'])
  const stored = []
  const bucket = { get() {}, async put(key, value, { httpMetadata }) { stored.push([key, Buffer.from(value), new Headers(httpMetadata).get('content-type')]) } }
  const bound = (body, kind) => host.run(program, ['r2', '', 'tea.png', body, kind], { ...env, R2: bucket })
  assert.equal(await bound(photo.toString('base64'), 'image/png;base64'), 'OK')
  assert.equal(await bound('Tea 3', 'text/csv'), 'OK')
  assert.deepEqual(stored, [['tea.png', photo, 'image/png'], ['tea.png', Buffer.from('Tea 3'), 'text/csv']])

  // A whole file can be larger than the 1 MiB for text. A command line cannot
  // hold one, so only the Worker gets it here.
  const large = Buffer.alloc(3 * 1024 * 1024, 7)
  for (const name of ['discord', 's3', 'figma']) {
    seen = []
    assert.equal(await targets.worker([name, 'POST', path[name] ?? '/v1/files', large.toString('base64'), 'video/mp4;base64']), '{"saved":true}')
    assert.equal(seen[0].body.length, large.length)
    const more = Buffer.alloc(5 * 1024 * 1024).toString('base64')
    assert.match(await targets.worker([name, 'POST', path[name] ?? '/v1/files', more, 'video/mp4;base64']), /^!the (file|request) exceeds 4 MiB/)
  }
  // The same holds for put.
  for (const place of ['put', 'r2']) {
    seen = []
    assert.equal(await targets.worker([place, '', 'tea.mp4', large.toString('base64'), 'video/mp4;base64']), 'OK')
    assert.equal(seen[0].body.length, large.length)
  }
  assert.equal(await bound(large.toString('base64'), 'video/mp4;base64'), 'OK')
  assert.deepEqual(stored.at(-1)[1], large)
  console.log('Files and upload forms arrive whole from native programs and Workers.')
} finally {
  server.closeAllConnections()
  server.close()
}
