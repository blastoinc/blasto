import { bindAsyncOutput, bindOutput } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

const api = await Blasto.load()
const options = { output: 'rows', invalid: 'Check the form' }
const name = { kind: 'text', id: 'name' } as const
const guests = { kind: 'number', id: 'guests' } as const
const guide = { kind: 'checked', id: 'guide' } as const
const narrow = { kind: 'media', query: '(max-width: 480px)' } as const
const valid = [name, guests, guide, narrow] as const
const active = bindOutput({ ...options, calculate: api.booking, inputs: valid })
active.refresh()
active.dispose()

const lookup = async (signal: AbortSignal, city: string, count: number) => {
  signal.throwIfAborted()
  return city + count
}
const trip = bindAsyncOutput({ ...options, calculate: lookup, inputs: [name, guests] })
trip.refresh()
trip.dispose()
// @ts-expect-error the signal comes from the binding, not a control
bindAsyncOutput({ ...options, calculate: lookup, inputs: [guide, name, guests] })
// @ts-expect-error the typed controls must follow the calculation's argument order
bindAsyncOutput({ ...options, calculate: lookup, inputs: [guests, name] })
// @ts-expect-error a plain browser method expects the name first
bindAsyncOutput({ ...options, calculate: api.booking, inputs: valid })

bindOutput({ ...options, calculate: async (n: number) => BigInt(n), inputs: [guests] })
bindOutput({ ...options, calculate: (name: string) => name, inputs: [{ kind: 'select', id: 'shop' }] })

// @ts-expect-error two inputs in the wrong order
bindOutput({ ...options, calculate: api.booking, inputs: [guests, name, guide, narrow] })
// @ts-expect-error the checkbox cannot supply a number
bindOutput({ ...options, calculate: api.booking, inputs: [name, guide, guide, narrow] })
// @ts-expect-error missing the fourth argument
bindOutput({ ...options, calculate: api.booking, inputs: [name, guests, guide] })
// @ts-expect-error a number input does not provide a 64-bit BigInt
bindOutput({ ...options, calculate: (n: bigint) => n, inputs: [guests] })
const ticket = { kind: 'bigint', id: 'ticket' } as const
bindOutput({ ...options, calculate: api.nextTicket, inputs: [ticket] })
bindOutput({ ...options, calculate: async (n: bigint) => n + 1n, inputs: [ticket] })
// @ts-expect-error a text binding supplies a string
bindOutput({ ...options, calculate: api.nextTicket, inputs: [name] })
// @ts-expect-error a number binding can round a large ticket number
bindOutput({ ...options, calculate: api.nextTicket, inputs: [guests] })
// @ts-expect-error the guest count takes a number
bindOutput({ ...options, calculate: api.booking, inputs: [name, ticket, guide, narrow] })
// @ts-expect-error choose a scalar to display before returning from the calculation
bindOutput({ ...options, calculate: () => ({ message: 'Hello' }), inputs: [] })

const file = { kind: 'fileText', id: 'list', maxBytes: 1000 } as const
bindOutput({ ...options, calculate: (text: string) => text.length, inputs: [file] })
// @ts-expect-error Set a byte limit for each file.
bindOutput({ ...options, calculate: (text: string) => text, inputs: [{ kind: 'fileText', id: 'list' }] })
// @ts-expect-error File contents are decoded as text.
bindOutput({ ...options, calculate: (n: number) => n, inputs: [file] })

const lists = { kind: 'fileTexts', id: 'lists', maxBytes: 1000, maxFiles: 3 } as const
bindOutput({ ...options, calculate: (texts: string[]) => texts.length, inputs: [lists] })
// @ts-expect-error Each picker needs a file count limit.
bindOutput({ ...options, calculate: (texts: string[]) => texts.length, inputs: [{ kind: 'fileTexts', id: 'lists', maxBytes: 1000 }] })
// @ts-expect-error Each picker needs a combined byte limit.
bindOutput({ ...options, calculate: (texts: string[]) => texts.length, inputs: [{ kind: 'fileTexts', id: 'lists', maxFiles: 3 }] })
// @ts-expect-error A multiple picker supplies a list even for one file.
bindOutput({ ...options, calculate: (text: string) => text, inputs: [lists] })
// @ts-expect-error A single picker supplies a string.
bindOutput({ ...options, calculate: (texts: string[]) => texts.length, inputs: [file] })

const picnic = { kind: 'checkboxes', id: 'water' } as const
bindOutput({ ...options, calculate: api.picnic, inputs: [picnic] })
// @ts-expect-error A group supplies a list, even if only one item is checked.
bindOutput({ ...options, calculate: api.booking, inputs: [name, guests, picnic, narrow] })
// @ts-expect-error A single checkbox supplies a Boolean.
bindOutput({ ...options, calculate: api.picnic, inputs: [guide] })
// @ts-expect-error Group values are strings.
bindOutput({ ...options, calculate: (counts: number[]) => counts.length, inputs: [picnic] })

const stops = { kind: 'selected', id: 'stops' } as const
const day = { kind: 'date', id: 'day' } as const
const clock = { kind: 'time', id: 'clock' } as const
const due = { kind: 'datetime-local', id: 'due' } as const
bindOutput({ ...options, calculate: (when: string) => when, inputs: [due] })
// @ts-expect-error A local date and time supplies a string.
bindOutput({ ...options, calculate: (n: number) => n, inputs: [due] })
// @ts-expect-error A local date and time has no time zone or Date object.
bindOutput({ ...options, calculate: (d: Date) => d.getTime(), inputs: [due] })
bindOutput({ ...options, calculate: (day: string, time: string) => day + time, inputs: [day, clock] })
// @ts-expect-error Time inputs supply text even when the control shows a numeric hour.
bindOutput({ ...options, calculate: (n: number) => n, inputs: [clock] })
bindOutput({ ...options, calculate: api.gate, inputs: [day] })
// @ts-expect-error A calendar date supplies a string, not a timestamp.
bindOutput({ ...options, calculate: (n: number) => n, inputs: [day] })
// @ts-expect-error The gate helper expects a calendar string.
bindOutput({ ...options, calculate: api.gate, inputs: [guests] })
const time = { kind: 'radio', id: 'early' } as const
bindOutput({ ...options, calculate: api.meet, inputs: [time] })
// @ts-expect-error the guide needs a checkbox state
bindOutput({ ...options, calculate: api.booking, inputs: [name, guests, time, narrow] })
// @ts-expect-error a radio group supplies one string
bindOutput({ ...options, calculate: api.itinerary, inputs: [time] })
bindOutput({ ...options, calculate: api.itinerary, inputs: [stops] })
// @ts-expect-error a single selection supplies one string
bindOutput({ ...options, calculate: api.itinerary, inputs: [{ kind: 'select', id: 'city' }] })
// @ts-expect-error a string list cannot supply the organizer name
bindOutput({ ...options, calculate: api.booking, inputs: [stops, guests, guide, narrow] })
// @ts-expect-error option values are strings
bindOutput({ ...options, calculate: (counts: number[]) => counts.length, inputs: [stops] })

for (const kind of ['search', 'email', 'url', 'tel'] as const) {
  const field = { kind, id: 'field' }
  bindOutput({ ...options, calculate: (value: string) => value, inputs: [field] })
  // @ts-expect-error These controls supply strings, even when the value contains digits.
  bindOutput({ ...options, calculate: (value: number) => value, inputs: [field] })
}
