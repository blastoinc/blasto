// Run on Linux with Node 22.12+, npm and the source compiler on PATH or in BLASTO.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const blasto = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
const root = mkdtempSync(join(tmpdir(), 'blasto next '))
const cwd = join(root, 'planner')
const env = { ...process.env, BLASTO: blasto, NEXT_TELEMETRY_DISABLED: '1' }
const run = (file, ...args) => execFileSync(file, args, { env, cwd, stdio: 'inherit' })

async function eventually(check) {
  const limit = Date.now() + 60_000
  for (;;) {
    try {
      return await check()
    } catch (error) {
      if (Date.now() > limit) throw error
      await delay(300)
    }
  }
}

async function serve(script, check) {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  socket.close()
  await once(socket, 'close')
  // Stop npm and its Next.js workers together, including on assertion failure.
  const child = spawn('npm', ['run', script, '--', '--port', port], {
    cwd, env, detached: true, stdio: 'inherit',
  })
  await once(child, 'spawn')
  const exit = once(child, 'exit')
  const get = (path, headers) => fetch('http://127.0.0.1:' + port + path,
    { headers, signal: AbortSignal.timeout(30_000) })
  try {
    await eventually(async () => {
      const response = await get('/api/seating?guests=0')
      assert.equal(response.status, 400)
      await response.text()
    })
    await check(get)
  } finally {
    if (child.exitCode === null && child.signalCode === null) process.kill(-child.pid, 'SIGTERM')
    await exit
  }
}

async function checkReply(get, query, status, expected) {
  const api = await get('/api/seating' + query)
  assert.equal(api.status, status, query)
  assert.match(api.headers.get('cache-control'), /\bno-store\b/)
  assert.deepEqual(await api.json(), expected)
  const page = await get('/' + query)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.equal(html.match(/<output[^>]*>([^<]+)<\/output>/)?.[1], expected.rows ?? expected.error)
}

const five = (get, rows) => checkReply(get, '?guests=5', 200, { guests: 5, rows })
const rule = join(cwd, 'src/main.blasto')
try {
  execFileSync(blasto, ['create', 'planner', '--template', 'next'], { cwd: root, stdio: 'inherit' })
  run(blasto, 'test')
  run('npm', 'ci', '--ignore-scripts')
  const source = readFileSync(rule, 'utf8')
  await serve('dev', async get => {
    await five(get, 'Two rows')
    const edited = source.replace('people <= 4', 'people <= 5')
      .replace('seating(5) === "Two rows"', 'seating(5) === "One row"')
    writeFileSync(rule, edited)
    await eventually(() => five(get, 'One row'))
    run(blasto, 'test')
    writeFileSync(rule, source.replace('people <= 4', 'people <= missing'))
    await eventually(async () => {
      const response = await get('/api/seating?guests=5')
      assert.equal(response.status, 500)
      assert.match(await response.text(), /missing/)
    })
    writeFileSync(rule, source)
    await eventually(() => five(get, 'Two rows'))
    console.log('Development page and API passed edit, error and recovery')
  })

  run('npm', 'run', 'build')
  for (const entry of ['page', 'api/seating/route']) {
    const trace = join(cwd, '.next/server/app', entry + '.js.nft.json')
    const { files } = JSON.parse(readFileSync(trace, 'utf8'))
    for (const file of ['node.mjs', 'blasto.mjs', 'program.wasm']) {
      assert.ok(files.some(path => path.endsWith('/@tour/seating/' + file)), entry + ' ' + file)
    }
  }
  const assets = join(cwd, '.next/static')
  for (const file of readdirSync(assets, { recursive: true })) {
    assert.ok(!file.endsWith('.wasm'), file)
    if (file.endsWith('.js')) {
      assert.doesNotMatch(readFileSync(join(assets, file), 'utf8'), /@tour\/seating|blasto\.browser\.v1/)
    }
  }

  const wasm = join(cwd, 'node_modules/@tour/seating/program.wasm')
  renameSync(wasm, wasm + '.bak')
  await serve('start', async get => {
    await checkReply(get, '?guests=5', 503, { error: 'Seating unavailable. Try again.' })
    renameSync(wasm + '.bak', wasm)
    await five(get, 'Two rows')
    await checkReply(get, '', 200, { guests: 4, rows: 'One row' })
    for (let guests = 1; guests <= 8; guests++) {
      await checkReply(get, '?guests=' + guests, 200, { guests, rows: guests <= 4 ? 'One row' : 'Two rows' })
    }
    for (const value of ['', '0', '9', '2.5', '5x', '04', '5&guests=6', '5&guests=5']) {
      await checkReply(get, '?guests=' + value, 400, { error: 'Enter one number from 1 to 8.' })
    }
    const response = await get('/?guests=5', { RSC: '1' })
    assert.match(response.headers.get('content-type'), /^text\/x-component/)
    const payload = await response.text()
    assert.match(payload, /Two rows/)
    assert.doesNotMatch(payload, /program\.wasm|@tour\/seating|AGFzbQEAAAA/)
    console.log('Production server traces, retry, page, API and Server Component passed')
  })
} finally {
  rmSync(root, { recursive: true, force: true })
}
