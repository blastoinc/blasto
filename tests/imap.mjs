// Read, save and move mail on local mail servers from a native program and a
// Worker. Usage: node tests/imap.mjs <blasto> [dovecot]
// The first part uses a stand-in server to see every command. The last part
// uses Dovecot, a real mail server, if its path is given.
// Nothing leaves this computer. Python's mail reader checks saved messages.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { chownSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Duplex } from 'node:stream'
import { setTimeout as wait } from 'node:timers/promises'
import tls from 'node:tls'
import { pathToFileURL } from 'node:url'
import { OAUTH_KEY, account } from './support/account.mjs'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-imap-'))
const user = 'cafe@cafe.test'
const password = 'pa"ss \\ word'

const calls = {
  listMessages: 1, listThreads: 1, getMessage: 1, listAttachments: 1, getAttachment: 2, addLabel: 2, removeLabel: 2, copyMessage: 2,
  markRead: 1, markUnread: 1, addFlag: 2, removeFlag: 2, archive: 1, trash: 1, deleteMessage: 1, command: 2,
}
// These have no folder to choose.
const others = {
  listDrafts: 0, createDraft: 1, updateDraft: 2, deleteDraft: 1, send: 1, sendDraft: 1, listLabels: 0, createLabel: 1, renameLabel: 2, deleteLabel: 1,
}
const call = (name, count, ...options) => {
  const values = [...['first', 'second'].slice(0, count), ...options.length ? [`{ ${options.join(', ')} }`] : []]
  return `${name}(${values.join(', ')})`
}
// "in getMessage" reads a folder by lasting ID, and "token getMessage" signs in with a token.
const table = [
  ...Object.entries({ ...calls, ...others }).map(([name, count]) => [name, call(name, count)]),
  ...Object.entries(calls).map(([name, count]) => [`in ${name}`, call(name, count, 'folder: box', ...name === 'command' ? [] : ['uid: true'])]),
  ...['updateDraft', 'deleteDraft', 'sendDraft', 'listDrafts'].map(name => [`in ${name}`, call(name, others[name], 'uid: true')]),
  ['token listLabels', call('listLabels', 0, 'accessTokenEnv: "MAIL_TOKEN"')],
  ['person listLabels', 'listLabels({ account: box, user: first, urlEnv: "IMAP_URL" })'],
  ['home listLabels', 'listLabels({ account: box, user: first })'],
  ['waitForMail', 'waitForMail(first)'],
  ['in waitForMail', 'waitForMail(first, { folder: box })'],
  ['soon waitForMail', 'waitForMail(first, { timeoutMs: 4000 })'],
  ['brief waitForMail', 'waitForMail(first, { timeoutMs: 700 })'],
]
const source = `import { ${Object.keys({ ...calls, ...others }).join(', ')}, waitForMail } from "blasto:imap";

${table.map(([action, text], at) => `function call${at}(first: string, second: string, box: string): string {
    if (const text = ${text}) { return text; } else (const reason) { return "!" + reason; }
}`).join('\n')}

function main(action: string, first: string, second: string, box: string): void {
${table.map(([action], at) => `    if (action === "${action}") { console.log(call${at}(first, second, box)); }`).join('\n')}
    if (action === "twice waitForMail") {
        const once = call${table.findIndex(([action]) => action === 'brief waitForMail')}(first, second, box);
        console.log(once + call${table.findIndex(([action]) => action === 'brief waitForMail')}(first, second, box));
    }
}
`

const reader = `import email, email.policy, json, sys
mail = email.message_from_bytes(sys.stdin.buffer.read(), policy=email.policy.default)
parts = [[p.get_content_type(), p.get_filename(), p.get_content().decode(errors='replace') if isinstance(p.get_content(), bytes) else p.get_content()] for p in mail.walk() if not p.is_multipart()]
print(json.dumps({"headers": {k: str(v) for k, v in mail.items()}, "parts": parts, "defects": len(mail.defects)}))`

// A stored message that tries to look like the end of a reply.
const tricky = Buffer.from('Subject: Tea\r\n\r\n' + Array.from({ length: 12 }, (_, at) => `a${at} OK done\r\n`).join('') + '* 9 FETCH {5}\r\nCaf\xe9)\r\n', 'latin1')

// A small mail server. Each flag changes one thing that it does. It reads
// quoted text and text with a length the way a real one does.
function serve(options = {}) {
  const log = []
  // The lasting numbers in the folder. One more comes in later.
  const mail = [...options.mail ?? []]
  let idling
  const talk = (socket, safe) => {
    let held = ''
    let words = []
    const say = text => socket.write(Buffer.from(text + '\r\n', 'latin1'))
    socket.on('error', () => {})
    socket.on('data', data => {
      // A program that wants encryption from the start sends other bytes, many
      // of them random. A server without encryption cannot read any of them.
      if (!safe && data[0] === 22) { socket.removeAllListeners('data'); return }
      held += data.toString('latin1')
      for (;;) {
        // Read one word, or stop until more arrives.
        let match
        if ((match = /^ ?\{(\d+)\}\r\n/.exec(held))) {
          const size = Number(match[1])
          if (!words.waiting) {
            if (options.refuse === words[1]) { say(`${words[0]} NO private-detail`); held = held.slice(match[0].length); words = []; continue }
            say('* 3 EXISTS')
            say('+ go')
            words.waiting = true
          }
          if (held.length < match[0].length + size) return
          words.push(held.slice(match[0].length, match[0].length + size))
          held = held.slice(match[0].length + size)
          words.waiting = false
          continue
        }
        if (!held.includes('\r\n')) return
        if ((match = /^ ?"((?:[^"\\\r\n]|\\["\\])*)"/.exec(held))) words.push(match[1].replace(/\\(.)/g, '$1'))
        else if ((match = /^ ?(\([^()\r\n]*\)|[^ "\r\n]+)/.exec(held))) words.push(match[1])
        if (match) { held = held.slice(match[0].length); continue }
        assert(held.startsWith('\r\n'), 'a command must be well formed')
        held = held.slice(2)
        const [tag, name, ...rest] = words
        words = []
        log.push({ safe, name, rest })
        if (name === 'CAPABILITY') {
          say(`* CAPABILITY IMAP4rev1${options.offers ? ` ${options.offers}` : ''}${safe || options.plain ? '' : ' STARTTLS'}${options.nologin || (!safe && !options.plain) ? ' LOGINDISABLED' : ''}`)
          say(`${tag} OK done`)
        } else if (name === 'STARTTLS') {
          if (options.refuse === name) { say(`${tag} NO private-detail`); continue }
          socket.removeAllListeners('data')
          socket.write(`${tag} OK go\r\n${options.forge ? '* CAPABILITY IMAP4rev1\r\n' : ''}`)
          talk(new tls.TLSSocket(socket, { isServer: true, key, cert }), true)
          return
        } else if (name === 'AUTHENTICATE') {
          // Without SASL-IR the proof comes on a line of its own.
          const [, proof] = rest
          if (!proof) { say('+ '); words = [tag, name, rest[0]]; continue }
          const good = Buffer.from(proof, 'base64').toString() === `user=${user}\x01auth=Bearer sample-token\x01\x01`
          if (good) { say(`${tag} OK done`); continue }
          say('+ eyJwcml2YXRlLWRldGFpbCI6MX0=')
          socket.once('data', () => {})
          words = []
          say(`${tag} NO private-detail`)
        } else if (tag === 'DONE') {
          log.at(-1).name = 'DONE'
          say(`${idling} OK done`)
        } else if (options.mail && options.refuse !== name && (name === 'IDLE' || name === 'EXAMINE' || (name === 'UID' && rest[1] === 'UID'))) {
          if (name === 'IDLE') {
            idling = tag
            if (options.sudden) { mail.push(44); say('* 3 EXISTS') }
            say('+ idling')
            // News about something else must not keep the connection open.
            if (options.chatty) { const chat = setInterval(() => say('* OK Still here'), 50); socket.on('close', () => clearInterval(chat)); continue }
            if (!options.sudden && !options.quiet) setTimeout(() => { say('* OK Still here'); say('* 2 FETCH (FLAGS (\\Seen))'); mail.push(...options.late ? [options.late] : [43, 44]); say(`* ${mail.length} EXISTS`) }, 100)
            continue
          }
          if (name === 'EXAMINE' && !options.old) say(`* OK [UIDNEXT ${mail.at(-1) + 1}] Next`)
          if (name === 'UID') {
            const from = Number(rest[2].split(':')[0])
            const found = mail.filter(id => id >= from)
            say(`* SEARCH ${(found.length ? found : mail.slice(-1)).reverse().join(' ')}`)
            // This one comes in while the server answers.
            if (options.slow && mail.length < 3) { mail.push(43); say('* 3 EXISTS') }
          }
          say(`${tag} OK done`)
        } else if (name === undefined) {
          // The empty answer to a refused token.
          log.pop()
        } else if (options.refuse === name || (name === 'LOGIN' && rest[1] !== Buffer.from(options.password ?? password).toString('latin1'))) {
          say(`${tag} NO private-detail ${rest.join(' ')}`)
        } else {
          if (name === 'UID' && rest[1] === 'ALL' && options.mail) say(`* SEARCH ${mail.join(' ')}`)
          if (name === 'SEARCH') say('* SEARCH 1 2')
          if (name === 'THREAD') say('* THREAD (1 2)')
          if (name === 'LIST') for (const line of options.folders ?? ['() "/" INBOX']) say(`* LIST ${line}`)
          const [at, what] = name === 'UID' ? rest.slice(1) : rest
          if ((name === 'FETCH' || rest[0] === 'FETCH') && what === '(UID)') {
            // Other messages can change at any time.
            say('* 3 FETCH (FLAGS (\\Seen))')
            if (at !== '7') say(name === 'UID' ? `* 5 FETCH (UID ${at})` : `* ${at} FETCH (FLAGS () UID 100${at})`)
          } else if ((name === 'FETCH' || rest[0] === 'FETCH') && !options.huge) socket.write(Buffer.concat([Buffer.from(`* 1 FETCH (BODY[] {${tricky.length}}\r\n`), tricky, Buffer.from(')\r\n')]))
          else if (name === 'FETCH') say('* 1 FETCH (BODY[] {99999999999999999999999}')
          say(`${tag} ok done`)
        }
      }
    })
  }
  const hello = options.preauth ? '* PREAUTH welcome\r\n' : '* OK ready\r\n'
  let guests = 0
  const start = safe => socket => {
    if (options.chatty && ++guests === 2) setTimeout(() => server.getConnections((_, count) => log.push({ name: 'OPEN', rest: [count] })), 500)
    socket.write(hello)
    talk(socket, safe)
  }
  const server = options.imaps ? tls.createServer({ key, cert }, start(true)) : net.createServer(start(false))
  server.on('tlsClientError', () => {})
  return new Promise(done => server.listen(0, '0.0.0.0', () => done({ port: server.address().port, log, close: () => server.close() })))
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
      return wrap(secure(hostname, { socket }, options.trust), hostname, {})
    },
  }
}
function secure(hostname, options, ca) {
  const socket = tls.connect({ ...options, host: hostname, ca, servername: net.isIP(hostname) ? '' : hostname })
  socket.on('error', () => {})
  return socket
}
const far = []
globalThis.blastoTestConnect = ({ hostname, port }, options) => {
  // Each Worker call leaves its trust here, under the port of its own server.
  const trust = trusted.get(port)
  // A real mail company. Note the address and go no further.
  if (hostname.includes('.') && !net.isIP(hostname)) { far.push(`${hostname}:${port} ${options.secureTransport}`); throw new Error('far') }
  if (options.secureTransport === 'on') return wrap(secure(hostname, { port }, trust), hostname, options)
  const socket = net.connect(port, hostname)
  socket.on('error', () => {})
  return wrap(socket, hostname, { ...options, trust })
}
registerHooks({
  resolve: (name, context, next) => name === 'cloudflare:sockets'
    ? { url: 'data:text/javascript,export const connect = (...all) => globalThis.blastoTestConnect(...all)', shortCircuit: true }
    : next(name, context),
})

const trusted = new Map()
let key
let cert
let real
const servers = []
try {
  // One certificate signs the other, as on a real mail server.
  const certificate = (name, ...extra) => execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-subj', `/CN=${name}`, '-keyout', `${name}.key`, '-out', `${name}.pem`, ...extra], { cwd: folder, stdio: 'ignore' })
  certificate('signer')
  certificate('mail', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-addext', 'basicConstraints=critical,CA:FALSE')
  key = readFileSync(join(folder, 'mail.key'))
  cert = readFileSync(join(folder, 'mail.pem'))
  writeFileSync(join(folder, 'mail.blasto'), source)
  const signer = readFileSync(join(folder, 'signer.pem'))
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', 'mail.blasto', ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await Promise.all([build('-o', 'mail'), build('--emit=worker-module', '-o', 'worker')])
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const native = (env, args) => new Promise(done => execFile(join(folder, 'mail'), args, { env, encoding: 'latin1', maxBuffer: 1 << 22 },
    (error, out, problem) => done(error ? `crash: ${problem}` : out.replace(/\n$/, ''))))
  // Both results are strings with one letter for each byte.
  const worker = async (env, args) => Buffer.from(await run(program, args, env)).toString('latin1')

  // Each call gets its own server, so its log holds one conversation.
  const one = async (side, options, action, first, second, { url, env = {}, trust = true, box = 'Orders' } = {}) => {
    const server = await serve(options)
    servers.push(server)
    // The system can give a new server the port of an earlier one.
    if (trust) trusted.set(server.port, signer)
    else trusted.delete(server.port)
    const values = {
      IMAP_URL: url?.(server.port) ?? `${options.imaps ? 'imaps' : 'imap'}://127.0.0.1:${server.port}`,
      IMAP_USER: user, IMAP_PASSWORD: password, ...(trust && { SSL_CERT_FILE: join(folder, 'signer.pem') }), ...env,
    }
    const said = await side(values, [action, first, second, box])
    // Both say goodbye. Wait for it, so the log is whole.
    for (let tries = 0; !said.startsWith('!') && server.log.at(-1)?.name !== 'LOGOUT' && tries < 100; tries++) await wait(10)
    server.close()
    if (said.startsWith('!')) {
      for (const secret of [password, 'wrong', 'private-detail', user, 'kim@', 'Mint', '127.0.0', 'sample-token']) assert(!said.includes(secret), said)
    }
    return { said, log: server.log }
  }
  const ask = async (options, action, first = '', second = '', setup) => {
    const [{ said, log }, other] = await Promise.all([native, worker].map(side => one(side, options, action, first, second, setup)))
    assert.deepEqual(other.log, log, action)
    // A Worker cannot tell why a safe connection failed from the start.
    if (!(said.includes('safe connection') && other.said === '!could not connect to the mail server')) assert.equal(other.said, said)
    const at = log.findIndex(({ name }) => name === 'LOGIN' || name === 'AUTHENTICATE')
    const sent = log.slice(at + 1).map(({ name, rest }) => [name, ...rest]).filter(([name]) => name !== 'LOGOUT' && name !== 'CAPABILITY')
    return { said, sent: at < 0 ? [] : sent, login: log[at], log }
  }
  const read = mail => JSON.parse(execFileSync('python3', ['-I', '-c', reader], { input: Buffer.from(mail, 'latin1') }))
  const imaps = { imaps: true }
  const tea = JSON.stringify({ to: 'kim@cafe.test', subject: 'Hi', body: 'Mint' })
  // The test server gives position 2 the lasting number 1002, and so on.
  const find = (id, box) => [['SELECT', box], ['FETCH', id, '(UID)']]
  const drop = id => [['UID', 'STORE', `100${id}`, '+FLAGS', '(\\Deleted)'], ['EXPUNGE']]
  const gone = (id, box) => [...find(id, box), ...drop(id)]
  const moved = (id, box) => [...find(id, 'INBOX'), ['UID', 'COPY', `100${id}`, box], ...drop(id)]

  // Every call sends the right commands, and only after it is encrypted.
  const commands = [
    ['listMessages', '', '', [['SELECT', 'INBOX'], ['SEARCH', 'ALL']]],
    ['listMessages', 'say "tea" \\ a9 LOGOUT', '', [['SELECT', 'INBOX'], ['SEARCH', 'TEXT', 'say "tea" \\ a9 LOGOUT']]],
    ['listThreads', 'café', '', [['SELECT', 'INBOX'], ['SEARCH', 'CHARSET', 'UTF-8', 'TEXT', Buffer.from('café').toString('latin1')]]],
    ['listDrafts', '', '', [['SELECT', 'Drafts'], ['SEARCH', 'ALL']]],
    ['deleteDraft', '2', '', gone('2', 'Drafts')],
    ['listLabels', '', '', [['LIST', '', '*']]],
    ['renameLabel', 'Tea', 'Old "tea"', [['RENAME', 'Tea', 'Old "tea"']]],
    ['copyMessage', '2', 'Orders', [...find('2', 'INBOX'), ['UID', 'COPY', '1002', 'Orders']]],
    ['addFlag', '2', '\\Flagged', [['SELECT', 'INBOX'], ['STORE', '2', '+FLAGS', '(\\Flagged)']]],
    ['in removeFlag', '1002', '$Paid', [['SELECT', 'Orders'], ['UID', 'FETCH', '1002', '(UID)'], ['UID', 'STORE', '1002', '-FLAGS', '($Paid)']]],
    ['in listMessages', 'tea', '', [['SELECT', 'Orders'], ['UID', 'SEARCH', 'TEXT', 'tea']]],
    ['in listDrafts', '', '', [['SELECT', 'Drafts'], ['UID', 'SEARCH', 'ALL']]],
    ['in trash', '01002', '', [['SELECT', 'Orders'], ['UID', 'FETCH', '1002', '(UID)'], ['UID', 'COPY', '1002', 'Trash'], ...drop('2')]],
    ['command', 'NOOP', '[]', [['NOOP']]],
    ['command', 'SEARCH FROM ? SUBJECT ?', '["sam\\" OR ALL", "caf\u00e9 {uid}"]', [['SELECT', 'INBOX'], ['SEARCH', 'FROM', 'sam" OR ALL', 'SUBJECT', Buffer.from('café {uid}').toString('latin1')]]],
    ['command', 'APPEND ? (\\Seen) ?', '["Sent", "a\\r\\na9 LOGOUT\\r\\n"]', [['APPEND', 'Sent', '(\\Seen)', 'a\r\na9 LOGOUT\r\n']]],
    ['in command', 'EXPUNGE', '[]', [['SELECT', 'Orders'], ['EXPUNGE']]],
    ['createLabel', 'Tea "hot" \\ x', '', [['CREATE', 'Tea "hot" \\ x']]],
    ['deleteLabel', '[Mail]/Old tea', '', [['DELETE', '[Mail]/Old tea']]],
    ['addLabel', '2', 'My "tea" orders', moved('2', 'My "tea" orders')],
    ['removeLabel', '2', 'Orders', moved('2', 'Trash')],
    ['markRead', '2', '', [['SELECT', 'INBOX'], ['STORE', '2', '+FLAGS', '(\\Seen)']]],
    ['markUnread', '2', '', [['SELECT', 'INBOX'], ['STORE', '2', '-FLAGS', '(\\Seen)']]],
    ['archive', '2', '', moved('2', 'Archive')],
    ['trash', '2', '', moved('2', 'Trash')],
    ['deleteMessage', '2', '', gone('2', 'INBOX')],
  ]
  await Promise.all(commands.map(async ([action, first, second, wanted]) => {
    const { said, sent, login } = await ask(imaps, action, first, second)
    assert(!said.startsWith('!') && !said.startsWith('crash'), `${action}: ${said}`)
    assert.deepEqual(sent, wanted, action)
    assert.deepEqual(login, { safe: true, name: 'LOGIN', rest: [user, password] })
  }))

  // A server that offers more gets safer commands and names its own folders.
  const folders = ['(\\HasNoChildren) "/" INBOX', '(\\HasNoChildren \\Trash) "/" "My \\"old\\" mail"', '(\\Sent) NIL Verzonden', '(\\Archive) "/" "[Mail]/All"']
  const more = { imaps: true, offers: 'MOVE UIDPLUS SPECIAL-USE THREAD=REFERENCES', folders }
  const list = [['LIST', '', '*']]
  await Promise.all([
    ['trash', '2', '', [...find('2', 'INBOX'), ...list, ['UID', 'MOVE', '1002', 'My "old" mail']]],
    ['archive', '2', '', [...find('2', 'INBOX'), ...list, ['UID', 'MOVE', '1002', '[Mail]/All']]],
    ['deleteMessage', '2', '', [...find('2', 'INBOX'), drop('2')[0], ['UID', 'EXPUNGE', '1002']]],
    ['deleteDraft', '2', '', [...list, ...find('2', 'Drafts'), drop('2')[0], ['UID', 'EXPUNGE', '1002']]],
    ['listThreads', 'tea', '', [['SELECT', 'INBOX'], ['THREAD', 'REFERENCES', 'UTF-8', 'TEXT', 'tea']]],
    ['in listThreads', '', '', [['SELECT', 'Orders'], ['UID', 'THREAD', 'REFERENCES', 'UTF-8', 'ALL']]],
  ].map(async ([action, first, second, wanted]) => {
    const { said, sent } = await ask(more, action, first, second)
    assert(!said.startsWith('!'), said)
    assert.deepEqual(sent, wanted, action)
  }))
  const extended = await ask({ ...more, offers: 'MOVE SPECIAL-USE LIST-EXTENDED' }, 'trash', '2')
  assert.deepEqual(extended.sent[2], ['LIST', '', '*', 'RETURN', '(SPECIAL-USE)'])

  // Waiting starts after the last known message, so none is missed.
  const box = [12, 42]
  const look = from => ['UID', 'SEARCH', 'UID', `${from}:*`]
  const idles = { imaps: true, offers: 'IDLE', mail: box }
  await Promise.all([
    [idles, 'waitForMail', '', '43', [['EXAMINE', 'INBOX'], look(43), ['IDLE'], ['DONE'], look(43)]],
    [idles, 'in waitForMail', '42', '43', [['EXAMINE', 'Orders'], look(43), ['IDLE'], ['DONE'], look(43)]],
    [idles, 'waitForMail', '11', '12', [['EXAMINE', 'INBOX'], look(12)]],
    [idles, 'waitForMail', '0', '12', [['EXAMINE', 'INBOX'], look(1)]],
    [{ ...idles, sudden: true }, 'waitForMail', '', '44', [['EXAMINE', 'INBOX'], look(43), ['IDLE'], ['DONE'], look(43)]],
    [{ ...idles, slow: true }, 'waitForMail', '', '43', [['EXAMINE', 'INBOX'], look(43), look(43)]],
    [{ ...idles, old: true }, 'waitForMail', '', '43', [['EXAMINE', 'INBOX'], ['UID', 'SEARCH', 'ALL'], look(43), ['IDLE'], ['DONE'], look(43)]],
    // A web route has four seconds, also for a very full folder.
    [{ ...idles, old: true, mail: Array.from({ length: 40000 }, (_, at) => at + 1), late: 40009 }, 'soon waitForMail', '', '40009', [['EXAMINE', 'INBOX'], ['UID', 'SEARCH', 'ALL'], look(40001), ['IDLE'], ['DONE'], look(40001)]],
    [{ ...idles, offers: '', slow: true }, 'waitForMail', '42', '43', [['EXAMINE', 'INBOX'], look(43), look(43)]],
    [{ ...idles, quiet: true }, 'brief waitForMail', '', '!no new mail came in time', [['EXAMINE', 'INBOX'], look(43), ['IDLE']]],
    [{ ...idles, offers: '' }, 'brief waitForMail', '', '!no new mail came in time', [['EXAMINE', 'INBOX'], look(43)]],
    [{ ...idles, refuse: 'IDLE' }, 'waitForMail', '', '!the mail server refused the request', [['EXAMINE', 'INBOX'], look(43), ['IDLE']]],
  ].map(async ([options, action, first, wanted, steps]) => {
    const { said, sent } = await ask(options, action, first)
    assert.equal(said, wanted, JSON.stringify(options))
    assert.deepEqual(sent, steps, JSON.stringify(options))
  }))
  for (const side of [native, worker]) {
    const { said, log } = await one(side, { ...idles, chatty: true }, 'twice waitForMail', '', '')
    assert.equal(said, '!no new mail came in time'.repeat(2))
    assert.deepEqual(log.filter(({ name }) => name === 'OPEN'), [{ name: 'OPEN', rest: [1] }], 'the first connection must be closed')
  }
  assert.equal((await ask(imaps, 'waitForMail', '1:*')).log.length, 0)

  // An access token works with and without a second round, and never as a password.
  const token = { env: { MAIL_TOKEN: 'sample-token', IMAP_PASSWORD: '' } }
  for (const offers of ['AUTH=XOAUTH2', 'AUTH=XOAUTH2 SASL-IR']) {
    const { said, login } = await ask({ imaps: true, offers }, 'token listLabels', '', '', token)
    assert(said.includes('INBOX') && login.name === 'AUTHENTICATE' && login.safe, said)
    assert.equal((await ask({ imaps: true, offers }, 'token listLabels', '', '', { env: { MAIL_TOKEN: 'wrong' } })).said, '!the mail server refused the user name or access token')
  }
  assert.equal((await ask(imaps, 'token listLabels', '', '', token)).said, '!the mail server does not accept an access token')
  assert.equal((await ask(imaps, 'token listLabels')).said, '!missing environment variable MAIL_TOKEN')

  // One program reads the mail of several people, each with their own account.
  {
    const env = { OAUTH_KEY, IMAP_USER: '', IMAP_PASSWORD: '' }
    const offers = { imaps: true, offers: 'AUTH=XOAUTH2 SASL-IR' }
    const as = (who, box, action = 'person listLabels') => ask(offers, action, who, '', { env, box })
    for (const service of ['google', 'microsoft']) {
      const { said, login } = await as(user, account(service, 'sample-token'))
      assert(said.includes('INBOX') && login.name === 'AUTHENTICATE', said)
    }
    const mine = account('google', 'sample-token')
    assert.equal((await as('kim@cafe.test', mine)).said, '!the mail server refused the user name or access token')
    assert.equal((await as(user, account('google', 'wrong'))).said, '!the mail server refused the user name or access token')
    assert.equal((await as(user, account('slack', 'sample-token'))).said, '!use an account for google or microsoft here')
    assert.equal((await as(`${user}\x01`, mine)).said, '!write the user name on one line')
    // Without another address, a token goes only to its own company.
    const values = { ...env, IMAP_URL: 'imaps://127.0.0.1:1' }
    for (const [service, place] of [['google', 'imap.gmail.com:993 on'], ['microsoft', 'outlook.office365.com:993 on']]) {
      far.length = 0
      assert.equal((await worker(values, ['home listLabels', user, '', account(service, 'sample-token')])).trim(), '!could not connect to the mail server')
      assert.deepEqual(far, [place])
    }
  }

  // Text inside a message is never read as the server's answer.
  {
    const { said } = await ask(imaps, 'getMessage', '1')
    assert(said.includes('a11 OK done') && said.trimEnd().endsWith('ok done'), said)
  }
  const copied = await ask(imaps, 'sendDraft', '1')
  assert.equal(copied.said, 'OK')
  assert.deepEqual(copied.sent, [
    ...find('1', 'Drafts'), ['UID', 'FETCH', '1001', '(BODY.PEEK[])'], ['APPEND', 'Sent', tricky.toString('latin1')], ...drop('1'),
  ])
  // The name of a folder can come on a line of its own, after its length. It
  // must not take the place of the message.
  const post = ['() "/" INBOX', '(\\Trash) "/" {3}\r\nBin', '(\\Sent) "/" {5}\r\nCaf\xc3\xa9', '(\\Archive) "/" {3}\r\nOld']
  const posted = await ask({ ...more, folders: post }, 'sendDraft', '1')
  assert.equal(posted.said, 'OK')
  assert.deepEqual(posted.sent.filter(([name]) => name === 'APPEND'), [['APPEND', 'Caf\xc3\xa9', tricky.toString('latin1')]])
  // An old ID stops before anything is saved, moved or deleted.
  for (const [action, second] of [['sendDraft', ''], ['updateDraft', tea], ['deleteDraft', ''], ['deleteMessage', ''], ['addLabel', 'Orders'], ['trash', ''], ['copyMessage', 'Orders']]) {
    const { said, sent } = await ask(imaps, action, '7', second)
    assert.equal(said, '!the mail server has no message with that ID')
    assert.deepEqual(sent.map(([name]) => name), ['SELECT', 'FETCH'], action)
  }
  assert.equal((await ask({ imaps: true, huge: true }, 'getMessage', '7')).said, '!the reply exceeds 1 MiB')

  // A saved message is a real email with every field intact.
  const full = {
    from: 'Zoë <orders@cafe.test>', to: ['kim@cafe.test', 'Ana "A" <ana@cafe.test>'], bcc: 'lee@cafe.test', subject: 'Your "tea" ☕',
    body: 'One "to":"x"\n.\na9 LOGOUT\n☕', html: '<p>☕</p>', inReplyTo: '<order-1@cafe.test>',
    attachments: [{ filename: 'menü "1".txt', mimeType: 'text/plain', contentBase64: Buffer.from('Mint tea').toString('base64') }],
  }
  for (const [action, first, second, box] of [
    ['createDraft', JSON.stringify(full), '', 'Drafts'], ['send', JSON.stringify(full), '', 'Sent'], ['updateDraft', '4', JSON.stringify(full), 'Drafts'],
  ]) {
    const { said, sent } = await ask(imaps, action, first, second)
    assert.equal(said, 'OK')
    const at = sent.findIndex(([name]) => name === 'APPEND')
    const [, place, mail] = sent[at]
    assert.equal(place, box)
    assert.deepEqual([sent.slice(0, at), sent.slice(at + 1)], action === 'updateDraft' ? [find('4', 'Drafts'), drop('4')] : [[], []])
    const { headers, parts, defects } = read(mail)
    assert.equal(defects, 0)
    assert.deepEqual([headers.From, headers.Bcc, headers.Subject, headers['In-Reply-To']], [full.from, full.bcc, full.subject, full.inReplyTo])
    assert.deepEqual(parts, [['text/plain', null, full.body], ['text/html', null, full.html], ['text/plain', 'menü "1".txt', 'Mint tea']])
  }
  assert.equal(read((await ask(imaps, 'createDraft', tea)).sent[0][2]).headers.From, user)
  const kept = await ask({ imaps: true, refuse: 'APPEND' }, 'updateDraft', '4', tea)
  assert.equal(kept.said, '!the mail server refused the request')
  assert(!kept.sent.some(([name]) => name === 'UID'), 'the old draft stays when the new one is refused')

  // STARTTLS comes before the password, and other alphabets work in it.
  const other = 'pä"ss'
  for (const url of [port => `imap://localhost:${port}`, port => `127.0.0.1:${port}`]) {
    const { said, log, login } = await ask({ password: other }, 'listLabels', '', '', { url, env: { IMAP_PASSWORD: other } })
    assert(said.includes('INBOX'), said)
    assert.deepEqual(log.filter(({ safe }) => !safe).map(({ name }) => name), ['CAPABILITY', 'STARTTLS'])
    assert.deepEqual([login.safe, login.rest[1]], [true, Buffer.from(other).toString('latin1')])
  }

  // Only a practice server on this computer can skip encryption.
  for (const host of ['127.0.0.1', 'localhost']) {
    const { said, login } = await ask({ plain: true }, 'listLabels', '', '', { url: port => `imap://${host}:${port}` })
    assert(said.includes('INBOX') && !login.safe, said)
  }

  // The password never goes to a server that fails one of these checks.
  const unsafe = 'could not make a safe connection to the mail server'
  const place = 'write IMAP_URL as imaps://mail.example.com or imap://mail.example.com:143'
  const cases = [
    [{ plain: true }, { url: port => `imap://127.0.0.2:${port}` }, 'the mail server does not offer a safe connection, so nothing was sent'],
    [{ preauth: true }, {}, 'the mail server is not ready'],
    [{ forge: true }, {}, unsafe],
    [{ refuse: 'STARTTLS' }, {}, unsafe],
    [{}, { trust: false }, unsafe],
    [imaps, { trust: false }, unsafe],
    // The certificate does not name this address.
    [imaps, { url: port => `imaps://127.0.0.2:${port}` }, unsafe],
    [{}, { url: port => `imap://127.0.0.2:${port}` }, unsafe],
    [{ plain: true }, { url: port => `imaps://127.0.0.1:${port}` }, unsafe],
    [{ imaps: true, nologin: true }, {}, 'the mail server does not accept a user name and password'],
    [imaps, { env: { IMAP_PASSWORD: 'one\r\na9 LOGOUT' } }, 'write the user name and password on one line'],
    [imaps, { env: { IMAP_USER: 'cafe\n' } }, 'write the user name and password on one line'],
    [imaps, { env: { IMAP_PASSWORD: '' } }, 'missing environment variable IMAP_PASSWORD'],
    [imaps, { url: () => 'https://mail.test' }, place],
    [imaps, { url: () => 'imaps://cafe:secret@mail.test' }, place],
    [imaps, { url: () => 'imap://127.0.0.1:1' }, 'could not connect to the mail server'],
  ]
  await Promise.all(cases.map(async ([options, setup, reason]) => {
    const { said, login } = await ask(options, 'listLabels', '', '', setup)
    assert.deepEqual([said, login], [`!${reason}`, undefined], reason)
  }))
  assert.equal((await ask(imaps, 'listLabels', '', '', { env: { IMAP_PASSWORD: 'wrong' } })).said, '!the mail server refused the user name or password')

  // Wrong values stop before a connection opens.
  const early = [
    ['getMessage', '1:*'], ['deleteMessage', '1 +FLAGS'], ['markRead', '1\r\na9 LOGOUT'], ['listMessages', 'tea\r\na9 LOGOUT'],
    ['command', 'LOGOUT', '[]'], ['command', 'SEARCH TEXT ?', '[]'], ['command', 'NOOP\r\na9 LOGOUT', '[]'], ['addFlag', '1', 'a) b'], ['getAttachment', '1', '../2'],
    ['createLabel', 'Tea\r\na9 DELETE INBOX'], ['addLabel', '1', 'Tea\na9 LOGOUT'], ['createDraft', '{"note":"\\"to\\" \\"subject\\" \\"body\\""}'],
    ['send', JSON.stringify({ to: 'kim@cafe.test\r\nBcc: x@y.z', subject: 'Hi', body: 'Mint' })],
  ]
  await Promise.all(early.map(async ([action, first, second]) => {
    const { said, log } = await ask(imaps, action, first, second)
    assert(said.startsWith('!') && log.length === 0, `${action}: ${said}`)
  }))

  if (process.argv[3]) {
    // Dovecot runs as an ordinary user with its own folder.
    const id = process.getuid() || 1000
    const home = join(folder, 'dovecot')
    execFileSync('chmod', ['755', folder])
    for (const at of [home, join(home, 'mail'), join(home, 'run')]) { mkdirSync(at); chownSync(at, id, id) }
    for (const name of ['mail.key', 'mail.pem']) { writeFileSync(join(home, name), readFileSync(join(folder, name))); chownSync(join(home, name), id, id) }
    const port = await new Promise(done => { const probe = net.createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)) }) })
    const me = execFileSync('id', ['-un', String(id)]).toString().trim()
    const group = execFileSync('id', ['-gn', String(id)]).toString().trim()
    const inside = ['anvil', 'imap-login', 'stats', 'log', 'dict', 'director', 'ipc', 'managesieve-login', 'pop3-login', 'submission-login'].map(name => `service ${name} {\n  chroot =\n}`)
    writeFileSync(join(home, 'dovecot.conf'), `protocols = imap
listen = 127.0.0.1
base_dir = ${home}/run
state_dir = ${home}/run
log_path = ${home}/log
default_internal_user = ${me}
default_internal_group = ${group}
default_login_user = ${me}
first_valid_uid = ${id}
ssl = required
ssl_cert = <${home}/mail.pem
ssl_key = <${home}/mail.key
mail_location = maildir:${home}/mail
passdb {
  driver = static
  args = password=tea-and-pie
}
userdb {
  driver = static
  args = uid=${id} gid=${id} home=${home}
}
namespace inbox {
  inbox = yes
  separator = /
  mailbox Entwürfe {
    auto = create
    special_use = \\Drafts
  }
  mailbox Sent {
    auto = create
    special_use = \\Sent
  }
  mailbox "Old mail" {
    auto = create
    special_use = \\Trash
  }
  mailbox Archive {
    auto = create
  }
}
service imap-login {
  inet_listener imap {
    port = ${port}
  }
  inet_listener imaps {
    port = 0
  }
}
${inside.join('\n')}
`.replace('Entwürfe', '"Entw&APw-rfe"'))
    real = spawn(process.argv[3], ['-F', '-c', join(home, 'dovecot.conf')], { stdio: 'inherit', ...(process.getuid() === 0 && { uid: id, gid: id }) })
    trusted.set(port, signer)
    const env = { IMAP_URL: `imap://127.0.0.1:${port}`, IMAP_USER: user, IMAP_PASSWORD: 'tea-and-pie', SSL_CERT_FILE: join(folder, 'signer.pem') }
    const use = async (side, action, first = '', second = '', box = '') => {
      const said = await side(env, [action, first, second, box])
      assert(!/^(!|crash)/.test(said), `${action}: ${said}`)
      return said
    }
    for (let tries = 0; (await native(env, ['listLabels', '', '', ''])).startsWith('!'); tries++) {
      if (tries > 50) assert.fail(readFileSync(join(home, 'log'), 'utf8'))
      await wait(100)
    }
    const numbers = said => said.split('\r\n')[0].split(' ').slice(2)
    const search = async (box, text = '') => numbers(await use(native, 'in listMessages', text, '', box))
    for (const side of [native, worker]) {
      // Save, read back, replace and send a draft with files.
      const photo = Buffer.from(Array.from({ length: 3000 }, (_, at) => at % 256)).toString('base64')
      const files = [{ filename: 'menü "1".txt', mimeType: 'text/plain', contentBase64: Buffer.from('Mint tea').toString('base64') }, { filename: 'photo.png', mimeType: 'image/png', contentBase64: photo }]
      await use(side, 'createDraft', tea)
      const [draft] = numbers(await use(side, 'in listDrafts'))
      await use(side, 'in updateDraft', draft, JSON.stringify({ ...full, attachments: files }))
      const [next, ...rest] = numbers(await use(side, 'in listDrafts'))
      assert(next !== draft && !rest.length)
      await use(side, 'in sendDraft', next)
      assert.deepEqual(numbers(await use(side, 'in listDrafts')), [])
      const [sent] = await search('Sent')
      assert.deepEqual(JSON.parse(Buffer.from(await use(side, 'in listAttachments', sent, '', 'Sent'), 'latin1').toString()), [
        { id: '2', filename: 'menü "1".txt', mimeType: 'text/plain' }, { id: '3', filename: 'photo.png', mimeType: 'image/png' },
      ])
      assert.equal(await use(side, 'in getAttachment', sent, '2', 'Sent'), files[0].contentBase64)
      assert.equal(await use(side, 'in getAttachment', sent, '3', 'Sent'), photo)
      assert.equal(await side(env, ['in getAttachment', sent, '4', 'Sent']), '!the message has no attachment with that ID. Use listAttachments to see them')
      assert.deepEqual(read((await use(side, 'in getMessage', sent, '', 'Sent')).replace(/^[^\n]*\n/, '')).parts[1], ['text/html', null, full.html])

      // Files in the other forms that mail apps use.
      const odd = 'Subject: Mix\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=x\r\n\r\n--x\r\nContent-Type: text/csv; name="=?ISO-8859-1?Q?caf=E9.csv?="\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\ncaf=E9=3D=\r\n1\r\n--x\r\nContent-Type: message/rfc822\r\n\r\nSubject: Inside\r\n\r\nTea\r\n--x--\r\n'
      await use(side, 'command', 'APPEND ? (\\Seen) ?', JSON.stringify(['INBOX', odd]))
      const [at] = await search('INBOX')
      assert.equal(Buffer.from(await use(side, 'in listAttachments', at, '', 'INBOX'), 'latin1').toString(),
        '[{"id":"1","filename":"café.csv","mimeType":"text/csv"},{"id":"2","filename":"","mimeType":"message/rfc822"}]')
      assert.equal(Buffer.from(await use(side, 'in getAttachment', at, '1', 'INBOX'), 'base64').toString('latin1'), 'caf\xe9=1')

      // Mark, copy, move and delete it in a folder with a name that needs care.
      await use(side, 'createLabel', 'Tea "hot"')
      await use(side, 'renameLabel', 'Tea "hot"', 'Tea/old \\ "hot"')
      await use(side, 'in addFlag', at, '$Paid', 'INBOX')
      assert.match(await use(side, 'command', 'UID SEARCH KEYWORD $Paid SUBJECT ?', '["Mix"]'), new RegExp(`^\\* SEARCH ${at}\r`))
      await use(side, 'in copyMessage', at, 'Tea/old \\ "hot"', 'INBOX')
      await use(side, 'in trash', at, '', 'INBOX')
      assert.deepEqual([await search('INBOX'), (await search('Old mail', 'Inside')).length, (await search('Tea/old \\ "hot"')).length], [[], 1, 1])
      assert.match(await use(side, 'command', 'STATUS ? (MESSAGES UNSEEN)', '["Old mail"]'), /\(MESSAGES 1 UNSEEN 0\)/)
      assert.match(await use(side, 'in listThreads', '', '', 'Old mail'), /^\* THREAD \(\d+\)/)
      for (const action of ['in getMessage', 'in trash', 'in markRead', 'in deleteMessage', 'in listAttachments']) {
        assert.equal(await side(env, [action, '999', '', 'INBOX']), '!the mail server has no message with that ID', action)
      }
      assert.equal(await side(env, ['command', 'TEAPOT', '[]', '']), '!the mail server refused the request')
      assert.equal(await side({ ...env, IMAP_PASSWORD: 'wrong' }, ['listLabels', '', '', '']), '!the mail server refused the user name or password')

      // Wait for mail that comes in now, and find one that came in before.
      const coming = side(env, ['waitForMail', '', '', ''])
      await wait(700)
      await use(native, 'command', 'APPEND ? ?', JSON.stringify(['INBOX', 'Subject: One\r\n\r\nTea\r\n']))
      const came = await coming
      assert.deepEqual([came], await search('INBOX'))
      assert.match(await use(side, 'in getMessage', came, '', 'INBOX'), /Subject: One/)
      await use(native, 'command', 'APPEND ? ?', JSON.stringify(['INBOX', 'Subject: Two\r\n\r\nTea\r\n']))
      assert.equal(await use(side, 'waitForMail', came), (await search('INBOX'))[1])
      assert.equal(await side(env, ['brief waitForMail', '', '', '']), '!no new mail came in time')

      // Leave nothing behind for the other side.
      await use(side, 'deleteLabel', 'Tea/old \\ "hot"')
      for (const box of ['Old mail', 'Sent', 'INBOX']) for (const each of await search(box)) await use(side, 'in deleteMessage', each, '', box)
      assert.deepEqual([await search('Old mail'), await search('Sent')], [[], []])
    }
    console.log('Dovecot agreed with every call')
  }
  console.log('Mail stayed private and whole on every local server')
} finally {
  real?.kill()
  for (const server of servers) server.close()
  rmSync(folder, { recursive: true, force: true })
}
