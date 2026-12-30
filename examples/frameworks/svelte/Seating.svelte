<script>
  import { onMount } from 'svelte'
  import { loadSeating } from '../seating.js'

  let guests = $state(4)
  let kit = $state.raw(null)
  let message = $state('Loading…')

  onMount(async () => {
    try {
      kit = await loadSeating()
    } catch {
      message = 'Could not load seating.'
    }
  })
</script>

<main>
  <h1>Plan the seating</h1>
  <p>Each row seats four people.</p>
  <label for="guests">Guests: {guests}</label>
  <input id="guests" type="range" min="1" max="8" disabled={!kit} bind:value={guests}>
  <output for="guests">{kit ? kit.seating(guests) : message}</output>
</main>
