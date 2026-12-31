import { callHost, streamText, streamTokens } from '@blasto/async-js'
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

export const tokens = await streamTokens({
  signal,
  async *open() {
    yield 'Tea takes '
    yield 'about three minutes.'
  },
  review: tea.review,
  update(draft) { drafts.push(draft.text) },
})

function typeChecks() {
  streamTokens({
    signal,
    // @ts-expect-error Convert events to text before sending them to Blasto.
    async *open() { yield { delta: 'Tea' } },
    review: tea.review,
    update(draft) { console.log(draft.text) },
  })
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
