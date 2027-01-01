type Source<T> =
  | (number extends T ? { kind: 'number', id: string } : never)
  | (bigint extends T ? { kind: 'bigint', id: string } : never)
  | (string extends T ? { kind: 'text' | 'search' | 'email' | 'url' | 'tel' | 'date' | 'time' | 'datetime-local' | 'select' | 'radio', id: string } : never)
  | (string extends T ? { kind: 'fileText', id: string, maxBytes: number } : never)
  | (string[] extends T ? { kind: 'fileTexts', id: string, maxFiles: number, maxBytes: number } : never)
  | (string[] extends T ? { kind: 'selected' | 'checkboxes', id: string } : never)
  | (boolean extends T ? { kind: 'checked', id: string } | { kind: 'media', query: string } : never)

type Sources<Args extends unknown[]> = { readonly [K in keyof Args]: Source<Args[K]> }
type Value = string | number | boolean | bigint

type Options<Args extends unknown[]> = {
  inputs: NoInfer<Sources<Args>>
  output: string
  invalid: string
  pending?: string
}

type Binding = {
  /** Read programmatic changes. During character composition, wait for the committed text. */
  refresh(): void
  /** Stop listening and ignore outstanding results. */
  dispose(): void
}

/** Bind a loaded browser function or a worker method to an HTML output element. */
export declare function bindOutput<Args extends unknown[]>(options: Options<Args> & {
  calculate: (...args: Args) => Value | PromiseLike<Value>
}): Binding

/** Abort the current signal on a new read, the start of character composition or disposal. */
export declare function bindAsyncOutput<Args extends unknown[]>(options: Options<Args> & {
  calculate: (signal: AbortSignal, ...args: Args) => Value | PromiseLike<Value>
}): Binding
