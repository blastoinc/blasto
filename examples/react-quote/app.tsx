import { useRef, useState, type SubmitEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient, type RequestFor, type ResponseFor } from './menu'

const root = document.getElementById('app')!
const call = createClient(root.dataset.menu!)
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

type State =
  | { status: 'idle' | 'pending' | 'cancelled' }
  | { status: 'error', message: string }
  | { status: 'ready', result: ResponseFor<'quote'> }

function Lunch() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const active = useRef<AbortController | null>(null)
  const pending = state.status === 'pending'

  function cancel() {
    active.current?.abort()
    active.current = null
    setState({ status: 'cancelled' })
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    const data = new FormData(event.currentTarget)
    const guests = Number(data.get('guests'))
    const extra = Number(data.get('extra'))
    const name = String(data.get('name')).trim()
    if (!Number.isInteger(guests) || guests < 1 || guests > 255) {
      setState({ status: 'error', message: 'Enter a whole number of lunches from 1 to 255.' })
      return
    }
    if (!data.get('extra') || !Number.isInteger(extra) || extra < 0 || extra > 200) {
      setState({ status: 'error', message: 'Enter a whole number of cents from 0 to 200.' })
      return
    }
    const request: RequestFor<'quote'> = {
      query: { extra },
      body: name ? { guests, note: name } : { guests },
    }
    const controller = new AbortController()
    active.current = controller
    setState({ status: 'pending' })
    try {
      const result = await call('quote', request, controller.signal)
      if (!controller.signal.aborted) setState({ status: 'ready', result })
    } catch {
      if (!controller.signal.aborted) setState({ status: 'error', message: 'Quote unavailable. Try again.' })
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  return (
    <article>
      <header>
        <span>Field Kitchen</span>
        <h1>Lunch quote</h1>
        <p>Try a group order. No order or payment will be sent.</p>
      </header>
      <form noValidate onSubmit={submit} onChange={() => setState({ status: 'idle' })}>
        <fieldset disabled={pending}>
          <label>Lunches
            <input name="guests" type="number" inputMode="numeric" min="1" max="255" required defaultValue="2" />
          </label>
          <label>Extra cents
            <input name="extra" type="number" inputMode="numeric" min="0" max="200" required defaultValue="50" />
          </label>
          <label>Sample name <small>(optional)</small>
            <input name="name" placeholder="Guest" maxLength={40} autoComplete="off" />
          </label>
        </fieldset>
        <button type="submit" disabled={pending}>Get quote</button>
        {pending && <button type="button" onClick={cancel}>Cancel</button>}
      </form>
      <section role="status" aria-live="polite">
        {state.status === 'idle' && 'Your quote will appear here.'}
        {pending && 'Getting quote…'}
        {state.status === 'cancelled' && 'Request cancelled.'}
        {state.status === 'error' && state.message}
        {state.status === 'ready' && <>
          <span>Lunch for {state.result.quote.name}</span>
          <strong>{money.format(state.result.quote.cents / 100)}</strong>
        </>}
      </section>
    </article>
  )
}

createRoot(root).render(<Lunch />)
