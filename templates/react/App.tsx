import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import { watchSeating } from './live'

function Seating() {
  const [guests, setGuests] = useState(4)
  const [kit, setKit] = useState<typeof import('./main.blasto')>()
  const [warning, setWarning] = useState(false)
  const [message, setMessage] = useState('Loading…')

  useEffect(() => {
    import('./main.blasto').then(setKit, () => setMessage('Could not load seating. Reload to try again.'))
    if (import.meta.hot) return watchSeating(setWarning)
  }, [])

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label htmlFor="guests">Guests: {guests}</label>
      <input id="guests" type="range" min="1" max="8" autoComplete="off" disabled={!kit}
        value={guests} onChange={event => setGuests(event.target.valueAsNumber)} />
      <output htmlFor="guests">{kit ? kit.seating(guests) : message}</output>
      {warning && <p role="alert">Could not update seating. Using the last working version.</p>}
    </main>
  )
}

const root = createRoot(document.getElementById('app')!)
const render = () => root.render(<Seating />)
render()

// A compatible rule edit replaces the calculation in place.
if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', render)
