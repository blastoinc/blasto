// Read, save and move mail on local mail servers from a native program.
// Usage: node tests/imap.mjs <blasto>
// Nothing leaves this computer. Python's mail reader checks saved messages.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import tls from 'node:tls'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-imap-'))
const user = 'cafe@cafe.test'
const password = 'pa"ss \\ word'

const calls = {
  listMessages: 1, listThreads: 1, getMessage: 1, getAttachment: 2, listDrafts: 0, createDraft: 1, updateDraft: 2,
  deleteDraft: 1, send: 1, sendDraft: 1, listLabels: 0, createLabel: 1, deleteLabel: 1, addLabel: 2, removeLabel: 2,
  markRead: 1, markUnread: 1, archive: 1, trash: 1, deleteMessage: 1,
}
const source = `import { ${Object.keys(calls).join(', ')} } from "blasto:imap";

function main(action: string, first: string, second: string): void {
${Object.entries(calls).map(([name, count]) => `    if (action === "${name}") {
        if (const text = ${name}(${['first', 'second'].slice(0, count).join(', ')})) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
}
`

const reader = `import email, email.policy, json, sys
mail = email.message_from_bytes(sys.stdin.buffer.read(), policy=email.policy.default)
parts = [[p.get_content_type(), p.get_filename(), p.get_content().decode() if isinstance(p.get_content(), bytes) else p.get_content()] for p in mail.walk() if not p.is_multipart()]
print(json.dumps({"headers": {k: str(v) for k, v in mail.items()}, "parts": parts, "defects": len(mail.defects)}))`

// A stored message that tries to look like the end of a reply.
const tricky = Buffer.from('Subject: Tea\r\n\r\n' + Array.from({ length: 12 }, (_, at) => `a${at} OK done\r\n`).join('') + '* 9 FETCH {5}\r\nCaf\xe9)\r\n', 'latin1')

// A small mail server. Each flag changes one thing that it does. It reads
// quoted text and text with a length the way a real one does.
function serve(options = {}) {
  const log = []
  const talk = (socket, safe) => {
    let held = ''
    let words = []
    const say = text => socket.write(Buffer.from(text + '\r\n', 'latin1'))
    socket.on('error', () => {})
    socket.on('data', data => {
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
          say(`* CAPABILITY IMAP4rev1${safe || options.plain ? '' : ' STARTTLS'}${options.nologin || (!safe && !options.plain) ? ' LOGINDISABLED' : ''}`)
          say(`${tag} OK done`)
        } else if (name === 'STARTTLS') {
          if (options.refuse === name) { say(`${tag} NO private-detail`); continue }
          socket.removeAllListeners('data')
          socket.write(`${tag} OK go\r\n${options.forge ? '* CAPABILITY IMAP4rev1\r\n' : ''}`)
          talk(new tls.TLSSocket(socket, { isServer: true, key, cert }), true)
          return
        } else if (options.refuse === name || (name === 'LOGIN' && rest[1] !== Buffer.from(options.password ?? password).toString('latin1'))) {
          say(`${tag} NO private-detail ${rest.join(' ')}`)
        } else {
          if (name === 'SEARCH') say('* SEARCH 1 2')
          if (name === 'LIST') say('* LIST () "/" INBOX')
          const at = name === 'UID' ? rest[1] : rest[0]
          if (name === 'FETCH' && rest[1] === '(UID)') {
            if (at !== '7') say(`* ${at} FETCH (UID 100${at})`)
          } else if ((name === 'FETCH' || rest[0] === 'FETCH') && !options.huge) socket.write(Buffer.concat([Buffer.from(`* 1 FETCH (BODY[] {${tricky.length}}\r\n`), tricky, Buffer.from(')\r\n')]))
          else if (name === 'FETCH') say('* 1 FETCH (BODY[] {99999999999999999999999}')
          say(`${tag} ok done`)
        }
      }
    })
  }
  const hello = options.preauth ? '* PREAUTH welcome\r\n' : '* OK ready\r\n'
  const start = safe => socket => { socket.write(hello); talk(socket, safe) }
  const server = options.imaps ? tls.createServer({ key, cert }, start(true)) : net.createServer(start(false))
  server.on('tlsClientError', () => {})
  return new Promise(done => server.listen(0, '0.0.0.0', () => done({ port: server.address().port, log, close: () => server.close() })))
}

let key
let cert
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
  execFileSync(cli, ['build', 'mail.blasto', '-o', 'mail'], { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] })

  // Each call gets its own server, so its log holds one conversation.
  const ask = async (options, action, first = '', second = '', { url, env = {}, trust = true } = {}) => {
    const server = await serve(options)
    servers.push(server)
    const values = {
      IMAP_URL: url?.(server.port) ?? `${options.imaps ? 'imaps' : 'imap'}://127.0.0.1:${server.port}`,
      IMAP_USER: user, IMAP_PASSWORD: password, ...(trust && { SSL_CERT_FILE: join(folder, 'signer.pem') }), ...env,
    }
    const said = await new Promise(done => execFile(join(folder, 'mail'), [action, first, second], { env: values, encoding: 'latin1' },
      (error, out, problem) => done(error ? `crash: ${problem}` : out.replace(/\n$/, ''))))
    server.close()
    if (said.startsWith('!')) {
      for (const secret of [password, 'wrong', 'private-detail', user, 'kim@', 'Mint', '127.0.0']) assert(!said.includes(secret), said)
    }
    const at = server.log.findIndex(({ name }) => name === 'LOGIN')
    const sent = server.log.slice(at + 1).map(({ name, rest }) => [name, ...rest])
    return { said, sent: at < 0 ? [] : sent, login: server.log[at], log: server.log }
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

  // Text inside a message is never read as the server's answer.
  for (const [action, second] of [['getMessage', ''], ['getAttachment', '2']]) {
    const { said } = await ask(imaps, action, '1', second)
    assert(said.includes('a11 OK done') && said.trimEnd().endsWith('ok done'), said)
  }
  const copied = await ask(imaps, 'sendDraft', '1')
  assert.equal(copied.said, 'OK')
  assert.deepEqual(copied.sent, [
    ...find('1', 'Drafts'), ['UID', 'FETCH', '1001', '(BODY.PEEK[])'], ['APPEND', 'Sent', tricky.toString('latin1')], ...drop('1'),
  ])
  // An old ID stops before anything is saved, moved or deleted.
  for (const [action, second] of [['sendDraft', ''], ['updateDraft', tea], ['deleteDraft', ''], ['deleteMessage', ''], ['addLabel', 'Orders'], ['trash', '']]) {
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
    ['createLabel', 'Tea\r\na9 DELETE INBOX'], ['addLabel', '1', 'Tea\na9 LOGOUT'], ['createDraft', '{"note":"\\"to\\" \\"subject\\" \\"body\\""}'],
    ['send', JSON.stringify({ to: 'kim@cafe.test\r\nBcc: x@y.z', subject: 'Hi', body: 'Mint' })],
  ]
  await Promise.all(early.map(async ([action, first, second]) => {
    const { said, log } = await ask(imaps, action, first, second)
    assert(said.startsWith('!') && log.length === 0, `${action}: ${said}`)
  }))
  console.log('Mail stayed private and whole on every local server')
} finally {
  for (const server of servers) server.close()
  rmSync(folder, { recursive: true, force: true })
}
