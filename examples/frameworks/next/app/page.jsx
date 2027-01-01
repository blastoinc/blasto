'use client'

import Seating from '../../react/Seating.jsx'
import { loadSeating } from '../../seating.js'
import { Blasto } from '../../kit/blasto.mjs'
import preview from '../seating-preview.json'

// Only Turbopack development builds supply a preview. A new module
// changes the load function so React can update without losing state.
async function loadPreview() {
  const bytes = Uint8Array.from(atob(preview.wasm), byte => byte.charCodeAt(0))
  return Blasto.load(await WebAssembly.compile(bytes))
}

export default function Page() {
  return <Seating load={preview ? loadPreview : loadSeating} problem={preview?.error} />
}
