'use client'

import { useState } from 'react'
import { createBlasto } from '@blasto/react'
import { Blasto } from './kit/blasto.mjs'

const { component, useBlasto, preload } = createBlasto({
  // Each attempt gets a new signal, shared by all planners waiting for it.
  load: () => Blasto.load(undefined, { signal: AbortSignal.timeout(8000) }),
})

type Group = { label: string, guests: number }

export const Seating = component({
  calculate: (api, group: Group) => api.seating(group.guests),
  render: (rows, group) => <output>{group.label}: {rows}</output>,
  fallback: (state, group) => {
    if (state.status === 'loading') return <p>Loading seating…</p>
    if (state.status === 'load-error') return <button onClick={state.retry}>Try again</button>
    return <p role="alert">Check the guest count for {group.label}.</p>
  },
})

export function Planner() {
  const [guests, setGuests] = useState(4)
  const state = useBlasto()
  return (
    <main>
      <label>
        Guests
        <input type="range" min="1" max="8" value={guests} disabled={state.status !== 'ready'}
          onChange={event => setGuests(event.target.valueAsNumber)} />
      </label>
      <Seating label="Lunch" guests={guests} />
    </main>
  )
}

export function PlannerToggle() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-expanded={open} onFocus={preload} onPointerEnter={preload}
        onClick={() => setOpen(value => !value)}>Plan seating</button>
      {open && <Planner />}
    </>
  )
}
