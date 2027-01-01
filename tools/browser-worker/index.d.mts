export type WorkerMethods<T> = {
  readonly [K in keyof T]: T[K] extends (...args: infer A) => infer R
    ? Extract<A[number], (...args: never[]) => unknown> extends never
      ? (...args: A) => Promise<R>
      : never
    : never
}

/** Pass the generated BlastoExports as T. This takes ownership of the worker. */
export declare function connect<T extends object = Record<string, (...args: unknown[]) => unknown>>(
  worker: Worker,
  options?: {
    timeoutMs?: number
    /** Abort the entire worker, including loading and all pending calls. */
    signal?: AbortSignal
  },
): {
  readonly ready: Promise<WorkerMethods<T>>
  dispose(): void
}

/** Register once in the worker, with a loader for a fixed browser bundle. */
export declare function serve(load: () => Promise<object>): void
