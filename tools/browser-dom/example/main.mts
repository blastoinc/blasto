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
} catch {
  const rows = document.querySelector('output')
  if (rows) rows.value = 'Could not load seating.'
}
