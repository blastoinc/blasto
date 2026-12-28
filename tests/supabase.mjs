// Call Supabase for a signed-in person, from a native program and from a Worker.
// Usage: node tests/supabase.mjs <blasto>
// Nothing leaves this computer. Every name and key is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-supabase-'))
const calls = {
  select: 'select("orders", "select=drink", { userToken: token })',
  insert: 'insert("orders", "{}", { userToken: token })',
  update: 'update("orders", "id=eq.1", "{}", { userToken: token })',
  remove: 'remove("orders", "id=eq.1", { userToken: token })',
  request: 'request("GET", "/auth/v1/user", "", { userToken: token })',
  requestBytes: 'requestBytes("GET", "/storage/v1/object/cafe/menu.pdf", "", { userToken: token })',
  requestFull: 'requestFull("GET", "/auth/v1/user", "", { userToken: token })',
  key: 'select("orders", "")',
}
writeFileSync(join(folder, 'cafe.blasto'), `import { select, insert, update, remove, request, requestBytes, requestFull } from "blasto:supabase";

function main(action: string, token: string): void {
${Object.entries(calls).map(([name, call]) => `    if (action === "${name}") { if (const text = ${call}) { console.log(text); } else (const reason) { console.log("!" + reason); } }`).join('\n')}
}
`)

let log = []
const server = createServer(async (request, response) => {
  for await (const _ of request);
  log.push(request)
  response.end('[]')
})

try {
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', join(folder, 'cafe.blasto'), ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await build('-o', 'cafe')
  await build('--emit=worker-module', '-o', 'worker')
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const targets = {
    native: (args, env) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env }, (error, out, problem) => error ? fail(new Error(problem)) : done(out))),
    worker: (args, env) => host.run(program, args, env),
  }
  const person = 'eyJhead.eyJsam.sign_-1'
  for (const [target, start] of Object.entries(targets)) {
    for (const key of ['sb_secret_tea', 'eyJold.eyJadmin.sign']) {
      const run = async (action, token) => {
        log = []
        const text = (await start([action, token], { SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, SUPABASE_KEY: key })).trim()
        assert(!text.includes(key) && !(token.trim() && text.includes(token)), `${target}: ${text}`)
        return text
      }
      // The person comes first, also when the older key is a token itself.
      for (const action of ['select', 'insert', 'update', 'remove', 'request', 'requestBytes', 'requestFull']) {
        const text = await run(action, person)
        assert(!text.startsWith('!'), `${target} ${action}: ${text}`)
        assert.equal(log.length, 1)
        const { authorization, apikey, prefer } = log[0].headers
        assert.deepEqual([authorization, apikey], [`Bearer ${person}`, key], `${target} ${action}`)
        assert.equal(prefer, ['insert', 'update'].includes(action) ? 'return=representation' : undefined)
      }
      assert.equal(await run('key', ''), '[]')
      assert.equal(log[0].headers.authorization, key.startsWith('eyJ') ? `Bearer ${key}` : undefined)

      // A missing token never turns into a call with the key, which can reach every row.
      for (const token of ['', ' ', 'sb_secret_x', `Bearer ${person}`, `${person}\nx`]) {
        for (const action of ['select', 'remove', 'request']) {
          assert.equal(await run(action, token), '!userToken is not the access token of a signed-in person')
          assert.equal(log.length, 0)
        }
      }
    }
  }
  console.log('Calls for a signed-in person passed as a native program and as a Worker')
} finally {
  server.close()
}
