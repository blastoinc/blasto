import { Blasto } from '../kit/blasto.mjs'

export function loadSeating() {
  return Blasto.load(undefined, { signal: AbortSignal.timeout(8000) })
}
