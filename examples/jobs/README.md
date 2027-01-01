# Retry a bakery order

Thirteen muffins need three boxes. Suppose the label printer stops
before the first order gets a packing plan. The job waits, survives a
Redis restart and gets its three boxes on the second attempt. A second
order waits half a second before its first try. It fails three times and stays in a list for review called **dead letters**.
The bakery cancels a third order before anyone starts packing it.

## Try it

Use Linux or macOS with Node 24.15 or newer, Redis 6.2 or newer,
Rust with Cargo and the WASI target. This is a source preview after
Blasto 0.8.0. Start in the repository root.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/jobs
node build.mjs
node demo.mjs
```

The [demo](demo.mjs) prints each attempt. Look for `duplicate` when order
1 is submitted twice, then `Order 1 needs 3 boxes.`,
`Dead letters contain order 2` and `Order 3 was cancelled before packing.` Rerun
`node build.mjs` after changing the Blasto file.

The local runner starts its own `redis-server` executable. Set
`REDIS_SERVER` to its absolute path if it is outside your PATH. There is
no need to start a Redis service. No npm packages, account, credentials,
external printer, AI service or deployment are involved.

## Follow a job

[Blasto](bakery.blasto) decides when to work, calculates the box count
and stores the outcome. It uses [Redis commands](../../docs/language/redis.md#use-the-rest-of-redis)
through a generated Worker module. Each call runs in a fresh WebAssembly
instance. [Node](local.mjs) supplies the time in milliseconds and connects
the module to a private Unix socket. TCP is disabled. The demo ignores
any existing `REDIS_URL`.

| Call | What happens |
| --- | --- |
| `add`, order ID and muffin count | Redis adds a record only if the ID is unused. The same count returns `duplicate`. A different count returns `conflict`. |
| `defer`, ID, attempt and start time | [Postpone a waiting order](#postpone-a-waiting-order) without spending an attempt. |
| `cancel` and ID | Cancel a waiting order, including one waiting for another try. A repeat returns the saved cancellation. |
| `stats` | [Count orders](#count-orders) in one read, leaving every order in place. |
| `peek` | Read the next order ID and deadline, even if the deadline is in the future. Return `idle` when no orders are pending. |
| `take` | Claim the earliest due order for five seconds. A successful claim has state `working` and a new attempt number. |
| `renew`, ID and attempt | Keep the same attempt for another five seconds from the time of the call. |
| `finish`, ID and attempt | Save the packing plan and mark the order `done` in the same write. |
| `retry`, ID and attempt | Wait 250 ms after the first failure and 500 ms after the second. The third failure ends the job. |
| `dead` | List failed orders by number, smallest first. |
| `show` and ID | Inspect a record, including the reason for a terminal failure. |

A worker that disappears uses up its attempt. After its five seconds
expire, the next `take` can claim the job again. If all three attempts
expired, that poll returns a `dead` record for review. Only process
`working` records. `idle` means nothing is ready yet. A late reply from
a previous attempt returns `stale`.

Two workers can read the same job. A short, fixed Redis script compares
the saved record with the one the worker read before replacing it.
The comparison and update run together. A losing worker gets `busy` and
can poll again. Every order value travels as a separate command argument.
The only durable effect here is the saved result. For an outside effect
such as printing a real label, the receiving system must also recognize
the order ID to prevent duplicates after a lost reply.

## Postpone a waiting order

The bakery needs half a second to load paper for order 2. The
[demo](demo.mjs) prints `Order 2 will wait 500 ms.` with these calls.

```js
const second = await shop.call('add', 2, 8)
const later = await shop.call('defer', 2, second.attempt, second.due + 500)
console.log('Order 2 will wait', later.due - second.due, 'ms.')
```

Use an absolute start time in milliseconds on the same clock as `add`.
With a test clock starting at 100 ms, the order waits until 600 ms,
even after a restart. An earlier or repeated time leaves it alone.
The [local runner](local.mjs) requires a whole number from zero through
`Number.MAX_SAFE_INTEGER - 5000` to leave room for a five-second lease.

Pass attempt zero before the first claim. To extend a retry delay, pass
the attempt from the waiting record. If the attempt changed or the order
left the waiting state, the reply is `stale`. Even an expired lease stays
with `take` for recovery. A missing order returns `missing`. If another
worker wins the write, check `show` after the `busy` reply. Only a
successful update guarantees the later start. A worker could claim an
order between `add` and `defer`.

## Cancel a waiting order

Order 3 is for six muffins. In the [demo](demo.mjs), the bakery cancels
it before the first poll. These calls use the same local shop.

```js
await shop.call('add', 3, 6)
const order = await shop.call('cancel', 3)
console.log(order.state)
```

The result is `cancelled`. The order keeps its ID, muffin count and
number of previous attempts after a restart. It has no deadline or boxes.
The worker skips it and the dead letter list leaves it out. Submitting the
same order again returns `duplicate`.

Only `waiting` orders can be cancelled. This includes a delayed retry.
If a claim and a cancellation race, only one can change the waiting
record. A `busy` reply means the record changed during the call. Check
`show` before trying again. A missing ID returns `missing`. Orders already
marked `working`, `done` or `dead` return `stale`. Even after a lease
expires, leave the `working` order for the next poll to recover.

## Choose the next order

Order 16 needs another try. While it waits, order 1 arrives. If the
worker restarts after both are ready, it picks **order 1** first.

| Order | Ready at | Picked |
| --- | --- | --- |
| 1 | 2 ms after opening | First |
| 16 | 251 ms after opening | Second |

Each poll compares the times in one Redis read. Use the start time
for a new or postponed order, the next try for a delayed order and the end of the
lease for an abandoned order. If the times match, the smaller numeric
order ID goes first, so 2 comes before 10. A future time must still wait.

Another worker may claim the same order between the read and the write.
The losing worker gets `busy` and must read again. Concurrent workers
can finish in any order.

## Count orders

The bakery packed one order, cancelled one and set one aside after three
failed attempts. The [demo](demo.mjs) prints `Packed: 1 Cancelled: 1 Failed: 1`.
To check how much work remains, ask the same shop for all seven counts.

```js
const counts = await shop.call('stats')
console.log(counts.ready, counts.active)
```

At the end of the demo this prints `0 0`. Each saved order counts once.

| Count | Which orders it includes |
| --- | --- |
| `ready` | Waiting orders whose start or retry time has arrived |
| `delayed` | Waiting orders with a future start or retry time |
| `active` | Orders held by a worker whose lease is still valid |
| `expired` | Orders whose lease has reached its deadline |
| `done` | Orders with a saved packing plan |
| `cancelled` | Orders the bakery stopped while they waited |
| `dead` | Orders saved in the failure list |

The [worker](bakery.blasto) counts up to 16 orders from one Redis read.
An empty queue gives seven zeros. Even a third expired lease stays in
`expired` until a worker selects it with `take` and records the failure.
Another worker can change the counts between calls. Use `take` to claim
an order.

## Check when to wake up

Order 16 is waiting for another try at 251 ms. At 200 ms, `take` returns
`idle`. Ask `peek` when to check again. With the test clock starting at
zero, the answer is `{"id":16,"due":251}`. That leaves 51 ms to wait.

```js
const next = await shop.call('peek')
if (next !== 'idle') {
  console.log('Next order', next.id, 'due at', next.due)
}
```

The [demo](demo.mjs) uses the current time in milliseconds. When a poll
finds nothing ready, it sleeps until the next deadline or for one second,
whichever is shorter. It can stop when `peek` returns `idle` because it
has already submitted every order.

The [worker](bakery.blasto) reads the queue once. It compares waiting
orders and active leases by deadline, then by order number. Even an
expired third attempt stays untouched until `take` selects it. A new
arrival, a cancellation or another worker can change the answer before
you wake up. Always use `take` to claim work.

## Keep a slow order

If the first worker still needs time after four seconds, it can ask for
five more seconds from that point. The order is now due nine seconds
after it started. Use the attempt returned by `take`.

```js
const updated = await shop.call('renew', job.id, job.attempt)
if (updated.state === 'working') console.log(updated.due)
```

The worker must renew before its deadline. A delayed update cannot
shorten a lease. A renewal does not spend another attempt or undo a
retry delay. The new deadline survives a Redis restart.

If you get `stale`, stop working on that attempt. If you get `busy`,
another worker changed the record. Check `show` and only retry while
the same attempt is still working and its deadline has not passed.
The example uses a trusted clock and cooperative workers. The attempt
number identifies a claim and provides no authentication.

## Review failed orders

Suppose orders 16, 2 and 10 all failed. The [worker](bakery.blasto) lists
them as `[2, 10, 16]`, even after a restart. To find out why each one
failed, use its ID with `show`.

```js
for (const id of await shop.call('dead')) {
  const order = await shop.call('show', id)
  console.log(id, order.reason)
}
```

The list is empty when no orders have failed. Reading it leaves every
order alone. If the third lease just expired, the order appears only
after a `take` selects it and saves the failure.

## Check recovery

Check the [queue rules](../../spec/examples/bakery-jobs.blastospec) and run
the tests in this folder after building the Worker.

```sh
blasto spec check ../../spec/examples/bakery-jobs.blastospec
blasto check bakery.blasto
blasto test bakery.blasto
blasto test bakery.blasto --target wasm32-wasip1
node --test test.mjs
```

The [integration tests](test.mjs) race six workers, renew a slow job, check both sides of
retry and lease deadlines, interrupt the private Redis process and recover
pending, cancelled, completed and failed jobs. They also check that six
readers leave an expired third attempt alone. The tests pass exact timestamps. The
demo waits in real time.

Each run uses a new temporary directory. Redis syncs its append-only
log on every write and loads it again after an abrupt restart. Closing
the example removes the directory and all jobs. The runner allows 16
order IDs with 1 to 60 muffins each and retains terminal records for
deduplication. Redis uses a 16 MiB memory limit with eviction disabled.
Each poll reads up to 16 records. The exercise assumes a trusted clock
and a single private Redis instance.
