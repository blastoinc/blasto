// Run blasto:postgres in a native program against a real PostgreSQL server.
// Usage: node tests/postgres_native.mjs <blasto> <postgres://...>
// The test makes one table with a random name, then drops it.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-postgres-'))
const table = `menu_${randomUUID().slice(0, 8)}`
const wrong = '!give one value for each placeholder in the SQL'

// A second list of values runs in the same program, on the same connection.
const source = `import { execute, query, queryOne } from "blasto:postgres";

function answer(action: string, sql: string, values: string): string {
    if (action === "query") {
        if (const text = query(sql, values)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "queryOne") {
        if (const text = queryOne(sql, values)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (const text = execute(sql, values)) { return text; } else (const reason) { return "!" + reason; }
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
const env = { ...process.env, POSTGRES_URL: process.argv[3], POSTGRES_REST_URL: '' }
const call = (action, sql, first = '[]', second = '') =>
  execFileSync(join(folder, 'call'), [action, sql, first, second], { env, encoding: 'utf8' }).trimEnd()
const check = (wanted, ...rest) => assert.equal(call(...rest), wanted, rest.join(' | '))

// Every kind of column a menu, an order or a customer is likely to use.
const columns = [
  ['1::smallint', '1'], ['2::int', '2'], ['9007199254740993::bigint', '9007199254740993'],
  ['1.1::real', '1.1'], ['2.5::float8', '2.5'], ["'NaN'::float8", '"NaN"'],
  ['12.50::numeric', '"12.50"'], ['-0.0005::numeric(8,4)', '"-0.0005"'],
  ['true', 'true'], ["'Tea'::text", '"Tea"'], ["'Tea'::varchar(5)", '"Tea"'],
  ["DATE '2026-12-27'", '"2026-12-27"'], ["TIME '09:30'", '"09:30:00"'],
  ["TIMESTAMP '2026-12-27 09:30'", '"2026-12-27T09:30:00"'],
  ["TIMESTAMPTZ '2026-12-27 09:30+00'", '"2026-12-27T09:30:00Z"'],
  ["'00010203-0405-0607-0809-0a0b0c0d0e0f'::uuid", '"00010203-0405-0607-0809-0a0b0c0d0e0f"'],
  [`'{"a": 1}'::jsonb`, String.raw`"{\"a\": 1}"`], ["'\\x0102'::bytea", '"AQI="'],
  ['NULL::int', 'null'],
]
const fields = columns.map(([, json], index) => `"c${index}":${json}`).join(',')
const list = columns.map(([sql], index) => `${sql} AS c${index}`).join(', ')
check(`{${fields}}`, 'queryOne', `SELECT ${list}`)
check('!a column has a type this module cannot read. Cast it to text in the query', 'query', 'SELECT ARRAY[1]')

check('0', 'execute', `CREATE TABLE ${table} (name TEXT UNIQUE, price INTEGER, size FLOAT8)`)
try {
  const price = `UPDATE ${table} SET price = $1`
  const menu = `SELECT name, price FROM ${table}`
  check('1', 'execute', `INSERT INTO ${table} VALUES ($1, $2, $3)`, '["Tea", 4, 1.5]')
  for (const values of ['[5, 6]', '[5, null]', '[]']) check(wrong, 'execute', price, values)
  check(wrong, 'execute', `${price} WHERE name = $2`, '[5]')
  check('[{"name":"Tea","price":4}]', 'query', menu)

  // A refused call does not spoil the next one, and null fits any column.
  check(`${wrong}\n1`, 'execute', price, '[5, 6]', '[null]')
  check('1\n1', 'execute', price, '[null]', '[7]')
  check('{"name":"Tea","price":7}', 'queryOne', `${menu} WHERE name = $1`, '["Tea"]')
  check('!no row matched', 'queryOne', `${menu} WHERE name = $1`, '["Cake"]')

  // The same SQL can take another kind of value the next time.
  check('{"a":"5"}\n{"a":"2.5"}', 'queryOne', 'SELECT $1::text AS a', '[5]', '[2.5]')
  check('{"a":"2.5"}\n{"a":"5"}', 'queryOne', 'SELECT $1::text AS a', '[2.5]', '[5]')
  check(wrong, 'query', "SELECT '$1' AS a /* $1 */", '[1]')
  check('{"a":1,"b":1}', 'queryOne', 'SELECT $1 AS a, $01 AS b', '[1]')
  check('{"a":null}\n{"a":"5"}', 'queryOne', 'SELECT $1::text AS a', '[null]', '["5"]')

  check('!the change breaks a rule of the table', 'execute', `INSERT INTO ${table} (name) VALUES ($1)`, '["Tea"]')
  check('!the database rejected the statement with code 42601', 'execute', 'nope')
  check('!a whole number in the values is too large', 'execute', price, '[18446744073709551615]')
} finally {
  call('execute', `DROP TABLE ${table}`)
}
console.log('PostgreSQL columns and values passed in a native program')
