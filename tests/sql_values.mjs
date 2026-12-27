// Send too many and too few values to each database and check that no row
// changes. SQLite always runs. Give addresses to add MySQL and PostgreSQL.
// Usage: node tests/sql_values.mjs <blasto> [mysql://...] [postgres://...]
// Each server gets one table with a random name, which the test drops.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-sql-'))
const table = `menu_${randomUUID().slice(0, 8)}`
const wrong = '!give one value for each placeholder in the SQL'

// A second list of values runs in the same program, on the same connection.
const source = `import { execute, query, queryOne, transaction } from "blasto:sql";

function answer(action: string, sql: string, values: string): string {
    if (action === "query") {
        if (const text = query(sql, values)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "queryOne") {
        if (const text = queryOne(sql, values)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "execute") {
        if (const text = execute(sql, values)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (const text = transaction(values)) { return text; } else (const reason) { return "!" + reason; }
}

function main(action: string, sql: string, first: string, second: string): void {
    console.log(answer(action, sql, first));
    if (second !== "") {
        console.log(answer(action, sql, second));
    }
}
`

writeFileSync(join(folder, 'call.blasto'), source)
execFileSync(cli, ['build', 'call.blasto', '-o', 'call'], { cwd: folder, stdio: 'inherit' })
execFileSync(cli, ['build', 'call.blasto', '--emit=worker-module', '--release', '-o', 'worker'], { cwd: folder })

const run = promisify(execFile)
const databases = [`sqlite://${join(folder, 'menu.db')}?mode=rwc`, ...process.argv.slice(3)]
const names = databases.map(url => url.split(':')[0])

await Promise.all(databases.map(async (url, index) => {
  const kind = names[index]
  const postgres = kind.startsWith('postgres')
  const mark = number => postgres ? `$${number}` : '?'
  const call = async (action, sql, first = '[]', second = '') => {
    const env = { ...process.env, DATABASE_URL: url }
    return (await run(join(folder, 'call'), [action, sql, first, second], { env })).stdout.trimEnd()
  }
  const check = async (wanted, ...rest) =>
    assert.equal(await call(...rest), wanted, `${kind}: ${rest.join(' | ')}`)
  const menu = `SELECT name, price FROM ${table}`
  const price = `UPDATE ${table} SET price = ${mark(1)}`

  await check('0', 'execute', `CREATE TABLE ${table} (name VARCHAR(20), price INTEGER)`)
  try {
    await check('1', 'execute', `INSERT INTO ${table} VALUES (${mark(1)}, ${mark(2)})`, '["Tea", 4]')
    const refused = [
      ['execute', price, '[5, 6]'],
      ['execute', price, '[5, "x"]'],
      ['execute', price, '[]'],
      ['execute', `${price} WHERE name = ${mark(2)}`, '[5]'],
      ['execute', `UPDATE ${table} SET price = 9`, '[5]'],
      ['query', `${menu} WHERE price = ${mark(1)}`, '[4, 5]'],
      ['query', `${menu} WHERE price = ${mark(1)}`, '[]'],
      ['queryOne', `${menu} WHERE price = ${mark(1)}`, '[4, null]'],
    ]
    for (const args of refused) await check(wrong, ...args)
    // The first change is undone when the second one has the wrong count.
    for (const params of [[5, 6], []]) {
      const list = [{ sql: price, params: [7] }, { sql: price, params }]
      await check(wrong.replace('!', '!statement 2: '), 'transaction', '', JSON.stringify(list))
    }
    await check('[{"name":"Tea","price":4}]', 'query', menu)

    // The right count still works, for every kind of value.
    await check('1', 'execute', `${price} WHERE name = ${mark(2)}`, '[5, "Tea"]')
    await check('[1]', 'transaction', '', JSON.stringify([{ sql: price, params: [null] }]))
    const empty = '[{"name":"Tea","price":null}]'
    await check(empty, 'query', menu)
    // A placeholder inside quotes is ordinary text.
    await check(empty, 'query', `${menu} WHERE name = '? $1 $2' OR name = ${mark(1)}`, '["Tea"]')
    // A refused call does not spoil the next one on the same connection.
    await check(`${wrong}\n1`, 'execute', price, '[5, 6]', '[8]')
    if (kind === 'sqlite') {
      await check('[{"a":1,"b":1}]', 'query', 'SELECT ?1 AS a, ?1 AS b', '[1]')
      await check('0', 'execute', 'CREATE TABLE a (b TEXT); CREATE INDEX c ON a (b); DROP TABLE a')
      // One statement can make the table for the next, with values too.
      const make = 'CREATE TABLE a (b); INSERT INTO a VALUES (?1); INSERT INTO a VALUES (?1)'
      await check(wrong, 'execute', make, '[]')
      await check('2', 'execute', make, '[5]')
      await check('[{"a":5}]', 'query', 'SELECT 5 AS a LIMIT?', '[1]')
      // The driver would send 5 twice here.
      await check('!use one kind of placeholder in a statement: ?, ?1 or $1', 'query', 'SELECT ?1 AS a, ? AS b', '[5, 6]')
      await check('[{"b":5},{"b":5}]', 'query', 'SELECT b FROM a')
    }
    if (postgres) {
      await check('{"a":1,"b":1}', 'queryOne', 'SELECT $1 AS a, $01 AS b', '[1]')
      await check(wrong, 'query', "SELECT '$1' AS a /* $1 */", '[1]')
      // The same SQL can take another kind of value the next time.
      await check('{"a":"5"}\n{"a":"2.5"}', 'queryOne', 'SELECT $1::text AS a', '[5]', '[2.5]')
      await check('{"a":"2.5"}\n{"a":"5"}', 'queryOne', 'SELECT $1::text AS a', '[2.5]', '[5]')
      await check('{"a":null}\n{"a":"5"}', 'queryOne', 'SELECT $1::text AS a', '[null]', '["5"]')
    }
  } finally {
    await call('execute', `DROP TABLE ${table}`)
  }
}))

// D1 refuses a wrong count itself. The Worker gives the same reason.
const program = await WebAssembly.compile(readFileSync(join(folder, 'worker', 'program.wasm')))
const { run: worker } = await import(pathToFileURL(join(folder, 'worker', 'host.mjs')))
const fail = async () => { throw new Error('D1_ERROR: Wrong number of parameter bindings for SQL query.') }
const DB = { prepare: () => ({ bind: () => ({ run: fail, all: fail, first: fail }) }), batch: fail }
const list = JSON.stringify([{ sql: 'UPDATE menu SET price = 9', params: [1] }])
for (const action of ['execute', 'query', 'queryOne', 'transaction']) {
  const args = action === 'transaction' ? ['', list] : ['UPDATE menu SET price = 9', '[1]']
  assert.equal((await worker(program, [action, ...args, ''], { DB })).trimEnd(), wrong, `D1: ${action}`)
}
console.log(`A wrong number of values changed nothing in ${names.join(', ')} and D1`)
