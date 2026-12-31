import '@angular/compiler'
import '../../style.css'
import { application } from './main.ts'

// Give the signal a fresh reference after Vite swaps the rule in place.
if (import.meta.hot) {
  const app = await application
  const seating = app.components[0].instance
  const refresh = () => seating.rule.update(current => current && { ...current })
  import.meta.hot.on('vite:afterUpdate', refresh)
  app.onDestroy(() => import.meta.hot.off('vite:afterUpdate', refresh))
}
