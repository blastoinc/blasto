import React, { useEffect, useState } from 'react'
import { loadSeating } from '../seating.js'

export default function Seating({ load = loadSeating, problem }) {
  const [guests, setGuests] = useState(4)
  const [kit, setKit] = useState(null)
  const [message, setMessage] = useState('Loading…')

  useEffect(() => {
    if (problem) return
    let current = true
    load().then(
      kit => { if (current) setKit(kit) },
      () => {
        if (!current) return
        setKit(null)
        setMessage('Could not load seating.')
      },
    )
    return () => { current = false }
  }, [load, problem])

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label htmlFor="guests">Guests: {guests}</label>
      {/* Keep Firefox from restoring an enabled slider before Next.js hydration. */}
      <input id="guests" type="range" min="1" max="8" autoComplete="off" disabled={!kit}
        value={guests} onChange={event => setGuests(event.target.valueAsNumber)} />
      <output htmlFor="guests">{kit ? kit.seating(guests) : problem ? 'Unavailable' : message}</output>
      {problem && <p role="alert">{problem} {kit && 'Using the last working rule.'}</p>}
    </main>
  )
}
