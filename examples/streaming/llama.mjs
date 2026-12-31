// Opt in by pointing this client at a trusted, offline llama.cpp server.
import { request } from 'node:http'
import { streamTokens } from '../../tools/async-js/index.mjs'
import { loadCard } from './ollama.mjs'

const labels = ['two', 'three', 'five', 'seven', 'eight', 'nine', 'ten', 'twelve']

function generate(minutes, port, signal) {
  const question = time => ({
    role: 'user', content: `Tea label: Steep for ${time} minutes. How long should I set the timer for?`,
  })
  const body = JSON.stringify({
    messages: [
      { role: 'system', content: 'Reply with just the time from the tea label and a period.' },
      question('four'), { role: 'assistant', content: 'Four minutes.' },
      question('six'), { role: 'assistant', content: 'Six minutes.' },
      question(minutes),
    ],
    temperature: 0, stream: true, max_tokens: 48,
  })
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path: '/v1/chat/completions', method: 'POST', signal,
      agent: false, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, resolve)
    req.on('error', reject)
    req.end(body)
  })
}

// llama.cpp sends one data line per event. A network read can end inside
// a character, a JSON record or the blank line separating two events.
async function* events(reply) {
  if (reply.statusCode !== 200 || reply.headers['content-type']?.split(';')[0].trim() !== 'text/event-stream') {
    throw new Error('Expected a local event stream')
  }
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let pending = ''
  let bytes = 0
  for await (const chunk of reply) {
    bytes += chunk.length
    if (bytes > 65536) throw new Error('Reply too large')
    pending += decoder.decode(chunk, { stream: true })
    for (let match; (match = /\r?\n\r?\n/.exec(pending));) {
      const event = pending.slice(0, match.index)
      pending = pending.slice(match.index + match[0].length)
      if (!/^data: [^\r\n]+$/.test(event)) throw new Error('Invalid event')
      yield event.slice(6)
    }
  }
  throw new Error('Missing end of reply')
}

async function* tokens(minutes, port, signal) {
  const reply = await generate(minutes, port, signal)
  let first = true
  let stopped = false
  try {
    for await (const event of events(reply)) {
      if (event === '[DONE]' && stopped) return
      if (event === '[DONE]' || stopped) throw new Error('Incomplete reply')
      const row = JSON.parse(event)
      if (!Array.isArray(row?.choices) || row.choices.length !== 1 || 'error' in row) {
        throw new Error('Invalid reply')
      }
      const { index, delta, finish_reason: reason } = row.choices[0]
      if (index !== 0 || !delta || typeof delta !== 'object' || Array.isArray(delta) ||
          Object.keys(delta).some(key => key !== 'role' && key !== 'content') ||
          ('role' in delta && (!first || delta.role !== 'assistant'))) throw new Error('Invalid reply')
      if (reason !== null && reason !== 'stop') throw new Error('Incomplete reply')
      stopped = reason === 'stop'
      const text = delta.content
      if (typeof text === 'string') {
        if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) throw new Error('Invalid text')
        if (text) yield text
      } else if (text != null || (!stopped && !delta.role)) {
        throw new Error('Invalid reply')
      }
      first = false
    }
  } finally {
    reply.destroy()
  }
}

export async function writeTimer({ minutes, port, signal, card, update }) {
  if (!labels.includes(minutes) || !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Choose a sample label and local port')
  }
  const stop = new AbortController()
  try {
    const result = await streamTokens({
      signal: AbortSignal.any([signal, stop.signal, AbortSignal.timeout(60000)]),
      open: signal => tokens(minutes, port, signal),
      review: card.review, update,
    })
    if (!result.error && result.text !== minutes[0].toUpperCase() + minutes.slice(1) + ' minutes.') {
      return { text: '', error: 'The time does not match the label.' }
    }
    return result
  } finally {
    stop.abort()
  }
}

if (import.meta.main) {
  const [port, minutes = 'three'] = process.argv.slice(2)
  const stop = new AbortController()
  process.once('SIGINT', () => stop.abort())
  try {
    if (!port || process.argv.length > 4) throw new Error('Expected a port and optional label')
    const result = await writeTimer({
      minutes, port: Number(port), signal: stop.signal, card: await loadCard(),
      update: draft => console.log('Draft ' + JSON.stringify(draft.text)),
    })
    if (result.error) {
      console.error(result.error)
      process.exitCode = 1
    } else {
      console.log('Card ' + JSON.stringify(result.text))
    }
  } catch {
    console.error(stop.signal.aborted ? 'Stopped.' : 'Cannot finish the card. Check the label, local server and Blasto build.')
    process.exitCode = 1
  }
}
