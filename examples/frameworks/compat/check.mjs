import { resolve } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { seating } from './seating.mjs'

const engines = { chromium, firefox, webkit }
seating({
  engines,
  preview,
  directory: resolve(import.meta.dirname, '..'),
  outputs: { react: 'dist', vue: 'dist', svelte: 'dist', next: 'out' },
  selected: process.argv.length === 2 ? Object.keys(engines) : process.argv.slice(2),
})
