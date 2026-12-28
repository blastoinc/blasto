// Build a Worker that calls the shop, social, office and file modules against a
// local server. Usage: node tests/stdlib_office_worker.mjs target/release/blasto
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const cwd = mkdtempSync(join(tmpdir(), 'blasto office worker-'))
const seen = []
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks).toString()
  seen.push({ line: `${request.method} ${request.url}`, headers: request.headers, body })
  if (request.url.includes('/moved')) {
    response.writeHead(302, { Location: '/file?key=1' }).end()
  } else if (request.url.includes('/away')) {
    response.writeHead(302, { Location: 'http://away.test/' }).end()
  } else if (request.url.startsWith('/file')) {
    response.end('Tea')
  } else if (request.url === '/rest/posts') {
    response.writeHead(201, { 'x-restli-id': 'urn:li:share:9' }).end()
  } else {
    response.end('{"ok":true}')
  }
})

const ok = '{"ok":true}'
const bearer = ['authorization', 'Bearer sample-token']
// The module, the call, the reply, then the last request it sent.
const calls = [
  ['amazon', 'getCatalogItem("B0TEA")', ok, 'GET /catalog/2022-04-01/items/B0TEA?marketplaceIds=SHOP1', 'x-amz-access-token', 'sample-token'],
  ['clickup', 'getTask("9hx")', ok, 'GET /api/v2/task/9hx', ...bearer],
  ['clickup', 'getTask("8hx", { tokenEnv: "PERSONAL" })', ok, 'GET /api/v2/task/8hx', 'authorization', 'pk_sample'],
  ['docusign', 'getEnvelope("e1")', ok, 'GET /restapi/v2.1/accounts/ACC-1/envelopes/e1', ...bearer],
  ['jira', 'getIssue("CAFE-1")', ok, 'GET /rest/api/3/issue/CAFE-1', 'authorization', 'Basic c2FtcGxlLXRva2Vu'],
  ['linkedin', 'createPost("{}")', '{"id":"urn:li:share:9"}', 'POST /rest/posts', 'linkedin-version', '202611'],
  ['onedrive', 'download("moved")', 'Tea', 'GET /file?key=1', 'authorization', undefined],
  ['onedrive', 'requestBytes("GET", "/moved", "")', 'VGVh', 'GET /file?key=1', 'authorization', undefined],
  ['onedrive', 'download("away")', '!the service sent an address that is not usable', 'GET /v1.0/me/drive/items/away/content', ...bearer],
  ['onedrive', 'request("GET", "/moved", "")', '!OneDrive rejected the request with HTTP 302', 'GET /moved', ...bearer],
  ['shopify', 'listProducts("tea")', ok, 'GET /admin/api/2026-10/products.json?title=tea', 'x-shopify-access-token', 'sample-token'],
  ['x', 'request("GET", "/2/users/me", "")', ok, 'GET /2/users/me', ...bearer],
  ['supabase', 'insert("menu", "{}")', ok, 'POST /rest/v1/menu', 'content-profile', 'cafe'],
  ['supabase', 'select("menu", "", { tokenEnv: "OLD_KEY" })', ok, 'GET /rest/v1/menu', 'authorization', 'Bearer eyJsample'],
  ['firebase', 'push("orders", "3")', ok, 'POST /orders.json', ...bearer],
  ['firebase', 'get("menus/green tea", { tokenEnv: "OLD_KEY" })', ok, 'GET /menus/green%20tea.json?auth=eyJsample', 'authorization', undefined],
  ['auth0', 'deleteUser("auth0|1")', ok, 'DELETE /api/v2/users/auth0%7C1', ...bearer],
  ['clerk', 'request("GET", "/v1/organizations", "")', ok, 'GET /v1/organizations', 'clerk-api-version', '2025-11-10'],
  ['datadog', 'metric("cafe.cups", "3")', ok, 'POST /api/v2/series', 'dd-application-key', 'sample-app'],
  ['sentry', 'request("GET", "/api/0/projects/", "")', ok, 'GET /api/0/projects/', ...bearer],
  ['pagerduty', 'request("GET", "/incidents", "")', ok, 'GET /incidents', 'authorization', 'Token token=sample-token'],
  ['pagerduty', 'trigger("oven down")', ok, 'POST /v2/enqueue', 'authorization', undefined],
  ['dropbox', 'request("POST", "/2/users/get_current_account", "")', ok, 'POST /2/users/get_current_account', ...bearer],
  ['dropbox', 'requestBytes("POST", "/2/files/download", "{\\"path\\":\\"/café.pdf\\"}")', 'eyJvayI6dHJ1ZX0=', 'POST /2/files/download', 'dropbox-api-arg', '{"path":"/caf\\u00e9.pdf"}'],
  ['dropbox', 'request("POST", "/2/files/list_folder/longpoll", "{}")', ok, 'POST /2/files/list_folder/longpoll', 'authorization', undefined],
  ['dropbox', 'request("POST", "/2/check/app", "{\\"query\\":\\"tea\\"}")', ok, 'POST /2/check/app', 'authorization', 'Basic c2FtcGxlLWtleTpzYW1wbGUtc2VjcmV0'],
  ['dropbox', 'requestFull("POST", "/2/files/list_folder", "{}", { appKeyEnv: "CAFE_KEY", appSecretEnv: "CAFE_SECRET" })', undefined, 'POST /2/files/list_folder', 'authorization', 'Basic Y2FmZTprZXk='],
  ['gdrive', 'request("PATCH", "/upload/drive/v3/files/a1?uploadType=media", "Tea", { headers: { "Content-Type": "text/plain" } })', ok, 'PATCH /upload/drive/v3/files/a1?uploadType=media', 'content-type', 'text/plain'],
  ['bunny', 'request("GET", "/pullzone", "")', ok, 'GET /pullzone', 'accesskey', 'sample-key'],
  ['bunny', 'request("GET", "/library/7/videos", "")', ok, 'GET /library/7/videos', 'accesskey', 'sample-stream'],
  ['cloudflare', 'request("PUT", "/accounts/ACCOUNT/r2/buckets", "{}")', ok, 'PUT /accounts/0123456789abcdef0123456789abcdef/r2/buckets', ...bearer],
  ['trello', 'listBoards()', ok, 'GET /1/members/me/boards', 'authorization', 'OAuth oauth_consumer_key="sample-key", oauth_token="sample-token"'],
]

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  let imports = ''
  let routes = ''
  // One file for each service, since a program has at most 32 files.
  for (const module of new Set(calls.map(([module]) => module))) {
    const own = [...calls.entries()].filter(([, [name]]) => name === module)
    const names = [...new Set(own.map(([, [, call]]) => call.split('(')[0]))]
    const parts = own.map(([index, [, call]]) => `export function part${index}(): string {
    if (const reply = ${call}) { return reply; } else (const reason) { return "!" + reason; }
}
`)
    writeFileSync(join(cwd, `${module}.blasto`), `import { ${names.join(', ')} } from "blasto:${module}";\n${parts.join('')}`)
    imports += `import { ${own.map(([index]) => `part${index}`).join(', ')} } from "./${module}.blasto";\n`
    for (const [index] of own) routes += `@GET("/${index}", "reply") function route${index}(): string { return part${index}(); }\n`
  }
  writeFileSync(join(cwd, 'main.blasto'), `${imports}${routes}function main(): void {}\n`)
  execFileSync(cli, ['build', 'main.blasto', '--emit=worker', '--release', '-o', 'worker'], { cwd })
  const wasm = join(cwd, 'worker', 'program.wasm')
  const script = readFileSync(join(cwd, 'worker', 'worker.mjs'), 'utf8').replace(
    "import program from './program.wasm'",
    `import { readFileSync } from 'node:fs'
const program = new WebAssembly.Module(readFileSync(${JSON.stringify(wasm)}))`,
  )
  writeFileSync(join(cwd, 'local.mjs'), script)
  const worker = await import(pathToFileURL(join(cwd, 'local.mjs')))
  const base = `http://127.0.0.1:${server.address().port}`
  const env = {
    PERSONAL: 'pk_sample',
    DROPBOX_APP_KEY: 'sample-key',
    DROPBOX_APP_SECRET: 'sample-secret',
    CAFE_KEY: 'cafe',
    CAFE_SECRET: 'key',
    TRELLO_API_KEY: 'sample-key',
    DOCUSIGN_ACCOUNT_ID: 'ACC-1',
    AMAZON_MARKETPLACE_ID: 'SHOP1',
    JIRA_URL: base,
    SHOPIFY_STORE_URL: base,
    OLD_KEY: 'eyJsample',
    SUPABASE_URL: base,
    SUPABASE_KEY: 'sample-key',
    SUPABASE_SCHEMA: 'cafe',
    FIREBASE_URL: base,
    FIREBASE_TOKEN: 'sample-token',
    AUTH0_DOMAIN: base,
    AUTH0_TOKEN: 'sample-token',
    CLERK_SECRET_KEY: 'sample-key',
    DATADOG_URL: base,
    DATADOG_API_KEY: 'sample-key',
    DATADOG_APP_KEY: 'sample-app',
    SENTRY_URL: base,
    SENTRY_TOKEN: 'sample-token',
    PAGERDUTY_URL: base,
    PAGERDUTY_TOKEN: 'sample-token',
    PAGERDUTY_ROUTING_KEY: 'sample-route',
    GOOGLE_DRIVE_API_URL: base,
    GOOGLE_DRIVE_ACCESS_TOKEN: 'sample-token',
    BUNNY_API_KEY: 'sample-key',
    BUNNY_STREAM_KEY: 'sample-stream',
    BUNNY_STREAM_URL: base,
    CLOUDFLARE_API_TOKEN: 'sample-token',
    CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  }
  for (const [module] of calls) {
    env[`${module.toUpperCase()}_ACCESS_TOKEN`] = 'sample-token'
    env[`${module.toUpperCase()}_API_URL`] = base
  }
  for (const [index, [module, call, reply, line, header, value]] of calls.entries()) {
    const response = await worker.default.fetch(new Request(`http://worker.test/${index}`), env)
    assert.equal(response.status, 200, `${module} ${call}`)
    const { reply: found } = await response.json()
    if (reply === undefined) assert.equal(JSON.parse(found).status, 200, `${module} ${call}`)
    else assert.equal(found, reply, `${module} ${call}`)
    const last = seen.at(-1)
    assert.equal(last.line, line, `${module} ${call}`)
    assert.equal(last.headers[header], value, `${module} ${call}`)
  }
  assert.deepEqual(JSON.parse(seen.find((item) => item.line === 'POST /v2/enqueue').body), {
    routing_key: 'sample-route',
    event_action: 'trigger',
    payload: { summary: 'oven down', severity: 'error', source: 'blasto' },
  })
  const [{ points }] = JSON.parse(seen.find((item) => item.line === 'POST /api/v2/series').body).series
  assert.equal(points[0].value, 3)
  assert.ok(points[0].timestamp > 1_700_000_000)
  delete env.TRELLO_API_KEY
  const missing = await worker.default.fetch(new Request(`http://worker.test/${calls.length - 1}`), env)
  assert.equal((await missing.json()).reply, '!missing environment variable TRELLO_API_KEY')
  console.log('The shop, social, office and file modules passed in a Worker.')
} finally {
  server.close()
  server.closeAllConnections()
  rmSync(cwd, { recursive: true, force: true })
}
