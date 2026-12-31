import { readFile } from 'node:fs/promises'

const files = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/sheet.css', 'text/css; charset=utf-8'],
  ['/sheet.mjs', 'text/javascript; charset=utf-8'],
  ['/kit/blasto.mjs', 'text/javascript; charset=utf-8'],
  ['/kit/program.wasm', 'application/wasm'],
])

// Only the five renderer resources can be requested, even if the host
// directory contains other project files.
export async function resource(path) {
  const type = files.get(path)
  if (!type) return
  try {
    const body = await readFile(new URL('./app' + path, import.meta.url))
    return {
      body,
      headers: {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      },
    }
  } catch {
    return
  }
}
