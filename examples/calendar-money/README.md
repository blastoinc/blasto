# Print a pickup ticket

Buy 1.25 kg of apples just before midnight on February 29. The apples cost USD 3.13 after rounding. Packing costs another USD 0.50. The shop needs 35 minutes to prepare your order.

```text
USD 3.63 | Pickup 2028-03-01 00:20
```

**Source preview after 0.8.0.** The [shop](main.blasto) imports three local Blasto libraries. The same files work in a native command and in WASI. The calculation needs no clock, network or external package.

## Try another order

From the repository root, build the compiler with Rust and run the shop.

```sh
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
"$BLASTO" run examples/calendar-money/main.blasto -- 2028 2 29 23 45 1.25
```

Give the year, month, day, hour, minute and weight in kilograms, in that order. The command above prints the ticket at the top of this page. Change the year to 2027 and the command reports **Invalid date or time.** It exits with status 1 and prints no ticket. Try `2026 12 31 23 25 2` to get `USD 5.50 | Pickup 2027-01-01 00:00`.

## Reuse a calculation

Copy the libraries you need into your app folder. Keep [decimal.blasto](decimal.blasto) beside [money.blasto](money.blasto). Follow the [named imports](../../docs/language/syntax.md#import-a-local-calculation) at the top of the shop. The library functions that can fail during arithmetic return [a Result](../../docs/language/types.md#handle-a-missing-value-or-a-failed-calculation). Match both `Result.Ok(value)` and `Result.Err(reason)`.

| Library | Values and operations |
| --- | --- |
| [calendar.blasto](calendar.blasto) | `CalendarDate` holds a year, month and day. `ClockTime` holds an hour and minute. `Moment` pairs the two. Use `validDate`, `validTime`, `monthLength`, `daysThroughYear`, `addMinutes` and `momentText`. |
| [decimal.blasto](decimal.blasto) | `Decimal` holds a signed count of hundredths. Use `fromHundredths`, `readDecimal`, `addDecimal`, `multiplyDecimal` and `decimalText`. |
| [money.blasto](money.blasto) | `Money` pairs a currency code with a `Decimal`. Use `supportedCurrency`, `inCurrency`, `addMoney`, `lineTotal` and `moneyText`. |

**Calendar.** Use Gregorian dates in years 1 through 9999 and times from 00:00 through 23:59. February has 29 days in 2000 and 28 days in 1900. A signed `i32` offset moves a moment forward or backward by whole minutes. Each day has 1,440 minutes. Use a single fixed time basis. Time zones, daylight saving transitions and leap seconds are outside this example. See [blasto:time](../../docs/language/core-modules.md#dates-and-time) for a UTC clock and ISO timestamps.

**Decimal.** `readDecimal` accepts up to 12 characters. Use decimal digits, an optional leading minus and an optional point followed by one or two digits. Write `0.25` for a quarter. Spaces, a plus sign, exponents and extra fractional digits are invalid. The range is −21,474,836.48 to 21,474,836.47. Zero always prints as `0.00`.

**Price.** Prices use USD, EUR or GBP in uppercase. The library rejects mixed currencies and offers no exchange rate. It multiplies whole hundredths in a wider integer and rounds once to the nearest cent. A tie goes away from zero. For example, 2.50 times 1.25 gives 3.125, which becomes 3.13. The shop adds packing after rounding and accepts only positive weights. An out-of-range product or sum fails.

## Check both targets

With Node.js 22 or later and Python 3.10 or later, run these commands from the same terminal.

```sh
rustup target add wasm32-wasip1
python3 -I examples/calendar-money/check.py
```

The [runner](check.py) validates the [shop rules](shop.blastospec) and compares native and WASI results and helper call counts for eight shop tests and 56 [library tests](checks.blasto). It builds both release commands and compares 16 tickets against Python's calendar and decimal calculations. It also checks the exit status and output of six rejected orders per target.
