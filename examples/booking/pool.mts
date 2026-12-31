import { once } from 'node:events'
import { Worker } from 'node:worker_threads'
import { migrate } from './migrate.mts'
import type { Job, Reply } from './worker.mts'

type Task = { job: Job, finish: (reply: Reply) => void }

export async function openPool(path: string) {
  migrate(path)
  const pool = new Map<Worker, Task | null>()
  const waiting: Task[] = []
  let closed = false

  function dispatch() {
    if (closed) return
    for (const [worker, busy] of pool) {
      if (!waiting.length) return
      if (!busy) {
        const task = waiting.shift()!
        pool.set(worker, task)
        worker.postMessage(task.job)
      }
    }
  }

  function fail() {
    if (closed) return
    closed = true
    for (const task of waiting.splice(0)) task.finish({ unavailable: true })
    for (const [worker, task] of pool) {
      task?.finish({ unavailable: true })
      void worker.terminate()
    }
  }

  async function start() {
    const worker = new Worker(new URL('./worker.mts', import.meta.url), { workerData: path })
    pool.set(worker, null)
    worker.on('error', fail)
    worker.on('exit', fail)
    await once(worker, 'message')
    worker.on('message', (reply: Reply) => {
      pool.get(worker)?.finish(reply)
      pool.set(worker, null)
      dispatch()
    })
  }

  try {
    await Promise.all([start(), start()])
  } catch (error) {
    fail()
    throw error
  }

  return {
    run(job: Job): Promise<Reply> {
      if (closed || waiting.length >= 8) return Promise.resolve({ unavailable: true })
      return new Promise(finish => {
        waiting.push({ job, finish })
        dispatch()
      })
    },
    async close() {
      if (closed) return
      closed = true
      for (const task of waiting.splice(0)) task.finish({ unavailable: true })
      await Promise.all([...pool.keys()].map(worker => {
        const exit = once(worker, 'exit')
        worker.postMessage('close')
        return exit
      }))
    },
  }
}
