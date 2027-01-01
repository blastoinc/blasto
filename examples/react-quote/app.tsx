import { useLayoutEffect, useRef, useState, type SubmitEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient, HttpError, integerLimits, checkQueryText, type RequestFor, type ResponseFor } from './menu'

const root = document.getElementById('app')!
const call = createClient(root.dataset.menu!, { maxResponseBytes: 1024 })
const extraLimits = integerLimits('quote', 'query', 'extra')
const initialExtra = Math.max(extraLimits.min, Math.min(50, extraLimits.max))
const guestLimits = integerLimits('quote', 'body', 'guests')
// The menu accepts zero. This form starts with one lunch.
guestLimits.min = Math.max(1, guestLimits.min)
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

type State =
  | { status: 'idle' | 'pending' | 'cancelled' }
  | { status: 'error', message: string }
  | { status: 'ready', result: ResponseFor<'quote'> }

function failure(error: unknown, fallback: string) {
  if (!(error instanceof HttpError) || (error.status !== 429 && error.status !== 503)) return fallback
  const seconds = error.retryAfterSeconds
  if (seconds === undefined) return 'Menu busy. Try again later.'
  if (seconds === 0) return 'Menu busy. You can try again now.'
  return `Menu busy. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
}

const timedOut = 'Request timed out. Try again.'

// Each form owns one request. Stop waiting even if a reader ignores the signal.
function useMenuRequest() {
  const active = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => active.current?.abort(), [])

  function cancel() {
    active.current?.abort()
  }

  function start(onTimeout: () => void) {
    cancel()
    const controller = new AbortController()
    active.current = controller
    const timer = window.setTimeout(() => {
      if (active.current !== controller) return
      controller.abort()
      onTimeout()
    }, 10_000)
    function done() {
      window.clearTimeout(timer)
      if (active.current === controller) active.current = null
    }
    controller.signal.addEventListener('abort', done, { once: true })
    return { signal: controller.signal, done }
  }

  return { start, cancel, busy: () => active.current !== null }
}

function useMenuLookup() {
  const [reply, setReply] = useState('')
  const request = useMenuRequest()

  function clear() {
    request.cancel()
    setReply('')
  }

  async function lookup(read: (signal: AbortSignal) => Promise<string>) {
    const { signal, done } = request.start(() => setReply(timedOut))
    setReply('Searching…')
    try {
      const result = await read(signal)
      if (!signal.aborted) setReply(result)
    } catch (error) {
      if (!signal.aborted) setReply(failure(error, 'Menu unavailable. Try again.'))
    } finally {
      done()
    }
  }

  return { reply, clear, lookup }
}

function FindDrink() {
  const [term, setTerm] = useState('')
  const { reply, clear, lookup } = useMenuLookup()
  const [composing, setComposing] = useState(false)
  // A script can submit the form before React renders the disabled button.
  const composingNow = useRef(false)
  const size = composing ? null : checkQueryText('drink', 'term', term)
  const problem = size?.problem ?? null
  const blocked = composing || problem !== null || !term.trim()

  function edit(value: string) {
    clear()
    setTerm(value)
  }

  function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (composingNow.current || blocked) return
    return lookup(async signal => (await call('drink', { query: { term } }, signal)).drink)
  }

  return (
    <form role="search" onSubmit={search}>
      <label htmlFor="drink">Find a drink</label>
      <div>
        <input id="drink" type="search" value={term} placeholder="Tea or café"
          aria-describedby={problem ? 'size search-message' : 'size'} aria-invalid={problem !== null}
          onCompositionStart={() => {
            composingNow.current = true
            clear()
            setComposing(true)
          }}
          onCompositionEnd={e => {
            composingNow.current = false
            edit(e.currentTarget.value)
            setComposing(false)
          }}
          onChange={e => edit(e.currentTarget.value)} />
        <button disabled={blocked} type="submit">Search</button>
      </div>
      <small id="size">{size
        ? `${size.bytes} of ${size.maxBytes} UTF-8 bytes`
        : 'Finish typing to search.'}</small>
      <p id="search-message" aria-live="polite">{
        problem === 'too-long' ? 'Shorten the search.'
          : problem === 'characters' ? 'Remove tabs or other control characters.' : reply
      }</p>
    </form>
  )
}

function FindSpecial() {
  const { reply, clear, lookup } = useMenuLookup()

  function suggest(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    // An unchecked box is absent from FormData. The menu needs an explicit false.
    const query = { vegetarian: data.has('vegetarian'), spicy: data.has('spicy') }
    return lookup(async signal => (await call('special', { query }, signal)).dish)
  }

  return (
    <form className="special" onSubmit={suggest} onChange={clear} autoComplete="off">
      <fieldset>
        <legend>Lunch special</legend>
        <label><input type="checkbox" name="vegetarian" /> Vegetarian</label>
        <label><input type="checkbox" name="spicy" /> Spicy</label>
      </fieldset>
      <button type="submit">Suggest lunch</button>
      <p id="special-message" aria-live="polite">{reply}</p>
    </form>
  )
}

function Lunch() {
  const [state, setState] = useState<State>({ status: 'idle' })
  const quote = useMenuRequest()
  const getButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const moveFocus = useRef(false)
  const pending = state.status === 'pending'

  // Wait for React to enable the next button before focusing it.
  useLayoutEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    const button = pending ? cancelButton : getButton
    button.current?.focus()
  }, [pending])

  function finish(next: State) {
    // The guest may have moved on to the drink search.
    moveFocus.current = document.activeElement === cancelButton.current
    setState(next)
  }

  function cancel() {
    quote.cancel()
    finish({ status: 'cancelled' })
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (quote.busy()) return
    const data = new FormData(event.currentTarget)
    const guests = Number(data.get('guests'))
    const extra = Number(data.get('extra'))
    const name = String(data.get('name')).trim()
    if (!Number.isInteger(guests) || guests < guestLimits.min || guests > guestLimits.max) {
      setState({ status: 'error', message: `Enter a whole number of lunches from ${guestLimits.min} to ${guestLimits.max}.` })
      return
    }
    if (!data.get('extra') || !Number.isInteger(extra) || extra < extraLimits.min || extra > extraLimits.max) {
      setState({ status: 'error', message: `Enter a whole number of cents from ${extraLimits.min} to ${extraLimits.max}.` })
      return
    }
    const request: RequestFor<'quote'> = {
      query: { extra },
      body: name ? { guests, note: name } : { guests },
    }
    const { signal, done } = quote.start(() => finish({ status: 'error', message: timedOut }))
    moveFocus.current = event.currentTarget.contains(document.activeElement)
    setState({ status: 'pending' })
    try {
      const result = await call('quote', request, signal)
      if (!signal.aborted) finish({ status: 'ready', result })
    } catch (error) {
      if (!signal.aborted) {
        finish({ status: 'error', message: failure(error, 'Quote unavailable. Try again.') })
      }
    } finally {
      done()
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
            <input name="guests" type="number" inputMode="numeric" {...guestLimits} required defaultValue="2" />
          </label>
          <label>Extra cents
            <input name="extra" type="number" inputMode="numeric" {...extraLimits} required defaultValue={initialExtra} />
          </label>
          <label>Sample name <small>(optional)</small>
            <input name="name" placeholder="Guest" maxLength={40} autoComplete="off" />
          </label>
        </fieldset>
        <button ref={getButton} type="submit" disabled={pending}>Get quote</button>
        {pending && <button ref={cancelButton} type="button" onClick={cancel}>Cancel</button>}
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
      <FindDrink />
      <FindSpecial />
    </article>
  )
}

createRoot(root).render(<Lunch />)
