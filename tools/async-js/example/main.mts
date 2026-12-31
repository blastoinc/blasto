import { streamText } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

const play = document.querySelector<HTMLButtonElement>('#play')!
const stop = document.querySelector<HTMLButtonElement>('#stop')!
const extra = document.querySelector<HTMLInputElement>('#extra')!
const answer = document.querySelector('#answer')!
const status = document.querySelector('#status')!

// Simulate a few tokens at a time. No network request or model is involved.
async function reply(signal: AbortSignal) {
  signal.throwIfAborted()
  const parts = ['Tea takes ', 'about three ', 'minutes.']
  if (extra.checked) parts.push(' Pour into a cup.')
  const encoder = new TextEncoder()
  let timer: number
  return new ReadableStream<Uint8Array>({
    start(controller) {
      timer = window.setInterval(() => {
        controller.enqueue(encoder.encode(parts.shift()!))
        if (!parts.length) {
          clearInterval(timer)
          controller.close()
        }
      }, 600)
    },
    cancel() { clearInterval(timer) },
  })
}

try {
  const tea = await Blasto.load()
  status.textContent = 'Ready'
  play.disabled = false
  play.onclick = async () => {
    const controller = new AbortController()
    stop.onclick = () => controller.abort()
    stop.disabled = false
    play.disabled = true
    answer.textContent = ''
    status.textContent = 'Writing…'
    try {
      const result = await streamText({
        signal: controller.signal,
        open: reply,
        review: tea.review,
        update(draft) { answer.textContent = draft.text },
      })
      answer.textContent = result.text
      status.textContent = result.error || 'Finished'
    } catch {
      status.textContent = controller.signal.aborted ? 'Stopped' : 'Cannot read the reply.'
    } finally {
      stop.disabled = true
      stop.onclick = null
      play.disabled = false
    }
  }
} catch {
  // Firefox can restore the previous button state on reload.
  play.disabled = true
  stop.disabled = true
  status.textContent = 'Cannot load the card rules.'
}
