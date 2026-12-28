// Save and read files with the named storage functions, from a native program
// and from a Worker. A local server stands in for each service and both
// targets must send the same.
// Usage: node tests/storage_files.mjs <blasto>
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
const folder = mkdtempSync(join(tmpdir(), 'blasto-storage-'))
// The functions of each module, what comes before the file, and a header for a
// note about the file. A service without one takes only the kind of file.
const places = {
  s3: ['s3', 'get', 'put', '"cafe-menu", ', 'x-amz-meta-page'],
  r2: ['r2', 'get', 'put', '', 'x-amz-meta-page'],
  aws: ['aws', 's3Get', 's3Put', '"cafe-menu", ', 'x-amz-meta-page'],
  spaces: ['digitalocean', 'spacesGet', 'spacesPut', '"cafe-menu", ', 'x-amz-meta-page'],
  azure: ['azure', 'blobGet', 'blobPut', '"cafe-menu", ', 'x-ms-meta-page'],
  gcp: ['gcp', 'storageGet', 'storagePut', '"cafe-menu", ', 'x-goog-meta-page'],
  bunny: ['bunny', 'getFile', 'putFile', '', 'X-Note'],
  cloud: ['cloudflare', 'r2Get', 'r2Put', '', 'x-amz-meta-page'],
  kv: ['cloudflare', 'kvGet', 'kvPut', ''],
  dropbox: ['dropbox', 'download', 'upload', ''],
  gdrive: ['gdrive', 'download', 'upload', ''],
  onedrive: ['onedrive', 'download', 'upload', '', 'X-Note'],
}
const answer = (call, use) => `if (const text = ${call}) { ${use} } else (const reason) { return "!" + reason; }`
for (const [name, [module, get, put, first, note]] of Object.entries(places)) {
  writeFileSync(join(folder, `${name}.blasto`), `import { ${get}, ${get}Bytes, ${put} } from "blasto:${module}";
export function ${name}(action: string, file: string, body: string, kind: string): string {
    if (action === "get") { ${answer(`${get}(${first}file)`, 'return text;')} }
    if (action === "bytes") { ${answer(`${get}Bytes(${first}file)`, 'return text;')} }
    if (action === "put") { ${answer(`${put}(${first}file, body)`, 'return text;')} }
    if (action === "note") { ${answer(`${put}(${first}file, body, { headers: { "${note ?? 'X-Note'}": "7", "Cache-Control": "no-store" } })`, 'return text;')} }
    if (action === "copy") { ${answer(`${get}Bytes(${first}file)`, answer(`${put}(${first}"${name === 'dropbox' ? '/' : ''}copy.bin", text, { headers: { "Content-Type": kind } })`, 'return text;'))} }
    ${answer(`${put}(${first}file, body, { headers: { "Content-Type": kind } })`, 'return text;')}
}
`)
}
const names = Object.keys(places)
writeFileSync(join(folder, 'cafe.blasto'), `${names.map(name => `import { ${name} } from "./${name}.blasto";`).join('\n')}
function main(place: string, action: string, file: string, body: string, kind: string): void {
${names.map(name => `    if (place === "${name}") { console.log(${name}(action, file, body, kind)); }`).join('\n')}
}`)

// Bytes that are not text, and a file that is too large to be text.
const photo = Buffer.from([0x89, 0x50, 0, 0xff, 0xfe, 10, 13, 0x80])
const large = Buffer.alloc(2 * 1024 * 1024, photo)
const huge = Buffer.alloc(16 * 1024 * 1024 + 1)
const files = { 'tea.png': photo, 'large.bin': large, 'huge.bin': huge, 'menu.txt': Buffer.from('Tea ☕') }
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
  seen.push({ method, url: decodeURIComponent(url), headers, body })
  // Dropbox names the file in a header.
  const file = Object.keys(files).find(name => (url + (headers['dropbox-api-arg'] ?? '')).replace(/-(png|bin|txt)/, '.$1').includes(name))
  const reads = method === 'GET' || url.endsWith('/files/download')
  if (reads && !file) {
    // Each service names the problem in its own way.
    if (headers['x-amz-date']) return response.writeHead(404, { 'Content-Type': 'application/xml' }).end('<?xml version="1.0"?><Error><Code>NoSuchKey</Code><Message>none.txt</Message></Error>')
    if (headers['x-ms-version']) return response.writeHead(404, { 'x-ms-error-code': 'BlobNotFound' }).end()
    if (headers['dropbox-api-arg']) return response.writeHead(409, { 'Content-Type': 'application/json' }).end('{"error_summary":"path/not_found/.","error":{".tag":"path","path":{".tag":"not_found"}}}')
    return response.writeHead(404, { 'Content-Type': 'text/plain' }).end()
  }
  if (reads) {
    if (headers['dropbox-api-arg']) response.setHeader('Dropbox-API-Result', '{"name":"tea","id":"id:1","client_modified":"2026-01-01T00:00:00Z","server_modified":"2026-01-01T00:00:00Z","rev":"0123456789","size":8}')
    return response.end(files[file])
  }
  response.writeHead(url.includes('/cafe-menu') || url.includes('/zone') ? 201 : 200, { 'Content-Type': 'application/json' })
  response.end('{"id":"new","name":"tea.png","success":true,"path_lower":"/tea.png","path_display":"/tea.png","client_modified":"2026-01-01T00:00:00Z","server_modified":"2026-01-01T00:00:00Z","rev":"0123456789","size":8}')
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const run = (file, args, env) => new Promise((done, fail) => execFile(file, args, { cwd: folder, env, maxBuffer: 1 << 26 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const build = (...args) => run(cli, ['build', 'cafe.blasto', ...args], process.env)
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const local = `http://127.0.0.1:${server.address().port}`
  // Some Worker functions know only the real address. Send those calls here too,
  // and stop anything else that would leave this computer.
  const outside = fetch
  globalThis.fetch = (address, options) => {
    const url = new URL(address)
    if (/^(storage\.bunnycdn\.com|(api|content)\.dropboxapi\.com|www\.googleapis\.com)$/.test(url.host)) return outside(local + url.pathname + url.search, options)
    assert.equal(url.origin, local)
    return outside(address, options)
  }
  const id = '0123456789abcdef0123456789abcdef'
  const env = {
    PATH: process.env.PATH, HOME: folder, AWS_EC2_METADATA_DISABLED: 'true',
    AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: secret, AWS_REGION: 'us-east-1', AWS_ENDPOINT_URL: local, S3_ENDPOINT_URL: local,
    DO_SPACES_KEY: 'PRACTICEID', DO_SPACES_SECRET: secret, DO_SPACES_REGION: 'nyc3', DO_SPACES_ENDPOINT: local,
    R2_ACCESS_KEY_ID: 'PRACTICEID', R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: 'cafe-menu', R2_ENDPOINT_URL: local,
    CLOUDFLARE_ACCOUNT_ID: id, CLOUDFLARE_API_TOKEN: 'practice', CLOUDFLARE_API_URL: local, CLOUDFLARE_KV_NAMESPACE_ID: id, CLOUDFLARE_R2_BUCKET: 'cafe-menu', CLOUDFLARE_R2_ACCESS_KEY_ID: 'PRACTICEID', CLOUDFLARE_R2_SECRET_ACCESS_KEY: secret,
    AZURE_STORAGE_BLOB_URL: local, GOOGLE_CLOUD_API_URL: local,
    BUNNY_STORAGE_ZONE: 'zone', BUNNY_STORAGE_KEY: 'practice', BUNNY_STORAGE_URL: local,
    DROPBOX_ACCESS_TOKEN: 'practice', DROPBOX_API_URL: local,
    GOOGLE_DRIVE_ACCESS_TOKEN: 'practice', GOOGLE_DRIVE_API_URL: local,
    ONEDRIVE_ACCESS_TOKEN: 'practice', ONEDRIVE_API_URL: local,
  }
  // A Worker reaches R2 and Workers KV through a binding.
  const stored = []
  const bucket = {
    async get(key) {
      const file = files[key]
      if (!file) return null
      const whole = new Response(file)
      return { size: file.length, body: whole.body, text: () => whole.text(), arrayBuffer: () => whole.arrayBuffer() }
    },
    async put(key, value, { httpMetadata, customMetadata, onlyIf }) {
      if (onlyIf) return null
      stored.push({ key, body: Buffer.from(value), kind: new Headers(httpMetadata).get('content-type'), cache: new Headers(httpMetadata).get('cache-control'), note: customMetadata.page })
      return {}
    },
  }
  bucket.createMultipartUpload = () => {}
  const values = {
    getWithMetadata() {},
    async get(key) { return files[key] ? new Uint8Array(files[key]).buffer : null },
    async put(key, value) { stored.push({ key, body: Buffer.from(value) }) },
  }
  const bound = { ...env, FILES: bucket, R2: bucket, KV: values, BUCKET: bucket }
  const targets = {
    native: args => run(join(folder, 'cafe'), args, env),
    worker: args => host.run(program, args, ['cloud', 'kv'].includes(args[0]) ? bound : env),
  }
  // Compare what matters for the file. A signature and a time always differ.
  const call = async (target, place, action, name, body = '', kind = '') => {
    seen = []
    problem = undefined
    stored.length = 0
    // Google Drive and OneDrive find a file by its ID.
    const byId = ['gdrive', 'onedrive'].includes(place) && ['get', 'bytes', 'copy'].includes(action)
    const file = place === 'dropbox' ? `/${name}` : byId ? name.replace('.', '-') : name
    const said = await targets[target]([place, action, file, body, kind])
    assert.equal(problem, undefined, `${target} ${place}: ${problem?.stack}`)
    return said
  }
  const saved = (place, file) => {
    if (stored.length) return stored.at(-1)
    const { headers, url, method } = seen.at(-1)
    let { body } = seen.at(-1)
    let kind = headers['content-type']
    let coded = false
    if (place === 'gdrive') {
      // The file is the second part, as base64.
      const [, details, part] = body.toString('latin1').split(/--[^\r\n]+\r\n/)
      const [head, content] = part.split('\r\n\r\n')
      kind = /Content-Type: ([^\r]*)/.exec(head)[1]
      coded = /Content-Transfer-Encoding: base64/.test(head)
      body = Buffer.from(content.slice(0, -2), coded ? 'base64' : 'latin1')
      assert.equal(JSON.parse(details.split('\r\n\r\n')[1]).mimeType, kind.split(';')[0])
    }
    const note = headers[(places[place][4] ?? 'none').toLowerCase()]
    return { key: file, body, kind, cache: headers['cache-control'], note, url, method }
  }

  for (const place of names) {
    const kinds = {}
    for (const target of Object.keys(targets)) {
      const about = `${target} ${place}`
      const binding = target === 'worker' && ['cloud', 'kv'].includes(place)
      const same = (found, body, more) => {
        assert(found.body.equals(body), `${about}: the bytes differ`)
        for (const [name, value] of Object.entries(more)) assert.equal(found[name], value, `${about}: ${name}`)
      }
      // Read text and bytes, up to 16 MiB.
      assert.equal(await call(target, place, 'get', 'menu.txt'), 'Tea ☕', about)
      assert.match(await call(target, place, 'get', 'tea.png'), /^!.*UTF-8/, about)
      assert.equal(await call(target, place, 'bytes', 'tea.png'), photo.toString('base64'), about)
      assert.equal(await call(target, place, 'bytes', 'large.bin'), large.toString('base64'), about)
      assert.match(await call(target, place, 'bytes', 'huge.bin'), /^!the .* exceeds 16 MiB$/, about)
      // Both functions give the same reason when there is no file.
      const missing = await call(target, place, 'get', 'none.txt')
      assert.match(missing, /^!/, about)
      assert.equal(await call(target, place, 'bytes', 'none.txt'), missing, about)
      // Save a file of any kind.
      const usual = await call(target, place, 'put', 'tea.png', 'Tea')
      assert(!usual.startsWith('!'), `${about}: ${usual}`)
      assert.equal(await call(target, place, 'kind', 'tea.png', photo.toString('base64'), 'image/png;base64'), usual, about)
      const kind = place === 'kv' ? undefined : place === 'dropbox' ? 'application/octet-stream' : 'image/png'
      const found = saved(place, 'tea.png')
      if (place === 'kv' && !binding) found.kind = undefined
      same(found, photo, { key: 'tea.png', kind })
      kinds[target] = [found.method, found.url]
      assert.equal(await call(target, place, 'copy', 'large.bin', '', 'image/png;base64'), usual, about)
      same(saved(place, 'copy.bin'), large, { key: 'copy.bin' })
      // Text can have a kind of its own too.
      if (!['kv', 'dropbox'].includes(place)) {
        assert.equal(await call(target, place, 'kind', 'menu.csv', 'Tea,3', 'text/csv; charset=utf-8'), usual, about)
        same(saved(place, 'menu.csv'), Buffer.from('Tea,3'), { kind: 'text/csv; charset=utf-8' })
      }
      // Keep a note and a hint with the file.
      const noted = await call(target, place, 'note', 'menu.txt', 'Tea')
      if (places[place][4]) {
        assert.equal(noted, usual, about)
        same(saved(place, 'menu.txt'), Buffer.from('Tea'), { cache: 'no-store', note: '7', kind: 'text/plain; charset=utf-8' })
      } else {
        assert.equal(noted, '!this call takes only a Content-Type header', about)
        assert.equal(seen.length + stored.length, 0)
      }
      // A mistake never reaches the service.
      assert.equal(await call(target, place, 'kind', 'tea.png', 'not base64!', 'image/png;base64'), '!write the file as base64 text', about)
      assert.equal(seen.length + stored.length, 0, about)
    }
    if (!['cloud', 'kv'].includes(place)) assert.deepEqual(kinds.worker, kinds.native, place)
  }
  console.log('The storage functions keep whole files and their details in native programs and Workers.')
} finally {
  server.closeAllConnections()
  server.close()
}
