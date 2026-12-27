// Read, save, send and move mail on a local JMAP server from a native program
// and from a Worker. Usage: node tests/fastmail.mjs <blasto>
// Nothing leaves this computer. Python's mail reader checks saved messages.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-fastmail-'))
const token = 'sample-token'
const MAIL = 'urn:ietf:params:jmap:mail'
const SEND = 'urn:ietf:params:jmap:submission'

const calls = {
  listMessages: 1, listThreads: 1, getMessage: 1, getAttachment: 2, listDrafts: 0, createDraft: 1, updateDraft: 2,
  deleteDraft: 1, send: 1, sendDraft: 1, listLabels: 0, createLabel: 1, deleteLabel: 1, addLabel: 2, removeLabel: 2,
  markRead: 1, markUnread: 1, archive: 1, trash: 1, deleteMessage: 1, run: 2,
}
const source = `import { ${Object.keys(calls).join(', ')}, request, requestBytes } from "blasto:fastmail";

function main(action: string, first: string, second: string): void {
${Object.entries(calls).map(([name, count]) => `    if (action === "${name}") {
        if (const text = ${name}(${['first', 'second'].slice(0, count).join(', ')})) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }`).join('\n')}
    if (action === "request") {
        if (const text = request("POST", first, second)) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }
    if (action === "requestBytes") {
        if (const text = requestBytes("GET", first, "")) { console.log(text); } else (const reason) { console.log("!" + reason); }
    }
}
`

const reader = `import email, email.policy, json, sys
mail = email.message_from_bytes(sys.stdin.buffer.read(), policy=email.policy.default)
parts = [[p.get_content_type(), p.get_filename(), p.get_content().decode() if isinstance(p.get_content(), bytes) else p.get_content()] for p in mail.walk() if not p.is_multipart()]
print(json.dumps({"headers": {k: str(v) for k, v in mail.items()}, "parts": parts, "defects": len(mail.defects)}))`
const read = raw => JSON.parse(execFileSync('python3', ['-I', '-c', reader], { input: raw }))

// A small mail server that follows RFC 8620 and RFC 8621. It keeps messages,
// and refuses what a real one refuses. Each flag changes one thing.
async function serve(options = {}) {
  const boxes = [['b-in', 'inbox'], ['b-dr', 'drafts'], ['b-se', 'sent'], ['b-ar', 'archive'], ['b-tr', 'trash'], ['b-me', null]]
    .map(([id, role]) => ({ id, role, name: role ?? 'Menus' }))
  const mails = new Map()
  const blobs = new Map([['blob-menu', Buffer.from('caf\xe9 menu', 'latin1')]])
  const log = []
  const sent = []
  let next = 0
  mails.set('m1', {
    id: 'm1', threadId: 't1', mailboxIds: { 'b-in': true, 'b-me': true }, keywords: {}, subject: 'Tea "now"',
    from: [{ name: 'Sam', email: 'sam@cafe.test' }], attachments: [{ partId: '2', blobId: 'blob-menu', name: 'menü.pdf', type: 'application/pdf' }],
  })
  // Change a message with paths such as mailboxIds/b-in, as a server does.
  const patch = (mail, changes) => {
    const copy = structuredClone(mail)
    for (const [path, value] of Object.entries(changes)) {
      const [name, key, more] = path.split('/')
      if (more !== undefined || !['mailboxIds', 'keywords'].includes(name)) return { type: 'invalidPatch' }
      if (key === undefined) copy[name] = value
      else if (value === null) delete copy[name][key]
      else copy[name][key] = value
    }
    if (!Object.keys(copy.mailboxIds).length || Object.keys(copy.mailboxIds).some(id => !boxes.some(box => box.id === id))) {
      return { type: 'invalidProperties' }
    }
    mails.set(mail.id, copy)
    return null
  }
  const run = (method, args, replies) => {
    if (method === 'Core/echo') return args
    if (args.accountId !== (method.startsWith('EmailSubmission') || method.startsWith('Identity') ? 'send-1' : 'mail 1')) {
      return { error: 'accountNotFound' }
    }
    const [kind, verb] = method.split('/')
    if (method === 'Mailbox/get') return { list: boxes, notFound: [] }
    if (method === 'Identity/get') return { list: [{ id: 'who-1', name: 'Zoë', email: 'orders@cafe.test' }, { id: 'who-2', name: '', email: '*@shop.test' }] }
    if (method === 'Email/query') {
      const { hasKeyword, text } = args.filter
      const ids = [...mails.values()].filter(mail => (!hasKeyword || mail.keywords[hasKeyword]) && (!text || mail.subject.includes(text))).map(mail => mail.id)
      return { ids }
    }
    if (method === 'Email/get') {
      const ref = args['#ids']
      const ids = ref ? replies.find(([name, , id]) => id === ref.resultOf && name === ref.name)[1].ids : args.ids
      return { list: ids.filter(id => mails.has(id)).map(id => mails.get(id)), notFound: ids.filter(id => !mails.has(id)) }
    }
    if (method === 'Email/import') {
      const { blobId, mailboxIds, keywords } = args.emails.mail
      const raw = blobs.get(blobId)
      if (!raw) return { created: null, notCreated: { mail: { type: 'invalidProperties' } } }
      if ([...mails.values()].some(mail => mail.raw && Buffer.compare(mail.raw, raw) === 0)) return { notCreated: { mail: { type: 'alreadyExists' } } }
      const { headers } = read(raw)
      const id = `m-new${++next}`
      mails.set(id, { id, threadId: id, mailboxIds, keywords, subject: headers.Subject, from: headers.From ? [{ email: /[^<\s]+@[^>\s]+/.exec(headers.From)[0] }] : null, raw })
      return { created: { mail: { id, blobId } }, notCreated: null }
    }
    if (method === 'EmailSubmission/set') {
      const { identityId, emailId } = args.create.send
      if (options.refuse) return { created: null, notCreated: { send: { type: 'forbiddenToSend', description: 'private-detail' } } }
      sent.push({ identityId, raw: mails.get(emailId).raw })
      if (options.stuck) return { created: { send: { id: 's1' } }, also: options.stuck }
      assert.equal(patch(mails.get(emailId), args.onSuccessUpdateEmail['#send']), null)
      return { created: { send: { id: 's1' } }, also: ['Email/set', { updated: { [emailId]: null } }] }
    }
    if (verb === 'set') {
      const list = kind === 'Mailbox' ? new Map(boxes.map(box => [box.id, box])) : mails
      const reply = {}
      for (const [id, value] of Object.entries(args.create ?? {})) {
        const box = { id: `b-${++next}`, role: null, ...value }
        boxes.push(box)
        reply.created = { [id]: { id: box.id } }
      }
      for (const [id, value] of Object.entries(args.update ?? {})) {
        const problem = list.has(id) ? patch(list.get(id), value) : { type: 'notFound', description: 'private-detail' }
        reply[problem ? 'notUpdated' : 'updated'] = { [id]: problem }
      }
      for (const id of args.destroy ?? []) {
        const full = kind === 'Mailbox' && [...mails.values()].some(mail => mail.mailboxIds[id])
        if (!list.has(id) || full) { reply.notDestroyed = { [id]: { type: full ? 'mailboxHasEmail' : 'notFound' } }; continue }
        if (kind === 'Mailbox') boxes.splice(boxes.findIndex(box => box.id === id), 1)
        else mails.delete(id)
        reply.destroyed = [id]
      }
      return reply
    }
    return { error: 'unknownMethod' }
  }
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    log.push(`${request.method} ${request.url}`)
    if (request.headers.authorization !== `Bearer ${token}`) return response.writeHead(401).end('private-detail')
    const base = `http://127.0.0.1:${server.address().port}`
    const say = data => response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
    if (request.url === '/jmap/session') {
      return say({
        capabilities: { 'urn:ietf:params:jmap:core': {}, [MAIL]: {}, ...(!options.readOnly && { [SEND]: {} }) },
        primaryAccounts: { [MAIL]: 'mail 1', ...(!options.readOnly && { [SEND]: 'send-1' }) },
        apiUrl: options.away ?? `${base}/api/`,
        uploadUrl: `${base}/up/{accountId}/`,
        downloadUrl: `${base}/down/{accountId}/{blobId}/{name}?type={type}`,
      })
    }
    if (request.url === '/up/mail%201/') {
      assert.equal(request.headers['content-type'], 'message/rfc822')
      blobs.set(`blob-${++next}`, body)
      return say({ blobId: `blob-${next}`, size: body.length })
    }
    if (request.url === '/down/mail%201/blob-menu/file?type=application%2Foctet-stream') return response.end(blobs.get('blob-menu'))
    if (request.url !== '/api/') return response.writeHead(404).end('private-detail')
    const { using, methodCalls } = JSON.parse(body)
    assert(using.includes(MAIL))
    const replies = []
    for (const [method, args, id] of methodCalls) {
      const { error, also, ...reply } = run(method, args, replies)
      replies.push(error ? ['error', { type: error }, id] : [method, reply, id])
      if (also) replies.push([...also, id])
    }
    say({ methodResponses: replies, sessionState: '1' })
  })
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  return { server, url: `http://127.0.0.1:${server.address().port}`, boxes, mails, log, sent }
}

const servers = []
try {
  writeFileSync(join(folder, 'mail.blasto'), source)
  const build = (...more) => new Promise((done, fail) => execFile(cli, ['build', 'mail.blasto', ...more], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await build('-o', 'mail')
  await build('--emit=worker-module', '-o', 'worker')
  const { run } = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const native = (args, env) => new Promise((done, fail) => execFile(join(folder, 'mail'), args, { env }, (error, out, problem) => error ? fail(new Error(problem)) : done(out)))
  const builds = { native, worker: (args, env) => run(program, args, env) }

  for (const [name, start] of Object.entries(builds)) {
    const open = async options => {
      const local = await serve(options)
      servers.push(local.server)
      const call = async (action, first = '', second = '') => {
        const text = value => typeof value === 'string' ? value : JSON.stringify(value)
        const reply = (await start([action, text(first), text(second)], { FASTMAIL_API_URL: local.url, FASTMAIL_ACCESS_TOKEN: options?.token ?? token })).trim()
        for (const secret of [token, 'private-detail']) assert(!reply.includes(secret), `${name} ${action}: ${reply}`)
        return reply
      }
      return { ...local, call, json: async (...args) => JSON.parse(await call(...args)) }
    }
    const cafe = await open()
    const { call, json, mails, boxes, log, sent } = cafe
    const where = id => [Object.keys(mails.get(id).mailboxIds).sort(), Object.keys(mails.get(id).keywords).sort()]

    // Read.
    assert.deepEqual((await json('listMessages', 'Tea "now"')).map(mail => mail.id), ['m1'])
    assert.deepEqual(await json('listMessages', 'cake'), [])
    assert.deepEqual((await json('listThreads', '')).map(mail => mail.threadId), ['t1'])
    assert.equal((await json('getMessage', 'm1')).subject, 'Tea "now"')
    assert.equal(await call('getMessage', 'm9'), '!Fastmail has nothing with this ID')
    assert.deepEqual(await json('getAttachment', 'm1', 'blob-menu'), {
      filename: 'menü.pdf', mimeType: 'application/pdf', contentBase64: Buffer.from('caf\xe9 menu', 'latin1').toString('base64'),
    })
    assert.equal(await call('getAttachment', 'm1', 'blob-other'), '!this message has no attachment with this ID')

    // Mark, move and label.
    assert.equal(await call('markRead', 'm1'), 'OK')
    assert.deepEqual(where('m1')[1], ['$seen'])
    assert.equal(await call('markUnread', 'm1'), 'OK')
    assert.deepEqual(where('m1')[1], [])
    assert.equal(await call('markRead', 'm9'), '!Fastmail has nothing with this ID')
    assert.equal(await call('archive', 'm1'), 'OK')
    assert.deepEqual(where('m1')[0], ['b-ar', 'b-me'])
    const { id: label } = await json('createLabel', 'Zoë "tea"')
    assert.equal(boxes.find(box => box.id === label).name, 'Zoë "tea"')
    assert.equal((await json('listLabels')).length, 7)
    assert.equal(await call('addLabel', 'm1', label), 'OK')
    assert.equal(await call('deleteLabel', label), '!this folder still has messages. Move or delete them first')
    assert.equal(await call('removeLabel', 'm1', label), 'OK')
    assert.equal(await call('deleteLabel', label), 'OK')
    assert.equal(await call('trash', 'm1'), 'OK')
    assert.deepEqual(where('m1')[0], ['b-tr'])

    // Save, change and send a draft.
    const full = {
      to: ['sam@cafe.test', 'Ana "A" <ana@cafe.test>'], cc: 'lee@cafe.test', bcc: 'hidden@cafe.test', replyTo: 'help@cafe.test',
      subject: 'Your "tea" is ready ☕', body: 'One "tea"\n☕', html: '<p>One "tea" ☕</p>', inReplyTo: '<order-1@cafe.test>',
      attachments: [{ filename: 'menü.txt', mimeType: 'text/plain', contentBase64: Buffer.from('Mint tea').toString('base64') }],
    }
    const { id: first } = await json('createDraft', full)
    assert.deepEqual(where(first), [['b-dr'], ['$draft', '$seen']])
    const saved = read(mails.get(first).raw)
    assert.equal(saved.defects, 0)
    assert.equal(saved.headers.From, 'Zoë <orders@cafe.test>')
    assert.equal(saved.headers.Subject, full.subject)
    assert.equal(saved.headers.Bcc, full.bcc)
    assert.equal(saved.headers['In-Reply-To'], full.inReplyTo)
    assert.match(saved.headers['Message-ID'], /@cafe\.test>$/)
    assert(Math.abs(Date.parse(saved.headers.Date) - Date.now()) < 60000)
    assert.deepEqual(saved.parts, [['text/plain', null, full.body], ['text/html', null, full.html], ['text/plain', 'menü.txt', 'Mint tea']])
    assert.deepEqual((await json('listDrafts')).map(mail => mail.id), [first])
    const { id: second } = await json('updateDraft', first, { to: 'sam@cafe.test', subject: 'New', body: 'Tea' })
    assert(!mails.has(first) && mails.get(second).subject === 'New')
    assert.deepEqual(await json('sendDraft', second), { id: second })
    assert.deepEqual(where(second), [['b-se'], ['$seen']])
    assert.equal(sent.length, 1)

    // A message that is not a draft stays as it is.
    for (const args of [['sendDraft', 'm1'], ['deleteDraft', 'm1'], ['updateDraft', 'm1', { to: 'sam@cafe.test', subject: 'New', body: 'Tea' }]]) {
      assert.equal(await call(...args), '!this message is not a draft')
    }
    const { id: third } = await json('createDraft', full)
    assert.equal(await call('deleteDraft', third), 'OK')
    assert(mails.has('m1') && !mails.has(third))

    // Send the same message twice, then from another address.
    const tea = { to: 'sam@cafe.test', subject: 'Hi', body: 'Tea' }
    await json('send', tea)
    await json('send', tea)
    await json('send', { ...tea, from: 'tea@shop.test' })
    assert.deepEqual(sent.map(mail => mail.identityId), ['who-1', 'who-1', 'who-1', 'who-2'])
    assert.equal(await call('send', { ...tea, from: 'boss@bank.test' }), '!this Fastmail account may not send from that address')
    const before = log.length
    assert.match(await call('send', { ...tea, subject: 'Hi\nBcc: x@bad.test' }), /^!/)
    assert.equal(log.length, before)
    assert.equal(await call('deleteMessage', 'm1'), 'OK')
    assert(!mails.has('m1'))

    // Any method, path and file.
    assert.equal((await json('run', 'Mailbox/get', { ids: null })).list.length, 6)
    assert.equal((await json('run', 'Identity/get', {})).list.length, 2)
    assert.deepEqual(await json('run', 'Core/echo', { tea: [1.5, true, null, 'é"'] }), { tea: [1.5, true, null, 'é"'] })
    assert.equal(await call('run', 'Tea/get', {}), '!Fastmail refused this (unknownMethod)')
    const raw = await json('request', '/api/', { using: [MAIL], methodCalls: [['Core/echo', { tea: 1 }, 'a']] })
    assert.deepEqual(raw.methodResponses, [['Core/echo', { tea: 1 }, 'a']])
    assert.equal(await call('requestBytes', '/down/mail%201/blob-menu/file?type=application%2Foctet-stream'), Buffer.from('caf\xe9 menu', 'latin1').toString('base64'))

    // A refusal is never reported as a success.
    const [strict, readOnly, away, wrong] = await Promise.all([
      open({ refuse: true }), open({ readOnly: true }), open({ away: 'http://away.test/api/' }), open({ token: 'old-token' }),
    ])
    assert.match(await strict.call('send', tea), /^!the message is not marked as sent\..*\(forbiddenToSend\)$/)
    assert.equal((await strict.json('listDrafts')).length, 1)
    // The message went out, but it is still in Drafts.
    for (const stuck of [['Email/set', { notUpdated: { 'm-new2': { type: 'forbidden' } } }], ['error', { type: 'serverFail' }]]) {
      const half = await open({ stuck })
      assert.match(await half.call('send', tea), /^!Fastmail accepted this, .*Do not send it again$/)
      const [{ id }] = await half.json('listDrafts')
      assert.match(await half.call('sendDraft', id), /^!Fastmail accepted this, .*Do not send it again$/)
      assert.equal(half.sent.length, 2)
    }
    assert.match(await readOnly.call('send', tea), /^!this Fastmail token may not send mail/)
    assert.equal(readOnly.mails.size, 1)
    assert.match((await readOnly.json('createDraft', tea)).id, /^m-new/)
    assert.equal(await away.call('listLabels'), '!the service sent an address that is not usable')
    assert.deepEqual(away.log, ['GET /jmap/session'])
    assert.match(await wrong.call('listLabels'), /^!Fastmail refused the key or token/)
  }
  console.log('Fastmail kept every message whole from a native program and a Worker')
} finally {
  for (const server of servers) {
    server.close()
    server.closeAllConnections()
  }
  rmSync(folder, { recursive: true, force: true })
}
