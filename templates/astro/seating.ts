const guests = document.querySelector<HTMLInputElement>('#guests')!
const count = document.querySelector('label span')!
const result = document.querySelector('output')!

try {
  const { seating } = await import('./main.blasto')
  function update() {
    count.textContent = guests.value
    result.textContent = seating(guests.valueAsNumber)
  }
  update()
  guests.addEventListener('input', update)
  if (import.meta.hot) {
    const notice = document.querySelector<HTMLElement>('#rule-error')!
    window.addEventListener('blasto:error', () => { notice.hidden = false })
    window.addEventListener('blasto:recovered', () => { notice.hidden = true })
    import.meta.hot.on('vite:afterUpdate', update)
  }
  guests.disabled = false
} catch {
  result.textContent = 'Could not load seating. Reload to try again.'
}
