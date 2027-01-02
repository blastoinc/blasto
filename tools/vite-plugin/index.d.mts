import type { Plugin } from 'vite'

export interface BlastoOptions {
  /** Entry files relative to Vite's root, with the public functions to bundle. */
  modules: Readonly<Record<string, readonly string[]>>
  /** Executable on PATH or an absolute path to the Blasto CLI. */
  compiler?: string
  /** Write a .d.blasto.ts file beside each imported entry. Off by default. */
  declarations?: boolean
  /** Drop name and producer metadata during vite build. Off by default. */
  stripSymbols?: boolean
  /** Abort a stalled Wasm download after 1 to 2147483647 milliseconds. Off by default. */
  loadTimeoutMs?: number
  /** Use browser events for compilation and Wasm load failures during live edits. */
  hotErrors?: 'overlay' | 'event'
}

export default function blasto(options: BlastoOptions): Plugin
