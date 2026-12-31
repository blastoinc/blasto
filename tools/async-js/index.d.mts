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

type ByteSource = ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>

/** Decode UTF-8 across chunks and return the final or first rejected review. */
export function streamText<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => ByteSource | Promise<ByteSource>
}): Promise<T>

/** Read complete Unicode strings from an async generator or a JavaScript package. */
export function streamTokens<T extends { error: string }>(options: StreamOptions<T> & {
  open: (signal: AbortSignal) => AsyncIterable<string> | Promise<AsyncIterable<string>>
}): Promise<T>
