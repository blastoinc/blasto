import { setTimeout } from 'node:timers/promises'
import { bakery } from './local.mjs'

const shop = await bakery()
try {
  await shop.call('add', 1, 13)
  console.log('Submitting order 1 again returned', await shop.call('add', 1, 13))
  const second = await shop.call('add', 2, 8)
  const later = await shop.call('defer', 2, second.attempt, second.due + 500)
  console.log('Order 2 will wait', later.due - second.due, 'ms.')
  await shop.call('add', 3, 6)
  await shop.call('cancel', 3)

  // Simulate a label printer that recovers for order 1 and stays offline
  // for order 2. Only a successful attempt should save a packing plan.
  for (let poll = 0; poll < 16; poll++) {
    const job = await shop.call('take')
    if (job === 'idle') {
      const next = await shop.call('peek')
      if (next === 'idle') break
      // New orders can arrive sooner. Check again within one second.
      await setTimeout(Math.min(1000, Math.max(1, next.due - Date.now())))
      continue
    }
    if (job === 'busy' || job.state === 'dead') continue
    const action = job.id === 1 && job.attempt > 1 ? 'finish' : 'retry'
    const result = await shop.call(action, job.id, job.attempt)
    console.log('Order', job.id, 'attempt', job.attempt, '→', result.state)
    if (job.id === 1 && job.attempt === 1) {
      console.log('Restarting the local store after a failed attempt.')
      await shop.restart()
    }
  }
  const counts = await shop.call('stats')
  console.log('Packed:', counts.done, 'Cancelled:', counts.cancelled, 'Failed:', counts.dead)
  const packed = await shop.call('show', 1)
  const cancelled = await shop.call('show', 3)
  const failed = await shop.call('dead')
  if (packed.state !== 'done' || cancelled.state !== 'cancelled' || failed.length !== 1 || failed[0] !== 2) {
    throw new Error('The example did not finish within its poll limit')
  }
  console.log('Order 1 needs', packed.boxes, 'boxes.')
  console.log('Dead letters contain order', failed[0])
  console.log('Order 3 was cancelled before packing.')
} finally {
  await shop.close()
}
