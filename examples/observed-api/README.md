# Watch a market order

Three bags of apples cost 375 cents. Ask the [market server](../market/README.md)
for three bags and follow the request from a JSON log into a local trace.
Then time the same API with one and four Blasto worker threads.

## Build once

Use Node 24.15 or later, Rust 1.88 or later, Cargo and a native linker.
This is a source preview after 0.8.0. From the repository root run the
following commands. Cargo may need to download build dependencies.

```sh
cargo build --locked --release
target/release/blasto test examples/market/main.blasto
target/release/blasto build examples/market/main.blasto --emit=server --release -o examples/observed-api/market
cd examples/observed-api
node observe.mjs --once
```

Expect HTTP 200 with `{"cents":375}`, then HTTP 400 for seven bags.
Each request prints one JSON log line on standard output. Standard error
shows replies and counts. Two accepted traces and zero drops mean both
reached the local recorder. No npm packages, API keys, AI calls or
remote services are needed to run this example.

For a hands-on run, start `node observe.mjs` and open the local URL it
prints. Change the number of bags and watch the logs. Press Ctrl+C to
stop. A browser may also request an icon.

## Send the logs too

To follow the same order in a log viewer and a trace viewer, send a copy
of each log to the local recorder. Run this from `examples/observed-api`
after the build above.

```sh
node observe.mjs --once --logs
```

Look for two accepted traces and two accepted logs. The two JSON lines
still go to standard output. Three bags produce an **INFO** record. Seven
bags produce a **WARN** record. If the market cannot reply, the gateway
reports HTTP 502 and sends an **ERROR** record. Leave out `--once` to
try your own requests. Leave out `--logs` to send only traces.

The [gateway](observe.mjs) uses the same local port for both signals.
The [log record](traces.mjs) carries the server span's trace ID, span ID
and end time. The JSON line gives the request start time. Both include
the elapsed milliseconds. The [telemetry rules](telemetry.blastospec)
describe the fields and delivery limits.

## Follow a request

The [gateway](observe.mjs) starts a native Blasto process and a small
[trace recorder](traces.mjs). All three listen on temporary ports on
`127.0.0.1`. The gateway accepts the single query form
`GET /apples?bags=N` with one or two digits. Blasto checks the allowed
range of one to six and calculates the price. The gateway forwards only
those digits and creates fresh IDs. It ignores incoming trace context.

- The JSON log has a fixed event name, service, trace and span IDs, method,
  route when known, status, start time and elapsed milliseconds. No raw
  URL, query, address of the caller, cookies, headers or body are logged.
- The log's `trace_id` matches the OTLP `traceId`. Its `span_id` identifies
  the gateway's server span. A child client span covers the call to Blasto.
  Its ID is sent in `traceparent`. Instrumentation ends at the HTTP boundary.
  Timing ends when the gateway queues its reply. Rejected requests that
  never reach Blasto have only a server span.
- The exporters send uncompressed OTLP/HTTP JSON to `POST /v1/traces`
  and optionally `POST /v1/logs`. For each endpoint the recorder keeps
  the last 32 envelopes in memory, each at most 8 KiB.
  It checks the basic envelope shape for this example. It provides no
  public read endpoint or permanent storage. The [tests](test.mjs) show
  how to read the captured spans in process.
- Up to 16 traces and 16 logs can be in flight at once. Each exporter
  counts its own drops on overflow, timeout after 1.5 seconds, rejection
  or delivery failure. There are no redirects or retries. `skippedLogs`
  counts only lines skipped when standard output is busy. The market
  response is independent of delivery.
  Use the [alert example](../alerts/README.md) for incoming OTLP logs.

## Read the delivery counts

A customer can get the correct price even if a trace or log is lost. The
[gateway](observe.mjs) reports trace and log counts separately. If the
Collector rejects a single span in a two-span trace, that trace counts as
one drop. The log can still succeed.

The [exporter](traces.mjs) expects HTTP 200 with a JSON object. An empty
object means success. A `partialSuccess` object can include a text warning.
The demo accepts `0` or `"0"` for `rejectedSpans` or `rejectedLogRecords`.
It treats null fields as absent and ignores unknown fields. A nonzero count,
a malformed count such as `false`, or a malformed warning counts as a drop.
The gateway keeps the Collector's message out of the request log.

## Check a real Collector

The [optional check](collector.mjs) has the
[OpenTelemetry Collector](https://github.com/open-telemetry/opentelemetry-collector-releases/releases/tag/v0.167.0)
decode four log entries and six spans. It matches them to the four JSON lines.
Use the core `otelcol` executable from version 0.167.0. The check relies
on its startup message and JSON file format. After building the market
server above, run this from the same folder with your own executable path.

```sh
OTELCOL=/path/to/otelcol node --test collector.mjs
```

Expect one passing test. Three bags cost 375 cents. Seven bags reach
Blasto and fail its quantity check. Each of these requests has a gateway
span and a child span. A word in place of a number and an unknown path
stop at the gateway and have one span each.

The check starts its own Collector on loopback, writes traces and logs to
separate files in a temporary folder and removes it after the run. It checks
status codes, times, severity, trace IDs and parent IDs. The raw query and unknown path must stay out
of the logs and traces. It needs no account or remote telemetry service.

## Compare the native servers

Run from this folder after rebuilding the executable above. Use the same
checkout and machine for comparisons. The first command runs regression
tests, including wrong answers, collector failures and a short benchmark.

```sh
node --test test.mjs
node benchmark.mjs 1000 16 4 > ../../target/market-http.json
```

The [runner](benchmark.mjs) takes requests per trial, concurrent clients
and pairs of trials. The shown values are the defaults. It starts two copies
of the same release executable. Only the thread count differs. Each server
must pass all six valid quantities and both out-of-range cases before
timing starts. Every timed request checks the status, JSON content type and
exact response bytes against an independent calculation. A mismatch,
timeout or connection failure stops the run without a report.

Each pair runs one trial per server. The first server alternates. Each
trial warms up with twice the client count, then cycles through one to six
bags. A client starts the next request after receiving the previous reply.
Each request opens a fresh loopback HTTP/1 connection because the native
server closes the connection after its reply. Both trials bypass the
gateway and trace recorder.

The JSON report includes the host, executable digest, settings, trial
results and combined totals. Throughput divides completed requests by
elapsed wall time. Latency uses nearest-rank p50, p95 and p99 from the
start of each client call through reading and checking its response.
Build time, startup, preflight and warm-up are excluded. The client and
server share the host. Local connection setup, Node scheduling and other
jobs can dominate a tiny calculation. Results cannot predict capacity
for a public service, a database workload or a traced deployment.

Choose 6 to 20,000 requests per trial, 1 to 64 clients up to the request
count and 2 to 20 pairs in even steps. The limit per server is 100,000
timed requests. Record the source revision and Rust version with the report.

### One run on a shared host

All 8,000 timed replies matched. This run used the defaults above on
Linux 6.18.64 x64, Intel Xeon Platinum 8573C, Node 24.22.3 and Rust
1.93.1. The market source at `d2edb4b` used a source-built compiler
from `9385e87`. The market and HTTP templates were unchanged. The release
server's SHA-256 digest began with `71e28eaabe3b`.

| Threads | Requests | Requests/s | p50 ms | p95 ms | p99 ms |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4,000 | 288.3 | 28.5 | 209.0 | 379.8 |
| 4 | 4,000 | 320.9 | 33.5 | 146.4 | 241.7 |

Individual trials ranged from 113 to 774 requests/s across both servers.
Each thread count led in two pairs. Other builds shared the machine.
Repeat on an idle host before choosing a thread count.

## Compare Blasto with Node.js

Ask both servers for the price of three bags. Each should return 375 cents.
Use the same build and folder as above.

```sh
node benchmark.mjs --node 1000 16 4 > ../../target/market-node.json
```

This starts the single-thread Blasto server and a [small Node.js
server](node-market.mjs) in separate processes. A third process sends the
requests. Both servers listen on loopback and close each connection.
The Node.js server implements just the eight requests used here. It reads
a single digit and calculates the total for each valid order. The report
labels the servers and includes the SHA-256 digest of the Node.js source.

The same preflight, warm-up, alternating order and response checks apply.
All 8,000 measured replies matched in a run with Node 24.22.3 and Rust
1.88.0 on Linux 6.18.64 x64, Intel Xeon Platinum 8573C. The release server
used the market source at `7969914`. Its digest began with `14e4ee906671`
and the Node.js source digest began with `117566d86aab`.

| Server | Requests | Requests/s | p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blasto | 4,000 | 1,478 | 9.0 | 19.4 | 58.8 |
| Node.js | 4,000 | 1,580 | 9.0 | 20.3 | 37.9 |

Node.js led three pairs and Blasto led one. Individual trials ranged
from 1,003 to 2,529 requests/s on this shared host. Compare the servers
within the same run. The earlier thread comparison ran under different
load. These numbers include the client and the cost of opening a connection.

## Time prices and rejected orders together

Three bags cost 375 cents. Seven bags get a rejection. To time both
kinds of reply, add `--mixed` to either comparison. Build the release
server first and run from `examples/observed-api`.

```sh
node benchmark.mjs --mixed 1000 16 4
node benchmark.mjs --node --mixed 1000 16 4
```

Use a multiple of eight requests per trial. Each group asks for zero
through seven bags in that order. The six valid orders return HTTP 200.
Zero and seven return HTTP 400. Every response must match the
[market rules](benchmark.blastospec). Without `--mixed`, only valid
orders enter the timings.

In each trial, look for 750 prices and 250 rejections under `byStatus`.
Each server's totals show 3,000 prices and 1,000 rejections. The 95th
percentile tells you how long it took to get 95% of those replies.
The totals use all recorded times for that server. Requests per second
includes both kinds of reply.

### One mixed run on a shared host

All 16,000 timed replies matched across the two commands above. The run
used the market at `381a3f1`, Node 24.22.3 and Rust 1.88.0 on Linux
6.18.64 x64, Intel Xeon Platinum 8573C. The release executable digest
began with `9f9ddcc6594b` and the Node source digest with `117566d86aab`.

| Comparison | Server | Requests/s | Price p95 ms | Rejection p95 ms |
| --- | --- | ---: | ---: | ---: |
| Threads | Blasto, one worker | 3,255 | 9.7 | 10.1 |
| Threads | Blasto, four workers | 2,997 | 8.4 | 8.5 |
| Node.js | Blasto, one worker | 4,020 | 8.3 | 8.2 |
| Node.js | Node.js | 4,527 | 6.8 | 7.1 |

Each thread count led in two pairs. Node.js led in three pairs and
Blasto led in one. The same one-worker executable varied from 3,255 to
4,020 requests/s between comparisons. Compare results within each pair
and repeat on an idle host before choosing a server.
