import { createBlasto } from '@blasto/react'
import { Blasto } from './kit/blasto.mjs'
import { Seating } from './example.js'

const { component, useBlasto } = createBlasto(Blasto)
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
