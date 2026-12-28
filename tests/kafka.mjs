// Use two real Kafka servers from a native program and from a Worker.
// Usage: node tests/kafka.mjs <blasto> <folder of Kafka 4>
// Each server leads some partitions, so a call must ask the right one.
// It starts Kafka on this computer only. Kafka's own tools write and read some
// of the messages, so both sides must agree with them.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto'
import { mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const kafka = resolve(process.argv[3])
const folder = mkdtempSync(join(tmpdir(), 'blasto-kafka-'))
const calls = {
  produce: 'produce(a, b)', keyed: 'produce(a, b, { key: c, headers: "{\\"shop\\":\\"é\\"}" })', placed: 'produce(a, b, { partition: 1 })',
  small: 'produce(a, b, { compress: true })', smallMany: 'produceMany(a, b, { compress: true })', shaped: 'produceMany(a, b, { compressAs: c })',
  produceMany: 'produceMany(a, b)', consume: 'consume(a)', grouped: 'consume(a, { group: b })', few: 'consume(a, { group: b, limit: 2 })',
  readMessages: 'readMessages(a)', part: 'readMessages(a, { partition: 1 })', from: 'readMessages(a, { partition: 0, offset: b, limit: 2 })', first: 'readMessages(a, { offset: b })',
  look: 'readMessages(a, { group: b })', patient: 'consume(a, { group: b, waitMs: 3000 })', listTopics: 'listTopics()', describeTopic: 'describeTopic(a)',
  createTopic: 'createTopic(a)', wide: 'createTopic(a, { partitions: 3, copies: 1 })', copied: 'createTopic(a, { copies: 5 })', deleteTopic: 'deleteTopic(a)', setPartitions: 'setPartitions(a, 4)',
  getSettings: 'getSettings(a)', setSetting: 'setSetting(a, b, c)', listGroups: 'listGroups()', getOffsets: 'getOffsets(a)',
  saveOffset: 'saveOffset(a, b, c)', saveSecond: 'saveOffset(a, b, c, { partition: 1 })', deleteGroup: 'deleteGroup(a)', command: 'command(a, b)', there: 'command(a, b, { server: 1 })', other: 'command(a, b, { server: 2 })', nowhere: 'command(a, b, { server: 9 })',
  own: 'consume(a, { certificateEnv: "CAFE_CERTIFICATE", certificateKeyEnv: "CAFE_KEY" })',
  signed: 'consume(a, { userEnv: "CAFE_USER", passwordEnv: "CAFE_PASSWORD" })', token: 'consume(a, { accessTokenEnv: "CAFE_TOKEN" })',
  aws: 'consume(a, { awsRegionEnv: "AWS_REGION" })', mixed: 'consume(a, { awsRegionEnv: "AWS_REGION", accessTokenEnv: "CAFE_TOKEN" })',
}
const names = [...new Set(Object.values(calls).map(code => code.split('(')[0]))]
writeFileSync(join(folder, 'cafe.blasto'), `import { ${names.join(', ')} } from "blasto:kafka";
function main(action: string, a: string, b: string, c: string): void {
${Object.entries(calls).map(([name, code]) => `    if (action === "${name}") {
        if (const text = ${code}) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
    if (action === "often") {
        for (let time = 0; time < 6; time++) {
            if (const text = consume(a, { group: b })) { console.log(text); } else (const reason) { console.log("!" + reason); }
        }
    }
}
`)

// Read as one of several programs. It says what it read, and saves after each time.
writeFileSync(join(folder, 'shared.blasto'), `import { joinGroup, next, nextFull, done, close, consume, command } from "blasto:kafka";
function round(reader: string, full: boolean, save: boolean): void {
    if (full) {
        if (const list = nextFull(reader)) { console.log(list); } else (const reason) { console.log("!" + reason); }
    } else {
        if (const list = next(reader)) { console.log(list); } else (const reason) { console.log("!" + reason); }
    }
    if (save) {
        if (const said = done(reader)) { console.log(said); } else (const reason) { console.log("!" + reason); }
    }
}
function main(way: string, group: string, topics: string, rounds: string): void {
    if (const reader = joinGroup(group, topics, { limit: 5, waitMs: 1000, workMs: 6000 })) {
        if (way === "late") {
            round(reader, true, false);
            // Work for longer than workMs.
            if (const none = consume("quiet", { waitMs: 9000 })) { console.log(none); } else (const reason) { console.log("!" + reason); }
            if (const said = done(reader)) { console.log(said); } else (const reason) { console.log("!" + reason); }
            round(reader, true, true);
        } else if (way === "expire") {
            round(reader, false, true);
            // Kafka deletes messages that this reader has not seen yet.
            if (const said = command("DeleteRecords", \`{"timeoutMs":9000,"topics":[{"name":"\${rounds}","partitions":[{"partitionIndex":0,"offset":8}]}]}\`)) { console.log("deleted"); } else (const reason) { console.log("!" + reason); }
            round(reader, false, true);
        } else {
            if (const second = joinGroup(group, topics, { urlEnv: "KAFKA_BROKERS" })) { console.log(second); } else (const reason) { console.log("!" + reason); }
            for (let time = 0; time < rounds.length; time++) {
                round(reader, way !== "text", way !== "forget");
            }
        }
        if (const said = close(reader)) { console.log(said); } else (const reason) { console.log("!" + reason); }
        if (const said = next(reader)) { console.log(said); } else (const reason) { console.log("!" + reason); }
    } else (const reason) { console.log("!" + reason); }
}
`)

// A web page that never says goodbye to the group.
writeFileSync(join(folder, 'leaver.blasto'), `import { joinGroup, next } from "blasto:kafka";
@GET("/read", "list")
function read(): string { return next(joinGroup("leaving staff", "[\\"leaving\\"]", { limit: 1, waitMs: 1000 }) ?? "") ?? "failed"; }
function main(): void {}
`)

// Stand in for the sockets of a Worker, with the same methods.
let trust
let connected = 0
globalThis.blastoTestConnect = ({ hostname, port }, options) => {
  connected++
  // A server that never answers.
  if (hostname === 'silent.test') {
    const wait = new Promise(() => {})
    return { readable: new ReadableStream(), writable: new WritableStream(), closed: wait, opened: wait, close: async () => {} }
  }
  const socket = options.secureTransport === 'on' ? tls.connect({ host: hostname, port, ca: trust }) : net.connect(port, hostname)
  socket.on('error', () => {})
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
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
const control = await free()
const ports = [[await free(), await free(), await free(), await free(), await free(), await free()], [await free(), await free(), await free(), await free(), await free(), await free()]]
const [open, signed, safe, strict] = ports[0]
const password = 'pa"ss,=é'
const certificate = (name, ...extra) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
  '-subj', `/CN=${name}`, '-keyout', `${name}.key`, '-out', `${name}.pem`, ...extra], { cwd: folder, stdio: 'ignore' })
certificate('signer')
certificate('kafka', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-addext', 'basicConstraints=critical,CA:FALSE')
trust = readFileSync(join(folder, 'signer.pem'))
// A program with its own certificate, and one that Kafka does not know.
const client = ['-addext', 'basicConstraints=critical,CA:FALSE', '-addext', 'extendedKeyUsage=clientAuth']
certificate('sam', '-CA', 'signer.pem', '-CAkey', 'signer.key', ...client)
certificate('stranger', ...client)
writeFileSync(join(folder, 'both.pem'), readFileSync(join(folder, 'kafka.key'), 'utf8') + readFileSync(join(folder, 'kafka.pem'), 'utf8'))
const login = 'org.apache.kafka.common.security'
ports.forEach(([open, signed, safe, strict, behind, front], at) => writeFileSync(join(folder, `server${at}.properties`), `
process.roles=${at ? 'broker' : 'broker,controller'}
node.id=${at + 1}
controller.quorum.voters=1@127.0.0.1:${control}
controller.listener.names=CONTROLLER
inter.broker.listener.name=OPEN
listeners=OPEN://127.0.0.1:${open},SIGNED://127.0.0.1:${signed},SAFE://127.0.0.1:${safe},STRICT://127.0.0.1:${strict},BEHIND://127.0.0.1:${behind}${at ? '' : `,CONTROLLER://127.0.0.1:${control}`}
advertised.listeners=OPEN://127.0.0.1:${open},SIGNED://127.0.0.1:${signed},SAFE://127.0.0.1:${safe},STRICT://127.0.0.1:${strict},BEHIND://127.0.0.1:${front}
listener.security.protocol.map=OPEN:PLAINTEXT,SIGNED:SASL_PLAINTEXT,SAFE:SASL_SSL,STRICT:SSL,BEHIND:PLAINTEXT,CONTROLLER:PLAINTEXT
listener.name.signed.sasl.enabled.mechanisms=SCRAM-SHA-512,PLAIN
listener.name.signed.scram-sha-512.sasl.jaas.config=${login}.scram.ScramLoginModule required;
listener.name.signed.plain.sasl.jaas.config=${login}.plain.PlainLoginModule required user_plain="plain-secret";
listener.name.safe.sasl.enabled.mechanisms=SCRAM-SHA-256,OAUTHBEARER
listener.name.safe.scram-sha-256.sasl.jaas.config=${login}.scram.ScramLoginModule required;
listener.name.safe.oauthbearer.sasl.jaas.config=${login}.oauthbearer.OAuthBearerLoginModule required unsecuredLoginStringClaim_sub="cafe";
listener.name.safe.ssl.keystore.type=PEM
listener.name.safe.ssl.keystore.location=${join(folder, 'both.pem')}
listener.name.strict.ssl.keystore.type=PEM
listener.name.strict.ssl.keystore.location=${join(folder, 'both.pem')}
listener.name.strict.ssl.truststore.type=PEM
listener.name.strict.ssl.truststore.location=${join(folder, 'signer.pem')}
listener.name.strict.ssl.client.auth=required
log.dirs=${join(folder, `data${at}`)}
num.partitions=1
offsets.topic.replication.factor=1
offsets.topic.num.partitions=3
transaction.state.log.replication.factor=1
transaction.state.log.min.isr=1
transaction.state.log.num.partitions=3
group.initial.rebalance.delay.ms=0
`))
// Kafka itself does not know an AWS key. A door in front of each server checks it
// the way Amazon does, and then lets everything through.
const aws = { AWS_ACCESS_KEY_ID: 'PRACTICEID', AWS_SECRET_ACCESS_KEY: 'practice/secret+key' }
let session = ''
let problem
const hash = text => createHash('sha256').update(text).digest('hex')
const allowed = said => {
  const token = /^n,,\x01auth=Bearer ([\w-]+)\x01\x01$/.exec(said)[1]
  const url = new URL(Buffer.from(token, 'base64url').toString())
  assert.equal(url.host, 'kafka.eu-west-1.amazonaws.com')
  const [, query, signature] = /^\?(.+)&X-Amz-Signature=([0-9a-f]{64})&User-Agent=blasto$/.exec(url.search)
  const read = name => url.searchParams.get(name)
  const time = read('X-Amz-Date')
  assert(Math.abs(Date.parse(time.replace(/(....)(..)(..)T(..)(..)(..)Z/, '$1-$2-$3T$4:$5:$6Z')) - Date.now()) < 60000)
  const scope = `${time.slice(0, 8)}/eu-west-1/kafka-cluster/aws4_request`
  const fields = { Action: 'kafka-cluster:Connect', 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${aws.AWS_ACCESS_KEY_ID}/${scope}`,
    'X-Amz-Date': time, 'X-Amz-Expires': '900', ...session && { 'X-Amz-Security-Token': session }, 'X-Amz-SignedHeaders': 'host' }
  const safe = text => encodeURIComponent(text).replace(/[!'()*]/g, letter => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`)
  assert.equal(query, Object.entries(fields).map(([name, value]) => `${name}=${safe(value)}`).join('&'))
  const text = `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(`GET\n/\n${query}\nhost:${url.host}\n\nhost\n${hash('')}`)}`
  const key = scope.split('/').reduce((key, part) => createHmac('sha256', key).update(part).digest(), `AWS4${aws.AWS_SECRET_ACCESS_KEY}`)
  return createHmac('sha256', key).update(text).digest('hex') === signature
}
const doors = await Promise.all(ports.map(([, , , , behind, front]) => new Promise(done => {
  const door = net.createServer(socket => {
    socket.on('error', () => {})
    let held = Buffer.alloc(0)
    const listen = data => {
      held = Buffer.concat([held, data])
      if (held.length < 4 || held.length < held.readInt32BE(0) + 4) return
      const frame = held.subarray(4, held.readInt32BE(0) + 4)
      held = held.subarray(frame.length + 4)
      const body = frame.subarray(10 + frame.readInt16BE(8))
      const answer = (...parts) => {
        const all = Buffer.concat([frame.subarray(4, 8), ...parts])
        const size = Buffer.alloc(4)
        size.writeInt32BE(all.length)
        socket.write(Buffer.concat([size, all]))
      }
      try {
        if (frame.readInt16BE(0) === 17) {
          assert.equal(body.toString('utf8', 2), 'OAUTHBEARER')
          return answer(Buffer.from([0, 0, 0, 0, 0, 1, 0, 11]), Buffer.from('OAUTHBEARER'))
        }
        assert.equal(frame.readInt16BE(0), 36)
        if (!allowed(body.toString('utf8', 4))) return answer(Buffer.from([0, 58, 255, 255, 0, 0, 0, 0]))
        answer(Buffer.from([0, 0, 255, 255, 0, 0, 0, 0]))
      } catch (error) {
        problem = error
        return socket.destroy()
      }
      socket.off('data', listen)
      const inside = net.connect(behind, '127.0.0.1')
      inside.on('error', () => socket.destroy())
      if (held.length) inside.write(held)
      socket.pipe(inside).pipe(socket)
    }
    socket.on('data', listen)
  }).listen(front, '127.0.0.1', () => done(door))
})))
const java = (heap, ...args) => [`-Xmx${heap}`, '-cp', join(kafka, 'libs', '*'), ...args]
const tool = (main, args, input = '') => new Promise((done, fail) => {
  const child = execFile('java', java('256m', main, ...args), { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem.slice(0, 2000) + out.slice(0, 2000))) : done(out))
  child.stdin.end(input)
})
await Promise.all([0, 1].map(at => tool('kafka.tools.StorageTool', ['format', '-t', 'MkU3OEVBNTcwNTJENDM2Qg', '-c', `server${at}.properties`])))
const log = openSync(join(folder, 'log'), 'w')
const servers = [0, 1].map(at => spawn('java', java('512m', 'kafka.Kafka', `server${at}.properties`), { cwd: folder, stdio: ['ignore', log, log] }))
const stopped = Promise.all(servers.map(server => new Promise(done => server.on('exit', done))))
try {
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'cafe.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([build('-o', 'cafe'), build('--emit=worker-module', '-o', 'worker')])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const text = value => typeof value === 'string' ? value : JSON.stringify(value)
  const pad = args => [...args.map(text), '', '', ''].slice(0, 4)
  const sides = {
    native: (env, ...args) => new Promise((done, fail) => execFile(join(folder, 'cafe'), pad(args), { env, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.slice(0, -1)))),
    worker: async (env, ...args) => (await run(program, pad(args), env)).replace(/\n$/, ''),
  }
  const plain = { KAFKA_BROKERS: `127.0.0.1:${open}` }
  let said
  for (let tries = 0; tries < 60; tries++) {
    said = await sides.native(plain, 'command', 'DescribeCluster', {})
    if (!said.startsWith('!') && JSON.parse(said).brokers.length === 2) break
    assert(servers.every(server => server.exitCode === null), 'Kafka stopped')
    await wait(500)
  }
  assert.equal(await sides.native(plain, 'listTopics'), '[]')
  // Kafka accepts only plain letters in such a name, but any in a password.
  const upsertions = [[1, 'sha256', 32], [2, 'sha512', 64]].map(([mechanism, hash, size]) => {
    const salt = randomBytes(16)
    return { name: 'sam,=', mechanism, iterations: 4096, salt: salt.toString('base64'), saltedPassword: pbkdf2Sync(password, salt, 4096, size, hash).toString('base64') }
  })
  for (const upsertion of upsertions) {
    const added = JSON.parse(await sides.native(plain, 'command', 'AlterUserScramCredentials', { deletions: [], upsertions: [upsertion] }))
    assert.equal(added.results[0].errorCode, 0)
  }

  for (const [side, use] of Object.entries(sides)) {
    const ask = (...args) => use(plain, ...args)
    // A Worker goes on to the next server when the first one stays silent.
    const patient = side === 'worker' ? use({ KAFKA_BROKERS: `silent.test:9092,${plain.KAFKA_BROKERS}` }, 'command', 'DescribeCluster', '{}') : null
    const is = async (wanted, ...args) => {
      const said = await ask(...args)
      const what = `${side}: ${args.map(text).join(' ').slice(0, 300)}`
      if (wanted instanceof RegExp) assert.match(said, wanted, what)
      else assert.equal(said, text(wanted), what)
    }
    const json = async (...args) => JSON.parse(await ask(...args))
    const topic = `${side}-orders`
    const group = `${side} "kitchen"`

    // The first message makes the topic, as with Kafka's own tools.
    await is('OK', 'produce', topic, 'Tea "hot" ☕')
    await is([{ partition: 0, offset: 1 }, { partition: 0, offset: 2 }, { partition: 0, offset: 3 }], 'produceMany', topic,
      ['Pie', { value: null, key: 'gone' }, { valueBase64: 'AP8=', headers: { a: null }, timestamp: 5 }])
    const all = await json('readMessages', topic)
    assert(Math.abs(all[0].timestamp - Date.now()) < 60000)
    assert.deepEqual(all.map(({ timestamp, ...rest }) => rest), [
      { partition: 0, offset: 0, key: null, value: 'Tea "hot" ☕', headers: {} }, { partition: 0, offset: 1, key: null, value: 'Pie', headers: {} },
      { partition: 0, offset: 2, key: 'gone', value: null, headers: {} }, { partition: 0, offset: 3, key: null, valueBase64: 'AP8=', headers: { a: null } },
    ])
    assert.equal(all[3].timestamp, 5)
    await is('!the reply is not UTF-8 text', 'consume', topic)
    assert.deepEqual((await json('from', topic, '1')).map(({ offset }) => offset), [1, 2])
    assert.deepEqual((await json('first', topic, '3')).map(({ offset }) => offset), [3])
    await is('[]', 'first', topic, '4')
    await is('!this topic has no message at that offset', 'first', topic, '99')
    await is('!write the offset as a whole number in quotes, such as "42"', 'first', topic, '-1')

    // A group remembers its place. Reading without saving does not move it.
    const lunch = `${side}-lunch`
    await is('OK', 'wide', lunch)
    await is('!a topic with that name already exists', 'createTopic', lunch)
    await is('!Kafka does not have enough servers for that many copies', 'copied', `${side}-many`)
    await is('!use a topic name of letters, digits, dots, dashes and underscores', 'createTopic', 'a b')
    assert.equal((await json('produceMany', lunch, ['a', 'b', 'c'])).length, 3)
    assert.equal((await json('look', lunch, group)).length, 3)
    await is(['a', 'b'], 'few', lunch, group)
    await is(['c'], 'grouped', lunch, group)
    await is('[]', 'grouped', lunch, group)
    const late = ask('patient', lunch, group)
    await wait(700)
    await is('OK', 'placed', lunch, 'd')
    assert.equal(await late, '["d"]')
    assert.equal((await json('part', lunch)).at(-1).value, 'd')
    assert((await json('listGroups')).includes(group))
    const places = await json('getOffsets', group)
    assert.deepEqual(places.map(({ topic, partition }) => [topic, partition]), [0, 1, 2].map(part => [lunch, part]))
    assert.equal(places.reduce((all, { offset }) => all + offset, 0), 4)
    await is('OK', 'saveSecond', group, lunch, '0')
    assert.equal(JSON.parse(await ask('look', lunch, group)).at(-1).value, 'd')
    await is('OK', 'deleteGroup', group)
    await is('!Kafka has no group with that name', 'deleteGroup', group)
    await is('[]', 'getOffsets', group)

    // Topics can be changed and described.
    await is('OK', 'setPartitions', lunch)
    await is('!use a larger number of partitions, up to what Kafka allows', 'setPartitions', lunch)
    const parts = await json('describeTopic', lunch)
    assert.deepEqual(parts.map(({ partition, first }) => [partition, first]), [0, 1, 2, 3].map(part => [part, 0]))
    assert(parts.every(({ leader, copies }) => copies.length === 1 && copies[0] === leader))
    assert.deepEqual([...new Set(parts.map(({ leader }) => leader))].sort(), [1, 2])
    assert.equal(parts.reduce((all, { next }) => all + next, 0), 4)
    await is('OK', 'setSetting', lunch, 'retention.ms', '1000')
    assert.equal((await json('getSettings', lunch))['retention.ms'], '1000')
    await is('OK', 'setSetting', lunch, 'retention.ms', '')
    assert.equal((await json('getSettings', lunch))['retention.ms'], '604800000')
    await is('!Kafka does not accept that setting', 'setSetting', lunch, 'tea', 'hot')
    for (const call of ['consume', 'describeTopic', 'getSettings', 'deleteTopic']) {
      await is('!Kafka has no topic with that name, or no partition with that number', call, `${side}-none`)
    }

    // The same key lands where Kafka's own Java client puts it.
    const keys = Array.from({ length: 40 }, (_, n) => `customer-${n}-é`.slice(0, 5 + n % 13) + n)
    const spread = `${side}-spread`
    await is('OK', 'wide', spread)
    const mine = await json('produceMany', spread, keys.map(key => ({ key, value: 'mine' })))
    const at = ['--bootstrap-server', plain.KAFKA_BROKERS]
    await tool('org.apache.kafka.tools.ConsoleProducer', [...at, '--topic', spread, '--reader-property', 'parse.key=true', '--reader-property', 'key.separator=|'], keys.map(key => `${key}|theirs\n`).join(''))
    const theirs = (await json('readMessages', spread)).filter(({ value }) => value === 'theirs')
    assert.deepEqual(keys.map(key => theirs.find(item => item.key === key)?.partition), mine.map(({ partition }) => partition))
    // The Java client can read a message with a key and a header.
    await is('OK', 'keyed', `${side}-java`, 'Mint tea', 'k1')
    const read = await tool('org.apache.kafka.tools.consumer.ConsoleConsumer', [...at, '--topic', `${side}-java`, '--from-beginning', '--max-messages', '1',
      '--formatter-property', 'print.key=true', '--formatter-property', 'print.headers=true', '--formatter-property', 'print.offset=true'])
    assert.equal(read.trim().split('\n').at(-1), 'Offset:0\tshop:é\tk1\tMint tea')

    // Every request works by name. This one saves four messages, and undoes two.
    const books = `${side}-books`
    await is('OK', 'createTopic', books)
    // Code 51 means that the last transaction is still ending. With 14 to 16
    // the server is still getting ready for its first one. Codes 3 and 6 mean
    // that the server has not yet heard of the new topic, or that it leads it.
    const ready = async (code, ...args) => {
      for (let tries = 0; ; tries++) {
        const reply = await json('command', ...args)
        if (tries === 200 || ![3, 6, 14, 15, 16, 51].includes(code(reply))) return reply
        await wait(100)
      }
    }
    const pay = async (value, sequence, committed) => {
      const { producerId, producerEpoch, errorCode } = await ready(reply => reply.errorCode, 'InitProducerId', { transactionalId: `${side}-pay`, transactionTimeoutMs: 60000, producerId: -1, producerEpoch: -1 })
      assert.equal(errorCode, 0)
      const id = { v3AndBelowTransactionalId: `${side}-pay`, v3AndBelowProducerId: producerId, v3AndBelowProducerEpoch: producerEpoch }
      const added = await ready(reply => reply.resultsByTopicV3AndBelow[0].resultsByPartition[0].partitionErrorCode, 'AddPartitionsToTxn', { ...id, v3AndBelowTopics: [{ name: books, partitions: [0] }] })
      assert.equal(added.resultsByTopicV3AndBelow[0].resultsByPartition[0].partitionErrorCode, 0)
      for (const baseSequence of [0, 1]) {
        const sent = await ready(reply => reply.responses[0].partitionResponses[0].errorCode, 'Produce', { transactionalId: `${side}-pay`, acks: -1, timeoutMs: 5000, topicData: [{ name: books, partitionData: [{ index: 0,
          records: { producerId, producerEpoch, baseSequence, transactional: true, messages: [value + baseSequence] } }] }] })
        assert.equal(sent.responses[0].partitionResponses[0].errorCode, 0)
      }
      assert.equal((await json('command', 'EndTxn', { transactionalId: `${side}-pay`, producerId, producerEpoch, committed })).errorCode, 0)
    }
    await pay('undone', 1, false)
    await pay('paid', 2, true)
    await is('OK', 'produce', books, 'after')
    for (let tries = 0; tries < 20 && (await ask('consume', books)) !== '["paid0","paid1","after"]'; tries++) await wait(200)
    await is(['paid0', 'paid1', 'after'], 'consume', books)
    // This starts in the middle of the undone transaction.
    assert.deepEqual((await json('first', books, '1')).map(({ value }) => value), ['paid0', 'paid1', 'after'])
    await is(['paid0', 'paid1'], 'few', books, group)
    await is(['after'], 'few', books, group)
    // The steps inside a function do not use up the 20 calls of a Worker.
    await is(Array(6).fill('[]').join('\n'), 'often', books, group)
    if (patient) assert.equal(JSON.parse(await patient).brokers.length, 2)
    const cluster = await json('command', 'DescribeCluster', {})
    assert.deepEqual(cluster.brokers.map(({ port }) => port).sort(), ports.map(([open]) => open).sort())
    assert.equal((await json('there', 'ApiVersions', {})).errorCode, 0)
    await is('!Kafka has no server with that number', 'nowhere', 'ApiVersions', {})
    await is('!this request has no field with that name, or this Kafka server is too old for it', 'command', 'DescribeCluster', { tea: 1 })
    await is('!a value in this request has the wrong form', 'command', 'Metadata', { topics: 'tea' })
    const raw = await json('command', 'Fetch', { maxWaitMs: 0, minBytes: 1, topics: [{ topic, partitions: [{ partition: 0, fetchOffset: 0, partitionMaxBytes: 1000000 }] }] })
    assert.equal(raw.responses[0].partitions[0].records.map(({ value }) => value)[1], 'Pie')
    // Only isolation level 1 leaves the undone transaction out.
    for (const [isolationLevel, wanted] of [[0, ['undone0', 'undone1', 'paid0', 'paid1', 'after']], [1, ['paid0', 'paid1', 'after']]]) {
      const { responses } = await json('command', 'Fetch', { maxWaitMs: 0, minBytes: 1, isolationLevel, topics: [{ topic: books, partitions: [{ partition: 0, fetchOffset: 0, partitionMaxBytes: 1000000 }] }] })
      assert.deepEqual(responses[0].partitions[0].records.map(({ value }) => value), wanted)
    }

    // Several servers can hold one topic. Each partition has its own leader.
    for (const { partition, first, next } of await json('describeTopic', lunch)) {
      const [reply] = (await json('command', 'DeleteRecords', { timeoutMs: 5000, topics: [{ name: lunch, partitions: [{ partitionIndex: partition, offset: next }] }] })).topics
      assert.deepEqual([reply.partitions[0].errorCode, reply.partitions[0].lowWatermark - first], [0, next - first])
    }
    await is('[]', 'consume', lunch)

    // Large topics come in pieces that a group can follow.
    const big = `${side}-big`
    const long = Array.from({ length: 14 }, (_, at) => String(at % 10).repeat(100000))
    for (const value of long) await is('OK', 'produce', big, value)
    const pieces = []
    for (let more = await json('grouped', big, group); more.length; more = await json('grouped', big, group)) pieces.push(more)
    assert.deepEqual(pieces.flat(), long)
    assert(pieces.length > 1)
    await is('OK', 'setSetting', big, 'max.message.bytes', '1000')
    // Kafka answers first and uses the new setting a moment later.
    for (let tries = 0; tries < 50 && await ask('produce', big, long[0]) === 'OK'; tries++) await new Promise(done => setTimeout(done, 100))
    await is('!the message is larger than Kafka allows', 'produce', big, long[0])
    await is('OK', 'deleteTopic', big)
  }

  const long = 'Tea and pie. '.repeat(5000)
  // Kafka's own client packs messages in four ways. Both sides open them all.
  const lines = Array.from({ length: 3000 }, (_, at) => `order ${at} ${'tea '.repeat(at % 9)}${(at * 7919).toString(36)}`)
  await Promise.all(['gzip', 'snappy', 'lz4', 'zstd'].map(async kind => {
    await tool('org.apache.kafka.tools.ConsoleProducer', ['--bootstrap-server', plain.KAFKA_BROKERS, '--topic', kind, '--compression-codec', kind], lines.join('\n') + '\n')
    for (const [side, use] of Object.entries(sides)) assert.equal(await use(plain, 'consume', kind), JSON.stringify(lines), `${side} ${kind}`)
  }))

  // The other way around, Kafka opens what Blasto made smaller. A topic with
  // another form has to open the messages to change them.
  await Promise.all(Object.entries(sides).map(async ([side, use]) => {
    const [small, large, changed] = ['small', 'large', 'changed'].map(name => `${side}-${name}`)
    const few = lines.slice(0, 1000)
    const list = few.map((value, at) => ({ value, key: `table-${at % 5}` }))
    assert.equal(await use(plain, 'createTopic', changed), 'OK')
    assert.equal(await use(plain, 'setSetting', changed, 'compression.type', 'zstd'), 'OK')
    for (const [action, topic] of [['smallMany', small], ['produceMany', large], ['smallMany', changed]]) {
      const places = JSON.parse(await use(plain, action, topic, list))
      assert.deepEqual(places.map(({ offset }) => offset), few.map((_, at) => at))
      assert.equal(await use(plain, 'consume', topic), JSON.stringify(few), topic)
      const said = await tool('org.apache.kafka.tools.consumer.ConsoleConsumer', ['--bootstrap-server', plain.KAFKA_BROKERS, '--topic', topic, '--from-beginning', '--max-messages', String(few.length), '--timeout-ms', '30000'])
      assert.deepEqual(said.trimEnd().split('\n'), few, topic)
    }
    assert.equal(await use(plain, 'small', small, long), 'OK')
    assert.equal(JSON.parse(await use(plain, 'first', small, String(few.length)))[0].value, long)
    // Kafka tells how much room each topic takes.
    const rooms = await Promise.all(['there', 'other'].map(async server => JSON.parse(await use(plain, server, 'DescribeLogDirs', { topics: null })).results))
    const size = topic => rooms.flat().flatMap(({ topics }) => topics).find(({ name }) => name === topic).partitions[0].partitionSize
    assert(size(small) * 2 < size(large), `${size(small)} and ${size(large)}`)
    // The other forms too. Kafka's own tool opens each one, and the server
    // opens it as well when the topic keeps its messages in another form.
    await Promise.all(['snappy', 'lz4', 'zstd'].map(async form => {
      const [same, other] = [`${side}-${form}`, `${side}-${form}-gzip`]
      assert.equal(await use(plain, 'createTopic', other), 'OK')
      assert.equal(await use(plain, 'setSetting', other, 'compression.type', 'gzip'), 'OK')
      for (const topic of [same, other]) {
        assert.equal(JSON.parse(await use(plain, 'shaped', topic, list, form)).length, few.length)
        const said = await tool('org.apache.kafka.tools.consumer.ConsoleConsumer', ['--bootstrap-server', plain.KAFKA_BROKERS, '--topic', topic, '--from-beginning', '--max-messages', String(few.length), '--timeout-ms', '30000'])
        assert.deepEqual(said.trimEnd().split('\n'), few, topic)
      }
      // Kafka keeps the bytes as they came, so their size shows the form.
      // Longer than one block of snappy and lz4.
      const longer = long + long.slice(0, 50000)
      const [found] = (await Promise.all(['there', 'other'].map(async server => JSON.parse(await use(plain, server, 'DescribeLogDirs', { topics: null })).results))).flat().flatMap(({ topics }) => topics).filter(({ name }) => name === same)
      assert(found.partitions[0].partitionSize * 1.5 < size(large), `${form} ${found.partitions[0].partitionSize}`)
      assert.equal(await use(plain, 'shaped', same, [longer], form), JSON.stringify([{ partition: 0, offset: few.length }]))
      const back = await tool('org.apache.kafka.tools.consumer.ConsoleConsumer', ['--bootstrap-server', plain.KAFKA_BROKERS, '--topic', same, '--partition', '0', '--offset', String(few.length), '--max-messages', '1', '--timeout-ms', '30000'])
      assert.equal(back.replace(/\n$/, ''), longer)
    }))
    assert.equal(await use(plain, 'shaped', small, ['Tea'], 'zip'), '!compressAs can be gzip, snappy, lz4 or zstd')
  }))

  // Sign in with a password in three ways, or with a token.
  const name = { KAFKA_USER: 'sam,=', KAFKA_PASSWORD: password }
  const encrypted = `kafka+ssl://127.0.0.1:${safe}`
  const token = [{ alg: 'none' }, { sub: 'cafe', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 }].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.'
  const certificateFile = { SSL_CERT_FILE: join(folder, 'signer.pem') }
  const wrong = '!Kafka refused the user name or password'
  for (const [side, use] of Object.entries(sides)) {
    const words = side === 'native' ? 'native-java' : 'worker-java'
    const good = '["Mint tea"]'
    const signs = { KAFKA_BROKERS: `localhost:1, 127.0.0.1:${signed}` }
    for (const [env, action, wanted] of [
      [{ ...signs, ...name }, 'consume', good],
      [{ ...signs, ...name, KAFKA_PASSWORD: 'wrong-secret' }, 'consume', wrong],
      [{ ...signs, KAFKA_USER: 'nobody', KAFKA_PASSWORD: password }, 'consume', wrong],
      [{ ...signs, ...name, KAFKA_PASSWORD: '' }, 'consume', '!missing environment variable KAFKA_PASSWORD'],
      [{ ...signs, ...name, KAFKA_PASSWORD: 'two\nlines' }, 'consume', '!write the user name, password and access token on one line'],
      [signs, 'consume', /^!(the Kafka call failed|could not connect to Kafka)$/],
      [signs, 'signed', '!missing environment variable CAFE_USER'],
      [{ ...signs, CAFE_USER: name.KAFKA_USER, CAFE_PASSWORD: password }, 'signed', good],
      [{ ...signs, CAFE_TOKEN: token }, 'token', '!Kafka does not accept an access token'],
      [{ ...certificateFile, ...name, KAFKA_BROKERS: encrypted }, 'consume', good],
      [{ ...certificateFile, ...name, KAFKA_BROKERS: encrypted, KAFKA_PASSWORD: 'wrong-secret' }, 'consume', wrong],
      [{ ...certificateFile, KAFKA_BROKERS: encrypted, CAFE_TOKEN: token }, 'token', good],
      [{ ...certificateFile, KAFKA_BROKERS: encrypted, CAFE_TOKEN: 'wrong-secret' }, 'token', '!Kafka refused the access token'],
      [{ ...certificateFile, KAFKA_BROKERS: encrypted }, 'token', '!missing environment variable CAFE_TOKEN'],
      [{}, 'consume', '!missing environment variable KAFKA_BROKERS'],
      [{ KAFKA_BROKERS: 'http://cafe.test' }, 'consume', '!write KAFKA_BROKERS as host:9092, with commas between several servers'],
      [{ KAFKA_BROKERS: `127.0.0.1:${await free()}` }, 'consume', '!could not connect to Kafka'],
    ]) {
      const said = await use(env, action, words)
      if (wanted instanceof RegExp) assert.match(said, wanted, `${side} ${action}`)
      else assert.equal(said, wanted, `${side} ${action} ${JSON.stringify(env)}`)
      assert(!said.includes('secret'))
    }
  }
  // Several programs share a group.
  const buildShared = (file, ...args) => new Promise((done, fail) => execFile(cli, ['build', file, ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([buildShared('shared.blasto', '-o', 'shared'), buildShared('shared.blasto', '--emit=worker-module', '-o', 'shared-worker')])
  const { run: runShared } = await import(pathToFileURL(join(folder, 'shared-worker/host.mjs')))
  const sharedProgram = await WebAssembly.compile(readFileSync(join(folder, 'shared-worker/program.wasm')))
  // One letter for each time to read.
  const turns = ([way, group, topics, count]) => [way, group, topics, way === 'expire' ? count : 'x'.repeat(count)]
  const readers = {
    native: (...args) => new Promise((done, fail) => execFile(join(folder, 'shared'), turns(args), { env: plain, maxBuffer: 1 << 24 }, (error, out, problem) => error ? fail(new Error(problem)) : done(out.trimEnd().split('\n')))),
    worker: async (...args) => (await runShared(sharedProgram, turns(args), plain)).trimEnd().split('\n'),
  }
  const twice = '!this program already reads for that group. Close that reader first'
  const left = ['OK', '!this reader is closed']
  assert.equal(await sides.native(plain, 'createTopic', 'quiet'), 'OK')
  const send = (topic, list) => sides.native(plain, 'produceMany', topic, list.map(([partition, value]) => ({ partition, value })))
  const values = lines => lines.filter(line => line.startsWith('[')).flatMap(line => JSON.parse(line)).map(item => item.value)
  await Promise.all(Object.entries(readers).map(async ([side, read]) => {
    const [topic, more, group] = [`${side}-shared`, `${side}-more`, `${side} staff`]
    assert.equal(await sides.native(plain, 'wide', topic), 'OK')
    assert.equal(await sides.native(plain, 'createTopic', more), 'OK')
    await send(topic, [0, 1, 2].flatMap(part => [1, 2, 3].map(number => [part, `${part}.${number}`])))
    await send(more, [[0, 'more']])
    const both = JSON.stringify([topic, more])
    // Without done, the same messages come again. One reader gets everything.
    const first = await read('forget', group, both, '4')
    assert.equal(first[0], twice)
    assert.deepEqual(first.slice(-2), left)
    const all = ['0.1', '0.2', '0.3', '1.1', '1.2', '1.3', '2.1', '2.2', '2.3', 'more']
    assert.deepEqual(values(first).sort(), all, side + first.join('|'))
    const item = JSON.parse(first[1])[0]
    assert.deepEqual(Object.keys(item).slice(0, 3), ['topic', 'partition', 'offset'])
    const second = await read('all', group, both, '4')
    assert.deepEqual(values(second).sort(), all, side + second.join('|'))
    assert(!second.some(line => line.startsWith('!') && !left.includes(line) && line !== twice), second.join())
    assert.deepEqual(values(await read('all', group, both, '1')), [])
    // Text needs next, and anything else needs nextFull.
    await send(more, [[0, 'plain']])
    assert.deepEqual((await read('text', group, both, '1')).slice(1), ['["plain"]', 'OK', ...left])
    assert.match(await sides.native(plain, 'produceMany', more, [{ valueBase64: 'AP8=' }]), /offset/)
    assert.deepEqual((await read('text', group, both, '1')).slice(1), ['!a message is a file, not text. Read it with nextFull', 'OK', ...left])
    assert.equal(JSON.parse((await read('all', group, both, '1'))[1])[0].valueBase64, 'AP8=')
    // A program that works for too long loses its share, and reads again.
    await send(more, [[0, 'slow']])
    const late = await read('late', group, JSON.stringify([more]), '')
    assert.equal(late[2], '!another reader may have these messages now. Read again with next', late.join())
    assert.equal(JSON.parse(late[0])[0].value, 'slow')
    assert.equal(late[3], late[0])
    assert.equal(late[4], 'OK')
    // Old messages can be gone before a reader gets to them.
    const old = `${side}-old`
    assert.equal(await sides.native(plain, 'createTopic', old), 'OK')
    await send(old, Array.from({ length: 10 }, (_, at) => [0, `old ${at}`]))
    assert.deepEqual(await read('expire', group, JSON.stringify([old]), old), ['["old 0","old 1","old 2","old 3","old 4"]', 'OK', 'deleted', '["old 8","old 9"]', 'OK', ...left])
    // A message that is too long to show stays where it is.
    const long = `${side}-long`
    assert.equal(await sides.native(plain, 'createTopic', long), 'OK')
    await tool('org.apache.kafka.tools.ConsoleProducer', ['--bootstrap-server', plain.KAFKA_BROKERS, '--topic', long], '\t'.repeat(600000) + '\nafter\n')
    const stuck = await read('all', group, JSON.stringify([long]), '2')
    assert.deepEqual(stuck.slice(1), ['!the reply exceeds 1 MiB', 'OK', '!the reply exceeds 1 MiB', 'OK', ...left])
    assert.equal((await read('all', group, '["no-such-topic"]', '1'))[0], '!Kafka has no topic with that name, or no partition with that number')
  }))
  // A Worker leaves the group with each visit. Kafka only deletes an empty group.
  await buildShared('leaver.blasto', '--emit=worker', '-o', 'leaver')
  const leaver = join(folder, 'leaver/worker.mjs')
  globalThis.blastoTestProgram = await WebAssembly.compile(readFileSync(join(folder, 'leaver/program.wasm')))
  writeFileSync(leaver, readFileSync(leaver, 'utf8').replace(/import program from .*/, 'const program = globalThis.blastoTestProgram'))
  const { handle } = await import(pathToFileURL(leaver))
  assert.equal(await sides.native(plain, 'createTopic', 'leaving'), 'OK')
  await send('leaving', [[0, 'tea']])
  for (let visit = 0; visit < 2; visit++) {
    assert.deepEqual(await (await handle(new Request('https://cafe.test/read'), plain)).json(), { list: '["tea"]' })
    assert.equal(await sides.native(plain, 'deleteGroup', 'leaving staff'), 'OK')
  }
  // A topic can start again with fewer partitions while a program reads it.
  for (const [side, read] of Object.entries(readers)) {
    const topic = `${side}-smaller`
    assert.equal(await sides.native(plain, 'wide', topic), 'OK')
    await send(topic, [0, 1, 2].map(part => [part, `before ${part}`]))
    const lines = read('all', `${topic} staff`, JSON.stringify([topic]), '9')
    for (let tries = 0; !(await sides.native(plain, 'listGroups')).includes(`${topic} staff`); tries++) { assert(tries < 100); await wait(200) }
    await wait(1500)
    assert.equal(await sides.native(plain, 'deleteTopic', topic), 'OK')
    for (let tries = 0; await sides.native(plain, 'createTopic', topic) !== 'OK'; tries++) { assert(tries < 50); await wait(100) }
    await wait(500)
    await send(topic, [1, 2, 3].map(number => [0, `after ${number}`]))
    const seen = values(await lines)
    assert(seen.includes('before 2') && seen.includes('after 3'), `${side} ${(await lines).join('\n')}`)
  }
  // A native program, a Worker and Kafka's own reader share one group.
  assert.equal(await sides.native(plain, 'wide', 'mixed'), 'OK')
  const known = spawn('java', java('256m', 'org.apache.kafka.tools.consumer.ConsoleConsumer', '--bootstrap-server', plain.KAFKA_BROKERS, '--topic', 'mixed', '--group', 'mixed staff', '--from-beginning'), { stdio: ['ignore', 'pipe', 'ignore'] })
  let shown = ''
  known.stdout.on('data', data => { shown += data })
  try {
    await send('mixed', [0, 1, 2].map(part => [part, `warm ${part}`]))
    for (let tries = 0; shown.trim().split('\n').length < 3; tries++) { assert(tries < 100, 'the Java reader did not start'); await wait(300) }
    const share = side => readers[side]('all', 'mixed staff', '["mixed"]', '8')
    // A Worker can make 20 calls in one visit, so it comes back for more.
    const again = async () => [...await share('worker'), ...await share('worker')]
    const pair = Promise.all([readers.native('all', 'mixed staff', '["mixed"]', '16'), again()])
    // Send until every program had its share.
    let sent = 0
    const busy = (async () => {
      for (; sent < 40; sent++) {
        await send('mixed', [0, 1, 2].map(part => [part, `${part}.${sent}`]))
        await wait(250)
      }
    })()
    const [[one, two]] = await Promise.all([pair, busy])
    for (let tries = 0; ; tries++) {
      const seen = new Set([...values(one), ...values(two), ...shown.trim().split('\n')])
      const missing = [0, 1, 2].flatMap(part => Array.from({ length: 40 }, (_, at) => `${part}.${at}`)).filter(value => !seen.has(value))
      if (!missing.length) break
      assert(tries < 100, `nobody read ${missing}`)
      await wait(300)
    }
    // Each of the three programs had a partition of its own for a while.
    for (const lines of [one, two]) {
      assert(values(lines).length > 0, lines.join('\n'))
      assert(lines.some(line => line.startsWith('[{') && new Set(JSON.parse(line).map(item => item.partition)).size === 1), lines.join('\n'))
    }
  } finally {
    known.kill()
  }

  // The first program of a group also watches the topics of the others.
  assert.equal(await sides.native(plain, 'createTopic', 'first-only'), 'OK')
  assert.equal(await sides.native(plain, 'createTopic', 'grows'), 'OK')
  let ended = false
  const first = readers.native('all', 'growing staff', '["first-only"]', '45').then(lines => { ended = true; return lines })
  for (let tries = 0; !/"growing staff"/.test(await sides.native(plain, 'listGroups')); tries++) { assert(tries < 100); await wait(200) }
  await wait(1500)
  const follower = spawn('java', java('256m', 'org.apache.kafka.tools.consumer.ConsoleConsumer', '--bootstrap-server', plain.KAFKA_BROKERS, '--topic', 'grows', '--group', 'growing staff', '--from-beginning'), { stdio: ['ignore', 'pipe', 'ignore'] })
  let grown = ''
  follower.stdout.on('data', data => { grown += data })
  const hears = async word => { for (let tries = 0; !grown.includes(word); tries++) { assert(tries < 120 && !ended, `the Java reader missed ${word}`); await wait(200) } }
  try {
    await send('grows', [[0, 'before']])
    await hears('before')
    assert.equal(await sides.native(plain, 'setPartitions', 'grows'), 'OK')
    await send('grows', [[1, 'after']])
    await hears('after')
  } finally {
    follower.kill()
  }
  await first

  // Sign in with an AWS key at the door in front of Kafka.
  for (const [side, use] of Object.entries(sides)) {
    const words = `${side}-java`
    const env = { ...aws, KAFKA_BROKERS: `127.0.0.1:${ports[0][5]}`, AWS_REGION: 'eu-west-1' }
    const { AWS_ACCESS_KEY_ID: id, ...half } = env
    for (const [more, action, wanted] of [
      [env, 'aws', '["Mint tea"]'],
      [{ ...env, AWS_SESSION_TOKEN: "practice//token+1==(!*')" }, 'aws', '["Mint tea"]'],
      [{ ...env, KAFKA_USER: 'nobody' }, 'aws', '["Mint tea"]'],
      [{ ...env, AWS_SECRET_ACCESS_KEY: 'wrong-secret' }, 'aws', '!Kafka refused the AWS key'],
      [{ ...env, KAFKA_BROKERS: `127.0.0.1:${signed}` }, 'aws', '!Kafka does not accept an AWS key here'],
      [half, 'aws', '!missing environment variable AWS_ACCESS_KEY_ID'],
      [{ ...env, AWS_REGION: '' }, 'aws', '!missing environment variable AWS_REGION'],
      [{ ...env, AWS_REGION: 'eu/west' }, 'aws', '!environment variable AWS_REGION must hold a region such as us-east-1'],
      [{ ...env, CAFE_TOKEN: 'a' }, 'mixed', '!sign in with AWS or with a password or token, not both'],
    ]) {
      session = more.AWS_SESSION_TOKEN ?? ''
      assert.equal(await use(more, action, words), wanted, `${side} ${wanted} ${problem?.stack ?? ''}`)
      assert.equal(problem, undefined)
    }
  }

  // Show the server a certificate. It asks for one on this port.
  const file = name => join(folder, name)
  const read = name => readFileSync(file(name), 'utf8')
  writeFileSync(file('sam-both.pem'), read('sam.key') + read('sam.pem'))
  const strictly = { ...certificateFile, KAFKA_BROKERS: `127.0.0.1:${strict}` }
  const owned = { KAFKA_CERTIFICATE: file('sam.pem'), KAFKA_CERTIFICATE_KEY: file('sam.key') }
  const unknown = '!Kafka did not accept a certificate from this program'
  for (const [env, action, wanted] of [
    [{ ...strictly, ...owned }, 'consume', '["Mint tea"]'],
    [{ ...strictly, KAFKA_CERTIFICATE: read('sam.pem'), KAFKA_CERTIFICATE_KEY: read('sam.key') }, 'consume', '["Mint tea"]'],
    [{ ...strictly, KAFKA_CERTIFICATE: file('sam-both.pem') }, 'consume', '["Mint tea"]'],
    [{ ...strictly, CAFE_CERTIFICATE: file('sam.pem'), CAFE_KEY: file('sam.key') }, 'own', '["Mint tea"]'],
    [{ ...certificateFile, ...name, ...owned, KAFKA_BROKERS: encrypted }, 'consume', '["Mint tea"]'],
    [{ ...strictly, ...owned, KAFKA_CERTIFICATE: file('stranger.pem'), KAFKA_CERTIFICATE_KEY: file('stranger.key') }, 'consume', unknown],
    [{ ...strictly, KAFKA_BROKERS: `kafka+ssl://127.0.0.1:${strict}` }, 'consume', unknown],
    [{ ...strictly, KAFKA_CERTIFICATE: file('sam.pem') }, 'consume', '!missing environment variable KAFKA_CERTIFICATE_KEY'],
    [{ ...strictly, ...owned }, 'own', '!missing environment variable CAFE_CERTIFICATE'],
    [{ ...strictly, ...owned, KAFKA_CERTIFICATE: file('none.pem') }, 'consume', '!could not read the file in KAFKA_CERTIFICATE'],
    [{ ...strictly, ...owned, KAFKA_CERTIFICATE: file('sam.key') }, 'consume', '!KAFKA_CERTIFICATE holds no certificate in the PEM form'],
    [{ ...strictly, ...owned, KAFKA_CERTIFICATE_KEY: file('sam.pem') }, 'consume', '!KAFKA_CERTIFICATE_KEY holds no key in the PEM form, or the key has a password'],
    [{ ...strictly, ...owned, KAFKA_CERTIFICATE_KEY: file('stranger.key') }, 'consume', '!the certificate and the key of this program do not fit together'],
  ]) assert.equal(await sides.native(env, action, 'native-java'), wanted, JSON.stringify(env))
  for (const [env, action] of [[{ ...strictly, ...owned }, 'consume'], [strictly, 'own']]) {
    assert.equal(await sides.worker(env, action, 'worker-java'), '!a Worker cannot use its own certificate for Kafka')
  }
  // PLAIN sends the password itself, so check it apart from the others.
  const hidden = { KAFKA_BROKERS: `127.0.0.1:${signed}`, KAFKA_USER: 'plain', KAFKA_PASSWORD: 'plain-secret' }
  for (const use of Object.values(sides)) assert.equal(await use(hidden, 'consume', 'native-java'), wrong)
  // A server that nobody signed is refused before a name or password is sent.
  assert.equal(await sides.native({ ...name, KAFKA_BROKERS: encrypted }, 'consume', 'native-java'), '!could not make a safe connection to Kafka')
  trust = undefined
  assert.equal(await sides.worker({ ...name, KAFKA_BROKERS: encrypted }, 'consume', 'native-java'), '!could not connect to Kafka')

  // Once the time is up, a call must not try the next server.
  const silent = net.createServer(socket => socket.on('error', () => {}))
  await new Promise(done => silent.listen(0, '127.0.0.1', done))
  const calm = globalThis.setTimeout
  try {
    globalThis.setTimeout = (work, time, ...rest) => calm(work, time === 30000 ? 200 : time, ...rest)
    connected = 0
    const place = `127.0.0.1:${silent.address().port}`
    assert.equal(await sides.worker({ ...name, KAFKA_BROKERS: `${place},${place}` }, 'produce', 'native-orders', 'late'), '!Kafka took too long to answer')
    await wait(200)
    assert.equal(connected, 1)
  } finally {
    globalThis.setTimeout = calm
    silent.close()
  }

  // A REST gateway still wins for the two basic calls.
  const asked = []
  const gateway = http.createServer((request, response) => {
    let body = ''
    request.on('data', part => { body += part })
    request.on('end', () => { asked.push([request.url, JSON.parse(body)]); response.end(request.url === '/consume' ? '["Tea"]' : '') })
  })
  await new Promise(done => gateway.listen(0, '127.0.0.1', done))
  const rest = { KAFKA_REST_URL: `http://127.0.0.1:${gateway.address().port}/` }
  for (const use of Object.values(sides)) {
    assert.equal(await use(rest, 'produce', 'orders', 'Tea "hot"'), 'OK')
    assert.equal(await use(rest, 'consume', 'orders'), '["Tea"]')
    assert.match(await use(rest, 'keyed', 'orders', 'Tea', 'k'), /^!a REST gateway has only produce and consume/)
    assert.deepEqual(asked.splice(0), [['/produce', { topic: 'orders', message: 'Tea "hot"' }], ['/consume', { topic: 'orders', message: '' }]])
  }
  gateway.close()
  gateway.closeAllConnections()
  console.log('Kafka calls passed as a native program and as a Worker')
} catch (error) {
  console.error(readFileSync(join(folder, 'log'), 'utf8').split('\n').filter(line => /ERROR|WARN/.test(line)).slice(-15).join('\n'))
  throw error
} finally {
  for (const server of servers) server.kill()
  for (const door of doors) door.close()
  await stopped
  rmSync(folder, { recursive: true, force: true })
}
