## Writing Blasto in one file

Use TypeScript-style syntax in a `.blasto` file. Finish the whole program. Give `main` the requested input names and types, in order. Blasto reads them from the command line. No imports or argument parsing are needed.

With inputs `Sam 2`, print two lines.

```blasto
function next(n: u32): u32 {
    return n + 1;
}

test(next(5) === 6);

function main(name: string, number: u32): void {
    console.log(name);
    console.log(next(number));
}
```

```output
Sam
3
```

- With no arguments, use `function main(): void { console.log("Ready"); }`. Each `console.log` adds a newline. To print a label and value together, write `console.log("Stop ", number);`.
- Use `const price = 3;` or `const price: u32 = 3;`. Use `let` for counters. Integer math is checked and division drops the fractional part. Use `u32` for counts and `i64` for signed numbers. Use `boolean` for true or false and `string` for text.
- For a choice, write `a < b ? "Low" : "High"`. Compare with `===` or `!==`. Use `if (ready) { return 1; }` for an early return.
- Use `const names = ["Sam", "Jo"];` and `for (const name of names) { console.log(name); }`. To get positions, use `for (let i = 0; i < names.length; i++) { console.log(i); }`.
- Handle a missing item with `if (const name = names[i]) { console.log(name); } else { console.log("None"); }`. Direct access stops on a missing item.
- Source preview after 0.5.0 only. Check `doc --builtins` for `array.some`, `array.every`, `array.find`, `array.findLast`, `array.at`, `array.slice` and `scalar.toString`. Use `names.find(n => n.startsWith("J")) ?? "Guest"` or an `if` binding with `else`.
- After 0.8.0, `if (const first = names.shift()) { console.log(first); } else {}` takes the first item from a growable list. Use `pop()` for the last. Put one item first with `names.unshift("Sam");` or use `if (names.tryUnshift("Sam")) {} else {}` when the list might be full.
- After 0.8.0, [empty a local growable list](syntax.md#start-a-fresh-waiting-list) with `names.length = 0;` on its own. Only literal zero works. Finish reading the list before clearing it.
- In the source preview, `names.at(-1) ?? "Empty"` gives the last name or "Empty" for an empty list. Use an `i64` position and handle a miss with `??` or an `if` binding with `else`.
- In the source preview, `names.slice(0, 2)` copies up to two names. Give two `u32` positions. Stop before the second position.
- In the source preview, `names.findLast(n => n.startsWith("J")) ?? "Guest"` picks the last name starting with J. Handle a miss with `??` or an `if` binding with `else`.
- After 0.8.0, [find a position](syntax.md#find-the-position-of-a-match) with `seats.findIndex(n => n >= 2) ?? seats.length`. Use `findLastIndex` to start at the back. For an exact match, use [`stops.lastIndexOf("Park")`](syntax.md#find-the-last-stop). These positions are zero-based `u32` values. Use `??` or an `if` binding with `else` for a miss.
- Declare `interface Book { title: string; pages: u32; }` before `const book: Book = { title: "Sky", pages: 8 };`. Read `book.title`.
- Call `name.trim()`, `name.toUpperCase()`, `name.includes("Sam")` and `JSON.stringify(values)`. Check a conversion with `if (const n = u32(text.trim())) { console.log(n); } else { console.log("Invalid"); }`.
- Source preview after 0.6.0 only. Write `2.5` for a `float` and `float(count)` to convert. Use `new Map<string, u32>()` with `.set(key, value)` and `.get(key) ?? 0`, or `new Set<string>()` with `.add(value)` and `.has(value)`. Declare `enum Order { Tea, Cake(slices: u32) }` and handle every case with `match (order) { Order.Tea => 3, Order.Cake(n) => n * 4 }`. Numbers and text need a final `_` arm. See [more kinds of values](types.md).
- Source preview after 0.8.0. To [call each guest once](../../examples/guest-roll.blasto), use `for (const name of guests)` on a Set. It visits the starting values in sorted order.
- Source preview after 0.8.0. For [two sets](types.md#check-what-is-in-a-bag) with the same item type, `needs.isSubsetOf(bag)` and `bag.isSupersetOf(needs)` check that every required item is packed. Use `bag.isDisjointFrom(skip)` to check for no overlap.
- After 0.8.0, [combine two class lists](types.md#combine-two-class-lists) with `a.union(b)`, `a.intersection(b)`, `a.difference(b)` or `a.symmetricDifference(b)`. Each gives a fresh Set of the same type.
- Source preview after 0.8.0. [Keep the first price](types.md#keep-the-first-price) with `prices.getOrInsert(name, cents)` on a local map. It returns the saved value and runs both arguments on every call.
- Source preview after 0.8.0. Empty a local map or set with `orders.clear();` on its own. Pass no arguments. Use `let saved = orders;` first to keep a copy.
- Source preview after 0.6.0 only. An interface field can hold another interface, a list or a map, as in `interface Order { customer: Customer; items: Item[]; }`. Read `order.customer.name` and `order.items[0].name`. Inner values are copies, so replace the whole row to change one. `names.sort()`, `.sortBy(item => item.price)`, `.reverse()`, `.unique()`, `.chunk(2)`, `.zip(others, (a, b) => ...)` and `.flatMap(...)` give a new list. `text.indexOf("a") ?? 0` needs a fallback.
- Source preview after 0.8.0. Use [`<T extends Priced>`](types.md#require-fields-on-a-type-parameter) on a helper to read required fields shared by several records. A field can be a [list of prices](types.md#add-prices-from-different-orders) such as `prices: u32[]`. Match the exact item type. For different calculations, [declare a trait](types.md#require-a-method-on-a-type-parameter) and give each interface its own method, as in `Pickup.quote`. For `quote(boxes: u32): u32;`, write the record first in `Pickup.quote(item: Pickup, boxes: u32)`. Call `item.quote(boxes)` on a parameter with the trait bound. For [a list of weights](types.md#pass-a-list-of-parcel-weights), use `weights: u32[]` in both signatures. The method can read the list. To [return a list of charges](types.md#list-the-charges-on-a-receipt), write `fees(weights: u32[]): u32[];` and keep the result brackets on each implementation.
- Source preview after 0.8.0. Use [`Option<T>` and `Result<T, E>`](types.md#handle-a-missing-value-or-a-failed-calculation) for helpers, [trait method inputs](types.md#pass-a-price-to-a-sign) and [trait method results](types.md#tell-free-shipping-from-a-missing-quote). Keep the same type arguments on every implementation. Match `Option.Some(value)` and `Option.None` or `Result.Ok(value)` and `Result.Err(error)`. For a [nested reply](types.md#read-a-choice-inside-another-choice), handle `Result.Ok(Option.Some(n))`, `Result.Ok(Option.None)` and `Result.Err(error)`.
- Source preview after 0.8.0. In a `match`, test a value with `Order.Cake(n) if (n > 3) => 12,` before `Order.Cake(n) => n * 4,`. Cover all cases without counting guarded arms.
- Source preview after 0.8.0. For two plain interfaces, write `type Payment = Cash | Card;`. Use `Payment.Cash(cash)` to choose a member and `match (payment) { Payment.Cash(c) => c.cents, Payment.Card(c) => c.cents }` to use it.
- Source preview after 0.8.0. Declare `interface Guest { name?: string; }` to allow a missing name. Read it with `guest.name ?? "Guest"` or an `if` binding. Leave out the key to omit the name in JSON. Use `name: string | null` for a required key that may hold `null`. Handle it with the same checks.
- Source preview after 0.8.0. Write `interface Folder { name: string; children: Folder[]; }` for a tree up to 16 levels deep. Use `children: []` for a leaf.
- Use `blasto check main.blasto --json` to check the program and `blasto test main.blasto` to check the answers.
- Source preview after 0.5.0 only. For one JSON object, declare an interface and use `const book: Book = JSON.parse(text);`. For a list use `Book[]`. Use an `if` binding with `else` to handle invalid input.
- Source preview after 0.5.0 only. Use an arrow or a helper defined or imported in this file, as in `guests.map(cleanName).filter(hasName)`. For `prices.reduce(add, 0)`, define `add(total: u32, price: u32): u32` with the total first.
- Source preview after 0.8.0. Write `const addFee = (price: u32): u32 => price + fee;` after defining `fee`. Use `addFee(4)` or `prices.map(addFee)`. Keep `fee` unchanged through the last call. Pass `addFee` by name to a helper parameter such as `change: (price: u32) => u32`.
- Source preview after 0.8.0. Return a typed arrow with `function withFee(fee: u32): (price: u32) => u32 { return (price: u32): u32 => price + fee; }`. Save it with `const addFee = withFee(2);`. Keep only owned values in the arrow.
- Source preview after 0.8.0. Use `async function charge(price: u32): Promise<u32> { return price + 2; }` with `await charge(5)` inside `async function main(): Promise<void>` or a test. A saved promise starts when awaited, runs on the same thread and can be awaited once. Use `await Promise.all([left, right])` for two promises of one type or `left.cancel();` to drop a pending call.
- Native CLI source preview only. `items.parallelMap(double, 2)` keeps input order. Write a worker count from 2 to 8. Use `.map(double)` for portable programs.
- In the source preview, `@WEBSOCKET("/orders") function orders(visitor: string): void` serves one visitor. Use `next(visitor)` and `send(visitor, text)` from `blasto:websocket`. Empty text means they left.
- Source preview after 0.8.0. Declare public methods and paths with `--expect-route METHOD /path`. For a [JSON request](web.md#send-a-json-object), put the interface parameter last on a POST, PUT or PATCH handler. Send up to 1 MiB of `application/json`. For [cross-origin reads](web.md#allow-a-browser-origin) of public HTTP routes, repeat `--cors-origin` for each trusted browser origin.
- Source preview after 0.8.0. A GET route can read a [checkbox choice](web.md#send-a-checkbox-choice) as `vegetarian: boolean`. Send `vegetarian=true` or `vegetarian=false` once. Leave off limits for booleans.
- In the source preview, place `export function` after `@GET("/price", "price", item >= 1 && item <= 3)` to share a [bounded route](web.md#limit-a-get-input) with the browser. After 0.8.0, [separate inputs](web.md#limit-several-inputs) with commas, as in `boxes >= 1 && boxes <= 25, pickup <= 1`. Use only exported helpers and interfaces. Keep secrets on the server.
- Source preview after 0.8.0. For a single file, [`blasto lint file.blasto --unused`](cli.md#find-a-missed-discount) spots an unused local or private helper input. Use [`--project`](cli.md#find-a-missed-cent-in-a-helper) to include local imports. Check the intended answer before changing it.
- To [share a calculation across files](syntax.md#import-a-local-calculation) in the source preview, start with `import { Order, subtotal } from "./prices.blasto";`. Export both names in the library. Keep `main`, tests, routes and printing in the entry file.
