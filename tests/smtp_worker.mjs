// Send the same mail from a native program and from a Worker to a local mail
// server. Usage: node tests/smtp_worker.mjs <blasto>
// Nothing leaves this computer. Python's mail reader checks what arrived.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'
import { OAUTH_KEY, account } from './support/account.mjs'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-smtp-'))
const user = 'cafe@cafe.test'
const password = 'pa"ss \\ wörd'

const source = `import { forward, reply, send } from "blasto:smtp";

function answer(action: string, mail: string): string {
    if (action === "reply") {
        if (const text = reply(mail)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (action === "forward") {
        if (const text = forward(mail)) { return text; } else (const reason) { return "!" + reason; }
    }
    if (const text = send(mail)) { return text; } else (const reason) { return "!" + reason; }
}

function main(action: string, mail: string, who: string, account: string): void {
    if (action === "token") {
        if (const text = send(mail, { accessTokenEnv: "MAIL_TOKEN" })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    } else if (action === "relay") {
        if (const text = send(mail, { relay: true })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    } else if (action === "guarded") {
        if (const text = send(mail, { relay: true, startTls: true })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    } else if (action === "person") {
        if (const text = send(mail, { account: account, user: who, urlEnv: "SMTP_URL" })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    } else if (action === "home") {
        if (const text = send(mail, { account: account, user: who })) { console.log(text); } else (const reason) { console.log("!" + reason); }
    } else {
        console.log(answer(action, mail));
    }
}
`

const reader = `import email, email.policy, json, sys
mail = email.message_from_bytes(sys.stdin.buffer.read(), policy=email.policy.default)
date = mail["Date"].datetime.timestamp()
parts = [[p.get_content_type(), p.get_filename(), p.get_content().decode() if isinstance(p.get_content(), bytes) else p.get_content()] for p in mail.walk() if not p.is_multipart()]
print(json.dumps({"headers": {k: str(v) for k, v in mail.items() if k not in ("Date", "Message-ID")}, "date": date, "id": str(mail["Message-ID"]), "parts": parts, "defects": len(mail.defects)}))`

// A small mail server. Each flag changes one thing that it does.
function serve(options = {}) {
  const inbox = []
  const talk = (socket, safe) => {
    let held = ''
    let mail = null
    let login = null
    let seen = { safe, to: [] }
    const say = text => socket.write(text + '\r\n')
    socket.on('error', () => {})
    socket.on('data', data => {
      held += data.toString('latin1')
      for (;;) {
        if (mail !== null) {
          const end = held.indexOf('\r\n.\r\n')
          if (end === -1) return
          seen.mail = held.slice(0, end + 2)
          held = held.slice(end + 5)
          mail = null
          inbox.push(seen)
          if (options.vanish) return socket.destroy()
          say('250 queued')
          continue
        }
        const end = held.indexOf('\r\n')
        if (end === -1) return
        const text = held.slice(0, end)
        held = held.slice(end + 2)
        if (login) {
          login.push(Buffer.from(text, 'base64').toString())
          if (login.length === 1) { say('334 UGFzc3dvcmQ6'); continue }
          seen.login = login
          say(login[1] === password ? '235 ok' : '535 no')
          login = null
        } else if (text.startsWith('EHLO ')) {
          socket.write('250-mail.test\r\n')
          if (!safe && !options.plain) socket.write('250-STARTTLS\r\n')
          say(options.guest ? '250 SIZE 1000' : `250 AUTH ${options.login ? 'LOGIN' : 'XOAUTH2 PLAIN'}`)
        } else if (text === 'STARTTLS') {
          socket.removeAllListeners('data')
          // Text after this reply must never count as part of the safe reply.
          socket.write(options.forge ? '220 go\r\n250 forged\r\n' : '220 go\r\n')
          const next = new tls.TLSSocket(socket, { isServer: true, key, cert })
          talk(next, true)
          return
        } else if (text.startsWith('AUTH PLAIN ')) {
          seen.login = Buffer.from(text.slice(11), 'base64').toString().split('\0').slice(1)
          say(seen.login[1] === password ? '235 ok' : '535 no')
        } else if (text.startsWith('AUTH XOAUTH2 ')) {
          const proof = Buffer.from(text.slice(13), 'base64').toString()
          seen.token = proof === `user=${user}\x01auth=Bearer sample-token\x01\x01`
          say(seen.token ? '235 ok' : '334 eyJwcml2YXRlLWRldGFpbCI6MX0=')
        } else if (text === '') {
          say('535 private-detail')
        } else if (text === 'AUTH LOGIN') {
          login = []
          say('334 VXNlcm5hbWU6')
        } else if (text.startsWith('MAIL FROM:')) {
          seen.from = text.slice(10)
          say('250 ok')
        } else if (text.startsWith('RCPT TO:')) {
          seen.to.push(text.slice(8))
          say(text.includes('gone@') ? '550 no private-detail' : '250 ok')
        } else if (text === 'DATA') {
          mail = ''
          say('354 go')
        } else {
          say('221 bye')
        }
      }
    })
  }
  const server = options.smtps
    ? tls.createServer({ key, cert }, socket => { socket.write('220-hello\r\n220 ready\r\n'); talk(socket, true) })
    : net.createServer(socket => { socket.write('220 ready\r\n'); talk(socket, false) })
  return new Promise(done => server.listen(0, '0.0.0.0', () => done({ port: server.address().port, inbox, close: () => server.close() })))
}

// Stand in for the sockets of a Worker, with the same methods and rules.
function wrap(socket, hostname, options) {
  const { readable, writable } = Duplex.toWeb(socket)
  const closed = new Promise(done => socket.on('close', done))
  return {
    readable, writable, closed, opened: closed,
    close: async () => { socket.destroy() },
    startTls() {
      assert.equal(options.secureTransport, 'starttls')
      assert(!readable.locked && !writable.locked, 'startTls needs both locks released')
      return wrap(secure(hostname, { socket }), hostname, {})
    },
  }
}
function secure(hostname, options) {
  const socket = tls.connect({ ...options, host: hostname, ca: trusted, servername: net.isIP(hostname) ? '' : hostname })
  socket.on('error', () => {})
  return socket
}
let trusted
const far = []
globalThis.blastoTestConnect = ({ hostname, port }, options) => {
  // A real mail company. Note the address and go no further.
  if (hostname.includes('.') && !net.isIP(hostname)) { far.push(`${hostname}:${port} ${options.secureTransport}`); throw new Error('far') }
  if (options.secureTransport === 'on') return wrap(secure(hostname, { port }), hostname, options)
  const socket = net.connect(port, hostname)
  socket.on('error', () => {})
  return wrap(socket, hostname, options)
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})

let key
let cert
let signer
const servers = []
try {
  // One certificate signs the other, as on a real mail server.
  const certificate = (name, ...extra) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-subj', `/CN=${name}`, '-keyout', `${name}.key`, '-out', `${name}.pem`, ...extra], { cwd: folder, stdio: 'ignore' })
  certificate('signer')
  certificate('mail', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-addext', 'basicConstraints=critical,CA:FALSE')
  key = readFileSync(join(folder, 'mail.key'))
  cert = readFileSync(join(folder, 'mail.pem'))
  signer = readFileSync(join(folder, 'signer.pem'))
  writeFileSync(join(folder, 'mail.blasto'), source)
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'mail.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([build('-o', 'mail'), build('--emit=worker-module', '-o', 'worker')])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  // A second copy opens its own connections, as a Node.js server does.
  const node = await import(pathToFileURL(join(folder, 'worker/host.mjs')) + '?server')
  node.useConnect((await import(pathToFileURL(join(folder, 'worker/node.mjs')))).connect)
  const usual = tls.getCACertificates('default')
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))

  const start = async options => {
    const server = await serve(options)
    servers.push(server)
    return server
  }
  // Run every build, check that they agree and return what each one sent.
  const both = async (server, url, mail, { action = 'send', env = {}, trust = true, more = [] } = {}) => {
    const values = { SMTP_URL: url, SMTP_USER: user, SMTP_PASSWORD: password, ...env }
    const args = [action, typeof mail === 'string' ? mail : JSON.stringify(mail), ...more.length ? more : ['', '']]
    const before = server?.inbox.length ?? 0
    const native = await new Promise(done => execFile(join(folder, 'mail'), args, {
      env: { ...values, ...(trust && { SSL_CERT_FILE: join(folder, 'signer.pem') }) },
    }, (error, out, problem) => done(error ? `crash: ${problem}` : out)))
    trusted = trust ? signer : undefined
    const worker = await run(program, args, values)
    assert.equal(worker.trim(), native.trim())
    tls.setDefaultCACertificates(trust ? [signer] : usual)
    const direct = await node.run(program, args, values)
    assert.equal(direct.trim(), native.trim())
    for (const secret of [password, 'sample-token', 'private-detail', 'sam@', 'Tea']) assert(!native.includes(secret), native)
    return { said: native.trim(), sent: server?.inbox.slice(before) ?? [] }
  }
  const read = ({ mail }) => JSON.parse(execFileSync('python3', ['-I', '-c', reader], { input: Buffer.from(mail, 'latin1') }))
  const tea = { to: 'sam@cafe.test', subject: 'Hi', body: 'Tea' }

  const [smtps, starttls, plain, login, guest, forge, vanish] = await Promise.all([
    { smtps: true }, {}, { plain: true }, { login: true }, { plain: true, guest: true }, { forge: true }, { smtps: true, vanish: true },
  ].map(start))

  // A full message arrives the same way from both, and reads back exactly.
  const full = {
    from: 'Zoë at the café <orders@cafe.test>',
    to: ['sam@cafe.test', 'Ana "A" <ana@cafe.test>'],
    cc: 'lee@cafe.test',
    bcc: 'hidden@cafe.test',
    replyTo: 'help@cafe.test',
    subject: 'Your "tea" is ready ☕ '.repeat(6).trim(),
    body: 'One "tea"\n.\nQUIT\n☕',
    html: '<p>One "tea" ☕</p>',
    inReplyTo: '<order-1@cafe.test>',
    attachments: [{ filename: 'menü "1".txt', mimeType: 'text/plain', contentBase64: Buffer.from('Mint tea').toString('base64') }],
  }
  const { said, sent } = await both(smtps, `smtps://127.0.0.1:${smtps.port}`, full, { action: 'reply' })
  assert.equal(said, 'OK')
  assert.equal(sent.length, 3)
  const mails = sent.map(read)
  for (const [at, mail] of mails.entries()) {
    assert.deepEqual(sent[at].to, ['<sam@cafe.test>', '<ana@cafe.test>', '<lee@cafe.test>', '<hidden@cafe.test>'])
    assert.deepEqual([sent[at].from, sent[at].login, sent[at].safe], ['<orders@cafe.test>', [user, password], true])
    assert(!sent[at].mail.includes('hidden'))
    assert.equal(mail.defects, 0)
    assert(Math.abs(mail.date - Date.now() / 1000) < 60)
    assert.match(mail.id, /^<[0-9a-f.-]{30,}@cafe\.test>$/)
    assert.equal(mail.headers.Subject, full.subject)
    assert.equal(mail.headers.From, full.from)
    assert.equal(mail.headers['In-Reply-To'], full.inReplyTo)
    assert.deepEqual(mail.parts, [
      ['text/plain', null, full.body],
      ['text/html', null, full.html],
      ['text/plain', 'menü "1".txt', 'Mint tea'],
    ])
  }
  for (const mail of mails.slice(1)) assert.deepEqual(mail.headers, mails[0].headers)
  assert.equal(new Set(mails.map(mail => mail.id)).size, 3)

  // STARTTLS comes before the password. A bare host and port work too.
  for (const [server, url] of [[starttls, `smtp://localhost:${starttls.port}`], [login, `127.0.0.1:${login.port}`]]) {
    const { said, sent } = await both(server, url, tea, { action: 'forward' })
    assert.equal(said, 'OK')
    for (const mail of sent) {
      assert.deepEqual([mail.safe, mail.login, mail.from], [true, [user, password], `<${user}>`])
      assert.equal(read(mail).headers.From, user)
    }
  }

  // Practice servers on this computer can skip both. Others cannot.
  for (const server of [plain, guest]) {
    const { said, sent } = await both(server, `smtp://127.0.0.1:${server.port}`, tea)
    assert.deepEqual([said, sent.length], ['OK', 3])
  }
  const refused = await both(plain, `smtp://127.0.0.2:${plain.port}`, tea)
  assert.deepEqual(refused, { said: '!the mail server does not offer a safe connection, so nothing was sent', sent: [] })

  // A relay takes mail without a user name or password, and nothing sends one.
  const letter = { ...tea, from: 'orders@cafe.test' }
  const nobody = { action: 'relay', env: { SMTP_USER: '', SMTP_PASSWORD: '' } }
  for (const [server, url, safe] of [
    [guest, `smtp://127.0.0.2:${guest.port}`, false],
    [starttls, `smtp://127.0.0.2:${starttls.port}`, false],
    [smtps, `smtps://127.0.0.1:${smtps.port}`, true],
  ]) {
    for (const options of [nobody, { action: 'relay' }]) {
      const { said, sent } = await both(server, url, letter, options)
      assert.equal(said, 'OK')
      assert.deepEqual(sent.map(({ login, from, safe }) => [login, from, safe]), Array(3).fill([undefined, '<orders@cafe.test>', safe]))
    }
  }
  // startTls sends nothing to a relay before the connection is encrypted, even on this computer.
  const guarded = { ...nobody, action: 'guarded' }
  const kept = await both(starttls, `smtp://127.0.0.1:${starttls.port}`, letter, guarded)
  assert.equal(kept.said, 'OK')
  assert.deepEqual(kept.sent.map(({ login, safe }) => [login, safe]), Array(3).fill([undefined, true]))
  assert.deepEqual(await both(guest, `smtp://127.0.0.1:${guest.port}`, letter, guarded),
    { said: '!the mail server does not offer a safe connection, so nothing was sent', sent: [] })
  assert.deepEqual(await both(guest, `smtp://127.0.0.2:${guest.port}`, tea, nobody),
    { said: '!add from to the message, since a relay has no user name', sent: [] })

  // Nothing private goes to a server without a trusted certificate.
  const cases = [
    [smtps, `smtps://127.0.0.1:${smtps.port}`, tea, { trust: false }, null],
    [starttls, `smtp://127.0.0.1:${starttls.port}`, tea, { trust: false }, null],
    [forge, `smtp://127.0.0.1:${forge.port}`, tea, {}, 'could not make a safe connection to the mail server'],
    [smtps, `smtps://127.0.0.1:${smtps.port}`, tea, { env: { SMTP_PASSWORD: 'wrong' } }, 'the mail server refused the user name or password'],
    [login, `smtp://127.0.0.1:${login.port}`, tea, { env: { SMTP_PASSWORD: 'wrong' } }, 'the mail server refused the user name or password'],
    [smtps, `smtps://127.0.0.1:${smtps.port}`, { ...tea, cc: 'gone@cafe.test' }, {}, 'the mail server refused a recipient with code 550'],
    [smtps, `smtps://127.0.0.1:${smtps.port}`, tea, { env: { SMTP_USER: 'api_token' } }, 'add from to the message, since the user name is not an address'],
    [smtps, `smtps://127.0.0.1:${smtps.port}`, tea, { env: { SMTP_PASSWORD: '' } }, 'missing environment variable SMTP_PASSWORD'],
    [null, 'https://mail.test', tea, {}, 'write SMTP_URL as smtps://mail.example.com or smtp://mail.example.com:587'],
    [null, 'smtps://cafe:secret@mail.test', tea, {}, 'write SMTP_URL as smtps://mail.example.com or smtp://mail.example.com:587'],
    [null, 'smtp://127.0.0.1:1', tea, {}, 'could not connect to the mail server'],
    [null, 'smtps://127.0.0.1', { ...tea, bbc: 'x@y.z' }, {}, 'write a JSON object with to, subject and body. It can also have from, cc, bcc, replyTo, html, inReplyTo and attachments'],
  ]
  for (const [server, url, mail, options, reason] of cases) {
    if (options.trust === false) {
      // Workers do not say why a safe connection failed, so words can differ.
      trusted = undefined
      const env = { SMTP_URL: url, SMTP_USER: user, SMTP_PASSWORD: password }
      const before = server.inbox.length
      tls.setDefaultCACertificates(usual)
      for (const go of [run, node.run]) assert.match(await go(program, ['send', JSON.stringify(mail), '', ''], env), /^!could not/)
      const native = await new Promise(done => execFile(join(folder, 'mail'), ['send', JSON.stringify(mail), '', ''], { env }, (error, out) => done(out)))
      assert.equal(native.trim(), '!could not make a safe connection to the mail server')
      assert.equal(server.inbox.length, before)
      continue
    }
    assert.deepEqual(await both(server, url, mail, options), { said: `!${reason}`, sent: [] }, reason)
  }

  // A token replaces the password, from a variable or from a connected account.
  const safe = `smtps://127.0.0.1:${smtps.port}`
  const env = { SMTP_USER: '', SMTP_PASSWORD: '', OAUTH_KEY }
  const mine = account('google', 'sample-token')
  for (const [server, url, options, reason] of [
    [smtps, safe, { action: 'token', env: { SMTP_PASSWORD: '', MAIL_TOKEN: 'sample-token' } }],
    [smtps, safe, { action: 'person', env, more: [user, mine] }],
    [starttls, `smtp://127.0.0.1:${starttls.port}`, { action: 'person', env, more: [user, account('microsoft', 'sample-token')] }],
    [smtps, safe, { action: 'token', env: { MAIL_TOKEN: 'wrong' } }, 'the mail server refused the user name or access token'],
    [smtps, safe, { action: 'person', env, more: ['kim@cafe.test', mine] }, 'the mail server refused the user name or access token'],
    [login, `127.0.0.1:${login.port}`, { action: 'person', env, more: [user, mine] }, 'the mail server does not accept an access token'],
    [guest, `smtp://127.0.0.1:${guest.port}`, { action: 'person', env, more: [user, mine] }, 'the mail server does not accept an access token'],
    [smtps, safe, { action: 'person', env, more: [user, account('slack', 'sample-token')] }, 'use an account for google or microsoft here'],
    [smtps, safe, { action: 'person', env, more: [`${user}\n`, mine] }, 'write the user name on one line'],
  ]) {
    const { said, sent } = await both(server, url, tea, options)
    assert.equal(said, reason ? `!${reason}` : 'OK')
    assert.deepEqual(sent.map(({ token, login, from, safe }) => [token, login, from, safe]), reason ? [] : Array(3).fill([true, undefined, `<${user}>`, true]))
  }
  // Without another address, a token goes only to its own company.
  for (const [service, place] of [['google', 'smtp.gmail.com:465 on'], ['microsoft', 'smtp.office365.com:587 starttls']]) {
    far.length = 0
    const said = await run(program, ['home', JSON.stringify(tea), user, account(service, 'sample-token')], { ...env, SMTP_URL: safe })
    assert.deepEqual([said.trim(), far], ['!could not connect to the mail server', [place]])
  }

  // A lost answer never claims that the mail failed.
  const lost = await both(vanish, `smtps://127.0.0.1:${vanish.port}`, tea)
  assert.equal(lost.said, '!the mail server did not confirm the message. It may still have been sent')
  assert.equal(lost.sent.length, 3)
  const old = await run(program, ['send', JSON.stringify(tea), '', ''], { SMTP_URL: 'smtp://mail.test:25', SMTP_USER: user, SMTP_PASSWORD: password })
  assert.equal(old.trim(), '!a Worker cannot use port 25. Use port 465 or 587')
  console.log('Mail arrived the same from a native program, a Worker and Node.js')
} finally {
  for (const server of servers) server.close()
  rmSync(folder, { recursive: true, force: true })
}

