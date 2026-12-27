// Read replies piece by piece. The same programs run natively, in a Worker
// that starts again and behind web routes. Every reply comes from a server on
// this computer. tests/worker_live.mjs covers a Worker that pauses, which this
// also does when Node.js can.
// Usage: node tests/http_stream.mjs target/release/blasto
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const cli = resolve(process.argv[2])
const execute = promisify(execFile)
const cwd = mkdtempSync(join(tmpdir(), 'blasto stream-'))
const example = resolve(dirname(fileURLToPath(import.meta.url)), '../examples/streaming/chat.blasto')
// Wait until every earlier connection has closed.
async function quiet() {
  for (let i = 0; active && i < 500; i++) await wait(10)
  assert.equal(active, 0, 'a connection stayed open')
  left = 0
}
const wait = ms => new Promise(ready => setTimeout(ready, ms))

const seen = []
let left = 0
let active = 0
const gates = new Map()
// Send the rest only after the test has seen the first part.
const gate = name => new Promise(ready => gates.set(name, ready))
async function open(name) {
  while (!gates.has(name)) await wait(5)
  gates.get(name)()
  gates.delete(name)
}

const events = [
  '\u{feff}: a comment\ndata: Mint\n\n',
  'event: note\r\nid: 7\r\ndata:tea\r\n\r\n',
  'data: two\ndata\ndata:  lines\n\n',
  'data: old\rdata: Mac\r\r',
  'data:\n\nretry: 5\n\n',
  'data: {"done":true}\n\ndata: cut off',
].join('')
const messages = ['Mint', 'tea', 'two\n\n lines', 'old\nMac', '{"done":true}']

const server = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request.setEncoding('utf8')) body += chunk
  const { url } = request
  seen.push({ url, body, method: request.method, token: request.headers.authorization })
  active++
  response.on('close', () => {
    active--
    if (!response.writableFinished) left++
  })
  const bytes = async (text, size) => {
    const all = Buffer.from(text)
    for (let i = 0; i < all.length; i += size) {
      response.write(all.subarray(i, i + size))
      await wait(1)
    }
    response.end()
  }
  if (url === '/words') return bytes('Caf\u00e9 \u{1f375} is open', 1)
  if (url === '/events') return bytes(events, 1)
  if (url === '/events-whole') return response.end(events)
  if (url === '/empty') return response.end()
  if (url === '/live') {
    response.write('First')
    await gate('live')
    return response.end('Second')
  }
  if (url === '/chat') {
    for (const text of ['Tea ', 'takes three ', 'minutes.']) {
      response.write(`data: ${JSON.stringify({ text })}\n\n`)
      await wait(20)
    }
    return response.end('data: [DONE]\n\n')
  }
  if (url === '/stuck') return response.write('One')
  if (url === '/late') return
  if (url === '/let-go') {
    for (let i = 0; !left && i < 200; i++) await wait(10)
    return response.end(`${left} closed`)
  }
  if (url === '/slow') {
    for (let i = 0; i < 6; i++) {
      response.write(`${i}`)
      await wait(250)
    }
    return response.end()
  }
  if (url === '/broken') {
    response.write('One')
    await wait(50)
    return response.destroy()
  }
  if (url === '/photo') return response.end(Buffer.from([0x54, 0xff]))
  if (url === '/nul') return response.end('a\0b')
  if (url === '/half') return response.end(Buffer.from([0x54, 0xc3]))
  if (url === '/large') return response.end('x'.repeat(16 * 1024 * 1024 + 1))
  if (url === '/long') return response.end('data: ' + 'x'.repeat(1024 * 1024 + 1))
  if (url === '/moved') return response.writeHead(302, { Location: '/words' }).end()
  if (url === '/busy' && seen.filter(item => item.url === url).length < 3) {
    return response.writeHead(503, { 'Retry-After': '0' }).end()
  }
  if (url === '/busy') return response.end('ready')
  if (url === '/echo') return response.end(`${request.method} ${body}`)
  response.writeHead(404).end('no such page')
})

const loop = (read, start) => `
        if (const reply = ${start}) {
            let going = true;
            while (going) {
                if (const part = ${read}(reply)) {
                    if (part === "") { going = false; } else { console.log("[" + part + "]"); }
                } else (const reason) {
                    console.log("failed " + reason);
                    going = false;
                }
            }
            const again = ${read}(reply) ?? "failed";
            console.log("then [" + again + "]");
        } else (const reason) {
            console.log("not started " + reason);
        }`
const reader = `import { get, getStream, postStream, requestStream, next, nextEvent, close } from "blasto:http";
function main(action: string, url: string): void {
    if (action === "next") {${loop('next', 'getStream(url)')}
    } else if (action === "event") {${loop('nextEvent', 'getStream(url)')}
    } else if (action === "options") {${loop('next', 'getStream(url, { followRedirects: true, maxRetries: 3, retryDelayMs: 1, timeoutMs: 700, bearerEnv: "CAFE_TOKEN" })')}
    } else if (action === "put") {${loop('next', 'requestStream("PUT", url, "Tea")')}
    } else if (action === "mixed") {
        const reply = getStream(url);
        console.log(nextEvent(reply));
        console.log(next(reply));
        console.log(close(reply));
        console.log(close(reply));
        console.log("[" + next(reply) + "]");
    } else if (action === "close") {
        const reply = getStream(url);
        console.log(next(reply));
        close(reply);
        console.log("closed");
    } else if (action === "closed") {
        close(getStream(url + "/stuck"));
        console.log(get(url + "/let-go"));
    } else if (action === "count") {
        const reply = getStream(url);
        let going = true;
        while (going) {
            if (const part = next(reply)) { going = part !== ""; } else (const reason) { console.log(reason); going = false; }
        }
    } else if (action === "pair") {
        const first = getStream(url);
        const second = getStream(url);
        console.log(nextEvent(second) + nextEvent(first) + nextEvent(first) + nextEvent(second));
    } else if (action === "many") {
        for (let i: u32 = 1; i <= 9; i++) {
            if (const reply = getStream(url)) { console.log(reply); } else (const reason) { console.log(reason); }
        }
    } else {
        console.log(next(action) ?? "unknown");
        if (const text = close(action)) { console.log(text); } else (const reason) { console.log(reason); }
    }
}
`
const parallel = `import { getStream, next } from "blasto:http";
function words(url: string): string {
    const reply = getStream(url);
    let text = "";
    let part = next(reply);
    while (part !== "") { text = text + part; part = next(reply); }
    return text;
}
function main(url: string): void {
    const mine = getStream(url);
    const others = [url, url].parallelMap(item => getStream(item), 2);
    if (const text = next(others[0])) { console.log(text); } else (const reason) { console.log(reason); }
    const texts = [url, url].parallelMap(item => words(item), 2);
    console.log(texts[1]);
}
`
const routes = site => `import { getStream, next, nextEvent } from "blasto:http";
@GET("/all", "reply") function all(): string {
    const reply = getStream("${site}/events");
    let result = "";
    let message = nextEvent(reply);
    while (message !== "") {
        result = result + "[" + message + "]";
        message = nextEvent(reply);
    }
    return result;
}
@GET("/first", "reply") function first(): string {
    const reply = getStream("${site}/stuck");
    return next(reply);
}
function main(): void {}
`

let current
async function build(name, file, ...rest) {
  await execute(cli, ['build', file, ...rest, '-o', name], { cwd, maxBuffer: 1e8 })
}
const program = async name => WebAssembly.compile(readFileSync(join(cwd, name, 'program.wasm')))
const parts = text => [...text.matchAll(/^\[([\s\S]*?)\]$/gm)].map(match => match[1])

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const site = `http://127.0.0.1:${server.address().port}`
  writeFileSync(join(cwd, 'reader.blasto'), reader)
  writeFileSync(join(cwd, 'parallel.blasto'), parallel)
  writeFileSync(join(cwd, 'routes.blasto'), routes(site))
  await Promise.all([
    build('reader', 'reader.blasto'),
    build('parallel', 'parallel.blasto'),
    build('chat', example),
    build('reader-worker', 'reader.blasto', '--emit=worker-module', '--release'),
    build('chat-worker', example, '--emit=worker-module', '--release'),
    build('routes', 'routes.blasto', '--emit=server'),
    build('routes-worker', 'routes.blasto', '--emit=worker', '--release'),
  ])
  const env = { ...process.env, CAFE_TOKEN: 'sample' }
  for (const name of ['http_proxy', 'HTTP_PROXY', 'all_proxy', 'ALL_PROXY']) delete env[name]

  const hosts = {}
  for (const name of ['reader', 'chat']) {
    const { run, stream } = await import(pathToFileURL(join(cwd, `${name}-worker`, 'host.mjs')))
    hosts[name] = { run, stream, wasm: await program(`${name}-worker`) }
  }
  const { Suspending } = WebAssembly
  const ways = {
    native: {
      run: async (name, args) => (await execute(join(cwd, name), args, { env, maxBuffer: 1e8 })).stdout.trimEnd(),
      stream: (name, args) => {
        current = spawn(join(cwd, name), args, { env })
        return current.stdout.setEncoding('utf8')
      },
    },
  }
  for (const pause of Suspending ? [true, false] : [false]) {
    const set = () => { WebAssembly.Suspending = pause ? Suspending : undefined }
    ways[pause ? 'paused' : 'restarted'] = {
      run: async (name, args) => {
        set()
        const { run, wasm } = hosts[name]
        return (await run(wasm, args, { CAFE_TOKEN: 'sample' })).trimEnd()
      },
      stream: (name, args) => {
        set()
        const { stream, wasm } = hosts[name]
        return stream(wasm, args, {}).pipeThrough(new TextDecoderStream())
      },
    }
  }

  for (const [way, { run, stream }] of Object.entries(ways)) {
    const read = (action, path) => run('reader', [action, site + path])
    // The first words show up while the service is still writing.
    let text = ''
    let opened = false
    for await (const part of stream('reader', ['next', `${site}/live`])) {
      text += part
      if (!opened && text.includes('[First]')) {
        opened = true
        await open('live')
      }
    }
    assert(opened, way)
    assert.equal(text, '[First]\n[Second]\nthen []\n', way)

    const words = await read('next', '/words')
    assert.equal(parts(words).join(''), 'Caf\u00e9 \u{1f375} is open', way)
    assert(parts(words).length > 1, way)
    for (const path of ['/events', '/events-whole']) {
      const expected = messages.map(message => `[${message}]\n`).join('') + 'then []'
      assert.equal(await read('event', path), expected, `${way} ${path}`)
    }
    assert.equal(await read('next', '/empty'), 'then []', way)
    assert.equal(await run('chat', [`${site}/chat`, 'How long does "tea" take?']), 'Tea \ntakes three \nminutes.', way)
    assert.deepEqual(JSON.parse(seen.at(-1).body), { stream: true, question: 'How long does "tea" take?' })
    assert.equal(await read('put', '/echo'), '[PUT Tea]\nthen []', way)
    assert.equal(await read('mixed', '/events-whole'),
      ['Mint', events.slice(events.indexOf('event:')), 'OK', 'OK', '[]'].join('\n'), way)
    assert.equal(await read('pair', '/events'), 'MintMinttea' + 'tea', way)

    // A limit covers each wait, so a long reply may take longer than that.
    const slow = Date.now()
    assert.equal(parts(await read('options', '/slow')).join(''), '012345', way)
    assert(Date.now() - slow > 1200, way)
    assert.equal(seen.at(-1).token, 'Bearer sample')
    assert.equal(await read('options', '/stuck'), '[One]\nfailed request timed out\nthen []', way)
    assert.equal(await read('options', '/late'), 'not started request timed out', way)
    assert.equal(parts(await read('options', '/moved')).join(''), 'Caf\u00e9 \u{1f375} is open', way)
    seen.length = 0
    assert.equal(await read('options', '/busy'), '[ready]\nthen []', way)
    assert.equal(seen.length, 3, way)

    assert.equal(await read('next', '/missing'), 'not started HTTP 404', way)
    assert.equal(await read('next', '/moved'), 'not started HTTP 302', way)
    assert.equal(await read('next', '/broken'), '[One]\nfailed could not read the reply\nthen []', way)
    for (const path of ['/photo', '/nul', '/half']) {
      assert.match(await read('next', path), /failed the reply is not UTF-8 text\nthen \[\]$/, `${way} ${path}`)
    }
    // A Worker prints at most 4 MiB, so close to its limit only count the text.
    const limit = way === 'native' ? 16 : 4
    assert.equal(await read('count', '/large'), `the reply exceeds ${limit} MiB`, way)
    assert.equal(await read('event', '/long'), 'failed a message exceeds 1 MiB\nthen []', way)
    assert.equal(await read('many', '/stuck'),
      '1\n2\n3\n4\n5\n6\n7\n8\n8 replies are open. Read one to its end or close it first', way)
    for (const item of ['0', '1', '-1', 'Tea']) {
      assert.equal(await run('reader', [item, site]),
        'unknown\nuse the value that getStream, postStream or requestStream returned', way)
    }
    // Closing a reply or ending the program lets go of the connection.
    await quiet()
    assert.equal(await read('close', '/stuck'), 'One\nclosed', way)
    for (let i = 0; !left && i < 200; i++) await wait(10)
    assert.equal(left, 1, way)
    // The program keeps running here, so only `close` can have done it.
    await quiet()
    assert.equal(await run('reader', ['closed', site]), '1 closed', way)
  }
  // A reply belongs to the thread that opened it. Another never reads it.
  assert.equal(await ways.native.run('parallel', [`${site}/words`]),
    'use the value that getStream, postStream or requestStream returned\nCaf\u00e9 \u{1f375} is open')
  for (const way of ['paused', 'restarted']) {
    if (!ways[way]) continue
    // When the visitor leaves, the Worker stops the reply from the service.
    await quiet()
    const visit = ways[way].stream('reader', ['next', `${site}/stuck`]).getReader()
    assert.equal((await visit.read()).value, '[One]\n')
    await visit.cancel()
    for (let i = 0; !left && i < 200; i++) await wait(10)
    assert.equal(left, 1, way)
  }
  WebAssembly.Suspending = Suspending

  // Routes return the whole text at once. Nothing stays open for the next one.
  const expected = messages.map(message => `[${message}]`).join('')
  const script = readFileSync(join(cwd, 'routes-worker', 'worker.mjs'), 'utf8').replace(
    "import program from './program.wasm'",
    `import { readFileSync } from 'node:fs'
const program = new WebAssembly.Module(readFileSync(${JSON.stringify(join(cwd, 'routes-worker', 'program.wasm'))}))`,
  )
  writeFileSync(join(cwd, 'local.mjs'), script)
  const { default: worker } = await import(pathToFileURL(join(cwd, 'local.mjs')))
  const visit = async path => (await worker.fetch(new Request(`http://worker.test${path}`), {})).json()
  assert.deepEqual(await visit('/all'), { reply: expected })
  assert.deepEqual(await visit('/first'), { reply: 'One' })

  current = spawn(join(cwd, 'routes'), ['--port', '0'], { env })
  let log = ''
  for await (const text of current.stdout.setEncoding('utf8')) {
    log += text
    if (log.includes('\n')) break
  }
  const home = /http:\S+/.exec(log)[0]
  for (let i = 0; i < 10; i++) {
    await quiet()
    assert.deepEqual(await (await fetch(`${home}/first`)).json(), { reply: 'One' })
  }
  // The last one closes too, without another visitor.
  await quiet()
  assert.deepEqual(await (await fetch(`${home}/all`)).json(), { reply: expected })
  console.log(`Replies arrived piece by piece: ${Object.keys(ways).join(', ')} and web routes`)
} finally {
  current?.kill()
  server.closeAllConnections()
  server.close()
}
