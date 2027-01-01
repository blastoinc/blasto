import type { FunctionComponent, ReactNode } from 'react'

type Loading = { readonly status: 'loading' }
type LoadError = { readonly status: 'load-error', readonly error: unknown, readonly retry: () => void }

export type BlastoState<Api> =
  | Loading
  | LoadError
  | { readonly status: 'ready', readonly api: Api }

export type BlastoFallback =
  | Loading
  | LoadError
  | { readonly status: 'calculation-error', readonly error: unknown }

export type BlastoAsyncState<Result> =
  | Loading
  | LoadError
  | { readonly status: 'calculating' }
  | { readonly status: 'ready', readonly value: Result }
  | { readonly status: 'calculation-error', readonly error: unknown, readonly retry: () => void }

type Synchronous<T> = T extends { then: (...args: never[]) => unknown } ? never : T

export declare function createBlasto<Api>(module: { load(): Promise<Api> }): {
  /** Start the shared load from a client event. Use retry after a load failure. */
  preload(): void
  /** Recalculate with the current API after an in-place update. Never starts a load. */
  refresh(): void
  useBlasto(): BlastoState<Api>
  /** Define once outside render. Each hook cancels its own work when its input changes. */
  createAsyncHook<Input extends string | boolean | number | bigint | null, Result>(
    calculate: (api: Api, input: Input, signal: AbortSignal) => PromiseLike<Result>,
  ): (input: Input) => BlastoAsyncState<Awaited<Result>>
  component<Props extends object, Result>(options: {
    calculate: (api: Api, props: Props) => Synchronous<Result>
    render: (result: NoInfer<Result>, props: NoInfer<Props>) => ReactNode
    fallback: (state: BlastoFallback, props: NoInfer<Props>) => ReactNode
  }): FunctionComponent<Props>
}
