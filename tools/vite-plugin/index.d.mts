import type { Plugin } from 'vite'

export interface BlastoOptions {
  /** Entry files relative to Vite's root, with the public functions to bundle. */
  modules: Readonly<Record<string, readonly string[]>>
  /** Executable on PATH or an absolute path to the Blasto CLI. */
  compiler?: string
  /** Write a .d.blasto.ts file beside each imported entry. Off by default. */
  declarations?: boolean
}

export default function blasto(options: BlastoOptions): Plugin
