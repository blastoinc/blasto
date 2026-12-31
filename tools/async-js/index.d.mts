/** Wait for a JavaScript host, then pass its result to a synchronous calculation. */
export function callHost<Input, Output>(options: {
  signal: AbortSignal
  request: (signal: AbortSignal) => Promise<Input>
  apply: (value: NoInfer<Input>) => Output
}): Promise<Awaited<Output>>

/** Review each growing UTF-8 draft and return the final or first rejected review. */
export function streamText<T extends { error: string }>(options: {
  signal: AbortSignal
  open: (signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>
  review: (text: string, finished: boolean) => T
  update: (draft: NoInfer<T>, signal: AbortSignal) => void | Promise<void>
}): Promise<T>
