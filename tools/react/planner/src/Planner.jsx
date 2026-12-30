import { useState } from 'react'
import { Price } from './Price'

export function Planner() {
  const [group, setGroup] = useState('Lunch')
  const [count, setCount] = useState(3)
  return (
    <main>
      <h1>Plan a group visit</h1>
      <p>Tickets cost $4 each.</p>
      <label>Group
        <input value={group} onChange={event => setGroup(event.target.value)} />
      </label>
      <label>Tickets
        <input type="number" min="0" max="255" value={Number.isNaN(count) ? '' : count}
          onChange={event => setCount(event.target.valueAsNumber)} />
      </label>
      <Price group={group} count={count} />
    </main>
  )
}
