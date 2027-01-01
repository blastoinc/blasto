import { bindOutput } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

try {
  const tour = await Blasto.load()
  bindOutput({
    calculate: tour.guestCount,
    inputs: [{ kind: 'fileText', id: 'list', maxBytes: 1000 }],
    output: 'count',
    pending: 'Counting…',
    invalid: 'Choose a UTF-8 list up to 1,000 bytes.',
  })
} catch {
  const output = document.querySelector<HTMLOutputElement>('#count')
  if (output) output.value = 'Could not load the guest counter.'
}
