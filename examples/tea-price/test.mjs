// Build the server first. See README.md for the optional database restart check.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'

const [, , executable, mode] = process.argv
assert.ok(executable && (mode === undefined || mode === '--restart') && process.argv.length <= 4,
  'Usage: node test.mjs <menu-server> [--restart]')
const unavailable = 'Menu unavailable. Try again.'

async function serve(address, run, cwd) {
  const server = spawn(resolve(executable), ['--port', '0'], {
    cwd,
    env: { ...process.env, DATABASE_URL: address },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(server, 'close')
  const output = createInterface({ input: server.stdout })
  try {
    const [line] = await Promise.race([
      once(output, 'line', { signal: AbortSignal.timeout(15000) }),
      closed.then(() => { throw new Error('The menu server exited before listening') }),
    ])
    const match = /^Listening on (http:\/\/127\.0\.0\.1:[1-9]\d{0,4})$/.exec(line)
    assert.ok(match, 'Expected a local menu server')
    let count = 0
    await run(async message => {
      const reply = await fetch(match[1] + '/tea', {
        signal: AbortSignal.timeout(8000), redirect: 'error',
      })
      assert.equal(reply.status, 200)
      assert.deepEqual(await reply.json(), { message })
      count++
    })
    assert.equal(server.exitCode, null)
    assert.equal(server.signalCode, null)
    console.log(`Checked ${count} replies from one menu server`)
  } finally {
    output.close()
    server.kill()
    await closed
  }
}

async function sqlite() {
  const folder = mkdtempSync(join(tmpdir(), 'tea-'))
  try {
    const file = join(folder, 'menu.db')
    const db = new DatabaseSync(file)
    try {
      await serve('sqlite://menu.db', async check => {
        await check(unavailable)
        db.exec('CREATE TABLE menu (name TEXT, price INTEGER)')
        await check('Tea is off the menu.')
        db.exec("INSERT INTO menu VALUES ('Coffee', 6), ('Tea', 3)")
        await check('Tea costs $3.')
        const update = db.prepare("UPDATE menu SET price = ? WHERE name = 'Tea'")
        for (const price of [null, -1, 1.5, 65536, 'three']) {
          update.run(price)
          await check('Check the price.')
        }
        update.run(0)
        await check('Tea costs $0.')
        db.exec("INSERT INTO menu VALUES ('Tea', 4)")
        await check('Check the price.')
        db.exec('DROP TABLE menu')
        await check(unavailable)
        db.exec("CREATE TABLE menu AS SELECT 'Tea' AS name, 4 AS price")
        await check('Tea costs $4.')
      }, folder)
    } finally {
      db.close()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

async function restart() {
  const address = process.env.DATABASE_URL
  assert.ok(/^(mysql|postgres|postgresql):\/\//.test(address),
    'Set DATABASE_URL for a disposable PostgreSQL or MySQL database')
  const input = createInterface({ input: process.stdin })
  const lines = input[Symbol.asyncIterator]()
  async function confirm(prompt, word) {
    console.log(prompt)
    const line = await lines.next()
    assert.ok(line.value === word, 'Restart step was not confirmed')
  }
  try {
    await serve(address, async check => {
      await check('Tea costs $3.')
      await confirm('Stop the disposable database, then type down.', 'down')
      await check(unavailable)
      await confirm('Restart it, set the price to 4, then type up.', 'up')
      await check('Tea costs $4.')
      await Promise.all(Array.from({ length: 12 }, () => check('Tea costs $4.')))
      await confirm('Restart again, set the price to 5, then type ready.', 'ready')
      await Promise.all(Array.from({ length: 12 }, () => check('Tea costs $5.')))
    })
  } finally {
    input.close()
  }
}

if (mode === '--restart') await restart()
else await sqlite()
