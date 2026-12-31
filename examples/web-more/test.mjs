import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { seating } from '../frameworks/compat/seating.mjs'

seating({
  engines: { chromium, firefox, webkit },
  preview,
  directory: import.meta.dirname,
  outputs: { angular: 'dist/browser', astro: 'dist', solid: 'dist', nuxt: '.output/public' },
  selected: process.argv.length === 2 ? ['chromium'] : process.argv.slice(2),
})
