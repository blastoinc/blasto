import { createSignal, onCleanup, onMount } from 'solid-js'
import { render } from 'solid-js/web'
import { loadSeating } from '../seating.js'
import '../../style.css'

function Seating() {
  const [guests, setGuests] = createSignal(4)
  const [rule, setRule] = createSignal()
  const [message, setMessage] = createSignal('Loading…')

  // The plugin replaces the calculation in place. Give Solid a new
  // reference so it recomputes the result with the current guest count.
  if (import.meta.hot) {
    const refresh = () => setRule(current => current && { ...current })
    import.meta.hot.on('vite:afterUpdate', refresh)
    onCleanup(() => import.meta.hot.off('vite:afterUpdate', refresh))
  }

  onMount(async () => {
    try {
      setRule(await loadSeating())
    } catch {
      setMessage('Could not load seating.')
    }
  })

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label for="guests">Guests: {guests()}</label>
      <input id="guests" type="range" min="1" max="8" value={guests()} disabled={!rule()}
             onInput={event => setGuests(event.currentTarget.valueAsNumber)} />
      <output for="guests">{rule()?.seating(guests()) ?? message()}</output>
    </main>
  )
}

render(Seating, document.getElementById('app'))
