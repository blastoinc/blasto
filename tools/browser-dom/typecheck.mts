import { bindOutput } from './index.mjs'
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
// @ts-expect-error choose a scalar to display before returning from the calculation
bindOutput({ ...options, calculate: () => ({ message: 'Hello' }), inputs: [] })
