// Build programs with their own main, then run them as a Worker would. Calls
// go to a local server only. No Cloudflare account or outside service is used.
// Usage: node tests/worker_calls.mjs target/release/blasto
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const examples = resolve(dirname(fileURLToPath(import.meta.url)), '../examples/worker-calls')
const cwd = mkdtempSync(join(tmpdir(), 'blasto calls-'))
const seen = []

const server = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request) body += chunk
  seen.push({ route: `${request.method} ${request.url}`, token: request.headers.authorization, body })
  if (request.url === '/drink') return response.end('Mint tea')
  if (request.url === '/orders') return response.end(`{"received":${body}}`)
  if (request.url === '/echo') return response.end(body)
  if (request.url === '/nul') return response.end('a\0b')
  response.writeHead(404).end()
})

function build(file, name) {
  const args = ['build', file, '--emit=worker-module', '--release', '-o', name]
  return spawnSync(cli, args, { cwd, encoding: 'utf8' })
}

let count = 0
async function load(file) {
  const name = `built-${count++}`
  const result = build(file, name)
  assert.equal(result.status, 0, result.stderr)
  const { run } = await import(pathToFileURL(join(cwd, name, 'host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(cwd, name, 'program.wasm')))
  assert(existsSync(join(cwd, name, 'host.d.mts')))
  return (args, env, options) => run(program, args, env, options)
}

function source(text) {
  const file = join(cwd, `source-${count}.blasto`)
  writeFileSync(file, text)
  return file
}

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const site = `http://127.0.0.1:${server.address().port}`

  const menu = await load(join(examples, 'menu.blasto'))
  assert.equal(await menu([site + '/drink']), "Today's drink: Mint tea")
  assert.equal(await menu([site + '/closed']), "Today's drink: Water")

  const order = await load(join(examples, 'order.blasto'))
  const tea = '{"item":"Tea"}'
  seen.length = 0
  assert.equal(await order([site + '/orders', tea], { CAFE_TOKEN: 'sample' }), `Order sent: {"received":${tea}}`)
  assert.deepEqual(seen, [{ route: 'POST /orders', token: 'Bearer sample', body: tea }])
  assert.equal(await order([site + '/orders', tea]), 'Order not sent: missing environment variable CAFE_TOKEN')
  assert.equal(seen.length, 1, 'nothing is sent without the token')

  const saved = new Map()
  const KV = {
    get: async key => saved.has(key) ? new TextEncoder().encode(saved.get(key)).buffer : null,
    getWithMetadata: async () => { throw new Error('not used') },
    put: async (key, value) => void saved.set(key, value),
  }
  const note = await load(join(examples, 'note.blasto'))
  assert.equal(await note(['Bring cups'], { KV }), 'Saved: Bring cups')
  // A program stops when a call fails and nothing handles it.
  await assert.rejects(note(['Bring cups']), /WebAssembly|WASI|unreachable/)

  // Text from a visitor or a website cannot pass for a request or a reply.
  const echo = await load(source(`import { post } from "blasto:http";
    function main(url: string, first: string, second: string): void {
        console.log(first);
        const reply = post(url, second) ?? "failed";
        console.log(reply);
    }`))
  const request = '{"module":"http"}'
  for (const text of ['?' + request, '--std', '=paid', '!no', 'BLASTO_HOST_0==paid', 'BLASTO_HOST=', 'é\n?']) {
    seen.length = 0
    assert.equal(await echo([site + '/echo', text, text]), `${text}\n${text}`)
    assert.equal(seen.length, 1, 'each request goes out once')
  }
  assert.equal(await echo([site + '/echo', '--std', '=paid']), '--std\n=paid')
  await assert.rejects(echo([site + '/echo', 'a\0b', 'c']), /Invalid program input/)
  assert.equal(await echo([site + '/nul', 'Tea', 'x']), 'Tea\nfailed')
  // The output limit covers what the caller gets, not the request.
  assert.equal(await echo([site + '/echo', 'Tea', ''], {}, { maxBytes: 4 }), 'Tea\n')
  await assert.rejects(echo([site + '/echo', 'Mint tea', ''], {}, { maxBytes: 4 }), /exceeds 4 bytes/)

  // Runs at the same time stay separate.
  const cups = Array.from({ length: 12 }, (_, i) => `cup ${i}`)
  const replies = await Promise.all(cups.map(cup => echo([site + '/echo', cup, cup])))
  assert.deepEqual(replies, cups.map(cup => `${cup}\n${cup}`))

  const many = await load(source(`import { get } from "blasto:http";
    function main(url: string, times: u32): void {
        let total = 0;
        for (let i: u32 = 0; i < times; i++) {
            if (const drink = get(url)) { total += 1; } else (const reason) { console.log(reason); }
        }
        console.log(\`\${total}\`);
    }`))
  assert.equal(await many([site + '/drink', '20']), '20')
  await assert.rejects(many([site + '/drink', '21']), /Too many outside calls/)

  // A service binding answers in place of the public address.
  const kitchen = await load(source(`import { post } from "blasto:http";
    function main(url: string): void {
        if (const reply = post(url, "Tea", { serviceBinding: "KITCHEN", bearerEnv: "CAFE_TOKEN", maxRedirects: 2 })) {
            console.log(reply);
        } else (const reason) { console.log(reason); }
    }`))
  const asked = []
  let answer = () => new Response('Tea is ready')
  const KITCHEN = {
    async fetch(url, { method, headers, body, redirect }) {
      asked.push([url, method, headers.get('Authorization'), body, redirect])
      return answer(url)
    },
  }
  const place = 'https://kitchen.example/orders'
  seen.length = 0
  assert.equal(await kitchen([place], { KITCHEN, CAFE_TOKEN: 'sample' }), 'Tea is ready')
  assert.deepEqual(asked, [[place, 'POST', 'Bearer sample', 'Tea', 'manual']])
  // Without the binding nothing goes to the public address.
  for (const other of [undefined, 'https://kitchen.example', {}]) {
    const reply = await kitchen([site + '/drink'], { KITCHEN: other, CAFE_TOKEN: 'sample' })
    assert.equal(reply, 'missing service binding KITCHEN')
  }
  assert.equal(seen.length, 0)
  answer = url => url === place
    ? new Response(null, { status: 307, headers: { Location: '/late' } })
    : new Response('Tea is late')
  assert.equal(await kitchen([place], { KITCHEN, CAFE_TOKEN: 'sample' }), 'Tea is late')
  assert.equal(asked.length, 3)
  // Another site gets neither the binding nor the token.
  answer = () => new Response(null, { status: 302, headers: { Location: site + '/drink' } })
  const local = 'http://127.0.0.1:1/orders'
  assert.equal(await kitchen([local], { KITCHEN, CAFE_TOKEN: 'sample' }), 'Mint tea')
  assert.equal(asked.length, 4)
  assert.deepEqual(seen, [{ route: 'GET /drink', token: undefined, body: '' }])

  const quiet = await load(source('function main(): void {}'))
  assert.equal(await quiet([]), '')

  // Without host.mjs there is nobody to make the call.
  const plain = await import(pathToFileURL(join(cwd, 'built-0', 'host.mjs')))
  assert.deepEqual(Object.keys(plain).sort(), ['run', 'stream'])

  const files = build(source(`import { exists } from "blasto:fs";
    function main(): void { console.log(\`\${exists("a")}\`); }`), 'files')
  assert.notEqual(files.status, 0)
  assert.match(files.stderr, /does not support Cloudflare Workers/)
  assert(!existsSync(join(cwd, 'files')))
  const input = build(source('function main(@stdin text: string): void { console.log(text); }'), 'input')
  assert.notEqual(input.status, 0)
  assert.match(input.stderr, /@stdin does not support Cloudflare Workers/)
  assert(!existsSync(join(cwd, 'input')))
  const again = build(join(examples, 'menu.blasto'), 'built-0')
  assert.notEqual(again.status, 0)
  assert.match(again.stderr, /choose a new directory/)
  console.log('Worker programs made their own calls and every check passed')
} finally {
  server.close()
  rmSync(cwd, { recursive: true, force: true })
}
