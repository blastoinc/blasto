// Reject promptly even if a host Promise ignores the abort signal. Racing the
// promise also observes any late rejection. Remove our listener on every exit.
async function wait(signal, request) {
  signal.throwIfAborted()
  let abort
  const stopped = new Promise((_, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
  })
  try {
    const work = Promise.resolve().then(() => {
      signal.throwIfAborted()
      return request(signal)
    })
    const value = await Promise.race([work, stopped])
    signal.throwIfAborted()
    return value
  } finally {
    signal.removeEventListener('abort', abort)
  }
}

export async function callHost({ signal, request, apply }) {
  const input = await wait(signal, request)
  return wait(signal, () => apply(input))
}

// Do not let a slow or failed cancel hook hide an earlier error.
function cancel(source) {
  void source.cancel().catch(() => {})
}

export function streamText(options) {
  return consume(options, 'text')
}

export function streamTokens(options) {
  return consume(options, 'tokens')
}

export function streamEvents(options) {
  return consume(options, 'events')
}

export function streamJsonLines(options) {
  return consume(options, 'jsonLines')
}

function jsonLineParser(decode, signal) {
  if (typeof decode !== 'function') throw new TypeError('Expected a JSON Lines decoder')
  let tail = ''
  let count = 0
  return function* parse(chunk, done) {
    const lines = (tail + chunk).split('\n')
    tail = lines.pop()
    if (done && tail) lines.push(tail)
    for (const line of lines) {
      signal.throwIfAborted()
      if (++count > 256) throw new RangeError('Reply exceeds the record limit')
      // JSON.parse accepts the CR in CRLF and rejects an empty line.
      yield decode(JSON.parse(line))
    }
  }
}

// Keep a partial line across reads. End a line on CR immediately so a server
// that sends CR alone can pause after an event without delaying its display.
function eventParser(decode, signal) {
  if (typeof decode !== 'function') throw new TypeError('Expected an event decoder')
  let line = ''
  let afterCR = false
  let type = ''
  let data = []
  let count = 0
  return function* parse(chunk, done) {
    for (const character of chunk) {
      const paired = afterCR && character === '\n'
      afterCR = character === '\r'
      if (paired) continue
      if (!afterCR && character !== '\n') {
        line += character
        continue
      }
      if (!line) {
        if (data.length) {
          if (++count > 256) throw new RangeError('Reply exceeds the event limit')
          // Yield one event at a time. Let the caller stop before decoding
          // another event from the same network read.
          signal.throwIfAborted()
          yield decode(data.join('\n'), type || 'message')
          data = []
        }
        type = ''
        continue
      }
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'data') data.push(value)
      if (field === 'event') type = value
      line = ''
    }
    // Never give a truncated answer a successful final review.
    if (done && (data.length || line === 'data' || line.startsWith('data:'))) {
      throw new TypeError('Incomplete server-sent event')
    }
  }
}

// Pull exactly one chunk per read. Even a synchronous throw from return()
// becomes a rejected promise, so cancellation cannot replace an earlier error.
function iteratorReader(source) {
  const iterator = source[Symbol.asyncIterator]()
  return {
    read: () => iterator.next(),
    async cancel() { await iterator.return?.() },
  }
}

async function consume({ signal, open, review, update, decode }, mode) {
  const parse = mode === 'events' ? eventParser(decode, signal)
    : mode === 'jsonLines' ? jsonLineParser(decode, signal) : null
  let reader
  let closed = false
  try {
    await wait(signal, async signal => {
      const source = await open(signal)
      // Web streams can also be async iterables. Keep their reader lock and
      // cancellation behavior, including when a pending read never finishes.
      const web = typeof source.getReader === 'function'
      const stream = web ? source : iteratorReader(source)
      if (signal.aborted) cancel(stream)
      else reader = web ? stream.getReader() : stream
    })
    // Preserve a leading BOM for JSON.parse to reject as required by JSON Lines.
    const decoder = mode === 'tokens' ? null : new TextDecoder('utf-8', {
      fatal: true, ignoreBOM: mode === 'jsonLines',
    })
    const encoder = mode === 'text' ? null : new TextEncoder()
    let text = ''
    let bytes = 0
    let textBytes = 0
    let chunks = 0
    function check(done) {
      const result = review(text, done)
      if (typeof result?.error !== 'string') throw new TypeError('Expected a review with an error string')
      return result
    }
    while (true) {
      const step = await wait(signal, () => reader.read())
      signal.throwIfAborted()
      closed = Boolean(step.done)
      let chunk
      if (closed) {
        chunk = decoder ? decoder.decode() : ''
      } else {
        if (++chunks > 256) throw new RangeError('Reply exceeds the stream limit')
        chunk = step.value
        if (decoder) {
          if (!(chunk instanceof Uint8Array)) throw new TypeError('Expected UTF-8 bytes')
          bytes += chunk.byteLength
          if (bytes > 8192) throw new RangeError('Reply exceeds the stream limit')
          chunk = decoder.decode(chunk, { stream: true })
        }
      }
      for (const part of parse ? parse(chunk, closed) : [chunk]) {
        signal.throwIfAborted()
        if (encoder) {
          // A host decoder can expand a short record into a longer string.
          if (typeof part !== 'string') throw new TypeError('Expected a string token')
          if (part.length > 8192 - textBytes) throw new RangeError('Reply exceeds the stream limit')
          if (!part.isWellFormed()) throw new TypeError('Expected a complete Unicode token')
          textBytes += encoder.encode(part).byteLength
          if (textBytes > 8192) throw new RangeError('Reply exceeds the stream limit')
        }
        if (!part) continue
        text += part
        const result = check(false)
        if (result.error) return result
        await wait(signal, signal => update(result, signal))
      }
      if (closed) return check(true)
    }
  } finally {
    if (reader) {
      if (!closed) cancel(reader)
      reader.releaseLock?.()
    }
  }
}
