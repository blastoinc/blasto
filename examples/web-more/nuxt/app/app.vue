<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import '../../style.css'

const guests = ref(4)
const rule = shallowRef()
const message = ref('Loading…')
const rows = computed(() => rule.value?.seating(guests.value) ?? message.value)

// A static page starts with the slider disabled. Load Wasm in the browser.
onMounted(async () => {
  try {
    const { Blasto } = await import('../../kit/blasto.mjs')
    rule.value = await Blasto.load()
  } catch {
    message.value = 'Could not load seating.'
  }
})
</script>

<template>
  <main>
    <h1>Plan the seating</h1>
    <p>Four guests fit in each row.</p>
    <label for="guests">Guests: {{ guests }}</label>
    <input id="guests" v-model.number="guests" type="range" min="1" max="8" :disabled="!rule">
    <output for="guests">{{ rows }}</output>
  </main>
</template>
