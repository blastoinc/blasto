import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bakery } from './local.mjs'

// Each call runs a fresh Wasm instance. Pass exact times so that tests can
// straddle a deadline without depending on how busy this computer is.
const start = 1_800_000_000_000
const race = run => Promise.all(Array.from({ length: 6 }, run))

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
  assert.deepEqual(await call('dead'), [1])
  assert.deepEqual(await call('show', 1), dead)
  assert.equal(await call('add', 1, 4), 'duplicate')
  assert.equal(await call('take', 0, 0, now + 10000), 'idle')
  await call('add', 2, 12, now)
  assert.equal((await call('take', 0, 0, now)).id, 2)
  assert.equal((await call('finish', 2, 1, now)).boxes, 2)
})

test('a crashed worker loses its lease and cannot overwrite a later result', async t => {
  const { call, close, restart } = await bakery()
  t.after(close)
  await call('add', 5, 60, start)
  const abandoned = await call('take', 0, 0, start)
  assert.equal(abandoned.due, start + 5000)
  await restart()
  assert.deepEqual(await call('show', 5), abandoned)
  assert.equal(await call('take', 0, 0, abandoned.due - 1), 'idle')
  assert.equal(await call('finish', 5, 1, abandoned.due), 'stale')
  const next = await call('take', 0, 0, abandoned.due)
  assert.equal(next.attempt, 2)
  assert.equal(await call('retry', 5, 1, abandoned.due + 1), 'stale')
  assert.equal(await call('finish', 5, 1, abandoned.due + 1), 'stale')
  const receipt = await call('finish', 5, 2, abandoned.due + 2)
  assert.equal(receipt.boxes, 10)
  await restart()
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
  const dead = await call('take', 0, 0, start + 15000)
  assert.equal(dead.state, 'dead')
  assert.equal(dead.reason, 'lease expired')
  assert.deepEqual(await call('dead'), [7])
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
  for (let i = 1; i <= 16; i++) {
    const job = await call('take', 0, 0, start)
    assert.equal(job.id, i)
    assert.ok(ids.delete(job.id))
    assert.equal(job.id, job.muffins)
    assert.equal((await call('finish', job.id, 1, start)).boxes, Math.ceil(job.id / 6))
  }
  assert.equal(await call('take', 0, 0, start), 'idle')
})
