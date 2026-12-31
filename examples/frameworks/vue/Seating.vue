<script setup>
import { onMounted, onUnmounted, ref, shallowRef, triggerRef } from 'vue'
import { loadSeating } from '../seating.js'

const guests = ref(4)
const kit = shallowRef(null)
const message = ref('Loading…')

// The plugin swaps the calculation without replacing the loaded module.
if (import.meta.hot) {
  const refresh = () => triggerRef(kit)
  import.meta.hot.on('vite:afterUpdate', refresh)
  onUnmounted(() => import.meta.hot.off('vite:afterUpdate', refresh))
}

onMounted(async () => {
  try {
    kit.value = await loadSeating()
  } catch {
    message.value = 'Could not load seating.'
  }
})
</script>

<template>
  <main>
    <h1>Plan the seating</h1>
    <p>Move the slider to see how many rows you need.</p>
    <label for="guests">Guests: {{ guests }}</label>
    <input id="guests" type="range" min="1" max="8" :disabled="!kit" v-model.number="guests">
    <output for="guests">{{ kit ? kit.seating(guests) : message }}</output>
  </main>
</template>
