import { fetchPrices } from './index.mjs'
import { loadReview, openFeed } from './local.mjs'

const cancel = process.argv[2] === '--cancel'
const review = await loadReview()
const controller = new AbortController()
const feed = await openFeed(res => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.write('125\n')
  if (cancel) return // Keep the socket open until the client stops.
  const timer = setTimeout(() => res.end('250\n'), 400)
  res.once('close', () => clearTimeout(timer))
})
try {
  const final = await fetchPrices({
    port: feed.port, review, signal: controller.signal,
    onProgress({ cents }) {
      console.log(`${cents} cents so far`)
      if (cancel) controller.abort()
    },
  })
  console.log(`${final.items} items cost ${final.cents} cents`)
} catch (error) {
  if (error !== controller.signal.reason) throw error
  const deadline = AbortSignal.timeout(5000)
  const lost = new Promise((_, reject) => deadline.addEventListener('abort', () => reject(deadline.reason)))
  const { interrupted } = await Promise.race([feed.disconnected, lost])
  if (!interrupted) throw new Error('Expected a disconnect before the last price')
  console.log('Stopped. The server saw the connection close.')
} finally {
  await feed.close()
}
