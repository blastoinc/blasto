import { readFileSync } from 'node:fs'
import { Blasto } from './kit/blasto.mjs'

const wasm = readFileSync(new URL('./kit/program.wasm', import.meta.url))
export const rules = await Blasto.load(await WebAssembly.compile(wasm))
export const sessions = ['9:00 AM', '11:00 AM', '2:00 PM'].map((time, index) => {
  const slot = index + 1
  return { slot, time, capacity: rules.plan({ slot, guest: 'Maya', people: 1 }).capacity }
})
