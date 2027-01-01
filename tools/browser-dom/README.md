# Connect a Blasto calculation to a form

Four guests fit in one row. Check **Include a guide** and [the booking rule](example/booking.blasto) changes the answer from **Mia needs one row** to **Mia needs two rows**. On a narrow screen the answer becomes **2 rows**. A media query supplies the screen size preference. The calculation runs on the device.

**Source preview after 0.8.0.** The private adapter works with the [browser build and its generated TypeScript declarations](../../docs/language/cli.md#check-browser-calls-with-typescript). Use a modern browser and TypeScript 5.4 or later. No framework is required.

## Try the tour form

Start in the repository root with Node.js 22.12 or later, Rust and Python 3. Use a fresh `public` folder for this example.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
cd tools/browser-dom
npm ci --ignore-scripts
mkdir public
cp index.mjs index.d.mts example/main.mts example/index.html public/
blasto build example/booking.blasto --emit=browser --release --function booking --function itinerary --function meet --function picnic --function nextTicket --function gate -o public/kit
npx tsc --strict --target es2022 --module nodenext public/main.mts
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

Open [the form](http://127.0.0.1:4173/) and change the guest count. Clear it to see **Enter a name and 1 to 7 guests.** Choose **Start over** to restore Mia, four guests and no guide. The answer returns to **Mia needs one row** or **1 row** on a narrow screen. Only the HTML, JavaScript and Wasm files are needed at runtime. Serve trusted builds on the same origin and keep secrets and final booking decisions on the server.

## Count guests from a file

Save a text file with Mia on one line and Jo on the next. Choose it in the [guest counter](example/guests.html) to see **2 guests**. The [Blasto rule](example/guests.blasto) counts each nonblank line, including repeated names. An empty file gives **0 guests**. Choose **Clear list** to return to the file prompt. This example keeps the names on the device.

From `tools/browser-dom`, use the same setup as the tour form and a new `guests` folder.

```sh
mkdir guests
cp index.mjs index.d.mts example/guests.mts guests/
cp example/guests.html guests/index.html
blasto build example/guests.blasto --emit=browser --release --function guestCount --function groupCount -o guests/kit
npx tsc --strict --target es2022 --module nodenext guests/guests.mts
python3 -m http.server 4175 --bind 127.0.0.1 --directory guests
```

Open [the counter](http://127.0.0.1:4175/). Its [binding](example/guests.mts) pairs `{ kind: 'fileText', id: 'list', maxBytes: 1000 }` with `<input type="file" id="list">`. Pick a positive whole number up to 1,048,576 bytes for each file. A helper may have a smaller limit.

The adapter checks the controls and size before reading. Choose one file per input. An absent file, a disabled picker, a failed read or invalid UTF-8 shows the error message and skips the calculation. An initial UTF-8 byte order mark counts toward the limit and is removed during decoding. Line breaks stay intact.

Reading is asynchronous. A new selection or disposal makes the adapter ignore an earlier read. An operation already in progress can still finish. Use a trusted calculation and page. The calculation receives the full text and decides how to use it.

## Count several guest lists

In the same [guest counter](example/guests.html), use **Team lists** to pick two files together. Put Mia in one and Jo in the other. The counter shows **2 guests** even when neither file ends in a line break. **Clear teams** resets this count and leaves the single list alone.

The [page](example/guests.mts) pairs `{ kind: 'fileTexts', id: 'lists', maxFiles: 3, maxBytes: 1000 }` with `<input type="file" multiple id="lists">`. The [calculation](example/guests.blasto) gets a `string[]` in the order the browser lists the files, even if a later file finishes reading first. It inserts a line break between files. The page sends no files over the network.

Set both limits as whole numbers. Choose `maxFiles` from 1 to 16 and `maxBytes` from 1 to 1,048,576 for the entire selection. The [adapter](index.mjs) checks both limits before reading any file. Each file must decode as UTF-8 on its own. Each initial byte order mark counts toward the total and is removed. Empty files are valid. An empty selection, a failed read or one malformed file skips the entire calculation. A new selection or reset replaces the previous result.

## Find a drink

Type **café** to find **Café latte**. Clear the search to see **Enter a name**. Choose **Start over** to return to **Mint tea**. After the page loads, the [search box](example/search.html) uses the [menu rule](../../examples/menu-search.blasto) on your device. Typing and pressing Enter send no search requests.

From `tools/browser-dom`, use the same setup as above and a new `drinks` folder.

```sh
mkdir drinks
cp index.mjs index.d.mts example/search.mts drinks/
cp example/search.html drinks/index.html
blasto build ../../examples/menu-search.blasto --emit=browser --release --function search -o drinks/kit
npx tsc --strict --target es2022 --module nodenext drinks/search.mts
python3 -m http.server 4174 --bind 127.0.0.1 --directory drinks
```

Open [the menu](http://127.0.0.1:4174/). The [binding](example/search.mts) uses `{ kind: 'search', id: 'term' }` with `<input type="search" id="term">`. The rule trims spaces and ignores case for ASCII letters. The generated module enforces the 60-byte limit. For example, 30 copies of `é` fit. One more letter exceeds the limit.

### Wait for a character to be confirmed

On a Japanese keyboard, start with **tea** in [the search box](example/search.html). Select that text and compose **茶**. While you choose the character, the answer stays **Mint tea**. Confirm the character to see **No match**. This menu searches the names as written. It does not translate them.

When the browser reports that composition has started, both bindings wait. They ignore old replies. `bindAsyncOutput` also aborts the previous signal. Changing a checkbox or calling `refresh()` during the edit waits too. Once the edit ends, the adapter reads all the current values together and checks the usual input limits.

Some browsers send a final input event just after `compositionend`. If it arrives in the same turn, the adapter reads once on that input. Otherwise it reads on the next turn. A successful reset ends the interrupted edit on that form. Cancelling a reset leaves the edit alone.

## Choose a tour date

Choose **February 29, 2028** to see **South gate on 2028-02-29**.
On other days in 2028 the tour starts at the north gate. Choose
**Start over** to return to February 28.

Use a `date` binding with an `<input type="date">`. The browser can
display the date in your local format. The [gate helper](example/booking.blasto)
receives the calendar string directly, with no time zone conversion.

```ts
bindOutput({
  calculate: tour.gate,
  inputs: [{ kind: 'date', id: 'day' }],
  output: 'entrance',
  invalid: 'Choose a date in 2028.',
})
```

The [form](example/index.html) uses `min` and `max` to allow only 2028.
The binding skips the calculation for an empty date even on an optional
field. It also skips dates that fail browser validation, including a
step mismatch. Check the date again on the server before booking.

## Read a clock

In the [apple pickup form](../../examples/calendar-money/README.md#pick-a-date-and-time-on-a-form),
an order at 23:45 is ready at 00:20 the next day. The
[page](../../examples/calendar-money/form.mts) passes two strings
to the same Blasto calculation as the command line.

Use `{ kind: 'time', id: 'clock' }` with `<input id="clock" type="time">`.
The binding reads the browser's clock text unchanged. Empty and invalid
times skip the calculation. A control that allows seconds can supply them,
so choose a calculation that accepts the precision you need. The pickup
example reads whole minutes in `HH:MM` form.

## Read a date and time together

Set **Desired pickup** to March 1, 2028 at 00:20. The
[apple shop](../../examples/calendar-money/README.md#work-back-from-pickup)
shows **Order by 2028-02-29 23:45**. The
[orderBy helper](../../examples/calendar-money/form.blasto) receives
`2028-03-01T00:20` from a single `<input type="datetime-local" id="due">`.

```ts
bindOutput({
  calculate: shop.orderBy,
  inputs: [{ kind: 'datetime-local', id: 'due' }],
  output: 'deadline',
  invalid: 'Choose a pickup date and time.',
})
```

The adapter passes the browser's normalized value to a string argument.
It skips an empty or invalid value, including a step mismatch. A control
that allows seconds can include them. The shop requires whole minutes.
This field carries no time zone. The shop uses 1,440 minutes per day,
even on days when a local clock changes. Check the time zone separately
before scheduling a real event.

## Keep every digit of a ticket number

The next ticket after **41** is **42**. Change **Last ticket number** to **42** and the [ticket helper](example/booking.blasto) shows **43**. The same calculation keeps every digit when the ticket number grows too long for an ordinary JavaScript number.

Use a text input such as `<input id="ticket" type="text" inputmode="numeric">` with the `bigint` binding. It passes the digits directly to `BigInt` for a [64-bit argument](../../docs/language/cli.md#check-browser-calls-with-typescript).

```ts
bindOutput({
  calculate: tour.nextTicket,
  inputs: [{ kind: 'bigint', id: 'ticket' }],
  output: 'next',
  invalid: 'Check the last ticket number.',
})
```

Enter 1 to 20 digits from 0 to 9. Leading zeros count toward the limit. An optional minus sign works for signed values. Spaces, a plus sign, fractions and exponents show the error without calling the helper. The generated module checks the range for `i64` or `u64`. This tour uses `u64`, so the last ticket must be nonnegative and leave room for one more ticket.

## Choose a departure

Choose **11:00 am** to see **Meet at 10:45**. **Start over** selects **9:00 am** and restores **Meet at 8:45**.

Give the binding the ID of one radio button. The [meeting helper](example/booking.blasto) receives the value of the selected button in that group.

```ts
const binding = bindOutput({
  calculate: tour.meet,
  inputs: [{ kind: 'radio', id: 'early' }],
  output: 'meeting',
  invalid: 'Choose a departure.',
})
```

Use the same nonempty `name` and form for each choice. A button linked with the HTML `form` attribute also works. A second form can use the same name independently. If the 11 am tour sells out, disable its button and call `binding.refresh()`. A visitor who picked that time sees **Choose a departure.** The calculation waits for an enabled choice and for all enabled buttons in the group to pass validation. A disabled fieldset also disables its buttons.

For a single selection menu, use `select` with the ID of the menu. The calculation waits if the menu, its selected option or the group containing that option is disabled. Clearing the selection with `selectedIndex = -1` also skips the call. In either control, a valid choice with `value=""` passes an empty string.

## Stop an earlier request

Suppose the platform can change. Pick **11:00 am** while the 9 am
platform is still loading. The [binding](index.mjs) asks the browser
to stop the earlier request. You see **Meet at 10:45 on platform 2**.

Try this in a copy of the [tour form](#try-the-tour-form). Before running
TypeScript, create `public/early.txt` containing `platform 1` and
`public/late.txt` containing `platform 2`. In `public/main.mts`, add
`bindAsyncOutput` to the import from `./index.mjs`. Replace the call
that sets `meeting` with this code. Keep the other bindings.

```ts
const departure = bindAsyncOutput({
  inputs: [{ kind: 'radio', id: 'early' }],
  output: 'meeting',
  pending: 'Checking the platform…',
  invalid: 'Check the departure board.',
  async calculate(signal, time: string) {
    const file = time === '9:00' ? './early.txt' : './late.txt'
    const response = await fetch(file, { signal })
    if (!response.ok) throw new Error('Platform unavailable')
    const platform = await response.text()
    signal.throwIfAborted()
    return tour.meet(time) + ' on ' + platform.trim()
  },
})
```

The first argument is an [AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal).
Pass it to Fetch. The remaining arguments come from the controls in order.
Keep the [Blasto calculation](example/booking.blasto) synchronous.

A new read ends the previous signal, even when the new input is invalid
or the last calculation has finished. Calling `departure.refresh()` or
completing a form reset starts a new read once [character composition](#wait-for-a-character-to-be-confirmed) finishes. Preventing the reset leaves
the current request alone. Call `departure.dispose()` when removing the
form to end the last signal and stop listening.

Suppose you choose the late departure and then press **Start over**.
The late platform can arrive after the form has returned to the early
departure but before the new lookup starts. The [binding](index.mjs)
ignores that reply, including an error. If the page cancels the reset,
the original lookup can still show its result.

Only the latest read can update the output. A function that ignores its
signal can keep working. Cancellation cannot interrupt running Wasm,
stop a file read already in progress or undo a change on a server.

## Choose tour stops

Select **Market** and **Pier** to see **Market → Pier**. The stops follow the order of the options, even when you choose the pier first. Clear the selection to see **No stops**. **Start over** restores **Market**.

A menu with `multiple` supplies a list of strings to the [itinerary helper](example/booking.blasto). Each change makes a fresh list of enabled selections in menu order, including repeated values and empty strings.

If the pier closes while it is selected, disable its option and call `binding.refresh()`. The route now shows **Market**. A disabled option group also leaves out all of its stops. Disabling the menu or its fieldset gives an empty list. If the menu is required and no enabled selection remains, the page skips the calculation and shows **Check your stops.**

```ts
const binding = bindOutput({
  calculate: tour.itinerary,
  inputs: [{ kind: 'selected', id: 'stops' }],
  output: 'route',
  invalid: 'Check your stops.',
})
```

## Pack a picnic

Uncheck **Water** to see **Nothing packed**. Check **Apple** and then **Sandwich**. The list reads **Sandwich, Apple** in form order. Choose **Start over** to bring back **Water**.

Give the checkboxes the same name and set a value on each one. Use the ID of one box to send the whole list to the [picnic helper](example/booking.blasto).

```ts
const binding = bindOutput({
  calculate: tour.picnic,
  inputs: [{ kind: 'checkboxes', id: 'water' }],
  output: 'bag',
  invalid: 'Check the picnic items.',
})
```

Each read makes a fresh list of checked values in document order. It keeps duplicates and empty strings. A box outside the form counts if its `form` attribute points to the same form. A disabled box or a box disabled by its fieldset is skipped. If any enabled box fails validation, the calculation waits for a valid choice. For example, a box marked `required` must itself be checked.

Call `binding.refresh()` after changing boxes in code. The next read includes any new boxes with the same name and form. For a single yes or no answer, use `checked`.

## Bind another calculation

The [page](example/index.html) contains ordinary controls and an `<output id="rows">`. The [TypeScript code](example/main.mts) loads the module once. After loading, supply the inputs in the order declared by the selected helper.

```ts
const binding = bindOutput({
  calculate: tour.booking,
  inputs: [
    { kind: 'text', id: 'name' },
    { kind: 'number', id: 'guests' },
    { kind: 'checked', id: 'guide' },
    { kind: 'media', query: '(max-width: 480px)' },
  ],
  output: 'rows',
  invalid: 'Enter a name and 1 to 7 guests.',
})
```

| Input | Browser source | Value |
| --- | --- | --- |
| `text` | Text input or textarea | String |
| `fileText` | Single file input with a binding limit of `maxBytes` | UTF-8 text |
| `fileTexts` | Multiple file input with `maxFiles` and a combined `maxBytes` limit | List of UTF-8 strings |
| `search` | Search input | String |
| `email` | Email input | String, including a comma-separated list with `multiple` |
| `url` | URL input | String |
| `tel` | Telephone input | String, preserving leading zeros |
| `date` | Calendar date input | Nonempty calendar string |
| `time` | Time input | Nonempty clock string |
| `datetime-local` | Local date and time input | Nonempty string such as `2028-03-01T00:20` |
| `select` | Single selection menu | String |
| `radio` | Named group of radio buttons | String |
| `selected` | Multiple selection menu | List of strings |
| `number` | Number or range input | Number |
| `bigint` | Text input with decimal digits | BigInt |
| `checked` | Checkbox | Boolean |
| `checkboxes` | Named group of checkboxes | List of strings |
| `media` | `matchMedia(query)` | Boolean |

Use the matching input type for each binding. For search, email, URL and telephone fields, the adapter passes the browser’s value unchanged. An empty optional field supplies an empty string. Add `required` to skip the calculation when it is empty. For a particular telephone format, set a `pattern`.

The browser checks email and URL syntax. Results can differ for international domain names. In the Linux tests, Firefox accepted `a@é.test` and Chromium and WebKit rejected it. Use the same server rules for all clients when accepting contact details.

TypeScript checks the number and kinds of inputs against the function signature. The adapter checks IDs and element types in the current document before attaching listeners. Supply fixed IDs, group names and queries. It reads controls immediately, then watches input events for text, dates, times and numbers, and change events for files, menus, radio groups, checkboxes and media queries. Call `binding.refresh()` after assigning a value in code.

The adapter also listens to the forms that own the controls and output when you bind them. A reset button or `form.reset()` schedules one new calculation after the browser restores the defaults. Cancelling the reset with `preventDefault()` skips that calculation. Call `binding.dispose()` before removing controls or moving them to another form. Bind again after a move.

The adapter puts strings, finite numbers, booleans and bigints in the output as plain text. For records or other list types, use a typed wrapper to convert the arguments or select one value to display. Empty number fields and failed browser validity checks show `invalid`. The compiled module still checks integer ranges. A thrown error or rejected calculation also shows `invalid`. Handle initial loading errors separately as in the example.

A short calculation can run directly on the page. For slow work, use a [worker method](../browser-worker/README.md#typescript) that returns a promise. Set `pending` to replace the default **Loading…**. Only the latest request may update the output. Disposal ignores later replies and removes listeners. With `bindOutput`, work already started continues until the worker finishes or its owner stops it. For a calculation that accepts a signal, [stop an earlier request](#stop-an-earlier-request) with `bindAsyncOutput`.

## Check the example

With the dependencies installed and the compiler on your path, run these commands from this folder.

```sh
npx playwright install chromium
npm test
```

Set `CHROMIUM_PATH` to a compatible local executable to skip the browser download. Set `BLASTO` to the absolute path of a different source build to test it. The [checks](test.mjs) compile the sample and [type tests](typecheck.mts), then exercise the real Wasm module in Chromium. They cover simulated text composition, one or several guest lists, out-of-order reads, menu search, email and URL validation, a telephone pattern, the pickup deadline across midnight, invalid fields, radio groups, checkbox groups, disabled stops, multiple selections, plain text rendering, input validation, viewport changes, resets, missing assets, stale replies and cleanup.

To repeat the checks in Firefox and Playwright WebKit, install the two browsers and run each test from this folder.

```sh
npx playwright install firefox webkit
BLASTO_DOM_BROWSER=firefox npm test
BLASTO_DOM_BROWSER=webkit npm test
```

Set `FIREFOX_PATH` or `WEBKIT_PATH` to use a compatible local browser. Run Safari and physical phone checks separately.
