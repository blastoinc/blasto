import { createBlasto } from '@blasto/react'

const tickets = createBlasto({ load: () => import('./tickets.blasto') })

type Props = { group: string, count: number }

export const Price = tickets.component({
  calculate: (api, props: Props) => api.total(props.count),
  render: (total, props) => <output>{props.group}: ${total}</output>,
  fallback: (state, props) => {
    if (state.status === 'loading') return <p role="status">Loading prices…</p>
    if (state.status === 'load-error') {
      // A failed dynamic import may stay cached until the page reloads.
      return <button onClick={() => window.location.reload()}>Reload prices</button>
    }
    return <p role="alert">Enter 0 to 255 whole tickets for {props.group}.</p>
  },
})
