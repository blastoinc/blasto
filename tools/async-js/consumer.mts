import { callHost, streamEvents, streamJsonLines, streamText, streamTokens } from '@blasto/async-js'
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

export const bytes = await streamText({
  signal,
  async *open() {
    const cup = new TextEncoder().encode('🍵 Tea.')
    yield cup.subarray(0, 2)
    yield cup.subarray(2)
  },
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

export const webTokens = await streamTokens({
  signal,
  open: () => new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Hot ')
      controller.enqueue('tea.')
      controller.close()
    },
  }),
  review: tea.review,
  update(draft) { drafts.push(draft.text) },
})

export const eventDrafts: string[] = []
export const events = await streamEvents({
  signal,
  async *open() {
    yield new TextEncoder().encode('data: {"text":"Tea takes "}\n\ndata: {"text":"about three minutes."}\n\n')
  },
  decode(data, event) {
    if (event !== 'message') throw new Error('Unexpected event')
    return JSON.parse(data).text
  },
  review: tea.review,
  update(draft) { eventDrafts.push(draft.text) },
})

export const lineDrafts: string[] = []
export const lines = await streamJsonLines({
  signal,
  async *open() {
    yield new TextEncoder().encode('{"text":"Hot "}\n{"text":"🍵."}\n')
  },
  decode(value) {
    if (!value || typeof value !== 'object' || !('text' in value) || typeof value.text !== 'string') {
      throw new Error('Expected a text field')
    }
    return value.text
  },
  review: tea.review,
  update(draft) { lineDrafts.push(draft.text) },
})

function typeChecks() {
  streamJsonLines({
    signal,
    open: () => new ReadableStream<Uint8Array>(),
    // @ts-expect-error Check each unknown JSON value before using its fields.
    decode(value) { return value.text },
    review: tea.review,
    update(draft) { console.log(draft.text) },
  })
  streamEvents({
    signal,
    open: () => new ReadableStream<Uint8Array>(),
    // @ts-expect-error The decoder must return a string synchronously.
    async decode(data) { return data },
    review: tea.review,
    update(draft) { console.log(draft.text) },
  })
  streamTokens({
    signal,
    // @ts-expect-error Byte streams belong to streamText.
    open: () => new ReadableStream<Uint8Array>(),
    review: tea.review,
    update(draft) { console.log(draft.text) },
  })
  streamText({
    signal,
    // @ts-expect-error String iterators belong to streamTokens.
    async *open() { yield 'Tea' },
    review: tea.review,
    update(draft) { console.log(draft.text) },
  })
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
