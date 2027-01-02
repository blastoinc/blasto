// The page may also import other rules. Only report failures for seating.
export function watchSeating(setWarning: (failed: boolean) => void) {
  function update(event: Event) {
    if (event instanceof CustomEvent && event.detail === 'src/main.blasto') {
      setWarning(event.type === 'blasto:error')
    }
  }
  window.addEventListener('blasto:error', update)
  window.addEventListener('blasto:recovered', update)
  return () => {
    window.removeEventListener('blasto:error', update)
    window.removeEventListener('blasto:recovered', update)
  }
}
