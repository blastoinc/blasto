import { Blasto } from '../.angular/blasto/blasto.mjs'

export function loadSeating() {
  return Blasto.load(new URL('program.wasm', document.baseURI), {
    signal: AbortSignal.timeout(8000),
  })
}
