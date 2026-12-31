# Retry a bakery order

Thirteen muffins need three boxes. Suppose the label printer stops
before the first order gets a packing plan. The job waits, survives a
Redis restart and gets its three boxes on the second attempt. A second
order fails three times and stays in a list for review called **dead letters**.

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
1 is submitted twice, then `Order 1 needs 3 boxes.` and
`Dead letters contain order 2`. Attempt order can vary. Rerun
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
| `take` | Claim a due order for five seconds. A successful claim has state `working` and a new attempt number. |
| `renew`, ID and attempt | Keep the same attempt for another five seconds from the time of the call. |
| `finish`, ID and attempt | Save the packing plan and mark the order `done` in the same write. |
| `retry`, ID and attempt | Wait 250 ms after the first failure and 500 ms after the second. The third failure ends the job. |
| `dead` | List the IDs of failed orders. |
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

## Check recovery

Run the checks in this folder after building the Worker.

```sh
blasto check bakery.blasto
blasto test bakery.blasto
blasto test bakery.blasto --target wasm32-wasip1
node --test test.mjs
```

The [integration tests](test.mjs) race six workers, renew a slow job, check both sides of
retry and lease deadlines, interrupt the private Redis process and recover
pending, completed and failed jobs. The tests pass exact timestamps. The
demo waits in real time.

Each run uses a new temporary directory. Redis syncs its append-only
log on every write and loads it again after an abrupt restart. Closing
the example removes the directory and all jobs. The runner allows 16
order IDs with 1 to 60 muffins each and retains terminal records for
deduplication. Redis uses a 16 MiB memory limit with eviction disabled.
Scanning the small hash gives no ordering guarantee. This exercise
assumes a trusted clock and a single private Redis instance.
