<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, triggerRef } from 'vue'
import '../../style.css'

const guests = ref(4)
const rule = shallowRef()
const warning = ref(false)
const message = ref('Loading…')
const rows = computed(() => rule.value?.seating(guests.value) ?? message.value)

// A static page starts with the slider disabled. Load Wasm in the browser.
onMounted(async () => {
  try {
    const { loadSeating } = await import('../seating.js')
    rule.value = await loadSeating()
  } catch {
    message.value = 'Could not load seating.'
  }
})

if (import.meta.client && import.meta.hot) {
  const refresh = () => triggerRef(rule)
  const failed = () => { warning.value = true }
  const recovered = () => { warning.value = false }
  window.addEventListener('blasto:error', failed)
  window.addEventListener('blasto:recovered', recovered)
  import.meta.hot.on('vite:afterUpdate', refresh)
  onUnmounted(() => {
    window.removeEventListener('blasto:error', failed)
    window.removeEventListener('blasto:recovered', recovered)
    import.meta.hot.off('vite:afterUpdate', refresh)
  })
}
</script>

<template>
  <main>
    <h1>Plan the seating</h1>
    <p>Move the slider to see how many rows you need.</p>
    <label for="guests">Guests: {{ guests }}</label>
    <input id="guests" v-model.number="guests" type="range" min="1" max="8" :disabled="!rule">
    <output for="guests">{{ rows }}</output>
    <p v-if="warning" role="alert" id="rule-error">Check the rule in the terminal. Using the last working version.</p>
  </main>
</template>
