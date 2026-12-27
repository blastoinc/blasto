// Run programs with their own main inside Cloudflare's local runtime. Compare a
// program that pauses at each call with one that starts again. Calls go to a
// local server only.
// Usage: node tests/worker_live.mjs <blasto> <wrangler>
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, request as open } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const cli = resolve(process.argv[2])
const wrangler = resolve(process.argv[3])
const wait = ms => new Promise(ready => setTimeout(ready, ms))
const examples = resolve(dirname(fileURLToPath(import.meta.url)), '../examples/worker-calls')
const cwd = mkdtempSync(join(tmpdir(), 'blasto live-'))

const programs = {
  live: readFileSync(join(examples, 'live.blasto'), 'utf8'),
  echo: `import { post } from "blasto:http";
    function main(url: string, first: string, second: string): void {
        console.log(first);
        const reply = post(url, second) ?? "failed";
        console.log(reply);
    }`,
  many: `import { get } from "blasto:http";
    function main(url: string, times: u32): void {
        for (let i: u32 = 0; i < times; i++) {
            const drink = get(url) ?? "failed";
            console.log(\`\${i} \${drink}\`);
        }
    }`,
  stop: `import { get } from "blasto:http";
    function main(url: string): void {
        console.log("Before");
        console.log(get(url));
    }`,
  last: `import { post } from "blasto:http";
    function main(url: string): void {
        console.log("Before");
        const reply = post(url, "Tea") ?? "failed";
        if (reply === "failed") { console.log(reply); }
    }`,
  rust: `import { post } from "blasto:http";
    function main(url: string): void {
        rust { print!("One "); }
        const reply = post(url, "Tea") ?? "failed";
        console.log(reply);
        rust { print!("Bye"); }
    }`,
  words: `import { getStream, next, nextEvent, close } from "blasto:http";
    function main(url: string, kind: string): void {
        const reply = getStream(url, { timeoutMs: 1000 });
        let part = "start";
        while (part !== "") {
            if (kind === "event") {
                part = nextEvent(reply) ?? "";
            } else {
                part = next(reply) ?? "";
            }
            console.log("[" + part + "]");
        }
        console.log(close(reply));
    }`,
  part: `import { get } from "blasto:http";
    function main(url: string): void {
        process.stdout.write("Tea: ");
        const reply = get(url) ?? "failed";
        process.stdout.write(reply);
    }`,
  quiet: 'function main(): void {}',
}

let release
let cut = 0
let seen = []
const server = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request.setEncoding('utf8')) body += chunk
  seen.push(request.url)
  if (request.url === '/slow') {
    await new Promise(ready => { release = ready })
    return response.end('Mint tea')
  }
  if (request.url === '/words') {
    response.write('Mint ')
    await new Promise(ready => { release = ready })
    return response.end('tea')
  }
  if (request.url === '/events') {
    for (const byte of Buffer.from('data: caf\u00e9\r\n\r\ndata: a\ndata: b\n\n')) {
      response.write(Buffer.of(byte))
      await wait(1)
    }
    return response.end()
  }
  if (request.url === '/stuck') {
    response.on('close', () => cut++)
    return response.write('One')
  }
  if (request.url === '/drink') return response.end('Tea')
  if (request.url === '/echo') return response.end(body)
  response.writeHead(404).end()
})

let imports = ''
for (const [name, text] of Object.entries(programs)) {
  writeFileSync(join(cwd, `${name}.blasto`), text)
  const args = ['build', `${name}.blasto`, '--emit=worker-module', '--release', '-o', name]
  const result = spawnSync(cli, args, { cwd, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  imports += `import ${name} from './${name}/program.wasm'\nimport * as ${name}Host from './${name}/host.mjs'\n`
}
const code = `${imports}
const programs = { ${Object.keys(programs).map(name => `${name}: [${name}, ${name}Host]`).join(', ')} }
const { Suspending } = WebAssembly
export default {
  async fetch(request) {
    const { name, how, pause, args, options } = await request.json()
    WebAssembly.Suspending = pause ? Suspending : undefined
    const [program, host] = programs[name]
    if (how === 'stream') return new Response(host.stream(program, args, {}, options))
    try {
      return new Response(await host.run(program, args, {}, options))
    } catch (error) {
      return new Response(String(error), { status: 500 })
    }
  },
}`
writeFileSync(join(cwd, 'worker.mjs'), code)
const config = { name: 'blasto-live-test', main: 'worker.mjs', compatibility_date: '2025-09-01' }
writeFileSync(join(cwd, 'wrangler.json'), JSON.stringify(config))
let log = ''
let address
const worker = spawn(wrangler, ['dev', '--local', '--ip', '127.0.0.1', '--port', '0'], {
  cwd,
  env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
for (const output of [worker.stdout, worker.stderr]) output.on('data', data => { log += data })

// Read over plain HTTP, as a browser does, to see when each part arrives.
async function lines(name, pause, args) {
  const reply = await new Promise((ready, failed) => {
    const request = open(address, { method: 'POST' }, ready).on('error', failed)
    request.end(JSON.stringify({ name, how: 'stream', pause, args }))
  })
  return reply.setEncoding('utf8')
}
async function finishDrink() {
  for (let i = 0; !release && i < 500; i++) await wait(10)
  release?.()
  release = undefined
}
const send = (name, how, pause, args = [], options = {}) =>
  fetch(address, { method: 'POST', body: JSON.stringify({ name, how, pause, args, options }) })

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  for (let i = 0; !address; i++) {
    if (i === 300 || worker.exitCode !== null) throw new Error(`the Worker did not start: ${log}`)
    address = /Ready on (http:\/\/127\.0\.0\.1:\d+)\s/.exec(log)?.[1]
    await wait(200)
  }
  const site = `http://127.0.0.1:${server.address().port}`
  for (const pause of [true, false]) {
    const text = async (...rest) => (await send(rest[0], rest[1], pause, ...rest.slice(2))).text()

    // The first line arrives while the kitchen is still busy.
    const seenText = []
    for await (const text of await lines('live', pause, [site + '/slow'])) {
      seenText.push(text)
      if (seenText.length === 1) await finishDrink()
    }
    assert.deepEqual(seenText, ['We have your order\n', 'Mint tea is ready\n'])

    // So does part of a line.
    const pieces = []
    for await (const text of await lines('part', pause, [site + '/slow'])) {
      pieces.push(text)
      if (pieces.length === 1) await finishDrink()
    }
    assert.deepEqual(pieces, ['Tea: ', 'Mint tea'])

    // When the visitor leaves, the program stops soon. The runtime may only
    // notice at the next line, after one more call has started.
    seen = []
    const visit = await lines('many', pause, [site + '/slow', '9'])
    while (!release) await wait(10)
    visit.destroy()
    for (let i = 0; i < 5; i++) {
      await wait(300)
      release?.()
      release = undefined
    }
    assert(seen.length < 4, `${seen.length} calls went out after the visitor left`)

    // Part of a reply shows up while the service still writes the rest.
    let words = ''
    for await (const text of await lines('words', pause, [site + '/words', 'text'])) {
      if (!words) await finishDrink()
      words += text
    }
    assert.equal(words, '[Mint ]\n[tea]\n[]\nOK\n')
    assert.equal(await text('words', 'run', [site + '/events', 'event']), '[caf\u00e9]\n[a\nb]\n[]\nOK')
    assert.equal(await text('words', 'run', [site + '/stuck', 'text']), '[One]\n[]\nOK')
    // The connection to the service closes when a wait ends or a visitor leaves.
    const reader = await lines('words', pause, [site + '/stuck', 'text'])
    await new Promise(ready => reader.once('data', ready))
    reader.destroy()
    for (let i = 0; cut < (pause ? 2 : 4) && i < 300; i++) await wait(10)
    assert.equal(cut, pause ? 2 : 4)

    // Text cannot pass for a request or a reply, and long text stays whole.
    const long = 'é😀\n'.repeat(20000)
    for (const item of ['Tea', '', '=paid\n?', '5\nHello', '{"module":"http"}', long]) {
      seen = []
      const inputs = [site + '/echo', item, item]
      assert.equal(await text('echo', 'run', inputs), `${item}\n${item}`)
      assert.equal(await text('echo', 'stream', inputs), `${item}\n${item}\n`)
      assert.equal(seen.length, 2, 'each request goes out once')
    }

    const total = Array.from({ length: 20 }, (_, i) => `${i} Tea`).join('\n')
    assert.equal(await text('many', 'run', [site + '/drink', '20']), total)
    assert.match(await text('many', 'run', [site + '/drink', '21']), /Too many outside calls/)
    // Nothing is printed after the last call.
    assert.equal(await text('last', 'run', [site + '/echo'], { maxBytes: 6 }), 'Before')
    assert.equal(await text('last', 'stream', [site + '/echo']), 'Before\n')
    for (const how of ['run', 'stream']) {
      assert.equal(await text('rust', how, [site + '/echo']), 'One Tea\nBye')
    }
    assert.equal(await text('quiet', 'run'), '')
    assert.equal(await text('quiet', 'stream'), '')
    assert.equal(await text('echo', 'run', [site + '/echo', 'Tea', ''], { maxBytes: 4 }), 'Tea\n')
    assert.match(await text('echo', 'run', [site + '/echo', 'Mint tea', ''], { maxBytes: 4 }), /exceeds 4 bytes/)
    assert.equal((await send('stop', 'run', pause, [site + '/closed'])).status, 500)

    // Runs at the same time stay separate.
    const cups = Array.from({ length: 12 }, (_, i) => `cup ${i}`)
    const replies = await Promise.all(cups.map(cup => text('echo', 'run', [site + '/echo', cup, cup])))
    assert.deepEqual(replies, cups.map(cup => `${cup}\n${cup}`))
  }
  console.log('Programs paused, printed live text and gave the same results after a restart')
} finally {
  worker.kill()
  server.close()
}
