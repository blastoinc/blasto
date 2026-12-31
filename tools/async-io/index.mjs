import { streamText } from '../async-js/index.mjs'

// The generated Wasm wrapper accepts at most 4,096 UTF-8 bytes per string.
const MAX_PRICE_BYTES = 4096

export class HttpError extends Error {
  constructor(status) {
    super(`Price request returned HTTP ${status}`)
    this.status = status
  }
}

/** Stream a local, newline-delimited list of whole prices in cents. */
export async function fetchPrices({ port, signal, timeoutMs = 5000, review, onProgress = () => {} }) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Invalid local port')
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) throw new RangeError('Invalid timeout')
  const stop = new AbortController()
  const active = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal
  const timer = setTimeout(() => {
    stop.abort(new DOMException('Price request timed out', 'TimeoutError'))
  }, timeoutMs)
  let complete = false
  let delivered = 0
  try {
    const final = await streamText({
      signal: active,
      async open(signal) {
        // Give Fetch itself the signal, including while we wait for headers.
        const response = await fetch(`http://127.0.0.1:${port}/prices`, {
          signal, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        })
        if (response.status !== 200) throw new HttpError(response.status)
        const type = response.headers.get('content-type') ?? ''
        if (!/^text\/plain(?:;\s*charset=utf-8)?$/i.test(type) || !response.body) {
          throw new TypeError('Expected a UTF-8 text stream')
        }
        if (Number(response.headers.get('content-length')) > MAX_PRICE_BYTES) throw new RangeError('Price list too large')
        let bytes = 0
        return response.body.pipeThrough(new TransformStream({
          transform(chunk, controller) {
            bytes += chunk.byteLength
            if (bytes > MAX_PRICE_BYTES) throw new RangeError('Price list too large')
            controller.enqueue(chunk)
          },
        }))
      },
      review,
      update(draft, signal) {
        if (draft.items <= delivered) return
        delivered = draft.items
        return onProgress(draft, signal)
      },
    })
    if (final.error) throw new SyntaxError(final.error)
    complete = true
    return final
  } finally {
    clearTimeout(timer)
    // A bad status or header can fail before the adapter acquires a reader.
    // Abort the transport on these paths too, without aborting the caller.
    if (!complete) stop.abort()
  }
}
