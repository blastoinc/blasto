// Use the same async loader interface as seating.js, with Vite managing the Wasm.
export function loadSeating() {
  return import('../../browser/client/rows.blasto')
}
