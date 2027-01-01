/** Wait for a JavaScript host, then pass its result to a synchronous calculation. */
export function callHost<Input, Output>(options: {
  signal: AbortSignal
  request: (signal: AbortSignal) => Promise<Input>
  apply: (value: NoInfer<Input>) => Output
}): Promise<Awaited<Output>>

interface StreamOptions<T extends { error: string }> {
  signal: AbortSignal
  review: (text: string, finished: boolean) => T
  update: (draft: NoInfer<T>, signal: AbortSignal) => void | Promise<void>
}

type Source<T> = ReadableStream<T> | AsyncIterable<T>

/** Decode UTF-8 across chunks and return the final or first rejected review. */
export function streamText<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => Source<Uint8Array> | Promise<Source<Uint8Array>>
}): Promise<T>

/** Read complete Unicode strings from a web stream or an async iterable. */
export function streamTokens<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => Source<string> | Promise<Source<string>>
}): Promise<T>

/** Parse each JSON line and let the host check its shape before returning text. */
export function streamJsonLines<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => Source<Uint8Array> | Promise<Source<Uint8Array>>
  decode: (value: unknown) => string
}): Promise<T>

/** Decode each complete server-sent event into a piece of the reply. */
export function streamEvents<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => Source<Uint8Array> | Promise<Source<Uint8Array>>
  decode: (data: string, event: string) => string
}): Promise<T>
