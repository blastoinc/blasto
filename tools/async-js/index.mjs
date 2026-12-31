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
  return consume(options, false)
}

export function streamTokens(options) {
  return consume(options, true)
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

async function consume({ signal, open, review, update }, tokens) {
  let reader
  let closed = false
  try {
    await wait(signal, async signal => {
      const source = await open(signal)
      // Web streams can also be async iterables. Keep their reader lock and
      // cancellation behavior, including when a pending read never finishes.
      const web = !tokens && typeof source.getReader === 'function'
      const stream = web ? source : iteratorReader(source)
      if (signal.aborted) cancel(stream)
      else reader = web ? stream.getReader() : stream
    })
    const decoder = tokens ? null : new TextDecoder('utf-8', { fatal: true })
    const encoder = tokens ? new TextEncoder() : null
    let text = ''
    let bytes = 0
    let chunks = 0
    while (true) {
      const step = await wait(signal, () => reader.read())
      signal.throwIfAborted()
      const done = Boolean(step.done)
      closed = done
      if (done) {
        if (decoder) text += decoder.decode()
      } else {
        const value = step.value
        if (tokens) {
          if (typeof value !== 'string') throw new TypeError('Expected a string token')
          // Reject oversized strings before allocating their UTF-8 encoding.
          if (value.length > 8192 - bytes) throw new RangeError('Reply exceeds the stream limit')
          if (!value.isWellFormed()) throw new TypeError('Expected a complete Unicode token')
          bytes += encoder.encode(value).byteLength
        } else {
          if (!(value instanceof Uint8Array)) throw new TypeError('Expected UTF-8 bytes')
          bytes += value.byteLength
        }
        if (bytes > 8192 || ++chunks > 256) throw new RangeError('Reply exceeds the stream limit')
        const part = tokens ? value : decoder.decode(value, { stream: true })
        if (!part) continue
        text += part
      }
      const result = review(text, done)
      if (typeof result?.error !== 'string') throw new TypeError('Expected a review with an error string')
      if (result.error || done) return result
      await wait(signal, signal => update(result, signal))
    }
  } finally {
    if (reader) {
      if (!closed) cancel(reader)
      reader.releaseLock?.()
    }
  }
}
