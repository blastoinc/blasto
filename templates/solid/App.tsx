import { createSignal, onCleanup, onMount } from 'solid-js'
import { render } from 'solid-js/web'
import './style.css'
import { watchSeating } from './live'

function Seating() {
  const [guests, setGuests] = createSignal(4)
  const [rule, setRule] = createSignal<typeof import('./main.blasto')>()
  const [warning, setWarning] = createSignal(false)
  const [message, setMessage] = createSignal('Loading…')

  // A compatible edit replaces the calculation in place. Let Solid
  // recompute the result without resetting the slider.
  if (import.meta.hot) {
    const refresh = () => setRule(current => current && { ...current })
    import.meta.hot.on('vite:afterUpdate', refresh)
    onCleanup(watchSeating(setWarning))
    onCleanup(() => import.meta.hot?.off('vite:afterUpdate', refresh))
  }

  onMount(async () => {
    try {
      setRule(await import('./main.blasto'))
    } catch {
      setMessage('Could not load seating. Reload to try again.')
    }
  })

  function rows(guests: number) {
    const kit = rule()
    return kit ? kit.seating(guests) : message()
  }

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label for="guests">Guests: {guests()}</label>
      <input id="guests" type="range" min="1" max="8" autocomplete="off" disabled={!rule()}
        value={guests()} onInput={event => setGuests(event.currentTarget.valueAsNumber)} />
      <output for="guests">{rows(guests())}</output>
      {warning() && <p role="alert">Could not update seating. Using the last working version.</p>}
    </main>
  )
}

render(Seating, document.getElementById('app')!)
