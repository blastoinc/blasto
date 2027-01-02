# More kinds of values

**Source preview.** These features come after 0.6.0 and are not in a published package. Build this checkout with `cargo build --release --locked` and use `target/release/blasto`.

Whole numbers, text, lists and interfaces cover most small programs. Reach for these six when you need an order with its customer and items, prices with a fraction, a count for each name, a choice between a few cases, raw data or one helper for many types.

| You want to | Use |
| --- | --- |
| Keep an order with its customer and items | [Records and lists inside each other](#put-records-and-lists-inside-each-other) |
| Work with 2.5 cups | [`float`](#use-numbers-with-a-fraction) |
| Count votes for each name | [`Map` and `Set`](#count-by-name-with-a-map) |
| Choose between named records | [Record unions](#choose-between-records-with-a-union) |
| Handle every kind of order | [`enum` and `match`](#handle-every-case-with-an-enum) |
| Write one helper for many types | [Type parameters](#write-one-helper-for-many-types) |
| Read or write raw data | [`bytes`](#work-with-bytes) |

## Put records and lists inside each other

An order has a customer, and the customer has an address. The order also has a list of items. Keep them together and read each part with a dot.

```blasto
interface Address { city: string; }
interface Customer { name: string; address: Address; }
interface Item { name: string; price: u32; }
interface Order { customer: Customer; items: Item[]; }

function total(order: Order): u32 {
    return order.items.reduce((sum, item) => sum + item.price, 0);
}

function main(): void {
    const order: Order = {
        customer: { name: "Sam", address: { city: "Lima" } },
        items: [{ name: "Tea", price: 4 }, { name: "Cake", price: 6 }],
    };
    console.log(order.customer.address.city);
    console.log(order.items[1].name);
    console.log(total(order));

    const saved = JSON.stringify(order);
    const again: Order = JSON.parse(saved);
    console.log(again === order);
}
```

```output
Lima
Cake
10
true
```

`JSON.stringify` keeps every level, and `JSON.parse` reads it back into the same types. The last line checks that nothing was lost.

A list can hold lists too. Write `string[][]` for rows of text.

```blasto
function main(): void {
    let seats: string[][] = [["Sam", "Jo"], ["Ada"]];
    seats.push(["Bo"]);
    seats[1] = ["Ada", "Lee"];
    console.log(seats[0][1]);
    for (const row of seats) {
        console.log(row.join(" and "));
    }
}
```

```output
Jo
Sam and Jo
Ada and Lee
Bo
```

- An interface field, a list item, a map value or a value in an enum can be a list, a map, a set, another interface or an enum. A map of lists is `Map<string, Item[]>`.
- **A value inside another one is a copy.** To change a row, copy it with `let row = seats[0];`, change `row` and put it back with `seats[0] = row;`. Interface fields stay read-only, so build a new object.
- A missing position still needs care. Write `seats[0][5] ?? "Free"` or use an `if` binding with `else`.
- If saved JSON is wrong, a plain `JSON.parse` stops and names the place, as in `items[1].price`. It does not repeat the value.
- Every list, map and set keeps its limit of 1,024 entries and 1 MiB of text. The text inside inner values counts too. For inner lists, maps and sets, each entry also counts as one byte.
- Types can go 16 levels deep. In the source preview after 0.8.0 an interface can [hold a list of children](#put-folders-inside-folders) of its own type.
- `===` compares every level.
- A helper can take a list and return an interface that holds one. In the source preview after 0.8.0, it can [return a list directly](syntax.md#return-a-list-from-a-function), including nested lists such as `string[][]`.

## Put folders inside folders

**Source preview after 0.8.0.** A menu has a folder for tea. A folder can hold more folders. Give a leaf an empty list.

```blasto
interface Folder { name: string; children: Folder[]; }

function main(): void {
    const tea: Folder = { name: "Tea", children: [] };
    const menu: Folder = { name: "Menu", children: [tea] };
    console.log(menu.name);
    for (const child of menu.children) {
        console.log(child.name);
    }
}
```

```output
Menu
Tea
```

A plain interface can refer to itself through a child list such as `children: Folder[]`. Each tree can be up to 16 levels deep, counting the root. A different tree type inside a folder gets its own 16 levels. Build a new parent to add a level. Longer chains fail. A guarded JSON read can handle a tree that is too deep. The browser adapter checks depth before calling Wasm, including for cyclic JavaScript objects.

Direct fields such as `parent: Folder`, cycles through other types, recursive enums and recursive generic interfaces remain unsupported. Existing list and JSON size limits still apply.

## Use numbers with a fraction

Two and a half cups of tea at $3 each cost $7.50.

```blasto
function cost(cups: float, price: float): float {
    return cups * price;
}

test(cost(2.5, 3.0) === 7.5);

function main(): void {
    console.log(cost(2.5, 3.0));
}
```

```output
7.5
```

Write a decimal point for a `float`, as in `3.0`. A plain `3` is a whole number, and Blasto never mixes the two. Use `float(count)` to turn a whole number into a float.

- `+`, `-`, `*`, `/` and `%` work on two floats. So do `<`, `===` and the other comparisons. `++` and `--` need a whole number.
- You can write `1.5e3` for 1500. `f64` is another name for `float`.
- `u32(2.0)` gives `2`, but `u32(2.5)` fails. Choose `Math.round`, `Math.floor`, `Math.ceil` or `Math.trunc` first, as in `u32(Math.round(2.5))`. A half rounds away from zero.
- `float("2.5")` reads text. Handle text that is not a number with `float(text) ?? 0.0` or an `if` binding with `else`.
- A float is always a real number. Dividing by zero or going past the largest float stops the program, so `NaN` and infinity never appear.
- Floats store most fractions approximately, so `0.1 + 0.2` prints `0.30000000000000004`. **Keep money in whole cents** with an integer type.

A float works in `main` inputs, helpers, lists, interfaces, tests and JSON. In the source preview, a [browser function](cli.md#pass-values-between-javascript-and-blasto) can take and return one. A route cannot.

## Work with pickup times and prices

The [pickup ticket](../../examples/calendar-money/README.md) uses three local libraries from the source preview after 0.8.0. Add 35 minutes to a Gregorian date and time, multiply prices in hundredths and check the currency before adding a fee. Prices round ties away from zero. The calendar uses fixed 24-hour days.

To [check a budget](../../examples/calendar-money/README.md#check-the-budget), use `subtractMoney(budget, ticket)`. It checks that both amounts use the same supported currency. The local `subtractDecimal` helper subtracts whole hundredths in `i64` and checks that the result fits in `i32`. A shortfall gives a negative balance.

To [find the price per kilogram](../../examples/calendar-money/README.md#find-the-price-per-kilogram), divide the subtotal before packing by the weight. The local `divideDecimal` helper accepts signed decimals and returns a `Result<Decimal, string>`. It reports division by zero and overflow. The shop’s `pricePerKg` also checks for a positive weight and keeps the currency.

To read [a date and time from a form](../../examples/calendar-money/README.md#pick-a-date-and-time-on-a-form), keep [fields.blasto](../../examples/calendar-money/fields.blasto) beside [calendar.blasto](../../examples/calendar-money/calendar.blasto). Pass `"2028-02-29"` and `"23:45"` to `readMoment`. It returns a `Result<Moment, string>`. The shop adds 35 minutes and shows `2028-03-01 00:20`.

To [check the wait](../../examples/calendar-money/README.md#how-long-until-pickup), pass two `Moment` values to `minutesBetween(now, pickup)`. The answer is a `Result<i64, string>`. Five minutes after pickup, the count is `-5`. An invalid date or time at either end gives an error.

## Count by name with a Map

A `Map` stores a value for each key. This program counts the votes for each snack.

```blasto
function count(votes: string[]): Map<string, u32> {
    const totals = new Map<string, u32>();
    for (const name of votes) {
        totals.set(name, (totals.get(name) ?? 0) + 1);
    }
    return totals;
}

function main(): void {
    const totals = count(["Tea", "Cake", "Tea"]);
    for (const [name, votes] of totals) {
        console.log(name, " ", votes);
    }
}
```

```output
Cake 1
Tea 2
```

A key might be missing, so `.get()` needs a fallback after `??` or an `if` binding with `else`. A stored `0` is a real value and is kept.

A `Set` keeps one of each value. Two guests with the same name count once here.

```blasto
function main(): void {
    const guests = new Set<string>();
    guests.add("Sam");
    guests.add("Jo");
    guests.add("Sam");
    console.log(guests.size);
    console.log(guests.values().join(", "));
}
```

```output
2
Jo, Sam
```

**Source preview after 0.8.0.** To [make one label per name](../../examples/guest-list.blasto), use `guests.keys()`. In a set each value is its own key. Both `keys()` and `values()` return a sorted list. The list keeps its contents even if you clear the set.

**Source preview after 0.8.0.** To [call each guest once](../../examples/guest-roll.blasto), loop over the set directly.

```blasto
function main(): void {
    const guests = new Set<string>();
    guests.add("Sam");
    guests.add("Jo");
    guests.add("Sam");
    for (const name of guests) {
        console.log(name);
    }
}
```

```output
Jo
Sam
```

The loop saves the starting values in sorted order. Adding or removing a guest during the loop affects the next roll call. An empty set takes no turns. The loop counts every distinct starting value against the [loop limit](cli.md#lower-the-loop-limit), even if you use `break` on the first turn.

**Source preview after 0.8.0.** The [tea orders](../../examples/tea-orders.blasto)
use `for (const [name, count] of orders.entries())`. This also works as
`for (const [name, count] of orders)`. Both print Cake before Tea and
visit the pairs saved at the start, even if the loop changes the map.
Use `entries()` directly in the loop with a named map.

**Source preview after 0.8.0.** To [print seat labels](../../examples/seat-labels.blasto), keep the original code and add a word to the label. With a named set, both names start with the same value on each turn.

```blasto
function main(): void {
    const seats = new Set<string>(["B2", "A1", "B2"]);
    for (let [code, label] of seats.entries()) {
        label = `Seat ${label}`;
        console.log(code, " | ", label);
    }
}
```

```output
A1 | Seat A1
B2 | Seat B2
```

The two copies are independent. The first name holds the code, even after the label changes. The set still contains `A1` and `B2`. For a position starting at zero, use [list entries](syntax.md#number-each-item).

| Call | What it does |
| --- | --- |
| `map.set(key, value)` or `set.add(value)` | Add an entry. Setting an existing key replaces its value. |
| `map.get(key) ?? fallback` | Read a value without saving the fallback. |
| `map.getOrInsert(key, value)` | [Keep the first value](#keep-the-first-price) and return it. Source preview after 0.8.0. |
| `.has(key)` | Check whether it is there. |
| `.delete(key)` | Remove it. The answer is `true` if it was there. |
| `map.clear();` or `set.clear();` | Remove every entry. Source preview after 0.8.0. |
| `.size` or `.length` | Count the entries. |
| `map.keys()` or `map.values()` | Copy the keys or values into a list in key order. |
| `set.values()` or `set.keys()` | Copy the values into a sorted list. `set.keys()` is a source preview after 0.8.0. |

- **The order is sorted by key**, not the order you added them. JavaScript keeps the order you added them.
- A key or a set value is a string, a boolean or a whole number. A map value can be [any type](#put-records-and-lists-inside-each-other).
- Each one holds up to 1,024 entries and 1 MiB of text.
- A helper can take a map or a set and return one. It cannot change its input. Copy it first with `let copy = totals;`.
- `new Set<string>(names)` starts a set from a list. A map starts empty.
- `JSON.stringify` writes a map as an object and a set as a list. `JSON.parse` reads them back when you name the type, as in `const totals: Map<string, u32> = JSON.parse(text);`.

**Source preview after 0.8.0.** The [next shift](../../examples/next-shift.blasto) starts with empty orders and an empty guest list. After `orders.clear();` and `guests.clear();`, adding one order prints `Soup for Mia`. Both collections have room for the full 1,024 entries and 1 MiB of text again.

Write `.clear()` on a named local map or set as a statement with no arguments. It gives no value. Clearing an empty collection is fine. To keep the old entries, make an independent copy with `let saved = orders;` before clearing.

### Keep the first price

**Source preview after 0.8.0.** Tea stays at 150 cents even when the next offer is 175. Water stays free. In [this example](../../examples/first-price.blasto), the first call saves the offer. The second call returns the saved price.

```blasto
/// Keep the first price offered for each drink.
function firstPrice(name: string, offer: u32, later: u32): u32 {
    const prices = new Map<string, u32>();
    prices.getOrInsert(name, offer);
    return prices.getOrInsert(name, later);
}

test(firstPrice("Tea", 150, 175) === 150);
test(firstPrice("Water", 0, 50) === 0);

function main(): void {
    console.log(firstPrice("Tea", 150, 175));
    console.log(firstPrice("Water", 0, 50));
}
```

```output
150
0
```

Use `getOrInsert` on a named local map. To change a helper's input, work on a copy such as `let copy = prices;`. The returned value is also a copy. Editing a returned list leaves the saved list alone.

Blasto evaluates the key and then the default on every call. To run an expensive calculation only for a missing key, check `has` first. Use `set` to replace a price. A full map can still return an existing price. A new entry must fit within both map limits.

### Check what is in a bag

**Source preview after 0.8.0.** A bag needs water and can have an apple. Leave out tea. The first two checks ask the same question from opposite sides. The last one checks that nothing on the avoid list made it into the bag.

```blasto
function main(): void {
    const needs = new Set(["Water"]);
    const bag = new Set(["Apple", "Water"]);
    const skip = new Set(["Tea"]);
    console.log(needs.isSubsetOf(bag));
    console.log(bag.isSupersetOf(needs));
    console.log(bag.isDisjointFrom(skip));
}
```

```output
true
true
true
```

- `a.isSubsetOf(b)` checks whether every value in `a` is in `b`.
- `a.isSupersetOf(b)` checks whether every value in `b` is in `a`.
- `a.isDisjointFrom(b)` checks whether the two sets have no value in common.

Use two sets with the same item type. Each call returns a Boolean and leaves both sets alone. An empty set is a subset of every set and shares no values with any set. Repeated items count once. Use a list or a map of counts if you need two bottles of water.

The [packing example](../../examples/pack-a-bag.blasto) takes three lists, makes sets and combines the checks. Try removing the water or adding tea. Either change makes the answer `false`.

## Combine two class lists

**Source preview after 0.8.0.** Ada and Bo signed up for the morning class. Bo and Cy signed up for the afternoon. Count each guest once for lunch and find out who will stay for both classes.

```blasto
function main(): void {
    const morning = new Set(["Bo", "Ada"]);
    const afternoon = new Set(["Cy", "Bo"]);
    console.log(morning.union(afternoon).values().join(", "));
    console.log(morning.intersection(afternoon).values().join(", "));
    console.log(morning.difference(afternoon).values().join(", "));
    console.log(morning.symmetricDifference(afternoon).values().join(", "));
}
```

```text
Ada, Bo, Cy
Bo
Ada
Ada, Cy
```

| Who to list | Method |
| --- | --- |
| Everyone in either class, including guests in both | `morning.union(afternoon)` |
| Guests in both classes | `morning.intersection(afternoon)` |
| Morning only | `morning.difference(afternoon)` |
| Guests in exactly one class | `morning.symmetricDifference(afternoon)` |

For afternoon only, swap the two sets. The [class list example](../../examples/class-lists.blasto) also provides `firstOnly` for callers with two lists.

Use two sets of the same item type. Each call makes a new sorted set. For example, after `const lunch = morning.union(afternoon);`, use `lunch.add("Di");` to include a teacher without changing either class. A duplicate name counts once toward the result's limits of 1,024 values and 1 MiB of text. Exceeding either limit stops the calculation.

## Choose between records with a union

**Source preview after 0.8.0.** A shop can take cash or a card. Both payments store a price in cents. A record union keeps track of which payment the customer chose, even when both records have the same fields.

```blasto
interface Cash { cents: u32; }
interface Card { cents: u32; }
type Payment = Cash | Card;

function receipt(payment: Payment): string {
    return match (payment) {
        Payment.Cash(cash) => `Cash: ${cash.cents}`,
        Payment.Card(card) => `Card: ${card.cents}`,
    };
}

function main(): void {
    const payment = Payment.Card({ cents: 500 });
    console.log(receipt(payment));
    console.log(JSON.stringify(payment));
}
```

```output
Card: 500
{"Card":{"cents":500}}
```

- Declare two to 32 different interfaces as members. Each must be a plain interface without type parameters. The interfaces can come before or after the union. A union cannot contain itself through a member.
- Choose a member explicitly. Write `Payment.Card({ cents: 500 })` or pass a `Card` record to `Payment.Card(card)`. A bare record has no payment tag.
- Use `match` to narrow the type. Only the `Payment.Card(card)` arm can use its local `card` value. Cover every member or use a final `_` arm. Omitting the cash arm above reports the missing `Payment.Cash` case.
- `JSON.stringify` writes one key with the member's name. Read it with `const payment: Payment = JSON.parse(text);`. A missing, unknown or repeated tag fails, as does a payload that does not fit the named interface. Direct browser bindings accept plain records. Use a string and checked JSON for a union at that boundary.
- Use `export type Payment = Cash | Card;` to share the union between files. Export both interfaces too. Import each type you use directly.

## Handle every case with an enum

An `enum` lists the choices. `match` picks an answer for each one. Here an order is a tea, a cake with a number of slices, or nothing.

```blasto
enum Order { Tea, Cake(slices: u32), Nothing }

function price(order: Order): u32 {
    return match (order) {
        Order.Tea => 3,
        Order.Cake(slices) => slices * 4,
        Order.Nothing => 0,
    };
}

test(price(Order.Tea) === 3);

function main(): void {
    console.log(price(Order.Cake(2)));
}
```

```output
8
```

Leave out `Order.Nothing` and the program does not compile. Blasto says `` this match does not handle `Order.Nothing` ``. When you add a choice later, the compiler shows you each `match` to update.

- A choice can hold values. Name each one and give it a type. Make one with `Order.Cake(2)` and read it with a name in the pattern. Write `_` to skip a value.
- A final `_` handles everything else.
- `match` also works on whole numbers, text and booleans. Numbers and text always need a final `_`. Join patterns with `|`, as in `1 | 2 => "few"`.
- Separate the answers with commas. All of them need the same type, and an answer cannot be a list.
- Compare two enums with `===`.
- In JSON, a choice without values is text, as in `"Tea"`. One with values is an object, as in `{"Cake":{"slices":2}}`.

**Source preview after 0.8.0.** A [guard](../../examples/match-guards.blasto) checks an extra condition after a pattern matches. Put `Order.Cake(slices) if (slices > 3) => 12,` before the regular cake price above. Four slices now cost 12. Two still cost 8.

The condition must give a boolean. It can read the names in the pattern. When it gives `false`, Blasto tries the next arm. Always cover every case without counting guarded arms, even for `_ if (...)`. Guards also work in a statement.

To run steps instead of choosing a value, use `match` as a statement and put each arm in braces.

```blasto
function main(): void {
    const guests = 2;
    match (guests) {
        0 => { console.log("Closed"); }
        1 | 2 => { console.log("One table"); }
        _ => { console.log("More tables"); }
    }
}
```

```output
One table
```

A program can have up to 32 enums and record unions combined, with up to 32 choices each. An enum cannot contain itself.

## Handle a missing value or a failed calculation

**Source preview after 0.8.0.** A table has four seats. If two people are coming, two seats are free. If nobody has replied, the host still needs an answer. If five people are coming, the group needs another table.

```blasto
/// A missing count means the group has not answered yet.
function seats(guests: Option<u32>): Result<u32, string> {
    return match (guests) {
        Option.Some(count) => count <= 4 ? Result.Ok(4 - count) : Result.Err("Too many guests"),
        Option.None => Result.Err("Waiting for a reply"),
    };
}

function message(guests: Option<u32>): string {
    return match (seats(guests)) {
        Result.Ok(left) => `${left} seats left`,
        Result.Err(reason) => reason,
    };
}

test(message(Option.Some(0)) === "4 seats left");
test(message(Option.Some(4)) === "0 seats left");
test(message(Option.Some(5)) === "Too many guests");
test(message(Option.None) === "Waiting for a reply");

function main(): void {
    console.log(message(Option.Some(2)));
    console.log(message(Option.None));
    console.log(message(Option.Some(5)));
}
```

```output
2 seats left
Waiting for a reply
Too many guests
```

Run [the example](../../examples/outcomes.blasto) with `target/release/blasto run examples/outcomes.blasto`. Its tests also cover a group of zero and a full table.

- Write `Option<T>` when a value might be missing. Use `Option.Some(value)` for a present value, including zero, false or empty text. Write `Option.None` without parentheses.
- Write `Result<T, E>` when a calculation can return a value of type `T` or explain the failure with a value of type `E`. Use `Result.Ok(value)` and `Result.Err(error)`. Both are ordinary values. An arithmetic error still stops the program.
- Give enough type information for both alternatives. For example, write `const reply: Result<u32, string> = Result.Ok(2);`. Match both cases or finish with a fallback. These choices can also hold lists and records.
- JSON uses the same tags as an enum. Examples include `"None"`, `{"Some":{"value":0}}`, `{"Ok":{"value":2}}` and `{"Err":{"error":"Full"}}`. For a missing key or a literal null in a JSON object, use an optional or nullable field instead.
- Existing interfaces and enums called `Option` or `Result` keep their meaning. A declared helper such as `Result.Ok` still takes precedence at a call. Rename a conflicting declaration to use the built-in choice.

## Read a choice inside another choice

**Source preview after 0.8.0.** A full table has zero seats left. A missing answer means the host has yet to reply. The [seat check](../../examples/nested-reply.blasto) keeps both answers separate from an error.

```blasto
/// Tell a full table from a missing reply.
function remaining(reply: Result<Option<u32>, string>): string {
    return match (reply) {
        Result.Ok(Option.Some(left)) if (left === 0) => "Full",
        Result.Ok(Option.Some(left)) => `${left} seats left`,
        Result.Ok(Option.None) => "No reply",
        Result.Err(reason) => reason,
    };
}

test(remaining(Result.Ok(Option.Some(0))) === "Full");
test(remaining(Result.Ok(Option.Some(3))) === "3 seats left");
test(remaining(Result.Ok(Option.None)) === "No reply");
test(remaining(Result.Err("Closed")) === "Closed");

function main(): void {
    console.log(remaining(Result.Ok(Option.Some(0))));
    console.log(remaining(Result.Ok(Option.Some(3))));
    console.log(remaining(Result.Ok(Option.None)));
    console.log(remaining(Result.Err("Closed")));
}
```

```output
Full
3 seats left
No reply
Closed
```

The first arm runs only for zero. If a count is present and the guard fails, the second arm gets that count. Removing the second arm leaves `Option.Some` uncovered.

- Put one inner variant in an outer variant that holds exactly one value. The inner variant can bind several values. Use `_` for any you want to skip.
- Cover the inner cases separately or finish that choice with a broader pattern such as `Result.Ok(_)`. A final `_` covers all remaining choices. Only arms without guards count toward coverage.
- The same rule works with your own enums and in statement arms. Use a second `match` for a deeper choice or to inspect one of several outer values.

## Write one helper for many types

A type parameter stands for a type you choose later. `last` works on a list of names and on a list of numbers.

```blasto
function last<T>(items: T[], other: T): T {
    return items.at(-1) ?? other;
}

function main(): void {
    console.log(last(["Sam", "Jo"], "Nobody"));
    console.log(last([3, 5], 0));
}
```

```output
Jo
5
```

Blasto works out the type from the inputs. You can also write it, as in `last<string>(names, "Nobody")`.

An interface can have type parameters too. Always write its types when you use it.

```blasto
interface Box<T> { label: string; value: T; }

function open<T>(box: Box<T>): T {
    return box.value;
}

function main(): void {
    const box: Box<u32> = { label: "Eggs", value: 12 };
    console.log(open(box));
}
```

```output
12
```

- Inside the helper you can copy a `T`, store it, compare it with `===` and write it as JSON. You cannot add two of them, since `T` might be a boolean.
- Start each type parameter with an uppercase letter and use it in an input or the result. You can have up to eight, as in `<A, B>`.
- Use `T[]` for a list of `T`. A list, a map or a set can also take the place of `T`, as in `Box<string[]>`.
- `main`, routes and enums cannot have type parameters.

## Require fields on a type parameter

Two teas cost 250 cents and two cakes cost 600 cents. The same helper works for both because each has a price. Try [the example](../../examples/priced.blasto) with a source build after 0.8.0.

```blasto
interface Priced {
    cents: u32;
}

interface Tea {
    name: string;
    cents: u32;
}

interface Cake {
    cents: u32;
    slices: u32;
}

/// Count the cost of two items with the same price.
function pair<T extends Priced>(item: T): u32 {
    return item.cents * 2;
}

function main(): void {
    const tea: Tea = { name: "Mint", cents: 125 };
    const cake: Cake = { cents: 300, slices: 4 };
    console.log(pair(tea));
    console.log(pair(cake));
}
```

```output
250
600
```

Read `T extends Priced` as “every item must have the fields in `Priced`.” The compiler checks the names and types at each call. No extra declaration is needed on `Tea` or `Cake`. A helper that returns `T` keeps all the original fields.

Use a visible interface with required fields. A field can be a string, boolean, float, integer or a list of one of those types. Leave out nested lists, optional and nullable fields, type parameters and the names `length` and `size`. This form works on helper type parameters only.

### Add prices from different orders

**Source preview after 0.8.0.** A pickup costs 375 cents and a delivery costs 250 cents. Both have a list of prices. The [order example](../../examples/order-subtotal.blasto) uses one helper for both.

```blasto
interface PricedOrder {
    prices: u32[];
}

function subtotal<T extends PricedOrder>(order: T): u32 {
    const prices = order.prices;
    let total = u32(0);
    for (const price of prices) {
        total += price;
    }
    return total;
}
```

The pickup can also have a counter and the delivery can have a street. Inside `subtotal`, only `prices` is guaranteed. An empty list adds up to zero. A list of `u16` prices fails the check because the helper requires `u32[]`.

## Require a method on a type parameter

Pickup is free and delivery costs 150 cents per box. The same order costs 500 cents for pickup or 800 cents for two boxes. Try [shipping.blasto](../../examples/shipping.blasto) with a source build after 0.8.0.

```blasto
trait Shipping {
    quote(): u32;
}

interface Pickup implements Shipping {
    fee: u32;
}

interface Delivery implements Shipping {
    boxes: u32;
}

function Pickup.quote(item: Pickup): u32 {
    return item.fee;
}

function Delivery.quote(item: Delivery): u32 {
    return item.boxes * 150;
}

/// Add the shipping charge to a price in cents.
function total<T extends Shipping>(item: T, price: u32): u32 {
    return price + item.quote();
}

test(total({ fee: 0 }, 500) === 500);
test(total({ boxes: 2 }, 500) === 800);

function main(): void {
    const pickup: Pickup = { fee: 0 };
    const delivery: Delivery = { boxes: 2 };
    console.log(total(pickup, 500));
    console.log(total(delivery, 500));
}
```

```output
500
800
```

The trait names a calculation. Each interface chooses it with `implements Shipping`. Write a helper named after each interface and method, such as `Pickup.quote`. The record comes first. Each following input and the result must match the types in the trait. A helper with the right name alone does not opt a record in.

In `total`, the bound `T extends Shipping` lets you call `item.quote()` on the parameter `item: T`. The compiler chooses the helper from the input type. A local variable with the same name hides the parameter. In that scope, a call such as `item.quote()` refers to the ordinary namespaced helper. On a concrete record you can call `Pickup.quote(pickup)` directly. Static caller reports include all possible implementations. Coverage counts only the helpers that run.

Keep the trait, interfaces and generic helper private in the entry file. Declare the trait before using it. Each of up to 16 traits can declare one to eight methods. Use a new method name. Each input and the result can be an integer, string, boolean, float, a list of one of those types or a built-in `Option<T>` or `Result<T, E>`. A plain interface can implement one trait. Leave out inheritance, type parameters on that interface and async methods.

### Pass the number of boxes

In [box rates](../../examples/box-rates.blasto), the courier keeps a price per box. One courier can quote two boxes or three. The pickup fee stays the same for either count.

The trait declares `quote(boxes: u32): u32;`. The helper `Delivery.quote(item: Delivery, boxes: u32)` multiplies the rate by the count. Inside `total`, write `item.quote(boxes)`. The call supplies the record for you.

Run `target/release/blasto run examples/box-rates.blasto` with a source build after 0.8.0. For a 500-cent order and delivery at 150 cents per box, the program prints pickup, delivery for two boxes and delivery for three.

```output
500
800
950
```

Give each input a different name. The implementation can use other names but must keep the types in order. Arguments run once, from left to right. Blasto checks every implementation even if the program never calls it.

### Pass a list of parcel weights

In [parcel rates](../../examples/parcel-rates.blasto), the trait declares `quote(weights: u32[]): u32;`. Both `Pickup.quote` and `Delivery.quote` take the record first and the list second. The generic helper calls `method.quote(weights)`.

Run `target/release/blasto run examples/parcel-rates.blasto` with a source build after 0.8.0. Pickup costs 50 cents for any nonempty list. Delivery costs 20 cents per kilogram. For parcels weighing 2 and 3 kilograms, the program prints both fees in cents.

```output
50
100
```

To try an empty order, change the declaration to `const parcels: u32[] = [];`. Both fees become zero. The method can read the list. The caller can change it after the call. Use one list dimension and match the item type exactly. Leave out lists of records, maps, sets and `bytes`. The method can also return a list.

### List the charges on a receipt

Two parcels weigh 2 and 3 kilograms. Pickup costs 50 cents once for the whole order. Delivery costs 20 cents per kilogram for each parcel. Run [the receipt example](../../examples/parcel-fees.blasto) with `target/release/blasto run examples/parcel-fees.blasto` in a source build after 0.8.0. It prints the pickup charges first, then the delivery charges.

```output
[50]
[40,60]
```

In `fees(weights: u32[]): u32[];`, the first pair of brackets marks the weights as a list. The second marks the result as a list of charges. Both implementations return an empty list for an empty order. Inside the generic helper, write `const charges = method.fees(weights);` and then `charges.push(10);` to add 10 cents to one receipt. Other receipts and the original weights stay the same. Keep the same item type and brackets on the trait and its implementations. Nested lists are unsupported.

### Tell free shipping from a missing quote

Pickup is free. Delivery costs 150 cents per box for up to three boxes. A larger order needs pickup. An empty order needs a box before either method can give a quote.

After 0.8.0, use a source build to run [the shipping example](../../examples/shipping-quote.blasto) with `target/release/blasto run examples/shipping-quote.blasto`. It prints the answers for pickup, delivery of three boxes, delivery of four boxes and an empty order.

```output
Free
450 cents
Pickup only
Add a box
```

Use `Option<u32>` when a quote can be missing. `Option.Some(0)` means free and `Option.None` means unavailable. Use `Result<u32, string>` when a quote can fail with a reason. This example needs both, so the trait declares `quote(boxes: u32): Result<Option<u32>, string>;`. Both implementations use exactly that result type. The helper matches the [nested reply](#read-a-choice-inside-another-choice) from `item.quote(boxes)` directly.

### Pass a price to a sign

A price of zero means the tea is free. A missing price means the customer should ask. If the menu failed to load, show the reason.

After 0.8.0, use a source build to run [the price tag](../../examples/price-tag.blasto) with `target/release/blasto run examples/price-tag.blasto`. It prints these four lines.

```output
Tea is free
Tea costs 150 cents
Ask at the counter
Menu offline
```

The trait declares `label(price: Result<Option<u32>, string>): string;`. The helper calls `tag.label(price)`. The board reads the price without consuming it, so another sign can use it too. If the price can be missing but there is no error to report, use `Option<u32>` alone.

Keep the same type arguments in the method declaration and each implementation. A type you declare with the same name takes precedence and cannot serve as the outer choice here. A direct list of choices such as `Option<u32>[]` is unsupported.

A Worker route handler can use these types when declared without `export`. That controls code visibility only. Anyone who can reach the route can still call it. Browser builds require an exported entry point, and exported helpers cannot use these private types.

## Work with bytes

`bytes` holds raw data. Each byte is a number from 0 to 255. The word `Café` has four letters and five bytes.

```blasto
function main(): void {
    const word = Bytes.fromString("Café");
    console.log(word.length);
    console.log(word[0]);
    console.log(Bytes.toHex(word));
}
```

```output
5
67
436166c3a9
```

| Call | Result |
| --- | --- |
| `Bytes.fromString(text)` and `Bytes.toString(data)` | Text to bytes and back. |
| `Bytes.from([72, 105])` | Bytes from a list of `u8` numbers. |
| `Bytes.toHex(data)` and `Bytes.fromHex(text)` | Hex digits. |
| `Bytes.toBase64(data)` and `Bytes.fromBase64(text)` | Standard base64 with `=` at the end. |
| `Bytes.toBase64Url(data)` and `Bytes.fromBase64Url(text)` | Web-safe base64 without `=`. |

`Bytes.toString` and the three calls that read text can fail. Add a fallback after `??` or read the reason in `else`.

```blasto
function main(): void {
    if (const data: bytes = Bytes.fromHex("tea")) {
        console.log(data.length);
    } else (const reason) {
        console.log(reason);
    }
}
```

```output
the text is not valid hex
```

- Read one byte with `data[0]`, copy some with `data.slice(0, 2)`, join with `+` and compare with `===`. A `for...of` loop gives each byte as a `u8`.
- In JSON, bytes are base64 text.
- Joined or encoded data can hold up to 1 MiB.
- `main` cannot take bytes. Pass hex or base64 text and decode it.

To hash or encrypt text, use [`blasto:crypto`](crypto.md).

## Names you already use

`float`, `f64`, `bytes`, `enum`, `type`, `match` and `new` are not reserved. A helper named `float` keeps working and takes the place of the conversion. `Bytes` is reserved before a dot, like `Math` and `JSON`.

Repair tools such as `blasto fix` cannot edit files that use these features yet.
