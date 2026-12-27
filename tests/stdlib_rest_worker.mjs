// Build a Worker that calls the Phase 1 REST modules against a local server.
// Usage: node tests/stdlib_rest_worker.mjs target/release/blasto
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cli = resolve(process.argv[2])
const cwd = mkdtempSync(join(tmpdir(), 'blasto rest worker-'))
const seen = []

const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks).toString()
  seen.push({ url: request.url, method: request.method, headers: request.headers, body })
  if (request.url === '/v1/customers/busy' && seen.filter(item => item.url === request.url).length < 2) {
    response.writeHead(503).end('busy')
    return
  }
  if (request.url === '/v1/customers/missing') {
    response.writeHead(401).end('no')
    return
  }
  if (request.url === '/late') return
  if (request.url === '/photo.png') {
    response.writeHead(200).end(Buffer.alloc(2000000, 0xff))
    return
  }
  response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}')
})

try {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready))
  const { port } = server.address()
  const source = `import { getCustomer, createCustomer, createSubscription } from "blasto:stripe";
import { postMessage, request, requestBytes } from "blasto:slack";
import { sendSms, checkVerification } from "blasto:twilio";
import { sendEmail } from "blasto:resend";
import { sendGridMail } from "./sendgrid.blasto";
import { getMe } from "blasto:discord";
import { listModels } from "blasto:openai";
import { listXaiModels } from "./xai.blasto";
import { messages } from "blasto:anthropic";
import { getRepo } from "blasto:github";
import { query } from "blasto:linear";
import { getPage } from "blasto:notion";
import { listContacts } from "blasto:hubspot";
import { getRecord } from "blasto:salesforce";

@GET("/stripe", "reply") function stripeReply(): string {
  if (const reply = getCustomer("cus_tea", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/retry", "reply") function retryReply(): string {
  if (const reply = getCustomer("busy", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 2 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/missing", "reply") function missingReply(): string {
  if (const reply = getCustomer("missing", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/create", "reply") function createReply(): string {
  if (const reply = createCustomer("{\\"name\\":\\"Tea\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/subscribe", "reply") function subscribeReply(): string {
  if (const reply = createSubscription("{\\"items[0][price]\\":\\"price_tea\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", idempotencyKey: "order-1042", account: "acct_tea" })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/slack", "reply") function slackReply(): string {
  if (const reply = postMessage("cafe", "Tea", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/any", "reply") function anyReply(): string {
  if (const reply = request("PUT", "/views.open?a=1", "{\\"view\\":\\"tea\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", headers: { "User-Agent": "cafe" }, timeoutMs: 5000 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/photo", "reply") function photoReply(): string {
  if (const reply = requestBytes("GET", "/photo.png", "", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE" })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/late", "reply") function lateReply(): string {
  if (const reply = request("GET", "/late", "", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", timeoutMs: 100, maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/twilio", "reply") function twilioReply(): string {
  if (const reply = sendSms("+15551212", "+15550000", "Tea", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", accountEnv: "CAFE_ACCOUNT", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/verify", "reply") function verifyReply(): string {
  if (const reply = checkVerification("VA1", "+15551212", "123456", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", accountEnv: "CAFE_ACCOUNT" })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/resend", "reply") function resendReply(): string {
  if (const reply = sendEmail("{\\"from\\":\\"cafe@example.com\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/sendgrid", "reply") function sendgridReply(): string {
  return sendGridMail("{\\"from\\":\\"cafe@example.com\\"}");
}
@GET("/discord", "reply") function discordReply(): string {
  if (const reply = getMe({ tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/openai", "reply") function openaiReply(): string {
  if (const reply = listModels({ tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/xai", "reply") function xaiReply(): string {
  return listXaiModels();
}
@GET("/anthropic", "reply") function anthropicReply(): string {
  if (const reply = messages("{\\"model\\":\\"cafe\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/github", "reply") function githubReply(): string {
  if (const reply = getRepo("cafe", "menu", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/linear", "reply") function linearReply(): string {
  if (const reply = query("{\\"query\\":\\"{ viewer { id } }\\"}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/notion", "reply") function notionReply(): string {
  if (const reply = getPage("page1", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/hubspot", "reply") function hubspotReply(): string {
  if (const reply = listContacts({ tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
@GET("/salesforce", "reply") function salesforceReply(): string {
  if (const reply = getRecord("Account", "001", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
function main(): void {}
`
  writeFileSync(join(cwd, 'sendgrid.blasto'), `import { sendEmail } from "blasto:sendgrid";
export function sendGridMail(mail: string): string {
  if (const reply = sendEmail(mail, { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
`)
  writeFileSync(join(cwd, 'xai.blasto'), `import { listModels } from "blasto:xai";
export function listXaiModels(): string {
  if (const reply = listModels({ tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 0 })) { return reply; } else (const reason) { return "failed " + reason; }
}
`)
  writeFileSync(join(cwd, 'main.blasto'), source)
  execFileSync(cli, ['build', 'main.blasto', '--emit=worker', '--release', '-o', 'worker'], { cwd })
  const wasm = join(cwd, 'worker', 'program.wasm')
  const script = readFileSync(join(cwd, 'worker', 'worker.mjs'), 'utf8').replace(
    "import program from './program.wasm'",
    `import { readFileSync } from 'node:fs'
const program = new WebAssembly.Module(readFileSync(${JSON.stringify(wasm)}))`,
  )
  writeFileSync(join(cwd, 'local.mjs'), script)
  const worker = await import(pathToFileURL(join(cwd, 'local.mjs')))
  const env = {
    CAFE_TOKEN: 'sample-token',
    CAFE_BASE: `http://127.0.0.1:${port}`,
    CAFE_ACCOUNT: 'ACcafe',
  }
  const call = async name => {
    const response = await worker.default.fetch(new Request(`http://worker.test/${name}`), env)
    const { reply } = await response.json()
    assert.equal(response.status, 200, name)
    return reply
  }
  const last = url => seen.findLast(request => request.url === url)

  assert.equal(await call('stripe'), '{"ok":true}')
  assert.equal(last('/v1/customers/cus_tea').headers.authorization, 'Bearer sample-token')
  assert.equal(await call('create'), '{"ok":true}')
  assert.equal(last('/v1/customers').body, 'name=Tea')
  assert.equal(await call('subscribe'), '{"ok":true}')
  const subscribed = last('/v1/subscriptions')
  assert.equal(subscribed.body, 'items%5B0%5D%5Bprice%5D=price_tea')
  assert.equal(subscribed.headers['idempotency-key'], 'order-1042')
  assert.equal(subscribed.headers['stripe-account'], 'acct_tea')
  assert.equal(await call('retry'), '{"ok":true}')
  assert.equal(seen.filter(item => item.url === '/v1/customers/busy').length, 2)
  assert.equal(await call('missing'), 'failed stripe refused the key or token. It may have expired')
  assert.equal(await call('slack'), '{"ok":true}')
  assert.equal(last('/chat.postMessage').headers.authorization, 'Bearer sample-token')
  assert.equal(await call('any'), '{"ok":true}')
  const any = last('/views.open?a=1')
  assert.equal(any.method, 'PUT')
  assert.equal(any.body, '{"view":"tea"}')
  assert.equal(any.headers['user-agent'], 'cafe')
  assert.equal(any.headers['content-type'], 'application/json')
  assert.equal(any.headers.authorization, 'Bearer sample-token')
  assert.equal(await call('photo'), Buffer.alloc(2000000, 0xff).toString('base64'))
  assert.equal(await call('late'), 'failed the service took too long to answer')
  assert.equal(await call('twilio'), '{"ok":true}')
  assert.equal(last('/2010-04-01/Accounts/ACcafe/Messages.json').method, 'POST')
  assert.match(last('/2010-04-01/Accounts/ACcafe/Messages.json').headers.authorization, /^Basic /)
  assert.equal(await call('verify'), '{"ok":true}')
  assert.equal(last('/v2/Services/VA1/VerificationCheck').body, 'To=%2B15551212&Code=123456')
  assert.equal(await call('resend'), '{"ok":true}')
  assert.equal(last('/emails').method, 'POST')
  assert.equal(await call('sendgrid'), '{"ok":true}')
  assert.equal(last('/v3/mail/send').method, 'POST')
  assert.equal(await call('discord'), '{"ok":true}')
  assert.equal(last('/users/@me').headers.authorization, 'Bot sample-token')
  assert.equal(await call('openai'), '{"ok":true}')
  assert.equal(last('/v1/models').headers.authorization, 'Bearer sample-token')
  assert.equal(await call('xai'), '{"ok":true}')
  assert.equal(last('/v1/models').method, 'GET')
  assert.equal(await call('anthropic'), '{"ok":true}')
  assert.equal(last('/v1/messages').headers['x-api-key'], 'sample-token')
  assert.equal(await call('github'), '{"ok":true}')
  assert.equal(last('/repos/cafe/menu').headers.authorization, 'Bearer sample-token')
  assert.equal(await call('linear'), '{"ok":true}')
  assert.equal(last('/graphql').headers.authorization, 'sample-token')
  assert.equal(await call('notion'), '{"ok":true}')
  assert.equal(last('/v1/pages/page1').headers['notion-version'], '2022-06-28')
  assert.equal(await call('hubspot'), '{"ok":true}')
  assert.equal(last('/crm/v3/objects/contacts').method, 'GET')
  assert.equal(await call('salesforce'), '{"ok":true}')
  assert.equal(last('/services/data/v59.0/sobjects/Account/001').method, 'GET')
  console.log('Worker REST calls passed')
} finally {
  server.closeAllConnections()
  server.close()
  rmSync(cwd, { recursive: true, force: true })
}
