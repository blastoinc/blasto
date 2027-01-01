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
  bindOutput({
    calculate: shop.orderBy,
    inputs: [{ kind: 'datetime-local', id: 'due' }],
    output: 'deadline',
    invalid: 'Choose a pickup date and time.',
  })
} catch {
  const pickup = document.querySelector<HTMLOutputElement>('#pickup')
  const deadline = document.querySelector<HTMLOutputElement>('#deadline')
  // Reset restores each output's default even if the module never loaded.
  if (pickup) pickup.defaultValue = 'Could not load pickup times.'
  if (deadline) deadline.defaultValue = 'Could not load order times.'
}
