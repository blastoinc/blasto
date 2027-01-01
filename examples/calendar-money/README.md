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

## Pick a date and time on a form

Choose February 29, 2028 at 23:45. With 35 minutes for packing,
the [page](form.html) shows **Pickup 2028-03-01 00:20**. The
[same calculation](form.blasto) runs from the command line.

```sh
"$BLASTO" run examples/calendar-money/form.blasto -- 2028-02-29 23:45
```

```text
2028-03-01 00:20
```

Use exactly `YYYY-MM-DD` and `HH:MM` with digits 0 through 9.
The [readers](fields.blasto) check the date first. Try `1900-02-29`
for **Invalid date.** or `24:00` for **Invalid time.** With
`9999-12-31 23:25`, packing would finish in year 10000, so the command
reports **Date out of range.** Each failure exits with status 1.

To try the page, use Node.js 22.12 or later, npm and Python 3. From
the repository root, build in a new folder.

```sh
rustup target add wasm32-wasip1
npm ci --ignore-scripts --prefix tools/browser-dom
mkdir -p target/pickup
cp tools/browser-dom/index.mjs tools/browser-dom/index.d.mts target/pickup/
cp examples/calendar-money/form.html examples/calendar-money/form.mts target/pickup/
"$BLASTO" build examples/calendar-money/form.blasto --emit=browser --release --function pickupTime --function orderBy -o target/pickup/kit
node tools/browser-dom/node_modules/typescript/bin/tsc --strict --target es2022 --module nodenext target/pickup/form.mts
python3 -m http.server 4173 --bind 127.0.0.1 --directory target/pickup
```

Open [the pickup form](http://127.0.0.1:4173/form.html). Change the time
to 23:24 to see **Pickup 2028-02-29 23:59**. The [page code](form.mts)
reads two calendar strings with the [DOM adapter](../../tools/browser-dom/README.md#read-a-clock).
The calculation uses the shop's fixed clock. It never converts to your
device's time zone. No order is placed.

## Work back from pickup

For a pickup at **00:20 on March 1, 2028**, order by **23:45 on February 29**.
Use **Desired pickup** on the [same page](form.html). Change it to
00:35 to see **Order by 2028-03-01 00:00**. The order fields above
stay as you left them. Choose **Start over** to reset both calculations.

The [combined date and time field](../../tools/browser-dom/README.md#read-a-date-and-time-together)
gives `orderBy` a single string such as `2028-03-01T00:20`. Use the
letter `T` between the date and time. Seconds and time zone offsets
are outside this format. The [helper](form.blasto) subtracts 35 minutes
on the same fixed calendar. A pickup before 00:35 on January 1 of year 1
gives **Date out of range.**

## How long until pickup?

At 23:45 on February 29, the ticket says to come back at 00:20 on March 1. You have **35 minutes**. Give the [wait command](wait.blasto) the current date and time first, then the pickup date and time.

```sh
"$BLASTO" run examples/calendar-money/wait.blasto -- 2028 2 29 23 45 2028 3 1 0 20
```

```text
35
```

Change the first five numbers to `2028 3 1 0 20` and the answer is `0`. Try `2028 3 1 0 25` for `-5`. The pickup time passed five minutes ago. If either time is invalid, the command exits with status 1 and prints **Invalid date or time.** instead of a count.

For a web page, build the same check with `"$BLASTO" build examples/calendar-money/wait.blasto --release --emit=browser --function pickupWait -o target/wait`. Pass two records to `pickupWait(now, pickup)`. Each looks like `{ date: { year: 2028, month: 3, day: 1 }, time: { hour: 0, minute: 20 } }`. The [browser check](check-waits.mjs) reads the signed count as decimal text in `minutes`. An invalid date or time leaves `minutes` empty and sets `error`. A missing field fails at the browser boundary.

## Find the price per kilogram

The apples on the ticket cost USD 3.13 for 1.25 kg. That comes to **USD 2.50 per kilogram**. Enter the subtotal before the USD 0.50 packing fee.

```sh
"$BLASTO" run examples/calendar-money/unit.blasto -- USD 3.13 1.25
```

```text
USD 2.50
```

Try `GBP -1.25 2` for a refund of GBP 1.25 on two kilograms. The [command](unit.blasto) prints `GBP -0.63` because a half penny rounds away from zero. The weight must be positive. Use this rate to compare prices. Keep the actual subtotal on the receipt because rounding can lose a fraction of a cent.

For a browser, build into a fresh directory with `"$BLASTO" build examples/calendar-money/unit.blasto --release --emit=browser --function unitPrice -o target/unit`. Pass all three values as text. The [browser check](check-unit.mjs) calls `unitPrice('USD', '3.13', '1.25')` and expects `{ price: 'USD 2.50', error: '' }`. On failure the price stays empty and the error explains why.

## Check the budget

You have USD 5.00 for the apples. The packed ticket costs USD 3.63. Run the [budget command](budget.blasto) with the currency and amount for each.

```sh
"$BLASTO" run examples/calendar-money/budget.blasto -- USD 5 USD 3.63
```

```text
USD 1.37
```

Try `EUR 3 EUR 3.63` to see a shortfall of `EUR -0.63`. A refund increases the balance, so `GBP 5 GBP -3.63` gives `GBP 8.63`. The amounts must use the same supported currency. The [shop tests](main.blasto) also compare a budget with the cost calculated from the weight and packing fee.

For a browser, build with `"$BLASTO" build examples/calendar-money/budget.blasto --release --emit=browser --function remainingBudget -o target/budget`. Pass all four values as text. The [browser check](check-budget.mjs) calls `remainingBudget('USD', '5', 'USD', '3.63')` and expects `{ balance: 'USD 1.37', error: '' }`. For a missing or invalid amount, overflow or a currency error, the balance stays empty.

## Split the ticket

Two friends share the USD 3.63 ticket. The first pays USD 1.82 and the second pays USD 1.81. Run this command from the same terminal.

```sh
"$BLASTO" run examples/calendar-money/split.blasto -- USD 3.63 2
```

```text
USD 1.82
USD 1.81
```

Try `GBP -0.02 3` for a refund. The first two guests each get one penny back. The last share is zero. The [command](split.blasto) accepts a currency, a decimal amount and 1 to 255 guests. It only prints the shares.

The [split helper](shares.blasto) divides whole cents and puts the extra cents on the first shares in guest order. A refund uses the same order. Keep that order fixed when showing the receipt again. An unsupported currency, malformed amount or zero guests returns an error.

Run `"$BLASTO" lint examples/calendar-money/split.blasto --project` to check layout and unused names in the receipt and its local helpers. The [lint example](../../docs/language/cli.md#find-a-missed-cent-in-a-helper) shows how to spot a missed cent.

### Show the shares on a web page

Build the [browser module](../../docs/language/cli.md#check-browser-calls-with-typescript) in a fresh directory.

```sh
rustup target add wasm32-wasip1
"$BLASTO" build examples/calendar-money/split.blasto --release --emit=browser --function receipt -o target/receipt
```

Serve the generated files beside your page on the same origin. In a JavaScript module beside `blasto.mjs`, pass the amount as text. The [browser check](check-shares.mjs) uses the same entry point.

```js
import { Blasto } from './blasto.mjs'

const { receipt } = await Blasto.load()
const bill = receipt('USD', '3.63', 2)
console.log(bill.error || bill.text)
```

A successful reply has one line per guest and an empty error. For an invalid amount, currency or zero guests, the text is empty and the error explains why. The browser adapter rejects guest counts outside the unsigned byte range before calling Blasto.

## Reuse a calculation

Copy the libraries you need into your app folder. Keep [decimal.blasto](decimal.blasto) beside [money.blasto](money.blasto). Follow the [named imports](../../docs/language/syntax.md#import-a-local-calculation) at the top of the shop. The library functions that can fail during arithmetic return [a Result](../../docs/language/types.md#handle-a-missing-value-or-a-failed-calculation). Match both `Result.Ok(value)` and `Result.Err(reason)`.

| Library | Values and operations |
| --- | --- |
| [calendar.blasto](calendar.blasto) | `CalendarDate` holds a year, month and day. `ClockTime` holds an hour and minute. `Moment` pairs the two. Use `validDate`, `validTime`, `monthLength`, `daysThroughYear`, `minuteIndex`, `addMinutes` and `momentText`. |
| [fields.blasto](fields.blasto) | Keep this file beside the calendar. Use `readDate(day)`, `readTime(clock)` or `readMoment(day, clock)`. Each returns a `Result` with the parsed value or an error message. |
| [interval.blasto](interval.blasto) | Keep this file beside the calendar. `minutesBetween(start, end)` returns a `Result<i64, string>` so even the longest wait fits. It subtracts two counts from midnight on January 1 of year 1. |
| [decimal.blasto](decimal.blasto) | `Decimal` holds a signed count of hundredths. Use `fromHundredths`, `readDecimal`, `addDecimal`, `subtractDecimal`, `multiplyDecimal`, `divideDecimal` and `decimalText`. |
| [money.blasto](money.blasto) | `Money` pairs a currency code with a `Decimal`. Use `supportedCurrency`, `inCurrency`, `addMoney`, `subtractMoney`, `lineTotal`, `pricePerKg` and `moneyText`. |
| [shares.blasto](shares.blasto) | `splitMoney` returns one `Money` value per guest. `splitReceipt` formats the lines for display. Both return a `Result`. |

**Calendar.** Use Gregorian dates in years 1 through 9999 and times from 00:00 through 23:59. February has 29 days in 2000 and 28 days in 1900. A signed `i32` offset moves a moment forward or backward by whole minutes. Each day has 1,440 minutes. Use a single fixed time basis. Time zones, daylight saving transitions and leap seconds are outside this example. See [blasto:time](../../docs/language/core-modules.md#dates-and-time) for a UTC clock and ISO timestamps.

**Decimal.** `readDecimal` accepts up to 12 characters. Use decimal digits, an optional leading minus and an optional point followed by one or two digits. Write `0.25` for a quarter. Spaces, a plus sign, exponents and extra fractional digits are invalid. The range is −21,474,836.48 to 21,474,836.47. Zero always prints as `0.00`.

**Price.** Prices use USD, EUR or GBP in uppercase. The library rejects mixed currencies and offers no exchange rate. It multiplies and divides whole hundredths in wider integers and rounds once to the nearest cent. A tie goes away from zero. For example, 2.50 times 1.25 gives 3.125, which becomes 3.13. The shop adds packing after rounding and accepts only positive weights. The underlying `divideDecimal` accepts either sign for both inputs. Division by zero and out-of-range results return errors.

## Check both targets

With Node.js 22 or later and Python 3.10 or later, run these commands from the same terminal.

```sh
rustup target add wasm32-wasip1
python3 -I examples/calendar-money/check.py
```

The [runner](check.py) validates the [shop rules](shop.blastospec) and compares native and WASI results and helper call counts for 12 shop tests and 92 [library tests](checks.blasto). It builds the native and WASI commands and compares 16 tickets against Python's calendar and decimal calculations. It also checks the exit status and output of six rejected orders per target.

The budget example adds nine inline tests. The runner compares 72 balances and errors with Python decimal subtraction on native, WASI and browser Wasm under Node.

The unit price example adds nine inline tests. The runner checks 72 prices and errors on native, WASI and browser Wasm under Node. The expected prices use Python’s decimal division and `ROUND_HALF_UP`.

The split example adds two inline tests. The runner checks 35 receipts and six errors against independent Python calculations on native, WASI and the browser module under Node. It exercises both signed amount limits for each guest count from 1 through 255 in the browser module.

The wait example adds six inline tests. The same three builds check 41 signed waits and 12 errors, including both directions across midnight, the full calendar span and a mistake at either end.

The pickup form adds 15 inline tests. The runner checks 16 pickup times and 26 errors on all three builds. The [browser module check](check-form.mjs) works back from each valid pickup to the original order time. The [browser tests](../../tools/browser-dom/README.md#check-the-example) also exercise all three controls, reset and missing Wasm.
