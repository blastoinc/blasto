import { chromium, firefox, webkit } from 'playwright'
import { createServer } from 'vite'
import { liveChecks } from '../frameworks/compat/live.mjs'

liveChecks({
  project: 'web-more',
  createServer,
  engines: { chromium, firefox, webkit },
  starters: { solid: ['src/main.jsx'] },
})
