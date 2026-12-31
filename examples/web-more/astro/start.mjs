import { dev } from 'astro'
import live from './live.mjs'

await dev(live())
