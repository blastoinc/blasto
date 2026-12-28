// Use a real RabbitMQ from a native program and from a Worker.
// Usage: node tests/rabbitmq.mjs <blasto> [folder with rabbitmq-server]
// It starts RabbitMQ on this computer only, with the management and stream
// plugins that come with it.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import http from 'node:http'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const rabbit = resolve(process.argv[3] ?? '/usr/lib/rabbitmq/bin')
const folder = mkdtempSync(join(tmpdir(), 'blasto-rabbitmq-'))
const calls = {
  publish: 'publish(a, b)', marked: 'publish(a, b, { properties: c })', publishTo: 'publishTo(a, b, c)', publishMany: 'publishMany(a, b)',
  get: 'get(a)', patient: 'get(a, { waitMs: 3000 })', getMessages: 'getMessages(a)', few: 'getMessages(a, { limit: 2 })', readMessages: 'readMessages(a)',
  arriving: 'getMessages(a, { waitMs: 300 })', stream: 'readMessages(a, { offset: b, waitMs: 1000 })', one: 'readMessages(a, { offset: b, limit: 1, waitMs: 1000 })', none: 'getMessages(a, { limit: 0 })',
  ask: 'ask(a, b)', hurry: 'ask(a, b, { waitMs: 200 })', ack: 'ack(a)', createQueue: 'createQueue(a)', special: 'createQueue(a, { settings: b })',
  describeQueue: 'describeQueue(a)', emptyQueue: 'emptyQueue(a)', deleteQueue: 'deleteQueue(a)', createExchange: 'createExchange(a, b)',
  deleteExchange: 'deleteExchange(a)', bindQueue: 'bindQueue(a, b, c)', unbindQueue: 'unbindQueue(a, b, c)', command: 'command(a, b)',
  commands: 'commands(a)', listen: 'commands(a, { waitMs: 300 })', listQueues: 'listQueues()', read: 'request("GET", a, "")', put: 'request("PUT", a, b)',
  bytes: 'requestBytes("GET", a, "")', other: 'publish(a, b, { urlEnv: "CAFE_RABBIT" })',
}
const names = [...new Set(Object.values(calls).map(code => code.split('(')[0]).concat('take', 'reject', 'requeue'))]
const say = code => `if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }`
// Each program run counts its connections from 1, so the first take has the id 1.
const work = {
  done: ['take(a)', 'readMessages(a)', 'ack("1")', 'ack("1")', 'describeQueue(a)'],
  drop: ['take(a)', 'reject("1")', 'describeQueue(a)'],
  back: ['take(a)', 'requeue("1")', 'get(a)'],
  leave: ['take(a)'],
  wrong: Array(9).fill('describeQueue(a)'),
  many: [...Array(9).fill('take(a)'), 'ack("3")', 'take(a)'],
}
writeFileSync(join(folder, 'cafe.blasto'), `import { ${names.join(', ')} } from "blasto:rabbitmq";
function main(action: string, a: string, b: string, c: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") { ${say(code)} }`).join('\n')}
${Object.entries(work).map(([name, codes]) => `    if (action === "${name}") {\n${codes.map(code => `        ${say(code)}`).join('\n')}\n    }`).join('\n')}
}
`)

// Stand in for the sockets of a Worker, with the same methods.
let trust
let connected = 0
let left = 0
let most = 0
globalThis.blastoTestConnect = ({ hostname, port }, options) => {
  connected++
  most = Math.max(most, ++left)
  const socket = options.secureTransport === 'on' ? tls.connect({ host: hostname, port, ca: trust }) : net.connect(port, hostname)
  socket.on('error', () => {})
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
  closed.then(() => { left-- })
  const opened = new Promise((done, fail) => {
    socket.once(options.secureTransport === 'on' ? 'secureConnect' : 'connect', done)
    socket.once('error', fail)
  })
  return { readable, writable, closed, opened, close: async () => { socket.destroy() } }
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})

const free = () => new Promise(done => {
  const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)) })
})
const certificate = (name, ...extra) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
  '-subj', `/CN=${name}`, '-keyout', `${name}.key`, '-out', `${name}.pem`, ...extra], { cwd: folder, stdio: 'ignore' })
certificate('signer')
certificate('rabbit', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-addext', 'basicConstraints=critical,CA:FALSE')
trust = readFileSync(join(folder, 'signer.pem'))
// Programs with their own certificate. RabbitMQ has a user for the first one.
const client = ['-addext', 'basicConstraints=critical,CA:FALSE', '-addext', 'extendedKeyUsage=clientAuth']
certificate('kitchen', '-CA', 'signer.pem', '-CAkey', 'signer.key', ...client)
certificate('nobody', '-CA', 'signer.pem', '-CAkey', 'signer.key', ...client)
certificate('stranger', ...client)
const [open, safe, api, link] = [await free(), await free(), await free(), await free()]
writeFileSync(join(folder, 'rabbitmq.conf'), `
listeners.tcp.1 = 127.0.0.1:${open}
listeners.ssl.1 = 127.0.0.1:${safe}
ssl_options.certfile = ${join(folder, 'rabbit.pem')}
ssl_options.keyfile = ${join(folder, 'rabbit.key')}
ssl_options.cacertfile = ${join(folder, 'signer.pem')}
ssl_options.verify = verify_peer
ssl_options.fail_if_no_peer_cert = false
ssl_cert_login_from = common_name
auth_mechanisms.1 = PLAIN
auth_mechanisms.2 = AMQPLAIN
auth_mechanisms.3 = EXTERNAL
management.tcp.ip = 127.0.0.1
management.tcp.port = ${api}
stream.listeners.tcp.1 = 127.0.0.1:${await free()}
collect_statistics_interval = 1000
`)
writeFileSync(join(folder, 'plugins'), '[rabbitmq_management,rabbitmq_stream,rabbitmq_auth_mechanism_ssl].')
mkdirSync(join(folder, 'home'))
const log = openSync(join(folder, 'log'), 'w')
const server = spawn(join(rabbit, 'rabbitmq-server'), {
  cwd: folder,
  stdio: ['ignore', log, log],
  detached: true,
  env: {
    PATH: process.env.PATH, HOME: join(folder, 'home'), RABBITMQ_NODENAME: `blasto${process.pid}@localhost`, RABBITMQ_DIST_PORT: String(link),
    RABBITMQ_MNESIA_BASE: join(folder, 'data'), RABBITMQ_LOG_BASE: join(folder, 'logs'), RABBITMQ_LOGS: '-', RABBITMQ_PID_FILE: join(folder, 'pid'),
    RABBITMQ_CONFIG_FILE: join(folder, 'rabbitmq.conf'), RABBITMQ_ENABLED_PLUGINS_FILE: join(folder, 'plugins'), RABBITMQ_CONF_ENV_FILE: join(folder, 'none'),
  },
})
const stopped = new Promise(done => server.on('exit', done))
const user = encodeURIComponent('sam@é')
const secret = encodeURIComponent('pa"ss:/é+')
try {
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const text = value => typeof value === 'string' ? value : JSON.stringify(value)
  const pad = args => [...args.map(text), '', '', ''].slice(0, 4)
  const sides = {
    native: (env, ...args) => new Promise((done, fail) => execFile(join(folder, 'cafe'), pad(args), { env, maxBuffer: 1 << 25 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1)))),
    worker: async (env, ...args) => (await run(program, pad(args), env, { maxBytes: 1 << 25 })).replace(/\n$/, ''),
  }
  const plain = { RABBITMQ_URL: `amqp://127.0.0.1:${open}`, RABBITMQ_API_URL: `http://127.0.0.1:${api}` }
  for (let tries = 0; tries < 120 && !(await sides.native(plain, 'listQueues')).startsWith('['); tries++) {
    assert.equal(server.exitCode, null, 'RabbitMQ stopped')
    await wait(500)
  }
  assert.equal(await sides.native(plain, 'listQueues'), '[]')
  assert.equal(await sides.native(plain, 'put', `/api/users/${user}`, { password: decodeURIComponent(secret), tags: '' }), 'OK')
  assert.equal(await sides.native(plain, 'put', '/api/vhosts/tea%2Froom', {}), 'OK')
  assert.equal(await sides.native(plain, 'put', `/api/permissions/tea%2Froom/${user}`, { configure: '^mine', write: '.*', read: '.*' }), 'OK')

  assert.equal(await sides.native(plain, 'put', '/api/users/kitchen', { password_hash: '', tags: '' }), 'OK')
  assert.equal(await sides.native(plain, 'put', '/api/permissions/tea%2Froom/kitchen', { configure: '^mine', write: '.*', read: '.*' }), 'OK')

  for (const [side, use] of Object.entries(sides)) {
    const ask = (...args) => use(plain, ...args)
    const is = async (wanted, ...args) => {
      const said = await ask(...args)
      assert.equal(said, text(wanted), `${side} ${args.map(text).join(' ').slice(0, 200)}`)
    }
    const json = async (...args) => {
      const said = await ask(...args)
      assert(!said.startsWith('!'), `${side} ${args.map(text).join(' ').slice(0, 200)}: ${said}`)
      return JSON.parse(said)
    }
    const lines = async (...args) => (await ask(...args)).split('\n')
    const orders = `${side}-orders ☕`
    const missing = '!RabbitMQ has no queue or exchange with that name'

    // publish makes a queue that is missing, and keeps the settings of others.
    await is('OK', 'publish', orders, 'Tea "hot" ☕')
    await is({ queue: orders, messages: 1, readers: 0 }, 'describeQueue', orders)
    await is('Tea "hot" ☕', 'get', orders)
    await is('!no message is waiting', 'get', orders)
    await is('OK', 'publish', orders, '')
    await is('', 'get', orders)
    await is(missing, 'get', `${side}-nothing`)
    const seen = await json('command', 'queue.declare', { queue: orders, passive: true, durable: true })
    assert.deepEqual(seen, { command: 'queue.declare-ok', queue: orders, messageCount: 0, consumerCount: 0 })
    const properties = { contentType: 'text/plain', headers: { shop: 'é', count: -2, half: 0.5, list: [1, null, true], deep: { a: 'b' } }, priority: 1, messageId: 'm1', timestamp: 1700000000 }
    await is('OK', 'marked', orders, 'Mint', properties)
    await is([{ body: 'Mint', redelivered: false, exchange: '', routingKey: orders, properties: { contentType: 'text/plain', headers: properties.headers, deliveryMode: 2, priority: 1, messageId: 'm1', timestamp: 1700000000 } }], 'readMessages', orders)
    assert.equal((await json('getMessages', orders))[0].redelivered, true)
    await is([], 'getMessages', orders)
    await is('!a property of this message has the wrong name or form', 'marked', orders, 'Mint', { color: 'green' })

    // Lists keep their order and take any bytes.
    await is('OK', 'publishMany', orders, ['a', { body: 'b', properties: { type: 'x' } }, { bodyBase64: 'AP8=' }, 'd'])
    assert.deepEqual((await json('few', orders)).map(({ body }) => body), ['a', 'b'])
    await is('!the message is not UTF-8 text. Read it with getMessages', 'get', orders)
    assert.deepEqual((await json('getMessages', orders)).map(({ body, bodyBase64 }) => body ?? bodyBase64), ['AP8=', 'd'])
    await is('!use a limit from 1 to 1000', 'none', orders)
    const some = Array.from({ length: 150 }, (_, at) => `cup ${at}`)
    await is('OK', 'publishMany', orders, some)
    assert.deepEqual((await json('getMessages', orders)).map(({ body }) => body), some.slice(0, 100))
    assert.deepEqual((await json('arriving', orders)).map(({ body }) => body), some.slice(100))
    // Large messages arrive in pieces. A list stops before it gets too large.
    const big = 'é'.repeat(50000)
    for (let at = 0; at < 14; at++) await is('OK', 'publish', orders, big + at)
    const first = await json('getMessages', orders)
    const second = await json('getMessages', orders)
    assert.deepEqual([...first, ...second].map(({ body }) => body), Array.from({ length: 14 }, (_, at) => big + at))
    assert(first.length < 14)

    // A message from take stays until the program says what happens to it.
    await is('OK', 'publishMany', orders, ['one', 'two', 'three', 'four'])
    let said = await lines('done', orders)
    assert.deepEqual([JSON.parse(said[0]).id, JSON.parse(said[0]).body], ['1', 'one'])
    assert.deepEqual(JSON.parse(said[1]).map(({ body }) => body), ['two', 'three', 'four'])
    assert.deepEqual(said.slice(2), ['OK', '!use the id that take returned, and only once', JSON.stringify({ queue: orders, messages: 3, readers: 0 })])
    said = await lines('drop', orders)
    assert.deepEqual([JSON.parse(said[0]).body, said[1], JSON.parse(said[2]).messages], ['two', 'OK', 2])
    said = await lines('back', orders)
    assert.deepEqual([JSON.parse(said[0]).body, said[1], said[2]], ['three', 'OK', 'three'])
    assert.equal(JSON.parse(await ask('leave', orders)).body, 'four')
    // RabbitMQ offers it again once the program is gone.
    await is('four', 'patient', orders)
    await is('OK', 'publishMany', orders, some.slice(0, 12))
    said = await lines('many', orders)
    assert.equal(said[8], '!8 messages are waiting for ack, reject or requeue. Answer one first')
    assert.deepEqual([said[9], JSON.parse(said[10]).body], ['OK', 'cup 8'])
    for (let tries = 0; tries < 20 && (await json('describeQueue', orders)).messages !== 11; tries++) await wait(100)
    await is('OK', 'emptyQueue', orders)
    await is({ queue: orders, messages: 0, readers: 0 }, 'describeQueue', orders)
    const late = ask('patient', orders)
    await wait(500)
    await is('OK', 'publish', orders, 'late')
    assert.equal(await late, 'late')

    // A failed call gives its connection back at once.
    most = 0
    assert.deepEqual(await lines('wrong', `${side}-nothing`), Array(9).fill(missing))
    assert(most < 4)

    // Exchanges pass messages on.
    const menu = `${side}-menu`
    const drinks = `${side}-drinks`
    await is('OK', 'createExchange', menu, 'topic')
    await is('OK', 'special', drinks, { 'x-max-length': 2, 'x-overflow': 'reject-publish' })
    await is('!this name already exists with other settings, or RabbitMQ does not accept a setting', 'createQueue', drinks)
    await is('OK', 'bindQueue', drinks, menu, 'drink.*')
    await is('OK', 'publishTo', menu, 'drink.tea', 'Tea')
    await is('!no queue takes this message, so it was not saved', 'publishTo', menu, 'food.pie', 'Pie')
    assert.deepEqual((await json('getMessages', drinks)).map(({ body, exchange, routingKey }) => [body, exchange, routingKey]), [['Tea', menu, 'drink.tea']])
    await is('OK', 'publishMany', drinks, ['1', '2'])
    await is('!RabbitMQ did not accept the message. The queue may be full', 'publish', drinks, '3')
    await is('OK', 'unbindQueue', drinks, menu, 'drink.*')
    await is('!no queue takes this message, so it was not saved', 'publishTo', menu, 'drink.tea', 'Tea')
    await is('OK', 'deleteExchange', menu)
    await is('OK', 'deleteQueue', drinks)
    await is(missing, 'publishTo', menu, 'drink.tea', 'Tea')
    await is(missing, 'describeQueue', drinks)

    // A stream keeps its messages.
    const diary = `${side}-diary`
    await is('OK', 'special', diary, { 'x-queue-type': 'stream' })
    await is('OK', 'publishMany', diary, ['mon', 'tue', 'wed'])
    assert.deepEqual((await json('stream', diary, 'first')).map(({ body }) => body), ['mon', 'tue', 'wed'])
    assert.deepEqual((await json('stream', diary, '1')).map(({ body, properties }) => [body, properties.headers['x-stream-offset']]), [['tue', 1], ['wed', 2]])
    assert.equal((await json('one', diary, 'first')).length, 1)
    await is('!RabbitMQ cannot do this with that kind of queue. A stream needs offset', 'get', diary)

    // Another program answers a question.
    const prices = `${side}-prices`
    await is('!no queue takes this message, so it was not saved', 'ask', prices, 'Tea')
    await is('OK', 'createQueue', prices)
    const answer = ask('ask', prices, 'Tea')
    const [question] = await json('command', 'basic.qos', { prefetchCount: 1 }).then(async () => {
      for (;;) {
        const found = await json('arriving', prices)
        if (found.length) return found
      }
    })
    assert.equal(question.body, 'Tea')
    await is([], 'commands', [['basic.publish', { exchange: '', routingKey: question.properties.replyTo, body: '3.50', properties: { correlationId: question.properties.correlationId } }]])
    assert.equal(await answer, '3.50')
    await is('!no answer came in time', 'hurry', prices, 'Tea')
    await is('OK', 'emptyQueue', prices)

    // Every command works by name, also in a transaction.
    const post = body => ['basic.publish', { routingKey: prices, body }]
    let steps = await json('commands', [['tx.select', {}], post('undone'), ['tx.rollback', {}], post('paid'), ['tx.commit', {}], ['basic.get', { queue: prices }], ['basic.ack', { deliveryTag: 1 }], ['tx.commit', {}], ['basic.get', { queue: prices }]])
    assert.deepEqual(steps.map(({ command }) => command), ['tx.select-ok', 'tx.rollback-ok', 'tx.commit-ok', 'basic.get-ok', 'tx.commit-ok', 'basic.get-empty'])
    assert.equal(steps[3].body, 'paid')
    steps = await json('listen', [['basic.qos', { prefetchCount: 5 }], ['basic.consume', { queue: prices, consumerTag: 'me' }], ['confirm.select', {}], post('x'), ['basic.recover', { requeue: true }]])
    assert.deepEqual(steps.map(({ command }) => command).sort(), ['basic.ack', 'basic.consume-ok', 'basic.deliver', 'basic.qos-ok', 'basic.recover-ok', 'confirm.select-ok'].concat(steps.length === 7 ? ['basic.deliver'] : []).sort())
    await is('!RabbitMQ has no queue or exchange with that name. RabbitMQ stopped at step 2 or just before it', 'commands', [['tx.select', {}], ['queue.purge', { queue: `${side}-nothing` }]])
    await is('!RabbitMQ has no command with that name, or Blasto sends it itself', 'command', 'channel.close', {})
    await is('!a field in this command has the wrong name or form', 'command', 'queue.purge', { color: 'green' })

    // The management API uses the same sign-in.
    const listed = await json('listQueues')
    assert(listed.some(({ name, type }) => name === diary && type === 'stream'))
    assert.equal((await json('read', '/api/overview')).rabbitmq_version.split('.').length, 3)
    assert.equal(JSON.parse(Buffer.from(await ask('bytes', '/api/whoami'), 'base64')).name, 'guest')
    await is('!RabbitMQ found nothing at this path', 'read', '/api/queues/%2F/nothing')

    // Sign in with other names, in other areas, over TLS.
    const at = (sign, port, area = '') => ({ ...plain, RABBITMQ_URL: `amqp${port === safe ? 's' : ''}://${sign}127.0.0.1:${port}${area}`, SSL_CERT_FILE: join(folder, 'signer.pem') })
    const sam = at(`${user}:${secret}@`, safe, '/tea%2Froom')
    assert.equal(await use(sam, 'publish', 'mine', 'Tea'), 'OK')
    assert.equal(await use(sam, 'get', 'mine'), 'Tea')
    assert.equal(await use(sam, 'deleteQueue', 'mine'), 'OK')
    assert.equal(await use(sam, 'publish', 'yours', 'Tea'), '!this RabbitMQ user may not do that')
    assert.match(await use(sam, 'listQueues'), /^!/)
    assert.equal(await use(at(`${user}:wrong@`, open), 'get', orders), '!RabbitMQ refused the user name or password')
    assert.equal(await use(at(`${user}:${secret}@`, open), 'get', orders), '!RabbitMQ has no area with that name, or this user may not open it')
    assert.equal(await use(at('', open, '/none'), 'get', orders), '!RabbitMQ has no area with that name, or this user may not open it')
    // A certificate from an unknown authority is refused.
    trust = undefined
    assert.match(await use({ ...sam, SSL_CERT_FILE: undefined }, 'get', 'mine'), /^!could not (make a safe connection|connect) to RabbitMQ$/)
    trust = readFileSync(join(folder, 'signer.pem'))
    // Show the server a certificate, to sign in with it or next to a password.
    const file = name => join(folder, name)
    const own = (name, sign = '') => ({ ...at(sign, safe, '/tea%2Froom'), RABBITMQ_CERTIFICATE: file(`${name}.pem`), RABBITMQ_CERTIFICATE_KEY: file(`${name}.key`) })
    if (side === 'native') {
      const both = { ...own('kitchen'), RABBITMQ_CERTIFICATE: readFileSync(file('kitchen.key'), 'utf8') + readFileSync(file('kitchen.pem'), 'utf8'), RABBITMQ_CERTIFICATE_KEY: '' }
      for (const env of [own('kitchen'), both, own('nobody', `${user}:${secret}@`)]) {
        assert.equal(await use(env, 'publish', 'mine', 'Tea'), 'OK')
        assert.equal(await use(env, 'get', 'mine'), 'Tea')
        assert.equal(await use(env, 'deleteQueue', 'mine'), 'OK')
      }
      for (const [env, wanted] of [
        [own('nobody'), '!RabbitMQ has no user for this certificate'],
        [own('kitchen', `${user}:wrong@`), '!RabbitMQ refused the user name or password'],
        [own('stranger'), '!RabbitMQ did not accept a certificate from this program'],
        [{ ...own('kitchen'), RABBITMQ_CERTIFICATE_KEY: '' }, '!missing environment variable RABBITMQ_CERTIFICATE_KEY'],
        [{ ...own('kitchen'), RABBITMQ_URL: `amqp://127.0.0.1:${open}` }, '!use amqps:// with a certificate'],
      ]) assert.equal(await use(env, 'get', 'mine'), wanted)
    } else {
      assert.equal(await use(own('kitchen'), 'get', 'mine'), '!a Worker cannot use its own certificate for RabbitMQ')
    }
    assert.equal(await use({}, 'get', orders), '!missing environment variable RABBITMQ_URL')
    assert.equal(await use({}, 'other', orders, 'Tea'), '!missing environment variable CAFE_RABBIT')
    for (const url of ['tea', 'http://127.0.0.1', 'amqp://', 'amqp://a b', 'amqp://127.0.0.1:0', 'amqp://127.0.0.1:99999', 'amqp://127.0.0.1/a/b', 'amqp://%zz@127.0.0.1', 'amqp://127.0.0.1/%ff']) {
      assert.equal(await use({ RABBITMQ_URL: url }, 'get', orders), '!write RABBITMQ_URL as amqps://user:password@host/area', url)
    }
    assert.match(await use({ RABBITMQ_URL: 'amqp://sam:secret@rabbit.example' }, 'get', orders), /^!use amqps:\/\//)
    const closed = await free()
    assert.equal(await use({ RABBITMQ_URL: `amqp://127.0.0.1:${closed}` }, 'get', orders), '!could not connect to RabbitMQ')

    // Other servers get a reason, and never an endless wait.
    const odd = async (wanted, reply) => {
      const strange = net.createServer(socket => { socket.on('error', () => {}); reply(socket) }).listen(0, '127.0.0.1')
      await new Promise(done => strange.on('listening', done))
      assert.equal(await use({ RABBITMQ_URL: `amqp://127.0.0.1:${strange.address().port}` }, 'get', orders), wanted)
      strange.close()
    }
    await odd('!the address did not answer like a RabbitMQ server', socket => socket.write('HTTP/1.1 400 Bad Request\r\n\r\n'))
    await odd('!the address did not answer like a RabbitMQ server', socket => socket.write(Buffer.from([1, 0, 0, 0, 0, 0, 4, 0, 10, 0, 10, 0xce])))

    // The older REST gateway still works for the two basic calls.
    const asked = []
    const gateway = http.createServer((request, reply) => {
      const parts = []
      request.on('data', part => parts.push(part)).on('end', () => {
        asked.push([request.method, request.url, Buffer.concat(parts).toString(), request.headers.authorization])
        reply.end(request.method === 'GET' ? 'Tea' : '')
      })
    }).listen(0, '127.0.0.1')
    await new Promise(done => gateway.on('listening', done))
    const old = { RABBITMQ_REST_URL: `http://127.0.0.1:${gateway.address().port}` }
    assert.equal(await use(old, 'publish', 'my orders', 'Tea'), 'OK')
    assert.equal(await use(old, 'get', 'my orders'), 'Tea')
    assert.deepEqual(asked, [['POST', '/queues/my%20orders/publish', 'Tea', undefined], ['GET', '/queues/my%20orders/get', '', undefined]])
    assert.match(await use(old, 'readMessages', 'orders'), /^!a REST gateway has only publish and get/)
    gateway.close()
    await is('OK', 'deleteQueue', orders)
  }
  // A web server gives back what a visit left open.
  writeFileSync(join(folder, 'shop.blasto'), `import { publish, take } from "blasto:rabbitmq";
@GET("/send") function send(): string { return publish("visits", "Tea") ?? "none"; }
@GET("/take") function hold(): string { return take("visits") ?? "none"; }
function main(): void {}
`)
  execFileSync(cli, ['build', 'shop.blasto', '--emit=server', '-o', 'shop'], { cwd: folder, stdio: 'pipe' })
  const shopPort = await free()
  const shop = spawn(join(folder, 'shop'), ['--port', String(shopPort)], { cwd: folder, env: plain, stdio: ['ignore', log, log] })
  try {
    const visit = async path => (await fetch(`http://127.0.0.1:${shopPort}${path}`)).text()
    for (let tries = 0; tries < 50; tries++) if (await visit('/send').then(() => true, () => false)) break; else await wait(100)
    for (let time = 0; time < 12; time++) assert.match(await visit('/take'), /Tea/, `visit ${time}`)
  } finally {
    shop.kill()
  }

  // The Worker gave back every connection, also after an error.
  assert(connected > 50)
  for (let tries = 0; tries < 20 && left; tries++) await wait(100)
  assert.equal(left, 0)
  console.log('RabbitMQ calls passed as a native program and as a Worker')
} catch (error) {
  console.error(readFileSync(join(folder, 'log'), 'utf8').slice(-3000))
  throw error
} finally {
  try { process.kill(-server.pid) } catch {}
  await stopped
  rmSync(folder, { recursive: true, force: true })
}
