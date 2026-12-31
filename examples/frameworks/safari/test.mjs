// A loopback protocol fixture checks the runner on machines without Safari.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { json } from 'node:stream/consumers'
import test from 'node:test'
import { check } from './check.mjs'

function builds(t, more = false) {
  const root = mkdtempSync(join(tmpdir(), 'safari-fixture-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const outputs = more
    ? ['angular/dist/browser', 'astro/dist', 'solid/dist', 'nuxt/.output/public']
    : ['react/dist', 'vue/dist', 'svelte/dist', 'next/out']
  for (const output of outputs) {
    const app = output.split('/')[0]
    const dir = join(root, output)
    mkdirSync(join(dir, 'assets'), { recursive: true })
    writeFileSync(join(dir, 'index.html'), app)
    writeFileSync(join(dir, 'assets/program.wasm'), 'fixture')
    writeFileSync(join(dir, 'source.tsx'), 'source')
    writeFileSync(join(dir, 'private.json'), '{}')
    writeFileSync(join(dir, '_payload.json'), '{}')
    if (app === 'nuxt') {
      mkdirSync(join(dir, '_nuxt/builds/meta'), { recursive: true })
      writeFileSync(join(dir, '_nuxt/builds/latest.json'), '{}')
      writeFileSync(join(dir, '_nuxt/builds/meta/build-1.json'), '{}')
    }
    if (process.platform !== 'win32') symlinkSync('source.tsx', join(dir, 'linked.js'))
  }
  return root
}

async function driver(t, handle) {
  const server = createServer(async (req, res) => {
    try {
      const body = req.method === 'POST' ? await json(req) : undefined
      const value = await handle(req.method, req.url, body)
      res.end(JSON.stringify({ value }))
    } catch (error) {
      res.writeHead(500).end(JSON.stringify({ value: { error: 'fixture error', message: error.message } }))
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return server.address().port
}

const capabilities = { browserName: 'Safari', platformName: 'macOS', browserVersion: 'simulated driver' }

test('fresh sessions, keyboard controls, 404 and recovery on production files only', t => exercise(t, false))
test('check the additional starters with the Nuxt payload and build metadata', t => exercise(t, true))

async function exercise(t, more) {
  const apps = []
  let session, url, value, missing, keys, statuses
  const port = await driver(t, async (method, path, body) => {
    if (path === '/session') {
      assert.equal(method, 'POST')
      assert.deepEqual(body.capabilities.alwaysMatch, { browserName: 'safari', platformName: 'mac' })
      assert.equal(session, undefined)
      session = 'id-' + apps.length
      keys = []
      statuses = []
      return { sessionId: session, capabilities }
    }
    if (method === 'DELETE') {
      assert.equal(path, '/session/' + session)
      assert.deepEqual(keys, ['\uE014', '\uE010', '\uE011'])
      assert.deepEqual(statuses, [200, 404, 200])
      session = undefined
      return null
    }
    assert.equal(method, 'POST')
    assert.ok(path.startsWith('/session/' + session + '/'))
    switch (path.slice(('/session/' + session).length)) {
      case '/url':
        assert.match(body.url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
        url = body.url
        for (const file of ['source.tsx', 'linked.js', 'assets/', 'other.js', 'private.json']) {
          assert.equal((await fetch(url + file)).status, 404)
        }
        apps.push(await (await fetch(url)).text())
        if (apps.at(-1) === 'nuxt') {
          for (const file of ['_payload.json?_b=build-1', '_nuxt/builds/latest.json', '_nuxt/builds/meta/build-1.json']) {
            const reply = await fetch(url + file)
            assert.equal(reply.status, 200)
            assert.equal(reply.headers.get('content-type'), 'application/json')
          }
        } else {
          assert.equal((await fetch(url + '_payload.json')).status, 404)
        }
        // Fall through to the same Wasm load as a refresh.
      case '/refresh': {
        const response = await fetch(url + 'assets/program.wasm')
        statuses.push(response.status)
        missing = response.status === 404
        assert.equal(response.headers.get('cache-control'), 'no-store')
        if (!missing) assert.equal(response.headers.get('content-type'), 'application/wasm')
        value = '4'
        return null
      }
      case '/element':
        assert.deepEqual(body, { using: 'css selector', value: '#guests' })
        return { 'element-6066-11e4-a52e-4f735466cecf': 'slider' }
      case '/element/slider/value':
        keys.push(body.text)
        value = ({ '\uE014': '5', '\uE010': '8', '\uE011': '1' })[body.text]
        return null
      case '/execute/sync':
        if (missing) return { rows: 'Could not load seating.', disabled: true }
        return { rows: value > 4 ? 'Two rows' : 'One row', disabled: false, value, label: 'Guests: ' + value }
      default: throw new Error('Unexpected driver command')
    }
  })
  await check(builds(t, more), port, { more })
  assert.deepEqual(apps, more ? ['angular', 'astro', 'solid', 'nuxt'] : ['react', 'vue', 'svelte', 'next'])
  assert.equal(session, undefined)
  await assert.rejects(fetch(url))
}

test('a failing navigation deletes its session and closes its site', async t => {
  let closed = false
  let url
  const port = await driver(t, (method, path, body) => {
    if (path === '/session') return { sessionId: 'temporary', capabilities }
    if (method === 'DELETE' && path === '/session/temporary') {
      closed = true
      return null
    }
    url = body.url
    throw new Error('Navigation failed')
  })
  await assert.rejects(check(builds(t), port), /Navigation failed/)
  assert.equal(closed, true)
  await assert.rejects(fetch(url))
})

test('incomplete builds fail before creating a session', async t => {
  const root = builds(t)
  rmSync(join(root, 'next/out/index.html'))
  await assert.rejects(check(root, 1), /Missing index.html or Wasm/)
})

test('reject another browser before navigation and release its session', async t => {
  const commands = []
  const port = await driver(t, (method, path) => {
    commands.push(method + ' ' + path)
    if (path === '/session') return {
      sessionId: 'other', capabilities: { ...capabilities, browserName: 'another browser' },
    }
    return null
  })
  await assert.rejects(check(builds(t), port), /another browser/)
  assert.deepEqual(commands, ['POST /session', 'DELETE /session/other'])
})
