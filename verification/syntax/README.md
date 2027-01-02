# Core syntax v2

The [programs in v2](v2.json) show Blasto’s TypeScript-style syntax. The first example takes a name, an invitation and a seat count. With an invitation and two seats available, it prints the guest’s name. The cart example prints `15` for a price of 5 and a quantity of 3.

Use a current source build for the full suite. Source previews after 0.5.0 include [checking prices](../../docs/language/syntax.md#check-some-or-all-prices) with `some` and `every`, [picking a snack](../../examples/pick-snack.blasto) with `find` and [turning a number into text](../../docs/language/syntax.md#turn-a-number-into-text) with `toString`.

Use the source build below for [sharing a public calculation](../../docs/language/syntax.md#share-a-public-calculation), [importing a local calculation](../../docs/language/syntax.md#import-a-local-calculation), [finding the latest price](../../docs/language/syntax.md#find-the-latest-price) and [limiting a GET input](../../docs/language/web.md#limit-a-get-input). Released 0.5.0 lacks `export`, local imports, `findLast` and lower limits on GET inputs.

## What the examples protect

The [guest list](../../examples/guest-list.blasto) turns three names into two sorted labels. In the source preview after 0.8.0, reject an argument to `keys()` or a list as its receiver.

The [first price](../../examples/first-price.blasto) stays at 150 cents for tea and zero for water. In the source preview after 0.8.0, reject a missing default or a default of the wrong type.

The [class lists](../../examples/class-lists.blasto) show all guests, guests in both classes, morning only and exactly one class. Check all four sorted results. Reject the wrong number of sets, different element types, a list or a map.

The [packing example](../../examples/pack-a-bag.blasto) checks required items and items to leave out. The set cases cover both directions, overlap, duplicates and empty sets. Reject missing and extra arguments, a list, a map and different item types.

The [next shift](../../examples/next-shift.blasto) starts with fresh orders and guests in the source preview after 0.8.0. Reject a key passed to `.clear()`, using its result, calling it on a list or changing a helper input.

The [afternoon session](../../examples/new-session.blasto) empties a local growable list with `waiting.length = 0;`. Check an empty reset, an independent copy and a nested list. Reject other lengths, expressions, fixed arrays, helper inputs and a reset during iteration.

The [box order](../../examples/box-quote.blasto) limits two inputs on one route. Reject duplicate or unknown inputs, mismatched names joined by `&&`, excessive or inverted ranges and two text inputs.

The [numbered list](../../examples/numbered-items.blasto) checks `entries()` with zero-based positions. The [tea orders](../../examples/tea-orders.blasto) use map keys instead. The map case checks key order and a snapshot across a change. The [seat labels](../../examples/seat-labels.blasto) check that changing one copy of a set value leaves the other alone. Clearing a set of booleans during the loop still visits both values. Repeating a binding name, using `entries()` on a number or saving the pairs outside the loop must fail.

The [guest roll](../../examples/guest-roll.blasto) visits a set with one name. The set case clears the guests on the first turn. Jo and Sam each print once and the set ends empty.

Each accepted program must print the same answer on native Linux and WebAssembly (WASI). The checks cover typed inputs, functions, booleans, strings, arithmetic, namespaces, tests, interfaces, arrays, conditions, assignments and loops. They include early returns, string interpolation and array methods. In the greeting example a missing guest becomes `friend` because the program supplies that fallback. Mixing text and a number with `+` must fail. Rejected programs must fail `check` with the expected error category and source line. Diagnostic wording can improve.

In the source preview after 0.8.0, [a helper returns a list of prices](../../docs/language/syntax.md#return-a-list-from-a-function). Adding a price to the result leaves the original list unchanged. Returning a list with the wrong item type must fail.

The [optional field cases](../../docs/language/syntax.md#leave-a-field-out) check that omitted fields stay absent in JSON. They preserve zero, false and empty text. Unknown, repeated, mistyped and unguarded optional fields must fail.

The [nullable field cases](../../docs/language/syntax.md#keep-a-key-with-a-null-value) require the key even when its value is `null`. JSON keeps the key. A duplicate key after `null` must fail.

The [Option and Result cases](../../docs/language/types.md#handle-a-missing-value-or-a-failed-calculation) distinguish zero, absence and a failed calculation. They check both targets and reject missing alternatives and mistyped payloads.

The [record union](../../docs/language/types.md#choose-between-records-with-a-union) checks keep two payments with identical fields distinct through a JSON round trip. Invalid aliases, mismatched constructors, unchecked reads and incomplete matches must fail.

The [async helper](../../docs/language/syntax.md#wait-for-a-calculation) cases check nested waits, a deferred call that would fail if evaluated, lists, records and ordinary names such as `await`. An invalid promise type, a second await of the same promise or a change to a borrowed list must fail. The CLI tests check shared loop limits, checked overflow and browser entry selection.

The [cooperative promise](../../docs/language/syntax.md#wait-for-two-calculations) cases check two calls, ordered results, cancellation before work begins and release of borrowed inputs. They reject mixed results and reuse of a consumed promise. The runtime tests check interleaved progress and dropping unfinished work on failure.

The [background task](../../docs/language/syntax.md#start-a-background-calculation) cases reject invalid workers, hidden or reused handles and incorrect inputs. Ordinary helpers named `Task.spawn` and `Task.join` stay portable. The [native worker tests](../../tests/parallel_map.rs) run real tasks, check cleanup and shared limits, and reject unsupported hosts.

The [waiting list](../../examples/waiting-list.blasto) checks first and last removal. Empty lists take the required fallback, while a stored false is returned.

[Put one guest back first](../../examples/first-in-line.blasto) checks the order after `unshift`. The checked form must leave a full queue unchanged. Keep declared helpers and trait methods with these names working.

The search cases cover empty lists, the first matching item and what happens when nothing matches. One case puts a zero after the answer. If the search keeps dividing after it knows the result, the program fails. Another checks that a matching `false` counts as a real value.

After 0.8.0 the [local arrow](../../docs/language/syntax.md#reuse-a-local-arrow) cases reuse a fee and a text label in direct calls and on lists. They check that the inputs and result are typed, and that an arrow cannot change a captured set. The [function parameter](../../docs/language/syntax.md#pass-a-function-to-a-helper) cases pass arrows and named helpers through other helpers and list methods. They reject private dependencies, void callbacks, mismatched inputs and results, changes to a borrowed value and callback inputs for `main` or a route.

The [returned function](../../docs/language/syntax.md#return-a-function-from-a-helper) cases after 0.8.0 reuse saved price and greeting functions in direct calls, callbacks and list methods. They reject mismatched types and borrowed inputs that would outlive the helper.

The [guest list](../../examples/guest-names.blasto) in the source preview after 0.5.0 passes helpers by name. The cases check an empty list with a starting total and reject a local value, a library method, an immediate call and an anonymous function declaration in the callback position.

[The last shopping item](../../docs/language/syntax.md#read-the-last-shopping-item) uses the source preview `.at(-1) ?? "Empty"`. An empty string remains an item. Omitting the fallback or the guard’s `else`, using `?.`, passing a `u32` position or choosing a fallback of the wrong type must fail.

The `findLast` cases distinguish zero from a missing price. One search stops before dividing by zero and skips an out-of-bounds fallback. The compiler rejects a missing fallback, a fallback of the wrong type and a check that returns a number. If a search continues on the next line with `?.cents`, the error belongs on that line. The [CLI tests](../../tests/find_last.rs) also check the column and run the corrected searches.

The [guest list](../../examples/change-guest.blasto) uses `with` to replace an item in a copy. Check both ends, an unchanged original, an unused result, a missing replacement and a wrong item type.

The [last stop](../../examples/last-stop.blasto) uses `lastIndexOf`. The cases cover an empty list, an empty search string after two Unicode characters, overlapping matches and a skipped fallback. An unhandled miss and a number passed to a text search must fail.

The [position searches](../../docs/language/syntax.md#find-the-position-of-a-match) check both directions, position zero, an empty list and a skipped fallback. Rejections cover an unhandled miss, a text fallback and an arrow that returns a number.

The [typed HTTP JSON cases](../../docs/language/web.md#send-a-json-object) check a record request and reply and reject unsupported shapes or misplaced body parameters. The [HTTP method cases](../../docs/language/web.md#choose-an-http-method) in the preview after 0.8.0 share a path across GET and POST and reject duplicate or lowercase annotations. The [soup example](../../examples/soup.blasto) checks both values of a GET flag. Rejected examples cover numeric and byte limits on a flag and a flag on POST. The [menu search](../../examples/menu-search.blasto) checks a bounded GET text query. Rejected examples include a missing or invalid byte limit and the wrong method or parameter type. The numeric GET cases check minimum and maximum syntax in either order. A call inside Blasto can still pass zero to a helper whose route requires at least one. The [catalog checks](../../examples/catalog/check.mjs) exercise requests and browser calls.

The [market example](../../examples/market/) uses a local library for an interface and a calculation. Run the [entry file](../../examples/market/main.blasto) with `3` and expect `375`. The [module tests](../../tests/modules.rs) check which names and paths a program may use.

The [guarded match](../../examples/match-guards.blasto) checks a group size before assigning a table. A guard can fail, so an arm with a guard alone cannot cover a case. The [nested reply](../../examples/nested-reply.blasto) keeps zero, a missing count and a failed request separate. The import case matches an inner enum in statement arms. Reject missing or duplicate inner cases, wrong value counts and deeper patterns.

The [price example](../../examples/priced.blasto) uses a helper with `<T extends Priced>` after 0.8.0. The cases check two different records and reject missing or mistyped prices. For [order subtotals](../../examples/order-subtotal.blasto), accept a required list of prices. Reject a different item type at the call and a nested list in the requirement. The [shipping example](../../examples/shipping.blasto) checks two explicit implementations of one trait. The [box rates](../../examples/box-rates.blasto) pass the count to the selected method. A parcel label uses text and a nested boolean call. The cases reject a missing method, a wrong result, an interface without `implements`, duplicate inputs and missing, extra or mistyped arguments. In [parcel rates](../../examples/parcel-rates.blasto) both methods read the same list of weights. In [parcel fees](../../examples/parcel-fees.blasto) each method returns its own list of charges. Check empty orders, one pickup charge and two delivery charges. Reject nested lists and mismatched item types on both inputs and results. The [shipping answer](../../examples/shipping-quote.blasto) checks a free price, a paid price, no quote and an error. The [price tag](../../examples/price-tag.blasto) passes the same kind of answer into a method. Reject different value or error types in unused implementations and direct lists of choices as inputs or results.

The cases for [more kinds of values](../../docs/language/types.md) need a source build after 0.6.0. They run floats, bytes, maps, sets, enums, `match` and type parameters. A `match` that forgets a case, a float mixed with a whole number and a map read without a fallback must fail. One case uses the new words as ordinary names.

Three cases need the same source build. One puts [records and lists inside each other](../../docs/language/types.md#put-records-and-lists-inside-each-other) and reads them back from JSON. One uses the newer [list](../../docs/language/syntax.md#sort-group-and-pair-a-list) and [text](../../docs/language/syntax.md#tidy-search-and-line-up-text) methods. One turns a TOML file into [YAML](../../docs/language/core-modules.md#settings-in-yaml). Changing a value inside another one, sorting without keeping the result and using `indexOf` without a fallback must fail.

After 0.8.0, [a folder can hold folders](../../docs/language/types.md#put-folders-inside-folders). The fixture reads names from a child list. A direct field of the same type still fails.

## Update existing code

Blasto 0.5.0 rejects the 0.4.0 grammar. Keep the `.blasto` extension. Write `function`, spell out `string` and `boolean`, put the result after a colon, and use `return` for values. Use `const` for fixed bindings and `let` for changing values. Print with `console.log`. Use an interface to describe an object. Read the [syntax guide](../../docs/language/syntax.md) for complete examples. The old forms are rejection cases. A file has no switch to opt into an earlier grammar.

The [JSON size check](../../docs/language/syntax.md#check-the-list-size) adds an optional `else (const tooBig)` after a guarded `JSON.parse`. A plain `else` still covers either failure. A source build after 0.8.0 [binds a JSON error](../../docs/language/syntax.md#find-a-bad-value-in-saved-json) with `else (const issue: JSON.Error)`. Check the code, zero-based field path and reason. Reject a field that does not exist, a name used outside the block or an annotation on another guard. The [decoder checks](../../tests/decode.mjs) run on native, WASI and browser builds.

Build from current source for the [single ticket](../../examples/read-ticket.blasto) preview after 0.5.0. The cases cover [reading one JSON object](../../docs/language/syntax.md#read-one-ticket-from-json), handling a missing field and rejecting declarations that leave out the expected type or use a number type for the whole object.

## Run the checks

From the repository root, use Rust 1.88 or later, a native linker, Python 3 and Node.js 22 or later. Node hosts the WASI checks.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
python3 -I tests/syntax.py --blasto target/release/blasto
```

The [runner](../../tests/syntax.py) writes each reviewed program to its own temporary directory. It checks the original bytes after every command. Review new programs before adding them because the runner executes the accepted ones. The [function checks](../../tests/functions.mjs) compare a suggested correction with reviewed source before running it on both targets.

When changing the language, document the migration and keep the expected behavior intact. Add rejection cases for forms the compiler must no longer accept.
