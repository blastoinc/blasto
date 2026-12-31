import React, { useEffect, useState } from 'react'
import { loadSeating } from '../seating.js'

export default function Seating() {
  const [guests, setGuests] = useState(4)
  const [kit, setKit] = useState(null)
  const [message, setMessage] = useState('Loading…')

  useEffect(() => {
    loadSeating().then(setKit, () => setMessage('Could not load seating.'))
  }, [])

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label htmlFor="guests">Guests: {guests}</label>
      {/* Keep Firefox from restoring an enabled slider before Next.js hydration. */}
      <input id="guests" type="range" min="1" max="8" autoComplete="off" disabled={!kit}
        value={guests} onChange={event => setGuests(event.target.valueAsNumber)} />
      <output htmlFor="guests">{kit ? kit.seating(guests) : message}</output>
    </main>
  )
}
