import { callHost, streamText } from '@blasto/async-js'
import { Blasto } from '@tea/answer'

const tea = await Blasto.load()
const signal = new AbortController().signal

export const card = await callHost({
  signal,
  request: async () => 'Tea takes about three minutes.',
  apply: text => tea.review(text, true),
})

export const drafts: string[] = []
export const final = await streamText({
  signal,
  open: async () => new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('Hot '))
      controller.enqueue(new TextEncoder().encode('tea.'))
      controller.close()
    },
  }),
  review: tea.review,
  update(draft) { drafts.push(draft.text) },
})

function typeChecks() {
  callHost({
    signal,
    request: async () => 12,
    // @ts-expect-error The host returned a number instead of text.
    apply: text => tea.review(text, true),
  })
  streamText({
    signal,
    // @ts-expect-error The adapter decodes bytes, not an arbitrary string stream.
    open: async () => new ReadableStream<string>(),
    review: tea.review,
    // @ts-expect-error This field is absent from the Blasto record.
    update(draft) { console.log(draft.price) },
  })
}
