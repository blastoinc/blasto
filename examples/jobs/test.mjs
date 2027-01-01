import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bakery } from './local.mjs'

// Each call runs a fresh Wasm instance. Pass exact times so that tests can
// straddle a deadline without depending on how busy this computer is.
const start = 1_800_000_000_000
const race = run => Promise.all(Array.from({ length: 6 }, run))

test('defer a first attempt until the exact deadline across a restart', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  const due = start + 500
  assert.equal(await call('defer', 17, 0, due), 'invalid')
  assert.equal(await call('defer', 3, 0, due), 'missing')
  const order = await call('add', 3, 6, start)
  const delayed = { ...order, due }
  assert.deepEqual(await call('defer', 3, 0, due), delayed)
  await restart()
  assert.equal(await call('add', 3, 6, start), 'duplicate')
  assert.deepEqual(await call('defer', 3, 0, due), delayed)
  assert.deepEqual(await call('defer', 3, 0, start), delayed)
  assert.deepEqual(await call('show', 3), delayed)
  assert.deepEqual(await call('peek'), { id: 3, due })
  assert.equal((await call('stats', 0, 0, due - 1)).delayed, 1)
  assert.equal(await call('take', 0, 0, due - 1), 'idle')
  assert.equal((await call('stats', 0, 0, due)).ready, 1)
  const taken = await call('take', 0, 0, due)
  assert.deepEqual(taken, { ...delayed, attempt: 1, state: 'working', due: due + 5000 })
  assert.equal(await call('defer', 3, 1, taken.due + 1), 'stale')
  assert.deepEqual(await call('show', 3), taken)
  const packed = await call('finish', 3, 1, due + 1)
  assert.equal(await call('defer', 3, 1, due + 100), 'stale')
  assert.deepEqual(await call('show', 3), packed)
})

test('defer only the current retry and keep all previous attempts', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  await call('add', 1, 13, start)
  await call('take', 0, 0, start)
  const retry = await call('retry', 1, 1, start + 5)
  assert.deepEqual(await call('defer', 1, 1, retry.due - 1), retry)
  const due = retry.due + 500
  assert.equal(await call('defer', 1, 0, due + 100), 'stale')
  assert.deepEqual(await call('defer', 1, 1, due), { ...retry, due })
  await restart()
  assert.equal(await call('take', 0, 0, due - 1), 'idle')
  assert.equal((await call('take', 0, 0, due)).attempt, 2)
  const next = await call('retry', 1, 2, due + 1)
  assert.equal(await call('defer', 1, 1, next.due + 500), 'stale')
  assert.deepEqual(await call('show', 1), next)
  const third = await call('take', 0, 0, next.due)
  assert.equal(await call('defer', 1, 3, third.due + 1), 'stale')
  assert.equal((await call('take', 0, 0, third.due)).state, 'dead')
  assert.equal(await call('defer', 1, 3, third.due + 1), 'stale')
  await call('add', 2, 6, start)
  await call('cancel', 2)
  assert.equal(await call('defer', 2, 0, due), 'stale')
})

test('defer needs an exact start time with space for the five second lease', async t => {
  const { call, close } = await bakery()
  t.after(close)
  const order = await call('add', 1, 13, start)
  for (const attempt of [undefined, -1, 1.5, '0', 256]) {
    assert.equal(await call('defer', 1, attempt, start + 1), 'invalid')
  }
  const last = Number.MAX_SAFE_INTEGER - 5000
  for (const due of [undefined, -1, 1.5, NaN, Infinity, last + 1, '600']) {
    assert.equal(await call('defer', 1, 0, due), 'invalid')
  }
  assert.deepEqual(await call('show', 1), order)
  assert.equal((await call('defer', 1, 0, last)).due, last)
  assert.equal((await call('take', 0, 0, last)).due, Number.MAX_SAFE_INTEGER)
})

test('competing deferrals can only move a deadline later', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  const order = await call('add', 1, 13, start)
  const due = start + 600
  const replies = await race((_, i) => call('defer', 1, 0, due - i * 100))
  const accepted = replies.filter(r => r !== 'busy')
  assert.ok(accepted.length > 0)
  const latest = Math.max(...accepted.map(r => r.due))
  assert.deepEqual(await call('show', 1), { ...order, due: latest })
  assert.deepEqual(await call('defer', 1, 0, due), { ...order, due })
  await restart()
  assert.deepEqual(await call('show', 1), { ...order, due })
})

test('a deferral and a claim cannot both win the same waiting order', async t => {
  const { call, close } = await bakery()
  t.after(close)
  const order = await call('add', 1, 13, start)
  const due = start + 500
  const [later, taken] = await Promise.all([
    call('defer', 1, 0, due),
    call('take', 0, 0, start),
  ])
  if (taken.state === 'working') {
    assert.ok(later === 'busy' || later === 'stale')
    assert.deepEqual(await call('show', 1), taken)
  } else {
    assert.ok(taken === 'busy' || taken === 'idle')
    assert.deepEqual(later, { ...order, due })
    assert.deepEqual(await call('show', 1), later)
  }
})

test('cancel a waiting order and keep its ID across a restart', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  assert.equal(await call('cancel', 0), 'invalid')
  assert.equal(await call('cancel', 17), 'invalid')
  assert.equal(await call('cancel', 1), 'missing')
  await call('add', 1, 13, start)
  await call('add', 2, 8, start + 1)
  const cancelled = await call('cancel', 1)
  assert.deepEqual(cancelled, {
    id: 1, muffins: 13, state: 'cancelled', attempt: 0, due: 0, boxes: 0, reason: '',
  })
  await restart()
  assert.deepEqual(await call('show', 1), cancelled)
  assert.deepEqual(await call('cancel', 1), cancelled)
  assert.equal(await call('add', 1, 13), 'duplicate')
  assert.equal(await call('add', 1, 7), 'conflict')
  assert.equal((await call('take', 0, 0, start + 2)).id, 2)
  assert.equal(await call('take', 0, 0, start + 2), 'idle')
  assert.deepEqual(await call('dead'), [])
})

test('cancel a delayed retry without losing its attempt count', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  await call('add', 16, 60, start)
  const first = await call('take', 0, 0, start)
  const retry = await call('retry', 16, first.attempt, start + 1)
  const cancelled = await call('cancel', 16, 0, retry.due - 1)
  assert.deepEqual(cancelled, { ...retry, state: 'cancelled', due: 0 })
  await restart()
  for (const action of ['finish', 'retry', 'renew']) {
    assert.equal(await call(action, 16, first.attempt, retry.due), 'stale')
  }
  assert.equal(await call('take', 0, 0, retry.due), 'idle')
  assert.deepEqual(await call('show', 16), cancelled)
  assert.deepEqual(await call('dead'), [])
})

test('cancel and take cannot both win the same waiting order', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 1, 13, start)
  const [cancel, take] = await Promise.all([
    call('cancel', 1, 0, start),
    call('take', 0, 0, start),
  ])
  const saved = await call('show', 1)
  if (take.state === 'working') {
    assert.ok(cancel === 'busy' || cancel === 'stale')
    assert.deepEqual(saved, take)
  } else {
    assert.ok(take === 'busy' || take === 'idle')
    assert.equal(cancel.state, 'cancelled')
    assert.deepEqual(saved, cancel)
  }
})

test('stats counts each order once across retry and lease deadlines', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  const stats = time => call('stats', 0, 0, start + time)
  const empty = { ready: 0, delayed: 0, active: 0, expired: 0, done: 0, cancelled: 0, dead: 0 }
  assert.deepEqual(await stats(0), empty)

  for (let id = 1; id <= 6; id++) await call('add', id, 13, start)
  for (let id = 1; id <= 4; id++) assert.equal((await call('take', 0, 0, start)).id, id)
  await call('finish', 1, 1, start + 1)
  await call('cancel', 5)
  await call('renew', 2, 1, start + 100)
  await call('retry', 3, 1, start + 4800)

  const mixed = { ready: 1, delayed: 1, active: 2, expired: 0, done: 1, cancelled: 1, dead: 0 }
  assert.deepEqual(await stats(4999), mixed)
  const expired = { ...mixed, active: 1, expired: 1 }
  assert.deepEqual(await stats(5000), expired)
  await restart()
  assert.deepEqual(await stats(5049), expired)
  const due = { ...expired, ready: 2, delayed: 0 }
  assert.deepEqual(await stats(5050), due)
  assert.deepEqual(await stats(5100), { ...due, active: 0, expired: 2 })
  assert.equal((await call('take', 0, 0, start + 5100)).id, 6)
})

test('peek reports the next deadline without claiming or reserving an order', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  assert.equal(await call('peek'), 'idle')
  await call('add', 10, 13, start)
  const active = await call('take', 0, 0, start)
  assert.deepEqual(await call('peek'), { id: 10, due: active.due })
  const renewed = await call('renew', 10, 1, start + 100)
  assert.deepEqual(await call('peek'), { id: 10, due: renewed.due })

  // A new order can be ready before the deadline we just saw.
  await call('add', 16, 8, start + 200)
  assert.deepEqual(await call('peek'), { id: 16, due: start + 200 })
  await call('take', 0, 0, start + 200)
  const waiting = await call('retry', 16, 1, start + 201)
  await restart()
  assert.deepEqual(await call('peek'), { id: 16, due: start + 451 })
  assert.deepEqual(await call('show', 16), waiting)
  assert.equal(await call('take', 0, 0, start + 450), 'idle')
  await call('cancel', 16)

  // The ID tie-breaker applies to both future and due orders.
  await call('add', 2, 6, renewed.due)
  const next = { id: 2, due: renewed.due }
  assert.deepEqual(await call('peek', 0, 0, renewed.due - 1), next)
  assert.deepEqual(await call('peek', 0, 0, renewed.due), next)
  assert.deepEqual(await call('show', 10), renewed)
  const chosen = await call('take', 0, 0, renewed.due)
  assert.equal(chosen.id, next.id)
  assert.equal(chosen.attempt, 1)
  await call('finish', 2, 1, renewed.due)
  assert.deepEqual(await call('peek'), { id: 10, due: renewed.due })
  await call('take', 0, 0, renewed.due)
  await call('finish', 10, 2, renewed.due)
  assert.equal(await call('peek'), 'idle')
})

test('an older waiting order goes before a retry even after restart', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  await call('add', 16, 13, start)
  const first = await call('take', 0, 0, start)
  const retry = await call('retry', 16, first.attempt, start + 1)
  const waiting = await call('add', 1, 8, start + 2)
  assert.equal(retry.due - waiting.due, 249)
  await restart()
  const next = await call('take', 0, 0, retry.due)
  assert.equal(next.id, 1)
  assert.deepEqual(await call('show', 16), retry)
  const again = await call('take', 0, 0, retry.due)
  assert.equal(again.id, 16)
  assert.equal(again.attempt, 2)
  assert.equal(await call('finish', 16, 1, retry.due), 'stale')
  assert.equal((await call('finish', 16, 2, retry.due)).boxes, 3)
})

test('compare expiry, retry and arrival by due time and then numeric ID', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 2, 4, start)
  const expired = await call('take', 0, 0, start)
  await call('add', 10, 6, start + 1)
  const active = await call('take', 0, 0, start + 1)
  assert.equal(active.id, 10)
  const retry = await call('retry', 10, active.attempt, start + 4750)
  assert.equal(retry.due, expired.due)
  await call('add', 16, 1, start + 4751)
  await call('add', 1, 2, start + 5001)
  for (const [id, attempt] of [[16, 1], [2, 2], [10, 2], [1, 1]]) {
    const job = await call('take', 0, 0, start + 5001)
    assert.deepEqual([job.id, job.attempt], [id, attempt])
  }
  assert.equal(await call('take', 0, 0, start + 5001), 'idle')
})

test('racing submissions, claims and replies have a single winner each', async t => {
  const { call, close } = await bakery()
  t.after(close)
  const adds = await race(() => call('add', 1, 13, start))
  assert.equal(adds.filter(r => r.state === 'waiting').length, 1)
  assert.equal(adds.filter(r => r === 'duplicate').length, 5)
  assert.equal(await call('add', 1, 7, start), 'conflict')
  const claims = await race(() => call('take', 0, 0, start))
  assert.equal(claims.filter(r => r.state === 'working').length, 1)
  assert.equal(claims.filter(r => r === 'busy' || r === 'idle').length, 5)
  const replies = await race(() => call('finish', 1, 1, start + 1))
  assert.equal(replies.filter(r => r.state === 'done').length, 1)
  assert.equal(replies.filter(r => r === 'busy' || r === 'stale').length, 5)
  assert.equal(await call('add', 1, 13, start + 2), 'duplicate')
  assert.equal(await call('take', 0, 0, start + 3), 'idle')
  assert.deepEqual(await call('show', 1), {
    id: 1, muffins: 13, state: 'done', attempt: 1, due: 0, boxes: 3, reason: '',
  })
})

test('delayed retries survive restart and the third failure goes to dead letters', async t => {
  const { call, close, restart } = await bakery()
  t.after(close)
  await call('add', 1, 4, start)
  let now = start
  for (const [attempt, delay] of [[1, 250], [2, 500]]) {
    assert.equal((await call('take', 0, 0, now)).attempt, attempt)
    const failed = await call('retry', 1, attempt, now + 2)
    assert.equal(failed.state, 'waiting')
    now += delay + 2
    assert.equal(failed.due, now)
    if (attempt === 1) await restart()
    assert.equal(await call('take', 0, 0, now - 1), 'idle')
  }
  assert.equal((await call('take', 0, 0, now)).attempt, 3)
  const dead = await call('retry', 1, 3, now + 10)
  assert.equal(dead.state, 'dead')
  assert.equal(dead.reason, 'failed three times')
  assert.equal(dead.boxes, 0)
  await restart()
  assert.equal(await call('cancel', 1), 'stale')
  assert.deepEqual(await call('dead'), [1])
  assert.deepEqual(await call('show', 1), dead)
  assert.equal(await call('add', 1, 4), 'duplicate')
  assert.equal(await call('take', 0, 0, now + 10000), 'idle')
  await call('add', 2, 12, now)
  assert.equal((await call('take', 0, 0, now)).id, 2)
  assert.equal((await call('finish', 2, 1, now)).boxes, 2)
})

test('dead letters list only failed orders and leave the queue untouched', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  for (const id of [16, 2, 10]) await call('add', id, 8, start)
  for (const ms of [0, 250, 750]) {
    for (const id of [2, 10, 16]) {
      const job = await call('take', 0, 0, start + ms)
      assert.equal(job.id, id)
      if (id === 10 && job.attempt === 3) continue
      await call('retry', id, job.attempt, start + ms)
    }
  }

  // Only take can turn an expired third lease into a failure.
  assert.deepEqual(await call('dead', 0, 0, start + 5750), [2, 16])
  const expired = await call('take', 0, 0, start + 5750)
  assert.equal(expired.id, 10)
  assert.equal(expired.reason, 'lease expired')

  const now = start + 6000
  for (const id of [1, 3, 4, 5, 6]) await call('add', id, 9, now)
  await call('cancel', 1)
  for (const id of [3, 4, 5]) {
    assert.equal((await call('take', 0, 0, now)).id, id)
    if (id === 3) await call('finish', id, 1, now)
    if (id === 4) await call('retry', id, 1, now)
  }
  const snapshot = () => Promise.all([1, 2, 3, 4, 5, 6, 10, 16].map(id => call('show', id)))
  const saved = await snapshot()
  assert.deepEqual(saved.map(job => job.state),
    ['cancelled', 'dead', 'done', 'waiting', 'working', 'waiting', 'dead', 'dead'])
  assert.deepEqual(await call('dead'), [2, 10, 16])
  await restart()
  assert.deepEqual(await call('dead'), [2, 10, 16])
  assert.deepEqual(await snapshot(), saved)
  assert.equal((await call('take', 0, 0, now)).id, 6)
})

test('dead letters sort all sixteen IDs numerically across a restart', async t => {
  const { call, restart, close } = await bakery()
  t.after(close)
  const ids = Array.from({ length: 16 }, (_, i) => i + 1)
  for (const id of ids.toReversed()) await call('add', id, 1, start)
  for (const ms of [0, 5000, 10000, 15000]) {
    for (const id of ids) assert.equal((await call('take', 0, 0, start + ms)).id, id)
  }
  assert.deepEqual(await call('dead'), ids)
  await restart()
  assert.deepEqual(await call('dead'), ids)
})

test('a crashed worker loses its lease and cannot overwrite a later result', async t => {
  const { call, close, restart } = await bakery()
  t.after(close)
  await call('add', 5, 60, start)
  const abandoned = await call('take', 0, 0, start)
  assert.equal(abandoned.due, start + 5000)
  assert.equal(await call('cancel', 5, 0, start + 1), 'stale')
  await restart()
  assert.deepEqual(await call('show', 5), abandoned)
  assert.equal(await call('take', 0, 0, abandoned.due - 1), 'idle')
  assert.equal(await call('finish', 5, 1, abandoned.due), 'stale')
  assert.equal(await call('cancel', 5, 0, abandoned.due), 'stale')
  const next = await call('take', 0, 0, abandoned.due)
  assert.equal(next.attempt, 2)
  assert.equal(await call('retry', 5, 1, abandoned.due + 1), 'stale')
  assert.equal(await call('finish', 5, 1, abandoned.due + 1), 'stale')
  const receipt = await call('finish', 5, 2, abandoned.due + 2)
  assert.equal(receipt.boxes, 10)
  await restart()
  assert.equal(await call('cancel', 5), 'stale')
  assert.deepEqual(await call('show', 5), receipt)
  assert.equal(await call('finish', 5, 2, abandoned.due + 3), 'stale')
  assert.deepEqual(await call('dead'), [])
})

test('renew a running order across restart without consuming an attempt', async t => {
  const { call, close, restart } = await bakery()
  t.after(close)
  assert.equal(await call('renew', 1, 1, start), 'missing')
  await call('add', 1, 13, start)
  assert.equal(await call('renew', 1, 0, start), 'stale')
  const first = await call('take', 0, 0, start)
  const next = await call('renew', 1, first.attempt, first.due - 1)
  assert.deepEqual(next, { ...first, due: start + 9999 })
  await restart()
  assert.deepEqual(await call('show', 1), next)
  assert.equal(await call('take', 0, 0, first.due), 'idle')
  assert.equal(await call('renew', 1, 2, first.due), 'stale')
  assert.deepEqual(await call('renew', 1, 1, start + 1000), next)
  assert.equal(await call('take', 0, 0, next.due - 1), 'idle')
  assert.equal((await call('finish', 1, 1, next.due - 1)).boxes, 3)
  assert.equal(await call('renew', 1, 1, next.due), 'stale')
})

test('a heartbeat cannot revive an expired attempt or skip retry delays', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 1, 12, start)
  const first = await call('take', 0, 0, start)
  assert.equal(await call('renew', 1, 1, first.due), 'stale')
  const second = await call('take', 0, 0, first.due)
  assert.equal(await call('renew', 1, 1, first.due + 1), 'stale')
  assert.deepEqual(await call('show', 1), second)
  const delayed = await call('retry', 1, 2, first.due + 2)
  assert.equal(await call('renew', 1, 2, delayed.due - 1), 'stale')
  assert.equal(await call('take', 0, 0, delayed.due - 1), 'idle')
  const third = await call('take', 0, 0, delayed.due)
  const active = await call('renew', 1, third.attempt, third.due - 1)
  assert.deepEqual(active, { ...third, due: third.due + 4999 })
  assert.equal(await call('take', 0, 0, third.due), 'idle')
  const dead = await call('take', 0, 0, active.due)
  assert.equal(dead.state, 'dead')
  assert.equal(await call('renew', 1, 3, active.due + 1), 'stale')
  assert.deepEqual(await call('dead'), [1])
})

test('only one worker keeps the order when renewal races recovery', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 1, 13, start)
  const first = await call('take', 0, 0, start)
  const replies = await Promise.all([
    call('renew', 1, 1, first.due - 1),
    call('take', 0, 0, first.due),
  ])
  const winners = replies.filter(reply => reply.state === 'working')
  assert.equal(winners.length, 1)
  const saved = await call('show', 1)
  assert.deepEqual(saved, winners[0])
  assert.equal(saved.due, first.due + (saved.attempt === 1 ? 4999 : 5000))
  assert.equal((await call('finish', 1, saved.attempt, first.due + 1)).boxes, 3)
})

test('a racing heartbeat cannot overwrite a finished order', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 1, 13, start)
  await call('take', 0, 0, start)
  const [renewal, result] = await Promise.all([
    call('renew', 1, 1, start + 1),
    call('finish', 1, 1, start + 1),
  ])
  assert.ok(renewal.state === 'working' || renewal === 'stale' || renewal === 'busy')
  assert.ok(result.state === 'done' || result === 'busy')
  if (result === 'busy') {
    assert.equal(renewal.state, 'working')
    assert.equal((await call('finish', 1, 1, start + 2)).state, 'done')
  }
  const saved = await call('show', 1)
  assert.equal(saved.state, 'done')
  assert.equal(saved.boxes, 3)
  assert.equal(saved.attempt, 1)
})

test('abandoning all three attempts also reaches a terminal state', async t => {
  const { call, close } = await bakery()
  t.after(close)
  await call('add', 7, 2, start)
  for (let i = 0; i < 3; i++) {
    const job = await call('take', 0, 0, start + i * 5000)
    assert.equal(job.attempt, i + 1)
  }
  const expired = await call('show', 7)
  for (const next of await race(() => call('peek', 0, 0, start + 15000))) {
    assert.deepEqual(next, { id: 7, due: start + 15000 })
  }
  for (const counts of await race(() => call('stats', 0, 0, start + 15000))) {
    assert.deepEqual(counts, { ready: 0, delayed: 0, active: 0, expired: 1, done: 0, cancelled: 0, dead: 0 })
  }
  assert.deepEqual(await call('show', 7), expired)
  assert.deepEqual(await call('dead'), [])
  const dead = await call('take', 0, 0, start + 15000)
  assert.equal(dead.state, 'dead')
  assert.equal(dead.reason, 'lease expired')
  assert.deepEqual(await call('dead'), [7])
  assert.deepEqual(await call('stats'), {
    ready: 0, delayed: 0, active: 0, expired: 0, done: 0, cancelled: 0, dead: 1,
  })
  assert.equal(await call('peek'), 'idle')
  assert.equal(await call('take', 0, 0, start + 15001), 'idle')
})

test('reject unbounded work and keep all sixteen slots independent', async t => {
  const { call, close } = await bakery()
  t.after(close)
  for (const [id, count] of [[0, 4], [17, 4], [1, 0], [1, 61]]) {
    assert.equal(await call('add', id, count), 'invalid')
  }
  assert.equal(await call('show', 1), 'missing')
  assert.equal(await call('take'), 'idle')
  const ids = new Set()
  for (let i = 16; i >= 1; i--) {
    assert.equal((await call('add', i, i, start)).state, 'waiting')
    ids.add(i)
  }
  assert.equal((await call('stats', 0, 0, start)).ready, 16)
  for (let i = 1; i <= 16; i++) {
    const job = await call('take', 0, 0, start)
    assert.equal(job.id, i)
    assert.ok(ids.delete(job.id))
    assert.equal(job.id, job.muffins)
    assert.equal((await call('finish', job.id, 1, start)).boxes, Math.ceil(job.id / 6))
  }
  assert.equal(await call('take', 0, 0, start), 'idle')
})
