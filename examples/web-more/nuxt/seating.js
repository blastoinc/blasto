export async function loadSeating() {
  const { Blasto } = await import('../kit/blasto.mjs')
  return Blasto.load(undefined, { signal: AbortSignal.timeout(8000) })
}
