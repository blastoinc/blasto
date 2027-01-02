import '@angular/compiler'
import './style.css'
import { application } from './main.ts'

if (import.meta.hot) {
  const app = await application
  const seating = app.components[0].instance
  // Give the signal a new reference after Vite replaces the rule in place.
  const refresh = () => seating.rule.update(current => current && { ...current })
  const failed = () => seating.warning.set(true)
  const recovered = () => seating.warning.set(false)
  window.addEventListener('blasto:error', failed)
  window.addEventListener('blasto:recovered', recovered)
  import.meta.hot.on('vite:afterUpdate', refresh)
  app.onDestroy(() => {
    window.removeEventListener('blasto:error', failed)
    window.removeEventListener('blasto:recovered', recovered)
    import.meta.hot.off('vite:afterUpdate', refresh)
  })
}
