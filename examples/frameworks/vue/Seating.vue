<script setup>
import { onMounted, ref, shallowRef } from 'vue'
import { loadSeating } from '../seating.js'

const guests = ref(4)
const kit = shallowRef(null)
const message = ref('Loading…')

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
    <p>Each row seats four people.</p>
    <label for="guests">Guests: {{ guests }}</label>
    <input id="guests" type="range" min="1" max="8" :disabled="!kit" v-model.number="guests">
    <output for="guests">{{ kit ? kit.seating(guests) : message }}</output>
  </main>
</template>
