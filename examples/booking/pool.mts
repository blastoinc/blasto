import { Worker } from 'node:worker_threads'
import { migrate } from './migrate.mts'
import type { Job, Reply } from './worker.mts'

type Task = { job: Job, finish: (reply: Reply) => void }

export async function openPool(path: string) {
  migrate(path)
  const pool = new Map<Worker, Task | null>()
  const waiting: Task[] = []
  const exits: Promise<void>[] = []
  let closing: Promise<void> | undefined

  function dispatch() {
    if (closing) return
    for (const [worker, busy] of pool) {
      if (!waiting.length) return
      if (!busy) {
        const task = waiting.shift()!
        pool.set(worker, task)
        worker.postMessage(task.job)
      }
    }
  }

  function stop(force: boolean) {
    if (closing) return closing
    closing = Promise.all(exits).then(() => {})
    for (const task of waiting.splice(0)) task.finish({ unavailable: true })
    for (const worker of pool.keys()) {
      // A normal close goes behind the job already on this connection.
      if (force) void worker.terminate()
      else worker.postMessage('close')
    }
    return closing
  }

  async function start() {
    const worker = new Worker(new URL('./worker.mts', import.meta.url), { workerData: path })
    pool.set(worker, null)
    const ready = Promise.withResolvers<void>()
    const exited = Promise.withResolvers<void>()
    exits.push(exited.promise)
    let started = false
    let failure: unknown
    worker.once('error', error => {
      failure = error
      void stop(true)
    })
    worker.once('exit', () => {
      // An exit can arrive instead of either the ready message or a reply.
      if (!started) ready.reject(failure ?? new Error('Booking worker exited before ready'))
      pool.get(worker)?.finish({ unavailable: true })
      pool.delete(worker)
      exited.resolve()
      if (!closing) void stop(true)
    })
    worker.once('message', () => {
      started = true
      ready.resolve()
    })
    await ready.promise
    worker.on('message', (reply: Reply) => {
      pool.get(worker)?.finish(reply)
      pool.set(worker, null)
      dispatch()
    })
  }

  try {
    await Promise.all([start(), start()])
    if (closing) throw new Error('Booking pool stopped during startup')
  } catch (error) {
    await stop(true)
    throw error
  }

  return {
    run(job: Job): Promise<Reply> {
      if (closing || waiting.length >= 8) return Promise.resolve({ unavailable: true })
      return new Promise(finish => {
        waiting.push({ job, finish })
        dispatch()
      })
    },
    close() {
      return stop(false)
    },
  }
}
