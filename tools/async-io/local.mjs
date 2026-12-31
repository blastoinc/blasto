// Helpers for the local example and its tests. No network access during compilation.
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export async function loadReview() {
  const temp = mkdtempSync(join(tmpdir(), 'price-review-'))
  try {
    const source = fileURLToPath(new URL('prices.blasto', import.meta.url))
    const kit = join(temp, 'kit')
    execFileSync(process.env.BLASTO || 'blasto', [
      'build', source, '--emit=browser', '--function', 'review', '--pkg-offline', '-o', kit,
    ], { env: { ...process.env, RUSTUP_AUTO_INSTALL: '0', CARGO_NET_OFFLINE: 'true' } })
    const { Blasto } = await import(pathToFileURL(join(kit, 'blasto.mjs')))
    const wasm = await WebAssembly.compile(readFileSync(join(kit, 'program.wasm')))
    return (await Blasto.load(wasm)).review
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

export async function openFeed(serve) {
  const closed = Promise.withResolvers()
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== '/prices' || req.headers.host !== '127.0.0.1:' + port) {
      return res.writeHead(404).end()
    }
    // Observe the socket that actually carried the request. A normal complete
    // response or a spare keep-alive connection cannot count as cancellation.
    req.socket.once('close', () => closed.resolve({ interrupted: !res.writableFinished }))
    serve(res, req)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  return {
    port,
    disconnected: closed.promise,
    async close() {
      const done = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await done
    },
  }
}
