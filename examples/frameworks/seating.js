import { Blasto } from './kit/blasto.mjs'

// Call after mounting. The literal path lets the bundler include the Wasm file.
let ready
export function loadSeating() {
  const asset = new URL('./kit/program.wasm', import.meta.url)
  // Next.js can emit a root-relative path. Resolve it on the page's origin.
  return ready ??= Blasto.load(new URL(asset.href, window.location.href), {
    signal: AbortSignal.timeout(8000),
  })
}
