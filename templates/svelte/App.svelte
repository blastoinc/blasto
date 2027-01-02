<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { watchSeating } from './live'

  let guests = $state(4)
  let kit = $state.raw<typeof import('./main.blasto')>()
  let warning = $state(false)
  let message = $state('Loading…')

  // Recompute with the same guest count after a compatible rule edit.
  if (import.meta.hot) {
    const refresh = () => {
      if (kit) kit = { ...kit }
    }
    import.meta.hot.on('vite:afterUpdate', refresh)
    onDestroy(watchSeating(failed => { warning = failed }))
    onDestroy(() => import.meta.hot?.off('vite:afterUpdate', refresh))
  }

  onMount(async () => {
    try {
      kit = await import('./main.blasto')
    } catch {
      message = 'Could not load seating. Reload to try again.'
    }
  })
</script>

<main>
  <h1>Plan the seating</h1>
  <p>Move the slider to see how many rows you need.</p>
  <label for="guests">Guests: {guests}</label>
  <input id="guests" type="range" min="1" max="8" autocomplete="off" disabled={!kit} bind:value={guests}>
  <output for="guests">{kit ? kit.seating(guests) : message}</output>
  {#if warning}
    <p role="alert">Could not update seating. Using the last working version.</p>
  {/if}
</main>
