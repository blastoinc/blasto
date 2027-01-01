import { bindOutput } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

try {
  const shop = await Blasto.load()
  bindOutput({
    calculate(day: string, clock: string) {
      const reply = shop.pickupTime(day, clock)
      return reply.error || 'Pickup ' + reply.ready
    },
    inputs: [{ kind: 'date', id: 'day' }, { kind: 'time', id: 'clock' }],
    output: 'pickup',
    invalid: 'Choose a date and time.',
  })
} catch {
  const pickup = document.querySelector<HTMLOutputElement>('#pickup')
  if (pickup) pickup.value = 'Could not load pickup times.'
}
