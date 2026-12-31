import { chromium, firefox, webkit } from 'playwright'
import { createServer } from 'vite'
import { liveChecks } from './compat/live.mjs'

liveChecks({
  project: 'frameworks',
  createServer,
  engines: { chromium, firefox, webkit },
  starters: {
    vue: ['main.js', 'Seating.vue'],
    svelte: ['main.js', 'Seating.svelte'],
    react: ['main.jsx', 'Seating.jsx'],
  },
})
