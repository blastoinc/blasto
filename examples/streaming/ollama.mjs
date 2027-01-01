// Optional local inference. Run only with a trusted, offline Ollama server.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { streamTokens } from '../../tools/async-js/index.mjs'

export async function loadCard() {
  const cli = process.env.BLASTO || 'blasto'
  const source = fileURLToPath(new URL('../../tools/async-js/example/answer.blasto', import.meta.url))
  const dir = mkdtempSync(join(tmpdir(), 'blasto-tea-'))
  const kit = join(dir, 'kit')
  try {
    execFileSync(cli, ['build', source, '--emit=browser', '--function', 'review', '--release', '-o', kit])
    const { Blasto } = await import(pathToFileURL(join(kit, 'blasto.mjs')))
    return await Blasto.load(await WebAssembly.compile(readFileSync(join(kit, 'program.wasm'))))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function generate(model, port, signal) {
  const body = JSON.stringify({
    model, stream: true,
    prompt: 'How long does tea take? Use one short sentence of at most 40 characters ending in a period.',
    options: { num_predict: 48, temperature: 0 },
  })
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path: '/api/generate', method: 'POST', signal,
      agent: false, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, resolve)
    req.on('error', reject)
    req.end(body)
  })
}

// The server sends one JSON record per line. A network read can contain a
// fraction of a character or several records. Only a normal stop completes a card.
async function* parts(model, port, signal) {
  const reply = await generate(model, port, signal)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let pending = ''
  let bytes = 0
  try {
    if (reply.statusCode !== 200) throw new Error('Cannot start the reply')
    for await (const chunk of reply) {
      bytes += chunk.length
      if (bytes > 65536) throw new Error('Reply too large')
      pending += decoder.decode(chunk, { stream: true })
      while (pending.includes('\n')) {
        const end = pending.indexOf('\n')
        const row = JSON.parse(pending.slice(0, end))
        pending = pending.slice(end + 1)
        if (!row || typeof row !== 'object' || 'error' in row || typeof row.done !== 'boolean' ||
            typeof row.response !== 'string' || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(row.response)) {
          throw new Error('Invalid reply')
        }
        const reason = row.done_reason ?? ''
        if (reason !== (row.done ? 'stop' : '')) throw new Error('Incomplete reply')
        // Keep the JSON string intact. Encoding it here would silently
        // replace an unmatched surrogate before streamTokens can reject it.
        if (row.response) yield row.response
        if (row.done) return
      }
    }
    throw new Error('Missing end of reply')
  } finally {
    reply.destroy()
  }
}

export async function writeCard({ model, port = 11434, signal, card, update }) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 ||
      typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(model) || /cloud/i.test(model)) {
    throw new Error('Choose a local model and port')
  }
  const stop = new AbortController()
  try {
    return await streamTokens({
      signal: AbortSignal.any([signal, stop.signal, AbortSignal.timeout(60000)]),
      open: signal => parts(model, port, signal),
      review: (text, finished) => card.review(text, finished),
      update,
    })
  } finally {
    stop.abort()
  }
}

if (import.meta.main) {
  const [model, port] = process.argv.slice(2)
  const stop = new AbortController()
  process.once('SIGINT', () => stop.abort())
  try {
    if (!model || process.argv.length > 4) throw new Error('Missing model')
    const result = await writeCard({
      model, port: port === undefined ? undefined : Number(port),
      signal: stop.signal, card: await loadCard(),
      update: draft => console.log('Draft ' + JSON.stringify(draft.text)),
    })
    if (result.error) {
      console.error(result.error)
      process.exitCode = 1
    } else {
      console.log('Card ' + JSON.stringify(result.text))
    }
  } catch {
    console.error(stop.signal.aborted ? 'Stopped.' : 'Cannot finish the card. Check the local model, server and Blasto build.')
    process.exitCode = 1
  }
}
