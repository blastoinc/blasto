// One dedicated module worker owns one reviewed browser bundle.
// Request zero loads it. Other requests name only methods of that bundle.
const owned = new WeakSet()
const validName = name => typeof name === 'string' && name !== 'then' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)

export function connect(worker, { timeoutMs = 30000, signal } = {}) {
  if (!(worker instanceof Worker) || owned.has(worker)) {
    throw new TypeError('Pass a new dedicated Worker to connect')
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
    throw new RangeError('Expected a positive worker timeout in milliseconds up to 2147483647')
  }
  // A separate signal keeps another listener on the caller's signal from
  // stopping delivery. Older browsers can listen to the original directly.
  const cancellation = signal !== undefined && AbortSignal.any ? AbortSignal.any([signal]) : signal
  if (cancellation !== undefined && !(cancellation instanceof AbortSignal)) {
    throw new TypeError('Expected an AbortSignal')
  }
  owned.add(worker)
  let stopped = false
  let reason
  let next = 0
  const pending = new Map()

  function stop(error) {
    if (stopped) return
    stopped = true
    reason = error
    cancellation?.removeEventListener('abort', cancel)
    worker.removeEventListener('error', failed)
    worker.removeEventListener('messageerror', unreadable)
    worker.removeEventListener('message', reply)
    worker.terminate()
    for (const call of pending.values()) {
      clearTimeout(call.timer)
      call.reject(error)
    }
    pending.clear()
  }

  function cancel() {
    if (cancellation.aborted) stop(cancellation.reason)
  }

  function failed(event) {
    event.preventDefault()
    stop(new Error(event.message || 'Blasto worker failed'))
  }

  function unreadable() {
    stop(new Error('Invalid Blasto worker reply'))
  }

  function reply({ data }) {
    const call = pending.get(data?.id)
    if (!call || typeof data.ok !== 'boolean') return unreadable()
    pending.delete(data.id)
    clearTimeout(call.timer)
    if (data.ok) call.resolve(data.value)
    else call.reject(data.value instanceof Error ? data.value : new Error('Blasto worker call failed'))
  }

  function request(name, args) {
    return new Promise((resolve, reject) => {
      if (stopped) return reject(reason)
      if (pending.size >= 128) return reject(new RangeError('Too many pending Blasto calls'))
      const id = next++
      const timer = setTimeout(() => stop(new Error('Blasto worker timed out')), timeoutMs)
      pending.set(id, { resolve, reject, timer })
      try {
        worker.postMessage({ id, name, args })
      } catch (error) {
        pending.delete(id)
        clearTimeout(timer)
        reject(error)
      }
    })
  }

  worker.addEventListener('error', failed)
  worker.addEventListener('messageerror', unreadable)
  worker.addEventListener('message', reply)
  if (cancellation?.aborted) cancel()
  else cancellation?.addEventListener('abort', cancel)
  const ready = request(null, []).then(names => {
    if (stopped) throw reason
    if (!Array.isArray(names) || !names.length || !names.every(validName)) {
      throw new Error('Invalid Blasto worker exports')
    }
    const api = Object.create(null)
    for (const name of names) api[name] = (...args) => request(name, args)
    return Object.freeze(api)
  }).catch(error => {
    stop(error)
    throw error
  })
  return { ready, dispose: () => stop(new Error('Blasto worker disposed')) }
}

let serving = false
export function serve(load) {
  if (typeof DedicatedWorkerGlobalScope === 'undefined' ||
      !(self instanceof DedicatedWorkerGlobalScope) || serving || typeof load !== 'function') {
    throw new TypeError('Call serve once in a dedicated worker with a loader function')
  }
  serving = true
  let started = false
  let api
  self.addEventListener('messageerror', () => { throw new Error('Invalid Blasto worker request') })
  self.addEventListener('message', async ({ data }) => {
    const { id, name, args } = data ?? {}
    try {
      if (id === 0 && !started && name === null) {
        started = true
        api = await load()
        const names = Object.keys(api)
        if (!names.every(key => validName(key) && typeof api[key] === 'function')) {
          throw new TypeError('Invalid Blasto worker exports')
        }
        self.postMessage({ id, ok: true, value: names })
        return
      }
      if (!Number.isSafeInteger(id) || id <= 0 || !api || !Array.isArray(args) ||
          !validName(name) || !Object.hasOwn(api, name)) {
        throw new TypeError('Invalid Blasto worker request')
      }
      self.postMessage({ id, ok: true, value: api[name](...args) })
    } catch (error) {
      self.postMessage({ id, ok: false, value: error instanceof Error ? error : new Error('Blasto worker failed') })
    }
  })
}
