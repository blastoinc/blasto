import type { Plugin } from 'vite'

export interface BlastoOptions {
  /** Entry files relative to Vite's root, with the public functions to bundle. */
  modules: Readonly<Record<string, readonly string[]>>
  /** Executable on PATH or an absolute path to the Blasto CLI. */
  compiler?: string
}

export default function blasto(options: BlastoOptions): Plugin
