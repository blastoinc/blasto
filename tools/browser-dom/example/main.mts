import { bindOutput } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

try {
  const tour = await Blasto.load()
  bindOutput({
    calculate: tour.booking,
    inputs: [
      { kind: 'text', id: 'name' },
      { kind: 'number', id: 'guests' },
      { kind: 'checked', id: 'guide' },
      { kind: 'media', query: '(max-width: 480px)' },
    ],
    output: 'rows',
    invalid: 'Enter a name and 1 to 7 guests.',
  })
  bindOutput({
    calculate: tour.gate,
    inputs: [{ kind: 'date', id: 'day' }],
    output: 'entrance',
    invalid: 'Choose a date in 2028.',
  })
  bindOutput({
    calculate: tour.meet,
    inputs: [{ kind: 'radio', id: 'early' }],
    output: 'meeting',
    invalid: 'Choose a departure.',
  })
  bindOutput({
    calculate: tour.itinerary,
    inputs: [{ kind: 'selected', id: 'stops' }],
    output: 'route',
    invalid: 'Check your stops.',
  })
  bindOutput({
    calculate: tour.picnic,
    inputs: [{ kind: 'checkboxes', id: 'water' }],
    output: 'bag',
    invalid: 'Check the picnic items.',
  })
  bindOutput({
    calculate: tour.nextTicket,
    inputs: [{ kind: 'bigint', id: 'ticket' }],
    output: 'next',
    invalid: 'Check the last ticket number.',
  })
} catch {
  const bag = document.querySelector<HTMLOutputElement>('#bag')
  if (bag) bag.value = 'Could not load picnic items.'
  const entrance = document.querySelector<HTMLOutputElement>('#entrance')
  if (entrance) entrance.value = 'Could not load the gate.'
  const next = document.querySelector<HTMLOutputElement>('#next')
  if (next) next.value = 'Could not load ticket numbers.'
  const rows = document.querySelector<HTMLOutputElement>('#rows')
  const route = document.querySelector<HTMLOutputElement>('#route')
  const meeting = document.querySelector<HTMLOutputElement>('#meeting')
  if (meeting) meeting.value = 'Could not load the meeting time.'
  if (route) route.value = 'Could not load stops.'
  if (rows) rows.value = 'Could not load seating.'
}
