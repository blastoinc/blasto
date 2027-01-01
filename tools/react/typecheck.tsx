import { createBlasto } from '@blasto/react'
import { Blasto } from './kit/blasto.mjs'
import { Seating } from './example.js'

const { component, useBlasto, preload } = createBlasto(Blasto)
// @ts-expect-error preload starts the request, only the ready state exposes the API
preload().seating(4)
const Badge = component({
  calculate: (api, props: { count: number }) => {
    // @ts-expect-error the generated argument is a number
    api.seating('4')
    // @ts-expect-error the compiler did not export this function
    api.price(props.count)
    return api.seating(props.count)
  },
  render: (value, props) => {
    // @ts-expect-error result is a string
    value.toFixed()
    return <span>{props.count} guests: {value.toUpperCase()}</span>
  },
  fallback: (state, props) => {
    // @ts-expect-error retry is only available for a load failure
    state.retry()
    if (state.status === 'load-error') return <button onClick={state.retry}>Retry</button>
    // @ts-expect-error the fallback has the same props as the calculation
    return <span>{props.label}</span>
  },
})

export function Example() {
  const state = useBlasto()
  // @ts-expect-error the API is unavailable during loading or after failure
  state.api.seating(4)
  if (state.status === 'ready') {
    const rows: string = state.api.seating(5)
    return <Seating label={rows} guests={4} />
  }
  // @ts-expect-error a required prop cannot be omitted
  const missing = <Seating guests={5} />
  // @ts-expect-error JSX props preserve the calculation input type
  return <Badge count="5" />
}

component({
  // @ts-expect-error an async function returns a Promise even on success
  calculate: async (api, props: { count: number }) => api.seating(props.count),
  render: () => null,
  fallback: () => null,
})
component({
  // @ts-expect-error every branch must return a synchronous result
  calculate: (api, props: { count: number }) => props.count ? api.seating(props.count) : Promise.resolve(''),
  render: () => null,
  fallback: () => null,
})
component({
  // @ts-expect-error a custom thenable also requires asynchronous handling
  calculate: () => ({ then() {} }),
  render: () => null,
  fallback: () => null,
})
