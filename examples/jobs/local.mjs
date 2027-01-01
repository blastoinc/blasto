import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Duplex } from 'node:stream'
import { run, useConnect } from './worker/host.mjs'

const program = await WebAssembly.compile(readFileSync(new URL('worker/program.wasm', import.meta.url)))
const paths = new Map()
let sequence = 0

// Replace the Worker's network connector with private Unix sockets only.
useConnect(({ hostname }) => {
  const path = paths.get(hostname)
  if (!path) throw new Error('Unknown local bakery')
  const socket = connect({ path })
  const { readable, writable } = Duplex.toWeb(socket)
  const opened = once(socket, 'connect')
  opened.catch(() => {})
  const closed = new Promise(resolve => socket.once('close', resolve))
  return { readable, writable, opened, closed, async close() { socket.destroy() } }
})

async function start(dir, path) {
  const child = spawn(process.env.REDIS_SERVER || 'redis-server', [
    '--port', '0', '--unixsocket', path, '--unixsocketperm', '700',
    '--save', '', '--appendonly', 'yes', '--appendfsync', 'always',
    '--dir', dir, '--maxmemory', '16mb', '--maxmemory-policy', 'noeviction',
  ], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'], env: { PATH: process.env.PATH } })
  const lines = createInterface({ input: child.stdout })
  const stop = () => child.kill()
  process.once('exit', stop)
  const closed = new Promise(resolve => child.once('close', () => {
    process.off('exit', stop)
    resolve()
  }))
  const timer = setTimeout(() => child.kill('SIGKILL'), 10000)
  try {
    await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', () => reject(new Error('Redis stopped during startup')))
      lines.on('line', line => {
        if (/ready to accept connections/i.test(line)) resolve()
      })
    })
  } catch (error) {
    stop()
    await closed
    throw error
  } finally {
    clearTimeout(timer)
  }
  return async signal => {
    child.kill(signal)
    await closed
  }
}

export async function bakery() {
  const dir = mkdtempSync(join(tmpdir(), 'bakery-'))
  const path = join(dir, 'store.sock')
  const host = 'bakery-' + (++sequence) + '.invalid'
  let stop
  try {
    stop = await start(dir, path)
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
  paths.set(host, path)
  return {
    async call(action, id = 0, value, now) {
      if (action === 'defer') {
        // Require an explicit attempt and a start time that leaves room for a lease.
        if (!Number.isInteger(value) || value < 0 || value > 255) return 'invalid'
        if (!Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER - 5000) return 'invalid'
      } else {
        if (value === undefined) value = 0
        if (now === undefined) now = Date.now()
      }
      const args = [action, String(id), String(value), String(now)]
      const output = await run(program, args, { REDIS_URL: 'redis://' + host }, { maxBytes: 1024 })
      if (output.startsWith('error ')) throw new Error(output.slice(6))
      return output.startsWith('{') || output.startsWith('[') ? JSON.parse(output) : output
    },
    async restart() {
      // Simulate a crash. Load the same append-only files in a new process.
      await stop('SIGKILL')
      stop = await start(dir, path)
    },
    async close() {
      paths.delete(host)
      await stop('SIGTERM')
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
