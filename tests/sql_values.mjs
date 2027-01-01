// Check placeholder counts, rollback, column values and reply limits.
// SQLite and a Worker with a D1 stub always run. Use disposable servers.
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

// A second list of values runs in the same program, using the same pool.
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
    if (action === "recover") {
        execute("CREATE TEMP TABLE saved AS SELECT 7 AS n");
        console.log(answer("query", sql, first));
        console.log(answer("query", "SELECT n FROM saved", "[]"));
        return;
    }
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
    return (await run(join(folder, 'call'), [action, sql, first, second], { env, maxBuffer: 2 * 1024 * 1024 })).stdout.trimEnd()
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
    // A refused call does not spoil the next one in the same pool.
    await check(`${wrong}\n1`, 'execute', price, '[5, 6]', '[8]')

    const limit = 1024 * 1024
    const tooBig = '!the reply exceeds 1 MiB. Add a LIMIT to the query'

    // Count the backslash and n in every escaped newline, the quotes and
    // the closing brackets. A single extra byte changes success to failure.
    const text = postgres
      ? 'SELECT repeat(chr(10), $1::integer) || $2 AS x'
      : kind === 'mysql'
        // CHAR and bound strings can make CONCAT report binary data on MySQL.
        ? 'SELECT CONVERT(CONCAT(REPEAT(CHAR(10), ?), ?) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS x'
        : "SELECT replace(hex(zeroblob(?)), '00', char(10)) || ? AS x"
    for (const action of ['query', 'queryOne']) {
      const overhead = action === 'query' ? '[{"x":""}]'.length : '{"x":""}'.length
      const count = (limit - overhead) / 2
      const exact = await call(action, text, JSON.stringify([count, '']))
      assert.equal(Buffer.byteLength(exact), limit, `${kind} ${action} reply size`)
      const reply = JSON.parse(exact)
      assert.equal((action === 'query' ? reply[0] : reply).x, '\n'.repeat(count))
      // The same pool must serve another read after a reply is too large.
      const small = action === 'query' ? '[{"x":"ok"}]' : '{"x":"ok"}'
      await check(`${tooBig}\n${small}`, action, text, JSON.stringify([count, 'x']), '[0,"ok"]')
    }

    if (postgres || kind === 'mysql') {
      // Three bytes become four in base64. An object fits exactly here,
      // but the same object in an array needs two more bytes.
      const size = (limit - '{"x":""}'.length) / 4 * 3
      const binary = postgres
        ? "SELECT decode(repeat('ff', $1::integer), 'hex') AS x"
        : "SELECT REPEAT(UNHEX('ff'), ?) AS x"
      const params = JSON.stringify([size])
      const encoded = await call('queryOne', binary, params)
      assert.equal(Buffer.byteLength(encoded), limit, `${kind} base64 reply size`)
      assert.ok(Buffer.from(JSON.parse(encoded).x, 'base64').equals(Buffer.alloc(size, 255)))
      await check(`${tooBig}\n[{"x":"/w=="}]`, 'query', binary, params, '[1]')

      const bytes = postgres ? "decode('00ff', 'hex')" : "UNHEX('00ff')"
      const columns = `SELECT CAST(9007199254740993.10 AS DECIMAL(18,2)) AS price,
        CAST('2028-02-29' AS DATE) AS pickup, ${bytes} AS data, NULL AS missing`
      await check('{"price":"9007199254740993.10","pickup":"2028-02-29","data":"AP8=","missing":null}',
        'queryOne', columns)
    }
    if (kind === 'sqlite') {
      const special = '🍰\n"\\\t\u0001'
      // Column order follows the first occurrence, with the last value.
      const aliases = `SELECT 1 AS z, ? AS "day""one", NULL AS blank, X'00FF' AS data, 3 AS z`
      await check(JSON.stringify([{ z: 3, 'day"one': special, blank: null, data: 'AP8=' }]),
        'query', aliases, JSON.stringify([special]))
      await check(tooBig, 'queryOne', 'SELECT zeroblob(?) AS data', JSON.stringify([limit]))
      await check('[{"x":7}]', 'query', 'SELECT zeroblob(?) AS x, 7 AS x', JSON.stringify([limit]))
      await check('!a column has a type this module cannot read. Cast it to text in the query',
        'query', "SELECT CAST(X'FF' AS TEXT) AS x, 7 AS x")
      await check('[]', 'query', 'SELECT 1 AS x WHERE 0')

      // The array needs its final bracket even when the next row fails.
      const full = (limit - '[{"x":""}]'.length) / 2
      await check(tooBig, 'query', `${text} UNION ALL SELECT abs(-9223372036854775808)`,
        JSON.stringify([full, 'x']))

      // The overflow in row 200 must never replace the earlier size error.
      // A TEMP table only survives if the same SQLite connection is usable.
      const many = `WITH RECURSIVE rows(n) AS (
        SELECT 1 UNION ALL SELECT n + 1 FROM rows WHERE n < 200
      ) SELECT CASE WHEN n = 200 THEN abs(-9223372036854775808)
                    ELSE ? || hex(zeroblob(4096)) END AS value FROM rows`
      await check(`${tooBig}\n[{"n":7}]`, 'recover', many, '["private value"]')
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
console.log(`Checked the 1 MiB reply limit and recovery in ${names.join(', ')}`)
console.log(`Checked placeholder counts in ${names.join(', ')} and a Worker with a D1 stub`)
