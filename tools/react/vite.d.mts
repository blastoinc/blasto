import type { BlastoOptions } from '@blasto/vite-plugin'
import type { Plugin } from 'vite'

export interface BlastoReactOptions extends Pick<BlastoOptions, 'modules' | 'compiler' | 'stripSymbols' | 'loadTimeoutMs' | 'hotErrors'> {
  /** Client TypeScript configuration relative to the Vite root. Defaults to tsconfig.json. */
  project?: string
}

export default function blastoReact(options: BlastoReactOptions): Plugin[]
