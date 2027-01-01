type Source<T> =
  | (number extends T ? { kind: 'number', id: string } : never)
  | (bigint extends T ? { kind: 'bigint', id: string } : never)
  | (string extends T ? { kind: 'text' | 'search' | 'email' | 'url' | 'tel' | 'date' | 'time' | 'datetime-local' | 'select' | 'radio', id: string } : never)
  | (string extends T ? { kind: 'fileText', id: string, maxBytes: number } : never)
  | (string[] extends T ? { kind: 'selected' | 'checkboxes', id: string } : never)
  | (boolean extends T ? { kind: 'checked', id: string } | { kind: 'media', query: string } : never)

type Sources<Args extends unknown[]> = { readonly [K in keyof Args]: Source<Args[K]> }
type Value = string | number | boolean | bigint

/** Bind a loaded browser function or a worker method to an HTML output element. */
export declare function bindOutput<Args extends unknown[]>(options: {
  calculate: (...args: Args) => Value | PromiseLike<Value>
  inputs: NoInfer<Sources<Args>>
  output: string
  invalid: string
  pending?: string
}): {
  /** Read the inputs again after changing them programmatically. */
  refresh(): void
  /** Stop listening and ignore outstanding results. */
  dispose(): void
}
