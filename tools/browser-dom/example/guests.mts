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
  bindOutput({
    calculate: tour.groupCount,
    inputs: [{ kind: 'fileTexts', id: 'lists', maxFiles: 3, maxBytes: 1000 }],
    output: 'total',
    pending: 'Counting…',
    invalid: 'Choose up to three UTF-8 lists totaling at most 1,000 bytes.',
  })
} catch {
  for (const output of document.querySelectorAll('output')) {
    output.value = 'Could not load the guest counter.'
  }
}
