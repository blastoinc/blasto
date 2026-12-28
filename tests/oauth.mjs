// Connect accounts with a local sign-in server, then use them, from a native
// program and from a Worker. Usage: node tests/oauth.mjs <blasto>
// Nothing leaves this computer. Every name, key and token is made up.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const folder = mkdtempSync(join(tmpdir(), 'blasto-oauth-'))
const services = ['google', 'microsoft', 'slack', 'github', 'dropbox', 'hubspot', 'notion', 'airtable', 'x', 'shopify', 'salesforce', 'quickbooks',
  'linear', 'discord', 'asana', 'calendly', 'clickup', 'figma', 'intercom', 'linkedin', 'meta', 'reddit', 'spotify', 'square', 'tiktok', 'zendesk', 'jira', 'docusign', 'xero', 'coinbase']
const sites = { shopify: 'my-cafe', microsoft: 'cafe.test', zendesk: 'my-cafe', jira: 'my-cafe', docusign: 'account-d' }
// These have an address that depends on the account, so only a Worker test can catch their calls.
const far = { jira: 'https://api.atlassian.com/ex/jira/site-1', zendesk: 'https://my-cafe.zendesk.com' }
// One call for every module that takes an account.
const modules = {
  gmail: ['google', 'GMAIL_API_URL'], gcalendar: ['google', 'GOOGLE_CALENDAR_API_URL'], gcontacts: ['google', 'GOOGLE_CONTACTS_API_URL'],
  gdocs: ['google', 'GOOGLE_DOCS_API_URL'], gsheets: ['google', 'GOOGLE_SHEETS_API_URL'], gslides: ['google', 'GOOGLE_SLIDES_API_URL'],
  gdrive: ['google', 'GOOGLE_DRIVE_API_URL'], youtube: ['google', 'YOUTUBE_API_URL'], outlook: ['microsoft', 'OUTLOOK_API_URL'],
  mscalendar: ['microsoft', 'MSCALENDAR_API_URL'], onedrive: ['microsoft', 'ONEDRIVE_API_URL'], teams: ['microsoft', 'TEAMS_API_URL'],
  slack: ['slack', 'SLACK_API_BASE'], github: ['github', 'GITHUB_API_BASE'], dropbox: ['dropbox', 'DROPBOX_API_URL'],
  hubspot: ['hubspot', 'HUBSPOT_API_BASE'], notion: ['notion', 'NOTION_API_BASE'], airtable: ['airtable', 'AIRTABLE_API_URL'],
  x: ['x', 'X_API_URL'], salesforce: ['salesforce', 'SALESFORCE_INSTANCE_URL'], quickbooks: ['quickbooks', 'QUICKBOOKS_BASE_URL'],
  linear: ['linear', 'LINEAR_API_BASE'], discord: ['discord', 'DISCORD_API_BASE'], asana: ['asana', 'ASANA_API_URL'],
  calendly: ['calendly', 'CALENDLY_API_URL'], clickup: ['clickup', 'CLICKUP_API_URL'], figma: ['figma', 'FIGMA_BASE_URL'],
  intercom: ['intercom', 'INTERCOM_BASE_URL'], linkedin: ['linkedin', 'LINKEDIN_API_URL'], meta: ['meta', 'META_API_URL'],
  reddit: ['reddit', 'REDDIT_API_URL'], spotify: ['spotify', 'SPOTIFY_BASE_URL'], square: ['square', 'SQUARE_API_URL'],
  tiktok: ['tiktok', 'TIKTOK_API_URL'], zendesk: ['zendesk', 'ZENDESK_BASE_URL'], jira: ['jira', 'JIRA_URL'],
  docusign: ['docusign', 'DOCUSIGN_API_URL'], xero: ['xero', 'XERO_BASE_URL'], coinbase: ['coinbase', 'COINBASE_BASE_URL'],
}
const show = call => `if (const text = ${call}) { console.log(text); } else (const reason) { console.log("!" + reason); }`
// A program can use at most 32 files, so each file holds several modules.
const names = Object.keys(modules)
const files = Array.from({ length: Math.ceil(names.length / 5) }, (_, at) => names.slice(at * 5, at * 5 + 5))
files.forEach((group, at) => writeFileSync(join(folder, `part${at}.blasto`), group.map(name => `import { request as ${name}Request } from "blasto:${name}";
`).join('') + group.map(name => `export function ${name}(path: string, account: string): string {
    if (const text = ${name}Request("GET", path, "", { account: account })) { return text; } else (const reason) { return "!" + reason; }
}
`).join('')))
writeFileSync(join(folder, 'cafe.blasto'), `import { start, signInUrl, finish, fresh, describe, signOut } from "blasto:oauth";
import { listFiles } from "blasto:gdrive";
import { listEvents, request } from "blasto:gcalendar";
import { listFolder } from "blasto:dropbox";
import { listEnvelopes } from "blasto:docusign";
${files.map((group, at) => `import { ${group.join(', ')} } from "./part${at}.blasto";`).join('\n')}

function main(action: string, first: string, second: string, third: string): void {
${services.map(name => `    if (action === "start-${name}") { ${show(`start("${name}", first, second${sites[name] ? ', { site: third }' : name === 'google' ? ', { extra: third }' : ''})`)} }`).join('\n')}
    if (action === "signInUrl") { ${show('signInUrl(first)')} }
    if (action === "finish") { ${show('finish(first, second, { tokenUrlEnv: "SIGN_IN" })')} }
    if (action === "fresh") { ${show('fresh(first, { tokenUrlEnv: "SIGN_IN" })')} }
    if (action === "renew") { ${show('fresh(first, { renew: true, tokenUrlEnv: "SIGN_IN" })')} }
    if (action === "describe") { ${show('describe(first)')} }
    if (action === "signOut") { ${show('signOut(first, { tokenUrlEnv: "SIGN_IN" })')} }
    if (action === "files") { ${show('listFiles("name = \'tea\'", { account: first })')} }
    if (action === "folder") { ${show('listFolder("", { account: first })')} }
    if (action === "envelopes") { ${show('listEnvelopes("from_date=2026-01-01", { account: first })')} }
    if (action === "both") {
        // Two accounts of one person, then the one in the environment.
        ${show('listEvents("tea", { account: first })')}
        ${show('listEvents("tea", { account: second })')}
        ${show('listEvents("tea")')}
        ${show('request("GET", request("GET", "/path", "", { account: second }) ?? "none", "", { account: first })')}
    }
${names.map(name => `    if (action === "${name}") { console.log(${name}(first, second)); }`).join('\n')}
}
`)

const id = 'cafe-app', secret = 'app+secret/~=1'
let log = [], next = 0, seconds = 3600, mode = '', instance, looking = '', choices
const live = new Map()
const server = createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request) body += chunk
  response.setHeader('Connection', 'close')
  const { method, url, headers } = request
  const send = (status, value) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(value)) }
  if (!url.startsWith('/sign-in')) {
    const token = headers['x-shopify-access-token'] ?? headers.authorization
    log.push([method, url.split('?')[0], token, headers['xero-tenant-id'], url])
    if (url === '/path') return send(200, '/inner')
    if (url.startsWith('/2/files/list_folder')) return send(200, { entries: [], cursor: 'c', has_more: false })
    return send(200, url.includes('/files') ? { files: [] } : { token })
  }
  // A program asks which site, account or company the person chose.
  if (method === 'GET') {
    log.push({ look: url, authorization: headers.authorization })
    return send(200, choices ?? (url.includes('?authEventId=') ? [{ id: 'x', tenantId: 'company-1', tenantName: 'Café' }] : {
      sites: [{ id: 'site-2', url: 'https://other.atlassian.net' }, { id: 'site-1', url: 'https://my-cafe.atlassian.net' }, { id: 'site-1', url: 'https://my-cafe.atlassian.net' }],
      accounts: { sub: 's', accounts: [{ account_id: 'a-2', is_default: false, base_uri: 'http://127.0.0.1:9' }, { account_id: 'a-1', is_default: true, base_uri: instance }] },
    }[looking]))
  }
  if (method === 'DELETE') { log.push({ method, url, authorization: headers.authorization, sent: {} }); response.writeHead(204); return response.end() }
  const type = headers['content-type'] ?? ''
  const sent = type.startsWith('application/json') ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body))
  log.push({ method, type, sent, authorization: headers.authorization, version: headers['notion-version'] })
  if (mode === 'moved') { response.writeHead(307, { Location: 'http://127.0.0.1:9/' }); return response.end() }
  if (mode === 'busy') return send(503, {})
  if (mode === 'loud') return send(400, { error: `private ${secret}` })
  if (mode === 'text') return send(200, { error: 'invalid_grant', error_description: 'private-detail' })
  if (mode === 'ended') return send(400, { error: 'invalid_grant', error_description: 'private-detail' })
  if (mode === 'quiet') return send(200, { ok: false, error: 'bad_redirect_uri' })
  if (!sent.grant_type) return send(200, mode === 'slack-no' ? { ok: false, error: 'not_authed' } : { ok: true })
  const n = ++next
  const tokens = { access_token: looking === 'company' ? `token-${n}.${Buffer.from(JSON.stringify({ authentication_event_id: 'e+1' })).toString('base64url')}.x` : `token-${n}`, refresh_token: `refresh-${n}`, expires_in: seconds, team: { id: 'T1', name: 'Café' }, hub_id: 42, account_id: 'dbid:1', workspace_id: 'w-1', instance_url: instance, scopes: ['a'],
    data: { gid: '12' }, owner: 'https://api.calendly.com/users/A1', user_id_string: '77', merchant_id: 'M1', open_id: 'o-1' }
  if (type === 'application/json' && sent.client_secret && looking === '') delete tokens.expires_in
  if (!seconds) delete tokens.expires_in
  if (mode === 'keep') delete tokens.refresh_token
  if (mode === 'person') {
    const { access_token, refresh_token, expires_in, ...rest } = tokens
    return send(200, { ok: true, ...rest, authed_user: { id: 'U1', access_token, refresh_token, expires_in } })
  }
  send(200, tokens)
})

try {
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const base = instance = `http://127.0.0.1:${server.address().port}`
  const build = (...args) => new Promise((done, fail) => execFile(cli, ['build', join(folder, 'cafe.blasto'), ...args], { cwd: folder }, (error, out, problem) => error ? fail(new Error(problem)) : done()))
  await build('-o', 'cafe')
  await build('--emit=worker-module', '-o', 'worker')
  const host = await import(pathToFileURL(join(folder, 'worker/host.mjs')))
  const program = await WebAssembly.compile(readFileSync(join(folder, 'worker/program.wasm')))
  const env = {
    OAUTH_KEY: randomBytes(32).toString('hex'), SIGN_IN: `${base}/sign-in`, GOOGLE_CALENDAR_ACCESS_TOKEN: 'from-the-environment',
    ...Object.fromEntries(services.flatMap(name => [[`${name.toUpperCase()}_CLIENT_ID`, id], [`${name.toUpperCase()}_CLIENT_SECRET`, secret]])),
    ...Object.fromEntries(Object.values(modules).map(([, name]) => [name, base])),
  }
  // Two modules have no other address in a Worker, so catch their calls here.
  // Any other request that would leave this computer is a mistake.
  const real = globalThis.fetch
  globalThis.fetch = (url, options) => {
    const local = String(url).replace(/^https:\/\/((www\.googleapis|api\.dropboxapi)\.com|api\.atlassian\.com|my-cafe\.zendesk\.com)/, base)
    assert(local.startsWith('http://127.0.0.1:'), local.split('?')[0])
    return real(local, options)
  }
  const targets = {
    native: (args, env) => new Promise((done, fail) => execFile(join(folder, 'cafe'), args, { env }, (error, out, problem) => error ? fail(new Error(problem)) : done(out))),
    worker: (args, env) => host.run(program, args, env),
  }
  for (const [target, start] of Object.entries(targets)) {
    const run = async (args, more = {}) => {
      log = []
      const all = [...args, '', '', ''].slice(0, 4)
      const text = (await start(all, { ...env, ...more })).trim()
      for (const hidden of [secret, 'refresh-', 'private']) assert(!text.includes(hidden), `${target} ${args[0]}: ${text}`)
      return text
    }
    const begin = async (service, scopes = 'read write', third = sites[service] ?? '') => {
      const pending = await run([`start-${service}`, 'https://cafe.test/connected', scopes, third])
      assert(!pending.startsWith('!'), pending)
      return { pending, page: new URL(await run(['signInUrl', pending])) }
    }
    const connect = async (service, extra = '') => {
      looking = { jira: 'sites', docusign: 'accounts', xero: 'company' }[service] ?? ''
      const { pending, page } = await begin(service)
      const account = await run(['finish', pending, `https://cafe.test/connected?code=c%2B1%2F2&state=${page.searchParams.get('state')}${extra}`])
      assert(!account.startsWith('!'), `${service}: ${account}`)
      return { account, pending, page, asked: log }
    }
    const extra = { shopify: '&shop=my-cafe.myshopify.com', quickbooks: '&realmId=9130' }
    const ids = { slack: 'T1', dropbox: 'dbid:1', hubspot: '42', notion: 'w-1', quickbooks: '9130', asana: '12', calendly: 'https://api.calendly.com/users/A1', figma: '77', square: 'M1', tiktok: 'o-1', jira: 'site-1', docusign: 'a-1', xero: 'company-1' }
    const accounts = {}
    for (const service of services) {
      const { account, page, asked: [asked, ...others] } = await connect(service, extra[service])
      accounts[service] = account
      const look = { jira: '/sign-in', docusign: '/sign-in', xero: '/sign-in?authEventId=e%2B1' }[service]
      if (look) {
        assert.equal(others.length, 1, service)
        assert.equal(others[0].look, look)
        assert.match(others[0].authorization, /^Bearer token-/)
      } else if (service === 'meta') {
        assert.deepEqual(others.map(({ sent }) => [sent.grant_type, sent.fb_exchange_token, sent.client_secret]), [['fb_exchange_token', `token-${next - 1}`, secret]])
      } else assert.deepEqual(others, [], service)
      const sent = asked.sent
      const query = page.searchParams
      const field = service === 'tiktok' ? 'client_key' : 'client_id'
      assert.equal(query.get(field), id)
      assert.equal(query.get('response_type'), 'code')
      assert.equal(query.get('redirect_uri'), 'https://cafe.test/connected')
      assert.equal(query.get('scope'), ['slack', 'shopify', 'linear', 'meta', 'tiktok', 'coinbase'].includes(service) ? 'read,write' : 'read write')
      assert.match(query.get('state'), /^[0-9a-f]{64}$/)
      assert.deepEqual([sent.code, sent.redirect_uri, sent.grant_type], ['c+1/2', 'https://cafe.test/connected', 'authorization_code'])
      const marked = ['microsoft', 'github', 'airtable', 'x', 'salesforce', 'linear', 'discord', 'asana', 'calendly', 'figma', 'coinbase'].includes(service)
      assert.equal(query.get('code_challenge'), marked ? createHash('sha256').update(sent.code_verifier).digest('base64url') : null, service)
      const pair = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`
      if (['notion', 'airtable', 'x', 'quickbooks', 'calendly', 'figma', 'reddit', 'spotify', 'docusign', 'xero'].includes(service)) {
        assert.deepEqual([asked.authorization, sent.client_id, sent.client_secret], [pair, service === 'calendly' ? id : undefined, undefined], service)
      } else assert.deepEqual([asked.authorization, sent[field], sent.client_secret], [undefined, id, secret], service)
      assert.equal(asked.type, ['notion', 'square', 'jira'].includes(service) ? 'application/json' : 'application/x-www-form-urlencoded')
      assert.equal(asked.version, service === 'notion' ? '2026-03-11' : undefined)
      assert.equal(sent.expiring, service === 'shopify' ? '1' : undefined)
      const told = JSON.parse(await run(['describe', account]))
      assert.deepEqual([told.service, told.scopes, told.id], [service, 'read write', ids[service] ?? ''])
      const lasts = service === 'square' ? 604800e3 : 3600e3
      assert(Math.abs(Number(told.until) - Date.now() - lasts) < 60e3, service)
      assert(!JSON.stringify(told).includes('token-'))
    }

    // Each module signs in as the person, never with a variable.
    const tokens = {}
    for (const [name, [service]] of Object.entries(modules)) {
      if (far[name] && target === 'native') continue
      const path = { dropbox: '/2/files/get', docusign: '/restapi/v2.1/accounts/ACCOUNT/brands' }[name] ?? '/v1/tea'
      const reply = await run([name, path, accounts[service]])
      assert.equal(log.length, 1, `${target} ${name}: ${reply}`)
      const [, , token, company] = log[0]
      assert.match(token, /^Bearer token-\d+(\.\w+\.x)?$/, name)
      assert.equal(company, name === 'xero' ? 'company-1' : undefined)
      if (name === 'docusign') assert.equal(log[0][1], '/restapi/v2.1/accounts/a-1/brands')
      if (name === 'jira') assert.equal(log[0][1], '/ex/jira/site-1/v1/tea')
      assert.equal(tokens[service] ??= token, token)
      const other = await run([name, path, accounts[service === 'google' ? 'slack' : 'google']])
      assert.equal(other, `!use an account for ${service} here`)
      assert.deepEqual(log, [])
    }
    assert.equal(new Set(Object.values(tokens)).size, Object.keys(tokens).length)
    assert.equal(await run(['files', accounts.google]), '[]')
    assert.equal(log[0][2], tokens.google)
    assert.equal(await run(['folder', accounts.dropbox]), '[]')
    assert.equal(log[0][2], tokens.dropbox)

    // A company with an address of its own never sends its token elsewhere.
    await run(['salesforce', '/v1/tea', accounts.salesforce], { SALESFORCE_INSTANCE_URL: 'http://127.0.0.1:9' })
    assert.equal(log.length, 1)

    await run(['docusign', '/v1/tea', accounts.docusign], { DOCUSIGN_API_URL: 'http://127.0.0.1:9' })
    assert.equal(log.length, 1)
    await run(['envelopes', accounts.docusign], { DOCUSIGN_ACCOUNT_ID: 'other' })
    assert.match(log[0][4], /accounts\/a-1\/envelopes\?from_date=2026-01-01$/)

    // One of several choices must be clear before a token is kept.
    for (const [service, third, given, reason] of [
      ['jira', '', undefined, 'the person can use several Jira sites. Name one with site in start'],
      ['jira', 'tea', undefined, 'the person chose no Jira site that this app can use'],
      ['jira', '', [{ id: 'a/../b', url: 'x' }], 'Jira sent an ID that is not usable'],
      ['xero', '', [{ tenantId: 'a' }, { tenantId: 'b' }], 'the person chose more than one Xero organisation. Start again and choose one'],
      ['docusign', 'account-d', { accounts: [{ account_id: 'a', base_uri: 'http://evil.test' }] }, 'use https:// when a request carries a secret'],
    ]) {
      choices = given
      looking = { jira: 'sites', docusign: 'accounts', xero: 'company' }[service]
      const { pending, page } = await begin(service, 'read', third)
      assert.equal(await run(['finish', pending, `code=1&state=${page.searchParams.get('state')}`]), `!${reason}`, service)
    }
    choices = undefined
    looking = ''

    // Two accounts of one person side by side.
    const { account: home } = await connect('google')
    await run(['both', accounts.google, home])
    const mine = log.map(([, path, token]) => [path, token])
    assert.deepEqual(mine.slice(0, 3).map(([, token]) => token), [tokens.google, `Bearer token-${next}`, 'Bearer from-the-environment'])
    assert.deepEqual(mine[3], ['/path', `Bearer token-${next}`])

    // Renew only when needed, and keep a lasting token that stays the same.
    assert.equal(await run(['fresh', home]), home)
    assert.deepEqual(log, [])
    const first = next
    let renewed = await run(['renew', home])
    assert.deepEqual([log[0].sent.grant_type, log[0].sent.refresh_token], ['refresh_token', `refresh-${first}`])
    mode = 'keep'
    renewed = await run(['renew', renewed])
    assert.equal(log[0].sent.refresh_token, `refresh-${first + 1}`)
    mode = ''
    await run(['renew', renewed])
    assert.equal(log[0].sent.refresh_token, `refresh-${first + 1}`)
    seconds = 100
    const { account: short } = await connect('google')
    assert.notEqual(await run(['fresh', short]), short)
    seconds = 0
    const { account: lasting } = await connect('github')
    assert.equal(await run(['fresh', lasting]), lasting)
    const { account: company } = await connect('salesforce')
    const { until } = JSON.parse(await run(['describe', company]))
    assert(Number(until) < Date.now() + 601e3)
    seconds = 3600

    // A person can sign in to Slack without a bot.
    mode = 'person'
    const { account: person } = await connect('slack')
    mode = ''
    await run(['slack', '/api/tea', person])
    assert.equal(log[0][2], `Bearer token-${next}`)

    // End the access of the app.
    const out = {
      google: [[undefined, undefined]], slack: [[tokens.slack, undefined]], dropbox: [[tokens.dropbox, undefined]],
      x: [['Basic', undefined], ['Basic', undefined]], notion: [['Basic', undefined]],
      linear: [[undefined, secret], [undefined, secret]], calendly: [[undefined, secret], [undefined, secret]], reddit: [['Basic', undefined], ['Basic', undefined]],
      tiktok: [[undefined, secret]], meta: [[tokens.meta, undefined]], square: [[`Client ${secret}`, undefined]], xero: [['Basic', undefined], ['Basic', undefined]],
    }
    for (const [service, calls] of Object.entries(out)) {
      assert.equal(await run(['signOut', accounts[service]]), 'OK', service)
      assert.deepEqual(log.map(call => [call.authorization?.startsWith('Basic') ? 'Basic' : call.authorization, call.sent.client_secret]), calls, service)
    }
    await run(['signOut', accounts.google])
    assert.match(log[0].sent.token, /^refresh-/)
    assert.match(await run(['signOut', accounts.github]), /^!GitHub has no address for this/)
    // Coinbase wants the current token twice, and says OK to anything.
    assert.equal(await run(['signOut', accounts.coinbase]), 'OK')
    assert.equal(log.length, 1)
    assert.match(log[0].sent.token, /^token-/)
    assert.deepEqual(log[0].sent, { token: log[0].sent.token, access_token: log[0].sent.token, client_id: id, client_secret: secret })
    seconds = 1
    const { account: old } = await connect('coinbase')
    seconds = 3600
    await new Promise(done => setTimeout(done, 1100))
    assert.equal(await run(['signOut', old]), '!the token for Coinbase has ended. Use the account from fresh')
    assert.equal(log.length, 0)
    // Discord refuses this scope together with a second secret code.
    {
      const { pending, page } = await begin('discord', 'identify role_connections.write')
      assert.equal(page.searchParams.get('scope'), 'identify role_connections.write')
      assert(!page.searchParams.has('code_challenge') && !page.searchParams.has('code_challenge_method'))
      assert(!(await run(['finish', pending, `code=1&state=${page.searchParams.get('state')}`])).startsWith('!'))
      assert.deepEqual([log[0].sent.code_verifier, log[0].sent.client_secret], [undefined, secret])
    }
    await run(['signOut', accounts.meta])
    assert.equal(log[0].method, 'DELETE')
    await run(['signOut', accounts.square])
    assert.deepEqual(log[0].sent, { access_token: tokens.square.slice(7), client_id: id })
    mode = 'text'
    assert.equal(await run(['signOut', accounts.tiktok]), '!TikTok refused the sign-in: invalid_grant')
    mode = ''
    await run(['renew', accounts.square])
    assert.deepEqual([log[0].type, log[0].sent.grant_type], ['application/json', 'refresh_token'])
    mode = 'slack-no'
    assert.equal(await run(['signOut', accounts.slack]), '!Slack refused the sign-in: not_authed')

    // A mistake or an attack stops before any request.
    mode = ''
    const { pending, page } = await begin('google', 'read', 'login_hint=sam%40cafe.test&prompt=none')
    assert.equal(page.searchParams.get('login_hint'), 'sam@cafe.test')
    assert.deepEqual(page.searchParams.getAll('prompt'), ['none'])
    const state = page.searchParams.get('state')
    for (const [query, reason] of [
      ['code=1&state=other', 'this return address belongs to another sign-in. Start again'],
      ['code=1', 'this return address belongs to another sign-in. Start again'],
      [`code=1&state=${state}&state=${state}`, 'a value is there twice'],
      [`state=${state}`, 'the return address has no code. Pass everything after the ?'],
      [`error=access_denied&state=${state}`, 'the person did not allow the sign-in'],
      [`error=private%20detail&state=${state}`, 'Google refused the sign-in'],
      ['code=%zz', 'write the values as name=value&name=value'],
    ]) {
      assert.equal(await run(['finish', pending, query]), `!${reason}`)
      assert.deepEqual(log, [], query)
    }
    const shop = await begin('shopify')
    assert.equal(shop.page.host, 'my-cafe.myshopify.com')
    assert.match(await run(['finish', shop.pending, `code=1&state=${shop.page.searchParams.get('state')}&shop=other.myshopify.com`]), /another shop/)
    assert.deepEqual(log, [])
    assert.match(await run(['start-shopify', 'https://cafe.test/', '', 'evil.test/#']), /^!use small letters/)
    assert.match(await run(['start-shopify', 'https://cafe.test/', '', '']), /^!use small letters/)
    assert.match(await run(['start-google', 'http://cafe.test/', '', '']), /^!use https/)
    assert.match(await run(['start-google', 'https://cafe.test/', '', 'state=1']), /^!leave state out of extra/)
    assert.equal(await run(['start-google', 'https://cafe.test/', '', ''], { GOOGLE_CLIENT_ID: '' }), '!missing environment variable GOOGLE_CLIENT_ID')
    for (const [action, text] of [['finish', accounts.google], ['fresh', pending], ['describe', 'tea']]) assert.match(await run([action, text, 'code=1']), /^!/)
    assert.match(await run(['gmail', '/v1/tea', accounts.google], { OAUTH_KEY: randomBytes(32).toString('hex') }), /^!/)
    assert.deepEqual(log, [])

    // What the service says never carries a secret.
    for (const [how, reason] of [
      ['ended', 'the sign-in has ended. Ask the person to sign in again'], ['loud', 'Google refused the sign-in'],
      ['busy', 'Google is not ready. Try again later'], ['quiet', 'Google refused the sign-in: bad_redirect_uri'], ['moved', 'Google refused the sign-in'],
    ]) {
      mode = how
      assert.equal(await run(['renew', accounts.google]), `!${reason}`)
      assert.equal(log.length, 1)
    }
    mode = ''
  }
  // An account from the native program works in the Worker.
  const pending = (await targets.native(['start-x', 'https://cafe.test/connected', '', ''], env)).trim()
  const page = new URL((await targets.worker(['signInUrl', pending, '', ''], env)).trim())
  const account = (await targets.worker(['finish', pending, `code=1&state=${page.searchParams.get('state')}`, ''], env)).trim()
  assert.equal(JSON.parse(await targets.native(['describe', account, '', ''], env)).service, 'x')
  console.log('Every service connected, renewed and signed out from a native program and a Worker')
} finally {
  server.close()
  server.closeAllConnections()
}
