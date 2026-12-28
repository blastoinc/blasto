// Use a real MongoDB server from a native program and from a Worker.
// Usage: node tests/mongodb.mjs <blasto> [mongod]
// It starts `mongod` on this computer only, as a group of one server, because
// transactions need a group.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import http from 'node:http'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-mongodb-'))
const calls = {
  find: 'find(a, b)', page: 'find(a, b, { sort: c, projection: "{\\"_id\\":0,\\"item\\":1}", limit: 2, skip: 1 })',
  findOne: 'findOne(a, b)', last: 'findOne(a, b, { sort: c })', insertOne: 'insertOne(a, b)', insertMany: 'insertMany(a, b)',
  updateOne: 'updateOne(a, b, c)', add: 'updateOne(a, b, c, { upsert: true })', updateMany: 'updateMany(a, b, c)', replaceOne: 'replaceOne(a, b, c)',
  findOneAndUpdate: 'findOneAndUpdate(a, b, c)', count: 'findOneAndUpdate(a, b, c, { upsert: true })', findOneAndDelete: 'findOneAndDelete(a, b, { sort: c })',
  deleteOne: 'deleteOne(a, b)', deleteMany: 'deleteMany(a, b)', countDocuments: 'countDocuments(a, b)', distinct: 'distinct(a, b, c)',
  aggregate: 'aggregate(a, b)', command: 'command(a)', admin: 'command(a, { database: "admin" })', transaction: 'transaction(a)',
}
const names = [...new Set(Object.values(calls).map(code => code.split('(')[0]))]
writeFileSync(join(folder, 'cafe.blasto'), `import { ${names.join(', ')} } from "blasto:mongodb";
function main(action: string, a: string, b: string, c: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
}
`)

// Stand in for the sockets and the MD5 of a Worker, with the same methods.
globalThis.blastoTestConnect = ({ hostname, port }) => {
  const socket = net.connect(port, hostname)
  socket.on('error', () => {})
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
  return { readable, writable, closed, opened: closed, close: async () => { socket.destroy() } }
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})
const digest = crypto.subtle.digest.bind(crypto.subtle)
crypto.subtle.digest = async (name, data) => name === 'MD5' ? new Uint8Array(createHash('md5').update(data).digest()).buffer : digest(name, data)

const free = () => new Promise(done => {
  const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const wait = time => new Promise(done => setTimeout(done, time))
const port = await free()
writeFileSync(join(folder, 'key'), randomBytes(48).toString('base64'), { mode: 0o600 })
mkdirSync(join(folder, 'data'))
const server = spawn(process.argv[3] ?? 'mongod', ['--port', port, '--bind_ip', '127.0.0.1', '--dbpath', join(folder, 'data'),
  '--replSet', 'cafe', '--keyFile', join(folder, 'key'), '--wiredTigerCacheSizeGB', '0.25', '--quiet'], { stdio: 'ignore' })
const failed = new Promise((_, reject) => server.on('error', reject))
const stopped = new Promise(done => server.on('exit', done))
try {
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.race([failed, Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const text = value => typeof value === 'string' ? value : JSON.stringify(value)
  const native = (env, args) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1))))
  const worker = async (env, args) => (await run(program, args, env)).replace(/\n$/, '')
  const pad = args => [...args.map(text), '', '', ''].slice(0, 4)

  // Set up the group and its people through the local exception for a new server.
  const place = `127.0.0.1:${port}`
  const alone = { MONGODB_URI: `mongodb://${place}/?directConnection=true`, MONGODB_DATABASE: 'admin' }
  const setup = async (command) => {
    let said
    for (let tries = 0; tries < 60; tries++) {
      said = await native(alone, pad(['command', command]))
      if (!said.startsWith('!')) return said
      await wait(500)
    }
    throw new Error(`MongoDB did not start: ${said}`)
  }
  await Promise.race([failed, setup({ replSetInitiate: { _id: 'cafe', members: [{ _id: 0, host: place }] } })])
  const password = 'pa/ss@:é,='
  await setup({ createUser: 'sam=é', pwd: password, roles: ['root'] })
  const settings = (user, more = '', secret = password) => ({
    MONGODB_URI: `mongodb://${encodeURIComponent(user)}:${encodeURIComponent(secret)}@${place}/?replicaSet=cafe${more}`, MONGODB_DATABASE: 'cafe',
  })
  const env = settings('sam=é')
  const reset = async () => {
    await native(env, ['deleteMany', 'orders', '{}', ''])
    assert.equal(await native(env, pad(['insertMany', 'orders', [
      { _id: 'a', item: 'Tea', count: 2 }, { _id: 'b', item: 'Cake', count: 1 }, { _id: 'c', item: 'Tea', count: 5 }, { _id: 'd', item: 'Pie', count: 4 }]])), '["a","b","c","d"]')
  }
  // Start each side from the same documents, and check that they agree.
  const same = async (expected, ...args) => {
    for (const [name, side] of Object.entries({ native, worker })) {
      await reset()
      const said = await side(env, pad(args))
      if (expected instanceof RegExp) assert.match(said, expected, `${name}: ${args.map(text).join(' ').slice(0, 300)}`)
      else assert.equal(said, text(expected), `${name}: ${args.map(text).join(' ').slice(0, 300)}`)
    }
  }
  const tea = { item: 'Tea' }
  const a = { _id: 'a', item: 'Tea', count: 2 }
  const c = { _id: 'c', item: 'Tea', count: 5 }

  await same([a, c], 'find', 'orders', tea)
  await same('[]', 'find', 'orders', { item: 'none' })
  await same([{ item: 'Pie' }, { item: 'Tea' }], 'page', 'orders', {}, { count: -1 })
  await same(a, 'findOne', 'orders', tea)
  await same(c, 'last', 'orders', tea, { count: -1 })
  await same('!no document matched', 'findOne', 'orders', { item: 'none' })
  await same('e', 'insertOne', 'orders', { _id: 'e', item: 'Tea' })
  await same(/^[\da-f]{24}$/, 'insertOne', 'orders', tea)
  await same('7', 'insertOne', 'orders', { _id: 7 })
  await same('65f0c0ffee65f0c0ffee65f0', 'insertOne', 'orders', { _id: { $oid: '65f0c0ffee65f0c0ffee65f0' } })
  await same('{"$date":"2026-01-31T09:00:00Z"}', 'insertOne', 'orders', { _id: { $date: '2026-01-31T09:00:00Z' } })
  await same(/^\["[\da-f]{24}","e",7,\{"n":1\}\]$/, 'insertMany', 'orders', [tea, { _id: 'e' }, { _id: 7 }, { _id: { n: 1 } }])
  await same('!a document with the same unique value already exists', 'insertOne', 'orders', a)
  await same('!a document with the same unique value already exists', 'insertMany', 'orders', [{ _id: 'e' }, a])
  await same('1', 'updateOne', 'orders', tea, { $set: { count: 9 } })
  await same('0', 'updateOne', 'orders', tea, { $set: { count: 2 } })
  await same('0', 'updateOne', 'orders', { item: 'none' }, { $set: { count: 2 } })
  await same('1', 'add', 'orders', { item: 'none' }, { $set: { count: 2 } })
  await same('2', 'updateMany', 'orders', tea, { $inc: { count: 1 } })
  await same('1', 'replaceOne', 'orders', tea, { item: 'Mint tea' })
  await same({ ...a, count: 3 }, 'findOneAndUpdate', 'orders', tea, { $inc: { count: 1 } })
  await same('!no document matched', 'findOneAndUpdate', 'orders', { item: 'none' }, { $inc: { count: 1 } })
  await same({ _id: 'visits', count: 1 }, 'count', 'orders', { _id: 'visits' }, { $inc: { count: 1 } })
  await same(c, 'findOneAndDelete', 'orders', tea, { count: -1 })
  await same('1', 'deleteOne', 'orders', tea)
  await same('2', 'deleteMany', 'orders', tea)
  await same('4', 'countDocuments', 'orders', {})
  await same('0', 'countDocuments', 'orders', { item: 'none' })
  await same(['Pie', 'Tea'], 'distinct', 'orders', 'item', { count: { $gt: 1 } })
  await same([{ _id: 'Tea', total: 7 }, { _id: 'Pie', total: 4 }], 'aggregate', 'orders',
    [{ $match: { count: { $gt: 1 } } }, { $group: { _id: '$item', total: { $sum: '$count' } } }, { $sort: { total: -1 } }])
  await same('!start an update with an operator such as $set', 'updateOne', 'orders', tea, { count: 1 })
  await same('!start an update with an operator such as $set', 'updateMany', 'orders', tea, '{}')
  await same('!write the whole new document, without operators such as $set', 'replaceOne', 'orders', tea, { $set: { count: 1 } })
  await same('!a filter or document is not valid JSON', 'find', 'orders', '{item: 1}')
  await same('!a filter or document is not valid JSON', 'insertMany', 'orders', '[1]')
  await same('!write at least one item in the list', 'insertMany', 'orders', '[]')
  await same('!the database does not understand a part of this request', 'find', 'orders', { count: { $tea: 1 } })
  await same('!the database does not understand a part of this request', 'aggregate', 'orders', [{ $tea: 1 }])

  // Any command, and commands that all succeed or all fail.
  await same('{"ok":1.0}', 'command', { ping: 1 })
  await same('!the database does not know this command', 'command', { tea: 1 })
  await same(/"numIndexesAfter":2.*"ok":1.0/, 'command', { createIndexes: 'indexed', indexes: [{ key: { item: 1 }, name: 'item_1' }] })
  await same(/"name":"item_1"/, 'command', { listIndexes: 'indexed' })
  await same(/"databases":\[/, 'admin', { listDatabases: 1 })
  await same('!a document with the same unique value already exists', 'command', { insert: 'orders', documents: [a] })
  const move = (from, to) => [{ update: 'orders', updates: [{ q: { _id: from }, u: { $inc: { count: -1 } } }] }, { update: 'orders', updates: [{ q: { _id: to }, u: { $inc: { count: 1 } } }] }]
  for (const side of [native, worker]) {
    await reset()
    const replies = JSON.parse(await side(env, pad(['transaction', move('a', 'b')])))
    assert.deepEqual(replies.map(reply => [reply.n, reply.nModified, reply.ok]), [[1, 1, 1], [1, 1, 1]])
    assert.equal(await side(env, pad(['distinct', 'orders', 'count', { _id: { $in: ['a', 'b'] } }])), '[1,2]')
    assert.equal(await side(env, pad(['findOne', 'orders', { _id: 'b' }])), '{"_id":"b","item":"Cake","count":2}')
    assert.equal(await side(env, pad(['transaction', [...move('a', 'b'), { insert: 'orders', documents: [a] }]])), '!a document with the same unique value already exists')
    assert.equal(await side(env, pad(['transaction', [...move('a', 'b'), { find: 'orders', $tea: 1 }]])), '!the database does not understand a part of this request')
    assert.equal(await side(env, pad(['findOne', 'orders', { _id: 'b' }])), '{"_id":"b","item":"Cake","count":2}')
  }

  // Every kind of value comes back the same from both sides.
  const values = `{"_id":"v","10":1,"2":2,"n":[0,-1,2147483647,2147483648,-9223372036854775808,9007199254740993,1.5,-0.25,2.0,1e3,1.0e-7,123456789.125,-0,-0.0,1e-5,1.5e-5,1e-6,1.25e-6,1e15,1e16,-1.5e16,1e21,1.7976931348623157e308,5e-324],
    "big":18446744073709551615,"text":"\\u0001 \\"é\\" 😀 \\\\ \\u2028 a,b:[c]","t":true,"f":false,"z":null,"empty":{},"none":[],
    "oid":{"$oid":"65F0C0FFEE65f0c0ffee65f0"},"dates":[{"$date":"2026-01-31T09:00:00.120Z"},{"$date":"2026-01-31T10:00:00+01:00"},{"$date":{"$numberLong":"-5"}},{"$date":1000},{"$date":"2026-01-31T09:00:00.1239Z"}],
    "long":{"$numberLong":"5"},"int":{"$numberInt":"-5"},"double":[{"$numberDouble":"-Infinity"},{"$numberDouble":"NaN"},{"$numberDouble":"2"}],
    "decimals":[${['0', '-0', '1.10', '0.001', '1E+3', '1E-7', '-12.5E10', '9999999999999999999999999999999999', '1E6144', '1E-6176', 'NaN', '-Infinity', '0E+3', '123456789012345678901234567890.1234', '10E6111'].map(n => `{"$numberDecimal":"${n}"}`)}],
    "binary":[{"$binary":{"base64":"AP8=","subType":"00"}},{"$binary":{"base64":"AP8=","subType":"02"}},{"$uuid":"c8edabc3-f738-4ca3-b68d-ab92a91478a3"}],
    "regex":{"$regularExpression":{"pattern":"^t/ea","options":"mi"}},"time":{"$timestamp":{"t":4294967295,"i":2}},"code":[{"$code":"1"},{"$code":"x","$scope":{"x":1}}],
    "symbol":{"$symbol":"s"},"pointer":{"$dbPointer":{"$ref":"cafe.orders","$id":{"$oid":"65f0c0ffee65f0c0ffee65f0"}}},"ends":[{"$minKey":1},{"$maxKey":1}],"__proto__":{"a":1},"twice":1,"twice":2}`
  const seen = []
  for (const write of [native, worker]) {
    await reset()
    assert.equal(await write(env, pad(['insertOne', 'orders', values])), 'v')
    for (const read of [native, worker]) seen.push(await read(env, pad(['findOne', 'orders', { _id: 'v' }])))
  }
  for (const text of seen) assert.equal(text, seen[0])
  assert.match(seen[0], /^\{"_id":"v","10":1,"2":2,"n":\[0,-1,2147483647,2147483648,-9223372036854775808,9007199254740993,1\.5,-0\.25,2\.0,1000\.0,1e-7,/)
  const cannot = '!a filter or document has a value MongoDB cannot store'
  for (const value of ['{"$oid":"tea"}', '{"$date":"tea"}', '{"$date":"2026-02-30T09:00:00Z"}', '{"$numberInt":"2147483648"}', '{"$numberDecimal":"tea"}',
    '{"$numberDecimal":"12345678901234567890123456789012345"}', '{"$oid":"65f0c0ffee65f0c0ffee65f0","more":1}', '{"$binary":{"base64":"?","subType":"00"}}', '{"$minKey":2}']) {
    await same(cannot, 'find', 'orders', `{"a":${value}}`)
  }

  // Long answers arrive in several parts, up to 1 MiB.
  await native(env, ['command', '{"drop":"many"}', '', ''])
  const many = Array.from({ length: 5000 }, (_, index) => ({ _id: index, note: 'x'.repeat(100) }))
  assert.equal(await worker(env, pad(['insertMany', 'many', many])), JSON.stringify(many.map(item => item._id)))
  for (const side of [native, worker]) {
    assert.equal(await side(env, pad(['find', 'many', {}])), JSON.stringify(many))
    assert.equal(await side(env, pad(['aggregate', 'many', [{ $match: {} }]])), JSON.stringify(many))
    assert.equal(await side(env, pad(['aggregate', 'many', [{ $set: { more: 'x'.repeat(200) } }]])), '!the reply exceeds 1 MiB. Use a narrower filter')
  }

  // Every way to sign in, and settings that cannot work.
  await native({ ...env, MONGODB_DATABASE: 'admin' }, pad(['command', { createUser: 'old', pwd: password, roles: ['root'], mechanisms: ['SCRAM-SHA-1'] }]))
  await native({ ...env, MONGODB_DATABASE: 'shop' }, pad(['command', { createUser: 'pat', pwd: password, roles: [{ role: 'read', db: 'cafe' }] }]))
  // The server stores this password without the hidden letter, and with a plain space.
  await native({ ...env, MONGODB_DATABASE: 'admin' }, pad(['command', { createUser: 'zoe', pwd: 'pa\u00adss\u00a0ﬁve', roles: ['root'], mechanisms: ['SCRAM-SHA-256'] }]))
  await native({ ...env, MONGODB_DATABASE: 'admin' }, pad(['command', { createUser: 'lee, a=b', pwd: password, roles: ['root'], mechanisms: ['SCRAM-SHA-1', 'SCRAM-SHA-256'] }]))
  const refused = '!the database refused the user name or password'
  const down = await free()
  for (const [expected, more, only] of [
    ['4', settings('old')], ['4', settings('sam=é', '&authMechanism=SCRAM-SHA-256&w=majority&journal=true&wtimeoutMS=5000')],
    ['4', settings('sam=é', '&authMechanism=SCRAM-SHA-1')], ['4', settings('pat', '&authSource=shop')],
    ['4', settings('zoe', '', 'pa\u00adss\u00a0ﬁve')], ['4', settings('zoe', '', 'pass five')], ['4', settings('sam=é', '&readConcernLevel=majority')],
    ['4', { MONGODB_URI: env.MONGODB_URI.replace(place, `127.0.0.1:${down},${place}`) }],
    ['4', settings('lee, a=b')], ['4', settings('lee, a=b', '&authMechanism=SCRAM-SHA-256')],
    [refused, settings('lee, a=b', '', 'wrong')],
    [refused, settings('sam=é', '', 'wrong')], [refused, settings('old', '', 'wrong')], [refused, settings('nobody')],
    ['!the database rejected the request with code', alone, true],
    ['!could not connect to the database', { MONGODB_URI: `mongodb://127.0.0.1:${down}` }],
    ['!environment variable MONGODB_URI is not a valid MongoDB address', { MONGODB_URI: 'https://db.test' }],
    ['!missing environment variable MONGODB_URI', { MONGODB_URI: '' }], ['!missing environment variable MONGODB_DATABASE', { MONGODB_DATABASE: '' }],
  ]) {
    await reset()
    for (const side of [native, worker]) {
      const said = await side({ ...env, ...more, MONGODB_DATABASE: more.MONGODB_DATABASE === '' ? '' : 'cafe' }, pad(['countDocuments', 'orders', {}]))
      if (only) assert(said.startsWith('!'), said)
      else assert.equal(said, expected, JSON.stringify(more))
    }
  }
  for (const side of [native, worker]) {
    assert.equal(await side({ ...env, ...settings('pat', '&authSource=shop') }, pad(['deleteOne', 'orders', {}])), '!this database user may not do that')
    assert.match(await side({ ...env, MONGODB_REST_URL: 'https://db.test' }, pad(['countDocuments', 'orders', {}])), /^!a REST gateway has only/)
  }

  const older = { ...env, ...settings('lee, a=b', '&authMechanism=SCRAM-SHA-1') }
  assert.equal(await native(older, pad(['countDocuments', 'orders', {}])), '!a MongoDB user name with a comma needs SCRAM-SHA-256')
  assert.equal(await worker(older, pad(['countDocuments', 'orders', {}])), '4')

  // Every read asks for the freshness in the address. The server refuses a level that it does not know.
  const strange = { ...env, ...settings('sam=é', '&readConcernLevel=tea') }
  for (const [name, ...args] of [['find', 'orders', {}], ['findOne', 'orders', {}], ['countDocuments', 'orders', {}], ['distinct', 'orders', 'item', {}],
    ['aggregate', 'orders', []], ['transaction', [{ find: 'orders' }]]]) {
    const [one, two] = await Promise.all([native, worker].map(side => side(strange, pad([name, ...args]))))
    assert.match(one, /^!the database/, name)
    assert.equal(two, one, name)
  }

  // A REST gateway gets the checked parts of a basic call.
  const asked = []
  const gateway = http.createServer(async (request, response) => {
    let body = ''
    for await (const part of request) body += part
    asked.push([request.url, request.headers['api-key'], JSON.parse(body)])
    response.end('[]')
  })
  await new Promise(done => gateway.listen(0, '127.0.0.1', done))
  const rest = { ...env, MONGODB_REST_URL: `http://127.0.0.1:${gateway.address().port}/`, MONGODB_API_KEY: 'sample-key' }
  for (const side of [native, worker]) {
    assert.equal(await side(rest, pad(['find', 'orders', tea])), '[]')
    assert.deepEqual(asked.pop(), ['/action/find', 'sample-key', { database: 'cafe', collection: 'orders', filter: tea, document: {} }])
    assert.match(await side(rest, ['find', 'orders', '{}, "database": {}', '']), /^!/)
    assert.equal(asked.length, 0)
  }
  gateway.close()
  gateway.closeAllConnections()

  // A mongodb+srv address finds its servers in DNS. Answer in place of it.
  const looked = []
  const { fetch } = globalThis
  let target = '127.0.0.1'
  globalThis.fetch = async url => {
    looked.push(String(url))
    const { searchParams } = new URL(url)
    return Response.json({ Answer: searchParams.get('type') === 'SRV' ? [{ type: 33, data: `0 0 ${port} ${target}.` }] : [{ type: 16, data: '"authSource=admin&replicaSet=cafe"' }] })
  }
  const srv = { ...env, MONGODB_URI: env.MONGODB_URI.replace('mongodb://', 'mongodb+srv://').replace(place, 'db.cafe.test') + '&tls=false' }
  assert.equal(await worker(srv, pad(['countDocuments', 'orders', {}])), '!could not find the servers of the database')
  const connect = globalThis.blastoTestConnect
  globalThis.blastoTestConnect = at => connect({ ...at, hostname: '127.0.0.1' })
  target = 'one.cafe.test'
  assert.equal(await worker(srv, pad(['countDocuments', 'orders', {}])), '4')
  assert(looked[0].startsWith('https://cloudflare-dns.com/dns-query?name=_mongodb._tcp.db.cafe.test&type=SRV'))
  // A short name is a whole domain, so a server elsewhere in .test is refused.
  const short = { ...srv, MONGODB_URI: srv.MONGODB_URI.replace('db.cafe.test', 'cafe.test') }
  assert.equal(await worker(short, pad(['countDocuments', 'orders', {}])), '4')
  target = 'one.shop.test'
  assert.equal(await worker(short, pad(['countDocuments', 'orders', {}])), '!could not find the servers of the database')
  globalThis.fetch = fetch

  // A server of another group gets neither a password nor a command.
  for (const more of ['', '&directConnection=true']) {
    const wrong = { ...env, MONGODB_URI: env.MONGODB_URI.replace('replicaSet=cafe', 'replicaSet=other') + more }
    assert.equal(await worker(wrong, pad(['deleteMany', 'orders', {}])), '!the database is not in the group that the address names in replicaSet')
  }
  assert.equal(await worker(env, pad(['countDocuments', 'orders', {}])), '4')

  // Once the time is up, a call must not try the next server or send anything.
  const calm = globalThis.setTimeout
  const reached = []
  const silent = net.createServer(socket => { reached.push('silent'); socket.on('error', () => {}) })
  const later = net.createServer(socket => { reached.push('later'); socket.on('error', () => {}) })
  await Promise.all([silent, later].map(server => new Promise(done => server.listen(0, '127.0.0.1', done))))
  try {
    // The whole call ends before the first server had its full time.
    globalThis.setTimeout = (work, time, ...rest) => calm(work, time === 30000 ? 200 : time, ...rest)
    const slow = { ...env, MONGODB_URI: `mongodb://127.0.0.1:${silent.address().port},127.0.0.1:${later.address().port}/` }
    assert.equal(await worker(slow, pad(['deleteMany', 'orders', {}])), '!the database took too long to answer')
    await wait(300)
    assert.deepEqual(reached, ['silent'])
  } finally {
    globalThis.setTimeout = calm
    silent.close()
    later.close()
  }
  console.log('MongoDB calls passed as a native program and as a Worker')
} finally {
  server.kill()
  await stopped
  rmSync(folder, { recursive: true, force: true })
}
