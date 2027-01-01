'use client'

import { useState } from 'react'
import { createBlasto } from '@blasto/react'
import { Blasto } from './kit/blasto.mjs'

const { component, useBlasto, preload, createAsyncHook } = createBlasto({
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

type Day = 'today' | 'tomorrow'

const useBookedRows = createAsyncHook(async (api, day: Day, signal) => {
  // Stop the fetch on a day change or after eight seconds, including the body.
  const request = new AbortController()
  const stop = () => request.abort()
  signal.addEventListener('abort', stop)
  const timer = setTimeout(stop, 8000)
  try {
    const path = day === 'today' ? '/today.json' : '/tomorrow.json'
    const reply = await fetch(path, { signal: request.signal })
    if (!reply.ok) {
      void reply.body?.cancel().catch(() => {})
      throw new Error('Could not read the guest count')
    }
    const guests: unknown = await reply.json()
    if (typeof guests !== 'number' || !Number.isInteger(guests) || guests < 1 || guests > 8) {
      throw new RangeError('Expected 1 to 8 guests')
    }
    return api.seating(guests)
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
})

export function BookedRows() {
  const [day, setDay] = useState<Day>('today')
  const rows = useBookedRows(day)
  return (
    <section>
      <button type="button" aria-pressed={day === 'today'} onClick={() => setDay('today')}>Today</button>
      <button type="button" aria-pressed={day === 'tomorrow'} onClick={() => setDay('tomorrow')}>Tomorrow</button>
      <output>{rows.status === 'ready' ? rows.value
        : rows.status === 'loading' ? 'Loading seating…'
        : rows.status === 'calculating' ? 'Checking guests…' : 'Seating unavailable'}</output>
      {(rows.status === 'calculation-error' || rows.status === 'load-error') &&
        <button type="button" onClick={rows.retry}>Try again</button>}
    </section>
  )
}
