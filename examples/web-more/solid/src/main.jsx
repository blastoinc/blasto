import { createSignal, onMount } from 'solid-js'
import { render } from 'solid-js/web'
import { Blasto } from '../../kit/blasto.mjs'
import '../../style.css'

function Seating() {
  const [guests, setGuests] = createSignal(4)
  const [rule, setRule] = createSignal()
  const [message, setMessage] = createSignal('Loading…')

  onMount(async () => {
    try {
      setRule(await Blasto.load())
    } catch {
      setMessage('Could not load seating.')
    }
  })

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Four guests fit in each row.</p>
      <label for="guests">Guests: {guests()}</label>
      <input id="guests" type="range" min="1" max="8" value={guests()} disabled={!rule()}
             onInput={event => setGuests(event.currentTarget.valueAsNumber)} />
      <output for="guests">{rule()?.seating(guests()) ?? message()}</output>
    </main>
  )
}

render(Seating, document.getElementById('app'))
