<script>
  import { onDestroy, onMount } from 'svelte'
  import { loadSeating } from '../seating.js'

  let guests = $state(4)
  let kit = $state.raw(null)
  let message = $state('Loading…')

  // Recompute with the same guest count after a compatible rule edit.
  if (import.meta.hot) {
    const refresh = () => {
      if (kit) kit = { ...kit }
    }
    import.meta.hot.on('vite:afterUpdate', refresh)
    onDestroy(() => import.meta.hot.off('vite:afterUpdate', refresh))
  }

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
  <p>Move the slider to see how many rows you need.</p>
  <label for="guests">Guests: {guests}</label>
  <input id="guests" type="range" min="1" max="8" disabled={!kit} bind:value={guests}>
  <output for="guests">{kit ? kit.seating(guests) : message}</output>
</main>
