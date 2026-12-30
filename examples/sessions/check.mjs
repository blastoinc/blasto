import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { attendance } from './attendance.mjs'

const compiler = resolve(process.argv[2])
const dir = mkdtempSync(join(tmpdir(), 'blasto-attendance-'))
try {
  const kit = join(dir, 'kit')
  const source = fileURLToPath(new URL('./class.blasto', import.meta.url))
  execFileSync(compiler, ['test', source], { stdio: 'inherit' })
  execFileSync(compiler, ['build', source, '--emit=browser', '--function', 'mayRead',
    '--npm-package', '@school/check', '-o', kit], { stdio: 'inherit' })
  const { Blasto } = await import(pathToFileURL(join(kit, 'node.mjs')))
  const rules = await Blasto.load()
  const origin = 'https://school.example'
  const teacher = { teaches: true, assigned: 7, expiresAt: Date.now() + 60000 }
  // Stand in for the host's verified session API. Requests are matched by
  // object identity, so no test header or cookie can act as a credential.
  const verified = new WeakMap()
  const reads = []
  const handler = attendance({
    origin,
    rules,
    verifySession: async request => verified.get(request),
    readCount: async id => { reads.push(id); return 12 },
  })
  const request = (id = 7, init = {}) => new Request(origin + '/classes/' + id + '/attendance', init)
  const signedIn = (session, id, init) => {
    const req = request(id, init)
    verified.set(req, session)
    return req
  }
  async function check(req, status, run = handler) {
    const response = await run(req)
    assert.equal(response.status, status)
    assert.match(response.headers.get('Cache-Control'), /no-store/)
    assert.equal(response.headers.has('Access-Control-Allow-Origin'), false)
    if (status === 200) assert.deepEqual(await response.json(), { count: 12 })
    else assert.doesNotMatch(await response.text(), /count|internal|12/)
  }

  const current = signedIn(teacher)
  await check(current, 200)
  verified.delete(current)
  await check(current, 401)
  await check(request(7, { headers: { 'X-Teacher': 'true', 'X-Class': '7' } }), 401)
  await check(signedIn({ ...teacher, expiresAt: Date.now() - 1 }), 401)
  await check(signedIn({ ...teacher, expiresAt: Infinity }), 401)
  await check(signedIn({ ...teacher, teaches: false }), 403)
  await check(signedIn(teacher, 8), 403)
  await check(signedIn(teacher, 7, { headers: { Origin: 'https://other.example' } }), 403)
  await check(signedIn(teacher, 7, { method: 'POST' }), 405)
  for (const id of [0, '007', '1.2', 4294967296]) await check(signedIn(teacher, id), 404)
  await check(new Request(request().url + '?assigned=7'), 404)
  await check(signedIn({ ...teacher, teaches: 'true' }), 503)
  const unavailable = async () => { throw new Error('internal failure') }
  await check(request(), 503, attendance({ origin, rules, verifySession: unavailable, readCount: unavailable }))
  await check(request(), 503, attendance({ origin, rules, verifySession: () => teacher, readCount: unavailable }))
  await Promise.all([check(signedIn(teacher), 200), check(signedIn(teacher, 8), 403), check(request(), 401)])
  assert.deepEqual(reads, [7, 7])
  console.log('Class 7 has 12 attendees. Session, permission and isolation checks passed.')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
