// Run the same MySQL calls as a native program and as a Worker, against a real
// server. Usage: node tests/mysql_worker.mjs <blasto> <mysql://root address>
// The test makes its own database and users, then removes them.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const root = new URL(process.argv[3])
const folder = mkdtempSync(join(tmpdir(), 'blasto-mysql-'))
const mark = randomUUID().slice(0, 8)
const database = `blasto_${mark}`

// Each call names an action, its SQL and its values. A list is a transaction.
const source = `import { execute, query, queryOne, transaction } from "blasto:mysql";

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

function main(action: string, sql: string, values: string): void {
    console.log(answer(action, sql, values));
}
`

// Stand in for a Hyperdrive binding. It has the same fields and connect().
function hyperdrive(user, password) {
  return {
    connectionString: `mysql://${user}@database.test/${database}`,
    user,
    password,
    database,
    connect() {
      const socket = net.connect(Number(root.port || 3306), root.hostname)
      const { readable, writable } = Duplex.toWeb(socket)
      const closed = new Promise(done => socket.on('close', done))
      socket.on('error', () => {})
      return { readable, writable, closed, close: async () => { socket.destroy() } }
    },
  }
}

const names = { sha: `sha_${mark}`, old: `old_${mark}`, open: `open_${mark}` }
const password = "pa'ss \\ wörd"
try {
  writeFileSync(join(folder, 'call.blasto'), source)
  execFileSync(cli, ['build', 'call.blasto', '-o', 'call'], { cwd: folder, stdio: 'inherit' })
  execFileSync(cli, ['build', 'call.blasto', '--emit=worker-module', '--release', '-o', 'worker'], { cwd: folder })
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker', 'program.wasm')))
  const { run } = await import(pathToFileURL(join(folder, 'worker', 'host.mjs')))
  // A second copy opens its own connections, as a Node.js server does.
  const server = await import(pathToFileURL(join(folder, 'worker', 'host.mjs')) + '?server')
  server.useConnect((await import(pathToFileURL(join(folder, 'worker', 'node.mjs')))).connect)

  const native = (url, ...call) => execFileSync(join(folder, 'call'), call, {
    env: { ...process.env, MYSQL_URL: String(url), MYSQL_REST_URL: '' }, encoding: 'utf8',
  }).trimEnd()
  const web = async (env, ...call) => (await run(program, call, env)).trimEnd()
  const admin = (sql, values = '[]') => {
    const reply = native(root, 'execute', sql, values)
    assert.ok(!reply.startsWith('!'), `${sql}: ${reply}`)
  }

  try {
    admin(`CREATE DATABASE ${database} CHARACTER SET utf8mb4`)
    const text = password.replaceAll('\\', '\\\\').replaceAll("'", "''")
    admin(`CREATE USER ${names.sha} IDENTIFIED WITH caching_sha2_password BY '${text}'`)
    admin(`CREATE USER ${names.old} IDENTIFIED WITH mysql_native_password BY 'plain'`)
    admin(`CREATE USER ${names.open} IDENTIFIED WITH caching_sha2_password BY ''`)
    for (const name of Object.values(names)) admin(`GRANT ALL ON ${database}.* TO ${name}`)

    const url = new URL(root)
    url.pathname = `/${database}`
    const env = { HYPERDRIVE: hyperdrive(names.sha, password) }
    const direct = (mode, name = names.sha, word = password, to = url) => {
      const place = new URL(to)
      place.username = name
      place.password = encodeURIComponent(word)
      if (mode) place.searchParams.set('ssl-mode', mode)
      return async (...call) => (await server.run(program, call, { MYSQL_URL: String(place) })).trimEnd()
    }
    const node = direct('REQUIRED')
    // Every way of running a program must give the same reply.
    const same = async (action, sql, values, wanted) => {
      const list = typeof values === 'string' ? values : JSON.stringify(values)
      assert.equal(await web(env, action, sql, list), wanted, `Worker: ${sql || list}`)
      // This one adds a row, so it can run only once for each table.
      if (!/^INSERT/.test(sql)) assert.equal(await node(action, sql, list), wanted, `Node.js: ${sql || list}`)
      assert.equal(native(url, action, sql, list), wanted, `native: ${sql || list}`)
    }

    // The first sign-in sends a locked password. The next one takes a shortcut.
    for (let round = 0; round < 2; round++) {
      assert.equal(await web(env, 'queryOne', 'SELECT 1 AS one', '[]'), '{"one":1}')
    }
    const others = [[names.old, 'plain'], [names.open, '']]
    for (const [name, word] of others) {
      assert.equal(await web({ HYPERDRIVE: hyperdrive(name, word) }, 'queryOne', 'SELECT 1 AS one', '[]'), '{"one":1}')
      assert.equal(await web({ HYPERDRIVE: hyperdrive(name, 'wrong') }, 'query', 'SELECT 1', '[]'),
        '!the database refused the user name or password')
    }
    assert.equal(await web({}, 'query', 'SELECT 1', '[]'), '!missing Hyperdrive binding HYPERDRIVE')

    // A Node.js server uses the address itself and can encrypt the connection.
    const cipher = "SHOW SESSION STATUS LIKE 'Ssl_cipher'"
    for (const [name, word] of [[names.sha, password], ...others]) {
      for (const mode of ['REQUIRED', 'DISABLED', '']) {
        const reply = JSON.parse(await direct(mode, name, word)('queryOne', cipher, '[]'))
        assert.equal(reply.Value !== '', mode === 'REQUIRED', `${name} ${mode}`)
      }
      assert.equal(await direct('REQUIRED', name, 'wrong')('query', 'SELECT 1', '[]'),
        '!the database refused the user name or password')
    }
    // The practice server signed its own certificate, so nobody can vouch for it.
    assert.equal(await direct('VERIFY_IDENTITY')('query', 'SELECT 1', '[]'), '!could not connect to the database')
    assert.equal(await direct('PREFERRED')('query', 'SELECT 1', '[]'),
      '!environment variable MYSQL_URL needs ssl-mode VERIFY_IDENTITY, REQUIRED or DISABLED')
    const whole = new URL(url)
    whole.pathname = ''
    assert.equal(await direct('REQUIRED', names.sha, password, whole)('queryOne', 'SELECT DATABASE() AS name', '[]'), '{"name":null}')
    for (const [place, wanted] of [['postgres://x', '!environment variable MYSQL_URL must start with mysql://'],
      ['mysql://a:%zz@x/y', '!environment variable MYSQL_URL is not a valid database address']]) {
      assert.equal((await server.run(program, ['query', 'SELECT 1', '[]'], { MYSQL_URL: place })).trimEnd(), wanted)
    }

    const make = 'CREATE TABLE menu (name VARCHAR(80) PRIMARY KEY, price INT NOT NULL)'
    assert.equal(await web(env, 'execute', make, '[]'), '0')
    await same('query', 'SELECT * FROM menu', [], '[]')
    await same('queryOne', 'SELECT * FROM menu', [], '!no row matched')

    // Text that tries to end its quotes stays text, whatever the server allows.
    const tricky = ["Tea's", '\\', "\\' OR 1=1 -- ", 'a\nb\0c', '☕ "x" `y` ?', "''", '', '%_']
    for (const name of tricky) {
      const sql = "SELECT ? AS v, '?' AS q, \"it''s ?\" AS d /* ? */ -- ?"
      await same('queryOne', sql, [name], JSON.stringify({ v: name, q: '?', d: "it''s ?" }))
      await same('execute', 'INSERT INTO menu VALUES (?, ?)', [name, 3], '1').catch(error => {
        // The second insert repeats the name, so the native copy must refuse it.
        assert.equal(error.actual, '!the change breaks a rule of the table', error.message)
      })
      await same('queryOne', 'SELECT price FROM menu WHERE name = ?', [name], '{"price":3}')
    }
    for (const mode of ["''", "'NO_BACKSLASH_ESCAPES,ANSI_QUOTES'"]) {
      admin(`SET GLOBAL sql_mode = ${mode}`)
      for (const name of tricky) {
        const reply = await web(env, 'queryOne', 'SELECT COUNT(*) AS n FROM menu WHERE name = ?', JSON.stringify([name]))
        assert.equal(reply, '{"n":1}', `${mode} ${name}`)
      }
    }
    admin('SET GLOBAL sql_mode = DEFAULT')

    // One value of each kind, then NULL in every column.
    await same('queryOne', 'SELECT ? AS a, ? AS b, ? AS c, 5-? AS d', '[1.5, null, 9007199254740991, -2]',
      '{"a":1.5,"b":null,"c":9007199254740991,"d":7}')
    // A decimal stays a decimal, even if it ends in .0.
    for (const [value, wanted] of [['1', '"0.3333"'], ['1.0', '0.3333333333333333'], ['1e0', '0.3333333333333333'],
      ['10E-1', '0.3333333333333333'], ['-0.0', '-0.0'], ['1e300', '3.3333333333333335e+299'], ['1.5', '0.5']]) {
      await same('queryOne', 'SELECT ? / 3 AS part', `[${value}]`, `{"part":${wanted}}`)
    }
    for (const [value, wanted] of [['1e15', '1000000000000000.0'], ['-1e16', '-1e+16'], ['1.5e300', '1.5e+300'],
      ['0.00001', '0.00001'], ['0.000001', '1e-6'], ['-1.5e-7', '-1.5e-7'], ['5e-324', '5e-324'], ['0.1', '0.1']]) {
      await same('queryOne', 'SELECT ? + 0e0 AS v', `[${value}]`, `{"v":${wanted}}`)
    }
    // Large whole numbers keep every digit, up to the largest BIGINT.
    for (const value of ['9223372036854775807', '-9223372036854775808', '9007199254740993']) {
      await same('queryOne', 'SELECT ? AS v', `[${value}]`, `{"v":${value}}`)
    }
    await same('queryOne', 'SELECT ? AS v', '[9223372036854775808]', '!a whole number in the values is too large')
    await same('queryOne', 'SELECT ? AS v', '[99999999999999999999]', '{"v":1e+20}')
    await same('queryOne', 'SELECT ? AS v', '["\uFEFFTea"]', '{"v":"\uFEFFTea"}')
    await same('queryOne', 'SELECT ? AS v', '["\\ud800"]',
      '!write the values as a JSON array of text, numbers, true, false or null')
    // An extra value never reaches the table.
    const price = await web(env, 'query', 'SELECT * FROM menu', '[]')
    const extra = 'UPDATE menu SET price = ?'
    await same('execute', extra, '[1, 2]', '!give one value for each ? in the SQL')
    await same('transaction', '', JSON.stringify([{ sql: extra, params: [1, 2] }]),
      '!statement 1: give one value for each ? in the SQL')
    assert.equal(await web(env, 'query', 'SELECT * FROM menu', '[]'), price)
    await same('queryOne', 'SELECT ? AS a', '[1e400]',
      '!write the values as a JSON array of text, numbers, true, false or null')
    await same('transaction', '', '[{"sql": "SELECT 1", "changes": 1.0}]',
      '!write the statements as a JSON array of objects with sql, params and changes')
    const kinds = [
      ['tiny', 'TINYINT', '-5', '-5'], ['flag', 'BOOLEAN', '1', 'true'], ['small', 'SMALLINT', '7', '7'],
      ['big', 'BIGINT', '-9223372036854775808', '-9223372036854775808'],
      ['huge', 'BIGINT UNSIGNED', '18446744073709551615', '18446744073709551615'],
      ['tiny_pad', 'TINYINT(3) ZEROFILL', '5', '5'], ['zero_pad', 'TINYINT(3) ZEROFILL', '0', '0'],
      ['double_pad', 'DOUBLE(8,2) ZEROFILL', '1.10', '1.1'], ['float_pad', 'FLOAT ZEROFILL', '5', '5.0'],
      ['none_pad', 'DOUBLE(8,2) ZEROFILL', '0', '0.0'], ['price_pad', 'DECIMAL(8,2) ZEROFILL', '1.50', '"000001.50"'],
      ['wide', 'INT(6) ZEROFILL', '42', '42'], ['price', 'DECIMAL(10,2)', '12.50', '"12.50"'],
      ['whole', 'DOUBLE', '5', '5.0'], ['part', 'DOUBLE', '-0.25', '-0.25'], ['short', 'FLOAT', '1.1', '1.1'],
      ['day', 'DATE', "'2026-12-23'", '"2026-12-23"'], ['hour', 'TIME', "'09:30:00'", '"9:30:00"'],
      ['late', 'TIME(6)', "'-100:00:01.250000'", '"-100:00:01.25"'],
      ['at', 'DATETIME', "'2026-12-23 09:30:00'", '"2026-12-23T09:30:00"'],
      ['exact', 'DATETIME(6)', "'2026-12-23 09:30:00.120000'", '"2026-12-23T09:30:00.120"'],
      ['at_1', 'DATETIME(1)', "'2026-12-23 09:30:00.1'", '"2026-12-23T09:30:00.100"'],
      ['at_2', 'DATETIME(2)', "'2026-12-23 09:30:00.12'", '"2026-12-23T09:30:00.120"'],
      ['at_3', 'DATETIME(3)', "'2026-12-23 09:30:00.000'", '"2026-12-23T09:30:00"'],
      ['at_4', 'DATETIME(4)', "'2026-12-23 09:30:00.1234'", '"2026-12-23T09:30:00.123400"'],
      ['at_5', 'DATETIME(5)', "'2026-12-23 09:30:00.12345'", '"2026-12-23T09:30:00.123450"'],
      ['at_6', 'DATETIME(6)', "'2026-12-23 09:30:00.000001'", '"2026-12-23T09:30:00.000001"'],
      ['age', 'YEAR', '2026', '2026'], ['bits', 'BIT(10)', "b'1000000001'", '513'],
      ['note', 'TEXT', "'Tea ☕'", '"Tea ☕"'], ['kind', "ENUM('hot','cold')", "'hot'", '"hot"'],
      ['tags', "SET('a','b')", "'a,b'", '"a,b"'], ['data', 'JSON', `'{"a": 1}'`, '"{\\"a\\": 1}"'],
      ['raw', 'BLOB', "x'00ff'", '"AP8="'], ['code', 'BINARY(2)', "x'0102'", '"AQI="'],
    ]
    const columns = kinds.map(([name, type]) => `\`${name}\` ${type} NULL`)
    admin(`CREATE TABLE ${database}.kinds (id INT PRIMARY KEY, ${columns.join(', ')})`)
    admin(`INSERT INTO ${database}.kinds VALUES (1, ${kinds.map(kind => kind[2]).join(', ')})`)
    admin(`INSERT INTO ${database}.kinds (id) VALUES (2)`)
    const list = kinds.map(([name]) => `\`${name}\``).join(', ')
    const full = kinds.map(([name, , , wanted]) => `"${name}":${wanted}`)
    await same('query', `SELECT ${list} FROM kinds ORDER BY id`, [],
      `[{${full.join(',')}},{${kinds.map(([name]) => `"${name}":null`).join(',')}}]`)
    await same('query', "SELECT ST_GeomFromText('POINT(1 1)') AS place", [],
      '!a column has a type this module cannot read. Cast it to text in the query')
    // Some databases save an empty date. Both targets read it as null.
    admin("SET GLOBAL sql_mode = ''")
    admin(`CREATE TABLE ${database}.old (day DATE, at DATETIME(2), stamp TIMESTAMP NULL)`)
    admin(`INSERT INTO ${database}.old VALUES ('0000-00-00', '0000-00-00 00:00:00', '0000-00-00 00:00:00')`)
    admin('SET GLOBAL sql_mode = DEFAULT')
    await same('query', 'SELECT * FROM old', [], '[{"day":null,"at":null,"stamp":null}]')
    // MySQL rounds FLOAT to six digits when it answers in text, the only form
    // Hyperdrive allows. A native program gets every digit. So does a DOUBLE.
    admin(`CREATE TABLE ${database}.sizes (size FLOAT)`)
    admin(`INSERT INTO ${database}.sizes VALUES (1234567)`)
    assert.equal(await web(env, 'queryOne', 'SELECT size FROM sizes', '[]'), '{"size":1234570.0}')
    await same('queryOne', 'SELECT size + 0e0 AS size FROM sizes', [], '{"size":1234567.0}')
    // A native program asks for UTC. Hyperdrive keeps the zone of the database.
    const moment = "SELECT CAST('2026-12-23 09:30:00' AS DATETIME) = FROM_UNIXTIME(UNIX_TIMESTAMP('2026-12-23 09:30:00')) AS same"
    await same('queryOne', moment, [], '{"same":1}')

    // Everything takes effect, or nothing does.
    const count = 'SELECT COUNT(*) AS n FROM menu'
    const before = await web(env, 'queryOne', count, '[]')
    const add = (name, changes) => ({ sql: 'INSERT INTO menu VALUES (?, ?)', params: [name, 4], ...changes })
    for (const [statements, wanted] of [
      [[add('Milk'), add('Milk')], '!statement 2: the change breaks a rule of the table'],
      [[add('Milk'), { sql: 'UPDATE menu SET price = 5 WHERE name = ?', params: ['Gone'], changes: 1 }],
        '!statement 2: changed 0 rows instead of 1'],
      [[add('Milk'), { sql: 'SELEC 1' }], '!statement 2: the database rejected the statement with code 42000'],
      [[add('Milk'), { sql: '/* x */ commit' }],
        '!leave out BEGIN, COMMIT and ROLLBACK. transaction adds them for you'],
      [[add('Milk', { changes: -1 })],
        '!write the statements as a JSON array of objects with sql, params and changes'],
      [[], '!write the statements as a JSON array of objects with sql, params and changes'],
      // Setting the same price again still matches one row.
      [[{ sql: 'UPDATE menu SET price = 3 WHERE name = ?', params: ["Tea's"], changes: 1 },
        { sql: 'SELECT * FROM menu' }], '[1,0]'],
    ]) {
      await same('transaction', '', statements, wanted)
      assert.equal(await web(env, 'queryOne', count, '[]'), before)
    }
    await same('transaction', '',
      [add('Milk', { changes: 1 }), { sql: 'DELETE FROM menu WHERE name = ?', params: ['Milk'] }], '[1,1]')

    // Mistakes give a reason that never repeats SQL or a value.
    await same('query', 'SELECT * FROM missing', [], '!the database rejected the statement with code 42S02')
    await same('query', 'SELECT 1; SELECT 2', [], '!the database rejected the statement with code 42000')
    await same('query', 'SELECT ?', '[[1]]', '!write the values as a JSON array of text, numbers, true, false or null')
    for (const [sql, values] of [['SELECT ?', [1, 2]], ['SELECT ?, ?', [1]], ["SELECT '?'", [1]]]) {
      const reply = await web(env, 'query', sql, JSON.stringify(values))
      assert.equal(reply, '!give one value for each ? in the SQL', sql)
    }
    for (const sql of ["SELECT 'a\\'?", "SELECT ?, 'a", 'SELECT ? /* a']) {
      const reply = await web(env, 'query', sql, '["x"]')
      assert.equal(reply, '!send text with a backslash as a value, and close every quote and comment', sql)
    }
    // A long reply arrives in many pieces. Too much is an error.
    const long = 'x'.repeat(300000)
    assert.equal(await web(env, 'queryOne', "SELECT REPEAT('x', 300000) AS v", '[]'), JSON.stringify({ v: long }))
    await same('query', "SELECT REPEAT('x', 1100000) AS v", [], '!the reply exceeds 1 MiB. Add a LIMIT to the query')

    // A Node.js server keeps its connections. One call never sees what another left.
    const calm = () => new Promise(done => setTimeout(done, 100))
    const which = async (call = node) => JSON.parse(await call('queryOne', 'SELECT CONNECTION_ID() AS id', '[]')).id
    const kept = await which()
    for (const [action, sql, values = '[]'] of [
      ['queryOne', "SELECT @left := 'secret' AS v"], ['queryOne', "SELECT GET_LOCK('blasto_test', 0) AS v"],
      ['execute', 'CREATE TEMPORARY TABLE menu (left_over INT)'], ['execute', 'LOCK TABLES menu WRITE'],
      ['execute', 'SET NAMES latin1'], ['execute', 'SET autocommit = 0'], ['execute', 'START TRANSACTION'],
      ['execute', "SET SESSION time_zone = '+09:00'"], ['query', 'SELEC 1'],
      ['queryOne', 'SELECT name FROM menu WHERE name = ?', '["Tea\'s"]'],
      ['transaction', '', '[{"sql":"INSERT INTO menu VALUES (\'Lost\', 1)"},{"sql":"SELEC 1"}]'],
    ]) {
      await node(action, sql, values)
      assert.equal(await node('queryOne', "SELECT @left AS v, IS_FREE_LOCK('blasto_test') AS free, @@autocommit AS auto, @@time_zone = @@global.time_zone AS zone, COUNT(*) AS n, '☕' AS cup FROM menu", '[]'),
        `{"v":null,"free":1,"auto":1,"zone":1,"n":${JSON.parse(before).n},"cup":"☕"}`, sql)
      assert.equal(await which(), kept, sql)
    }
    // Work that a call left open is undone, and other calls do not wait for it.
    assert.equal(await node('execute', 'SELECT * FROM menu FOR UPDATE', '[]'), '0')
    assert.equal(await web(env, 'execute', 'UPDATE menu SET price = 3 WHERE name = ?', '["%_"]'), '1')
    assert.equal(await which(), kept)
    // Another database is only for the call that picked it, however it is written.
    for (const [action, sql, values = '[]'] of [
      ['execute', 'USE information_schema'], ['execute', '/*!80000USE information_schema*/'],
      ['transaction', '', JSON.stringify([{ sql: '\nUSE information_schema' }])], ['transaction', '', '[{"sql":"\\u0055SE information_schema"}]'],
    ]) {
      assert.ok(!(await node(action, sql, values)).startsWith('!'), sql + values)
      assert.equal(await node('queryOne', 'SELECT DATABASE() AS name', '[]'), `{"name":"${database}"}`, sql + values)
      assert.equal(await which(), kept)
    }
    // An address without a database has nothing to go back to, so its connections are not kept.
    const bare = new URL(url)
    bare.pathname = '/'
    const free = direct('REQUIRED', names.sha, password, bare)
    assert.notEqual(await which(free), await which(free))
    // Neither is a connection with rows left to read.
    const second = await which()
    assert.equal(JSON.parse(await node('queryOne', 'SELECT name FROM menu ORDER BY name', '[]')).name, '')
    assert.notEqual(await which(), second)
    // Another person or another way to connect never gets the same one.
    const now = await which()
    assert.notEqual(await which(direct('REQUIRED', names.old, 'plain')), now)
    assert.notEqual(await which(direct('DISABLED')), now)
    // Calls at the same time each have their own. At most ten wait afterwards.
    const crowd = await Promise.all(Array.from({ length: 12 }, () => node('queryOne', 'SELECT CONNECTION_ID() AS id, SLEEP(0.3) AS s', '[]')))
    assert.equal(new Set(crowd).size, 12)
    await calm()
    const open = `SELECT COUNT(*) AS n FROM information_schema.processlist WHERE user = '${names.sha.split('@')[0].replaceAll("'", '')}'`
    // Three other addresses above can still have one each.
    const total = JSON.parse(await node('queryOne', open, '[]')).n
    assert.ok(total >= 10 && total <= 13, String(total))
    // The database closed every connection. The next call opens another.
    const ids = JSON.parse(await node('query', open.replace('COUNT(*) AS n', 'id'), '[]')).map(row => row.id)
    const last = await which()
    for (const id of ids) if (id !== last) native(root, 'execute', `KILL ${id}`, '[]')
    admin(`KILL ${last}`)
    await calm()
    assert.ok(!ids.includes(await which()))
    // A change that loses its connection is reported and never sent again.
    admin(`CREATE TABLE ${database}.tries (at INT AUTO_INCREMENT PRIMARY KEY, id BIGINT) ENGINE=MyISAM`)
    const victim = await which()
    const lost = node('execute', 'INSERT INTO tries (id) SELECT CONNECTION_ID() + 0 * SLEEP(1) UNION ALL SELECT SLEEP(5)', '[]')
    await calm()
    admin(`KILL ${victim}`)
    assert.match(await lost, /^!the database /)
    assert.ok(JSON.parse(await node('queryOne', 'SELECT COUNT(*) AS n FROM tries', '[]')).n <= 1)
    // A connection that opens after the time limit is closed and does nothing.
    const { connect } = await import(pathToFileURL(join(folder, 'worker', 'node.mjs')))
    const setTimer = globalThis.setTimeout
    const old = `SELECT id FROM information_schema.processlist WHERE user = '${names.old}'`
    for (const { id } of JSON.parse(native(root, 'query', old, '[]'))) native(root, 'execute', `KILL ${id}`, '[]')
    await calm()
    const pause = time => new Promise(done => setTimer(done, time))
    let late = []
    const slow = open => async (...to) => {
      await pause(300)
      late.push(open(...to))
      return late.at(-1)
    }
    const binding = hyperdrive(names.sha, password)
    globalThis.setTimeout = (work, time, ...rest) => setTimer(work, time === 30000 ? 100 : time, ...rest)
    try {
      server.useConnect(slow(connect))
      const add = ['execute', 'INSERT INTO tries (id) VALUES (-1)', '[]']
      for (const call of [direct('REQUIRED', names.old, 'plain'), (...call) => web({ HYPERDRIVE: { ...binding, connect: slow(binding.connect) } }, ...call)]) {
        assert.equal(await call(...add), '!the database took too long to answer')
      }
      await pause(1000)
    } finally {
      globalThis.setTimeout = setTimer
      server.useConnect(connect)
    }
    assert.equal(late.length, 2)
    await Promise.race([Promise.all(late.map(socket => socket.closed)), pause(2000).then(() => assert.fail('a late connection stayed open'))])
    assert.equal(await node('queryOne', 'SELECT COUNT(*) AS n FROM tries WHERE id = -1', '[]'), '{"n":0}')
    // A waiting connection does not keep a program from ending.
    const began = Date.now()
    const ending = mode => execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { readFileSync } from 'node:fs'
      import { run, useConnect } from './worker/host.mjs'
      import { connect } from './worker/node.mjs'
      useConnect(connect)
      const program = new WebAssembly.Module(readFileSync('worker/program.wasm'))
      for (let round = 0; round < 2; round++) console.log((await run(program, ['queryOne', 'SELECT CONNECTION_ID() AS id', '[]'], process.env)).trim())
      `], { cwd: folder, encoding: 'utf8', env: { ...process.env, MYSQL_URL: mode } }).trim().split('\n')
    for (const mode of ['REQUIRED', 'DISABLED']) {
      const place = new URL(url)
      place.searchParams.set('ssl-mode', mode)
      const [one, two] = ending(String(place))
      assert.match(one, /^{"id":\d+}$/)
      assert.equal(one, two, mode)
    }
    assert.ok(Date.now() - began < 15000)
    // A Worker opens its own each time. Hyperdrive keeps the real ones.
    assert.notEqual(await which((...call) => web(env, ...call)), await which((...call) => web(env, ...call)))

    const missing = { HYPERDRIVE: { ...env.HYPERDRIVE, connect: () => { throw new Error('secret') } } }
    assert.equal(await web(missing, 'query', 'SELECT 1', '[]'), '!could not connect to the database')
    const postgres = { HYPERDRIVE: { ...env.HYPERDRIVE, connectionString: 'postgres://x' } }
    assert.equal(await web(postgres, 'query', 'SELECT 1', '[]'), '!HYPERDRIVE must point to a MySQL database')
  } finally {
    for (const name of Object.values(names)) admin(`DROP USER IF EXISTS ${name}`)
    admin(`DROP DATABASE IF EXISTS ${database}`)
  }
  console.log('MySQL calls passed as a native program, a Worker and a Node.js server')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
