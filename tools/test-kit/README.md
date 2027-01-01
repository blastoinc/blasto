# Check receipts with a pretend menu

A tea and a coffee usually cost **550 cents**. On a half-price day they should cost **275 cents**. The [order function](example/tea.blasto) asks for each drink's price. Give it a [fake price lookup](example/tea.cases.json) to check the special offer without changing the menu.

**Source preview after 0.8.0.** Use Node.js 22.12 or newer, Rust and Blasto built from this checkout. The kit uses built-in Node modules. No npm install, network service, credentials or model is needed to run the example.

## Run the checks

From the repository root, build the compiler and add the WebAssembly target.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
export BLASTO="$PWD/target/release/blasto"
cd tools/test-kit
node run.mjs example/tea.blasto
```

Expect this result.

```text
2 tests passed. Called 2 of 2 helpers.
order × 2, menu × 3
3 snapshots matched.
```

The two ordinary Blasto tests use the real menu. [Compiler coverage](../../docs/language/cli.md#see-which-helpers-ran) counts calls during those tests, including indirect calls. The kit then loads a fresh browser build in Node and checks three receipts against the [reviewed snapshot](example/tea.snap.json). These extra calls do not inflate the coverage report.

## Write a case

For a trusted local app named `shop.blasto`, add `shop.cases.json` next to it. Keep ordinary `test(...)` assertions in the Blasto source. Pass dependencies explicitly as [callback arguments](../../docs/language/cli.md#supply-a-javascript-callback).

```json
{
  "requireCoverage": ["order", "menu"],
  "cases": [
    {
      "name": "Two half-price drinks",
      "call": "order",
      "args": [[1, 2], {"$mock": [[1, 125], [2, 150]]}]
    }
  ]
}
```

- `requireCoverage` lists helpers the ordinary tests must call at least once. An unknown or uncalled name fails the check. Use an empty list to report coverage without a minimum. Helper counts do not measure branches or lines.
- Each case has a unique name, the name of an exported browser calculation and its arguments in order. Use JSON values. For a single 64-bit integer, use the tag below.
- `$mock` stands for one synchronous `(drink: u32) => u32` callback. Each pair gives the expected input and the value to return. The first lookup must request drink 1 and gets 125. The second must request drink 2 and gets 150. Use `[]` for a callback that must never run. Each callback has its own sequence, reset for every case. Missing, extra or out-of-order calls fail.
- Use fixed, synthetic data. Cases contain data only. Run reviewed sources on a trusted machine. The kit invokes the compiler with offline package resolution and loads the generated JavaScript and Wasm locally.

## Check stock before price

Only tea is in stock. The [shop](example/stock.blasto) should check the tea,
ask its price and then check the coffee. It should never ask what the
sold-out coffee costs. A total of 250 cents alone cannot tell you which
lookup happened first.

Run the [stock cases](example/stock.cases.json) from this folder.

```sh
node run.mjs example/stock.blasto
```

```text
2 tests passed. Called 3 of 3 helpers.
quote × 2, available × 3, menu × 1
3 snapshots matched.
```

The first case checks the order across two callbacks.

```json
{
  "name": "Only tea is in stock",
  "call": "quote",
  "args": [[1, 2], {"$mock": [[1, 1], [2, 0]]}, {"$mock": [[1, 250]]}],
  "mockOrder": [2, 3, 2]
}
```

Read the numbers as positions in `args`, starting at 1. Argument 1 is the
drink list. Argument 2 checks stock twice. Argument 3 returns a price once.
Use one position for every scheduled call. Use `[]` when no callback should
run. Leave out `mockOrder` to check each callback independently.

A different order fails even with `--update`. The [snapshot](example/stock.snap.json)
still contains just the case names and results. Review the call order in
the cases file.

## Check ticket numbers and refunds

The [ticket desk](example/tickets.blasto) gives out ticket 42 after 41.
If the desk takes in 100 cents and refunds 125, the day's total is −25 cents.
Run the [two cases](example/tickets.cases.json) from this folder.

```sh
node run.mjs example/tickets.blasto
```

Expect this result.

```text
2 tests passed. Called 2 of 2 helpers.
nextTicket × 1, refund × 1
2 snapshots matched.
```

Write a `u64` or `i64` argument as `{"$bigint": "41"}`. This keeps every
digit when a ticket number grows too large for an ordinary JavaScript number.
The [snapshot](example/tickets.snap.json) uses the same tag for the answer.
A change to plain text or an ordinary number will fail the comparison.

Use decimal digits in quotes, with a minus sign for negative values. Write
zero as `"0"`. Leave out spaces, a plus sign and leading zeros. The browser
adapter checks the range for each parameter. Use these tags only for
individual arguments and results. The browser adapter still requires a
different representation for 64-bit fields inside records or lists.
The ticket example assumes the result of each calculation fits its type.

## Review a change

Run `node run.mjs shop.blasto`. A missing or changed snapshot exits with an error and prints the proposed results. A minus sign marks a saved result and a plus sign marks its replacement. Check the names and values against the requirements. Case order matters.

Only after reviewing the results, run `node run.mjs shop.blasto --update`. This creates or replaces `shop.snap.json` after the ordinary tests, coverage requirements and all fake calls pass. Review the file in version control alongside the cases and app. Use the default command again to verify it. Keep `--update` out of CI.

To test the kit itself, run `node --test test.mjs` here with the same compiler. The [regression suite](test.mjs) uses temporary project copies to check failures and snapshot updates without changing the example.
