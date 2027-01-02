<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, triggerRef } from 'vue'
import { watchSeating } from './live'

const guests = ref(4)
const kit = shallowRef<typeof import('./main.blasto')>()
const warning = ref(false)
const message = ref('Loading…')

onMounted(async () => {
  try {
    kit.value = await import('./main.blasto')
  } catch {
    message.value = 'Could not load seating. Reload to try again.'
  }
})

// A compatible rule edit replaces the calculation in place.
if (import.meta.hot) {
  const refresh = () => triggerRef(kit)
  import.meta.hot.on('vite:afterUpdate', refresh)
  onUnmounted(watchSeating(failed => { warning.value = failed }))
  onUnmounted(() => import.meta.hot?.off('vite:afterUpdate', refresh))
}
</script>

<template>
  <main>
    <h1>Plan the seating</h1>
    <p>Move the slider to see how many rows you need.</p>
    <label for="guests">Guests: {{ guests }}</label>
    <input id="guests" v-model.number="guests" type="range" min="1" max="8"
      autocomplete="off" :disabled="!kit">
    <output for="guests">{{ kit ? kit.seating(guests) : message }}</output>
    <p v-if="warning" role="alert">Could not update seating. Using the last working version.</p>
  </main>
</template>
