import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const host = '127.0.0.1'
export const executable = fileURLToPath(new URL(process.platform === 'win32' ? 'market.exe' : 'market', import.meta.url))

export const nodeSource = fileURLToPath(new URL('./node-market.mjs', import.meta.url))

export function market(threads) {
  return launch(executable, ['--port', '0', '--threads', String(threads)])
}

export function nodeMarket() {
  return launch(process.execPath, [nodeSource])
}

async function launch(command, args) {
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const lines = createInterface({ input: child.stdout })
  const stop = () => child.kill()
  process.once('exit', stop)
  const closed = new Promise(resolve => child.once('close', () => {
    process.off('exit', stop)
    resolve()
  }))
  const close = async () => {
    stop()
    await closed
  }
  const timer = setTimeout(stop, 10000)
  try {
    const port = await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', () => reject(new Error('Market stopped before binding a port')))
      lines.once('line', line => {
        const match = /^Listening on http:\/\/127\.0\.0\.1:(\d+)$/.exec(line)
        if (!match) reject(new Error('Expected a local market server'))
        else resolve(Number(match[1]))
      })
    })
    return { port, close }
  } catch (error) {
    await close()
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export async function listen(handler) {
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    res.setHeader('Connection', 'close')
    handler(req, res).catch(() => res.destroy())
  })
  server.maxConnections = 64
  server.setTimeout(5000)
  server.listen(0, host)
  await once(server, 'listening')
  return {
    port: server.address().port,
    close: () => new Promise(resolve => {
      server.close(resolve)
      server.closeIdleConnections()
    }),
  }
}

// One HTTP/1 connection per call, matching the native server. No redirects.
export function exchange(port, path, { method = 'GET', headers, body, timeout = 5000 } = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Expected a loopback port')
  return new Promise((resolve, reject) => {
    const req = request({
      host, port, method, path, headers, agent: false, signal: AbortSignal.timeout(timeout),
    }, res => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', chunk => {
        text += chunk
        if (text.length > 1024) res.destroy(new Error('Reply exceeded the local limit'))
      })
      res.on('error', reject)
      res.on('end', () => resolve({
        status: res.statusCode, type: res.headers['content-type'], body: text,
      }))
    })
    req.on('error', reject)
    req.end(body)
  })
}
