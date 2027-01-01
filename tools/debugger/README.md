# Pause a ticket sale

Two tickets cost **10**. Three cost **15**. Stop [the program](tickets.blasto) before each sale, step into the price calculation and check what changes.

**Source preview after 0.8.0.** This local debugger runs a temporary native build of one small, trusted Blasto command. It uses Python 3.10 or newer, Rust and a compiler built from this checkout. No debugger service or extra Python package is required.

## Try a breakpoint

From the repository root, run the following commands.

```sh
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
python3 -I tools/debugger/debug.py tools/debugger/tickets.blasto
```

The debugger pauses **before** line 9 sets the guest count. At the `debug>` prompt, type each command on its own line.

```text
break 11
continue
print guests
step
step
print price
step
print total
continue
print guests
clear 11
continue
```

Line 11 calls `cost`. The first stop shows `guests = 2`. Stepping into the helper takes you to lines 2 and 3, where you can inspect `price = 5`. One more step returns to line 12 with `total = 10`. Continue to see `10` and stop at line 11 again with `guests = 3`. Clear the breakpoint and continue to print `15` and finish.

## Stop once in a loop

To inspect just the first sale, start the [ticket program](tickets.blasto)
again. Enter these commands.

```text
tbreak 11
list
continue
print guests
list
continue
```

The first list marks line 11 with `t`. When the debugger stops there,
`print guests` shows `guests = 2`. The second list shows that the
temporary breakpoint is gone. The final `continue` prints both `10`
and `15` without another pause.

To wait for a particular sale, use `tbreak 11 if guests === 3`. The
debugger removes the breakpoint on the first match, even when stepping.
A step that lands there with two guests leaves it in place. Use
`clear 11` to remove it early. Setting either kind of breakpoint
replaces the previous one on that line.

## Stop only for three guests

Start a fresh session with the same ticket program. The first sale prints
`10` without a pause on line 11. The second sale stops there with
`guests = 3`. Step over the calculation to see `total = 15`.

```text
break 11 if guests === 3
continue
print guests
next
print total
continue
```

The debugger checks which names are visible **before the chosen line runs**.
On line 11 you can use `guests`. To check `total`, choose line 12.
Write spaces around `===`. Equality uses the exact text shown by
`print` for a whole number, Boolean or [quoted string](#stop-for-a-drink-by-name). A string shown
as `"3"` does not match `3`. Use decimal digits with a minus sign for
negative numbers, without extra leading zeros. Values range from the
smallest `i64` to the largest `u64`. Conditions require value inspection.

Use `list` to see each condition. A new breakpoint on the same line
replaces the old one. A rejected change leaves it in place. While running
with `continue`, a matching condition pauses on every visit. Stepping still
stops at its usual lines, even if a condition there is false.

## Compare guests with the seats left

Three guests need a table. The [seat count](seats.blasto) drops from
four to three to two. Pause only when the group no longer fits.

```sh
python3 -I tools/debugger/debug.py tools/debugger/seats.blasto
```

Enter these commands at the debugger prompt.

```text
break 5 if guests > seats
continue
print guests
print seats
continue
```

The first two counts fit. At the pause, `guests = 3` and `seats = 2`.
The last `continue` prints `2 seats fall short` and finishes.

Both names must be visible before line 5 runs. The debugger reads both
values again on each visit. Use `===` or `!==` for two whole numbers,
two Booleans or two strings. Only whole numbers support ordering.
A comparison between names skips mixed kinds and unsupported values
such as lists. Use quotes for a fixed string. For example, `name === menu`
reads two names and `name === "menu"` looks for the word menu.

## Stop when a total differs from 10

Suppose every sale should total 10. To catch a smaller or larger total,
start the [ticket program](tickets.blasto) in a fresh session and enter
these commands.

```text
break 12 if total !== 10
continue
print total
continue
```

The first sale prints 10. The debugger pauses before the second sale
prints and shows `total = 15` when you ask for the value.

Use `!==` with two whole numbers, two Booleans or two strings. In a program that
tracks payments, a condition like `paid !== true` pauses when `paid`
is `false`. A whole number compared with a Boolean never triggers a
pause. A string such as `"false"` also skips a Boolean condition.

## Stop when a sale goes over 10

The first sale costs exactly 10. Let it print and pause before the second
sale prints 15. Start the [ticket program](tickets.blasto) in the debugger
again and enter these commands.

```text
break 12 if total > 10
continue
print total
continue
```

At the pause, `print total` shows `total = 15`. Use `>= 10` to include
the first sale too. To find smaller sales, try `< 15` or `<= 10`.
Put spaces around the operator. The debugger compares whole numbers,
including negatives, in numeric order. A text value such as `"15"`
or a Boolean will never trigger an ordered comparison. Use `===` or `!==`
for Booleans and text. The debugger accepts a single value on the right and runs
no expressions from the prompt.

## Find the order for two teas

Run the debugger on [the tea orders](../../examples/tea-orders.blasto).

```sh
python3 -I tools/debugger/debug.py examples/tea-orders.blasto
```

At the first prompt, enter these commands.

```text
break 6 if count === 2
continue
print name
print count
continue
```

The program prints `Cake 1`. On the next pass it pauses before printing
`Tea 2`. The two print commands show `name = "Tea"` and `count = 2`.
The last continue prints `Tea 2` and finishes.

The key and value appear inside the loop. A name skipped with `_` adds
no variable. In [a numbered list](../../examples/numbered-items.blasto),
try `break 4 if index === 1`, then `continue` and `locals`. The debugger
shows `name = "Jo"` and the full list `["Mia", "Jo", "Lee"]`.
In [the drink menu](../../examples/drink-menu.blasto), line 8 can show
`drink` after a successful lookup. The fallback has no such binding.

## Stop for a drink by name

To find tea even when the count changes, start the
[tea orders](../../examples/tea-orders.blasto) again. This time, check
the name on line 6.

```text
break 6 if name === "Tea"
continue
print count
continue
```

The program prints `Cake 1` and pauses at the tea order. The debugger
shows `count = 2`. The last command lets the program print `Tea 2`.
Use `break 6 if name !== "Cake"` to stop for any other name.

Copy the double quotes and escapes that `print` shows. Use `""` for
empty text, `\n` for a newline and `\"` for a quote inside the name.
Case and spaces matter. For example, `"Mint tea"` and `"Mint  tea"`
are different. The debugger accepts one value. An unfinished quote
or a second value leaves the previous breakpoint in place.

## Step over a call

Start the same session again. This time, skip the calculation for the first sale and inspect it for the second.

```text
break 11
continue
next
print total
continue
step
stack
finish
print total
continue
```

The first `next` runs the calculation and stops on line 12 with `total = 10`. On the second sale, `step` enters the helper. The stack shows the current call first.

```text
#0 cost at line 2
#1 main at line 11
```

Use `finish` to return to line 12 with `total = 15`. A breakpoint inside a helper still stops the program during `next` or `finish`. If there is no later stop in the requested call or its callers, the program runs to the end unless it hits a breakpoint.

## Commands

| Command | Action |
| --- | --- |
| `list` | Show available lines. `>` marks the current line and `*` marks regular breakpoints and `t` marks temporary ones. |
| `break N` or `b N` | Stop every time execution reaches line N. |
| `break N if NAME === VALUE` | Stop when the displayed value matches. The short form starts with `b`. |
| `break N if NAME !== VALUE` | Stop when two whole numbers, two Booleans or two strings differ. |
| `break N if NAME > VALUE` | Stop above a whole number. Use `<`, `<=` or `>=` for other limits. |
| `break N if NAME > OTHER` | Compare two visible names. The same six operators work with names. |
| `tbreak N` | Stop once on line N. Add any of the conditions above to wait for the first match. |
| `clear N` | Remove either kind of breakpoint. |
| `step` or `s` | Run to the next available line, including inside called helpers. |
| `next` or `n` | Run to the next stop in this call or one of its callers. |
| `finish` or `f` | Leave this call and pause at the next stop in a caller. |
| `stack` | Show active named calls and the last available line reached in each. |
| `continue` or `c` | Run to the next breakpoint or the end. |
| `locals` or `print NAME` | Read visible values in the current function. |
| `quit` or `q` | Exit immediately. Closing standard input also ends the session. |

Use `python3 -I tools/debugger/debug.py path/to/main.blasto -- Eva 2` to pass two arguments to your program. The debugger uses standard input for commands and standard error for prompts. Your program keeps standard output. Treat the source, arguments and displayed values as private.

## Which lines can stop?

Write one statement per line inside braces. A breakpoint at a loop header runs once as the loop starts. Choose a line in its body to stop on each pass. Use `list` to see exact locations. Comments, tests, continuations and some unbraced statements have no stop. Put the body of a one-line function on separate lines before debugging.

The [driver](debug.py) checks a snapshot with Blasto and uses [Rust emission](../../docs/language/cli.md) to locate statement boundaries. It asks the compiler to translate a temporary copy with a unique marker before one candidate line at a time. A location qualifies only if removing the emitted marker gives the original output, apart from arithmetic error coordinates. The driver discards each probe. It adds [pause calls](pause.rs) to the original generated Rust without adding lines inside the program. The native build keeps overflow checks and the original arithmetic error locations. The input file stays untouched.

The driver recognizes ordinary parameters, local declarations, loop variables and successful optional lookups from the compiler's current output. Rust checks each read-only borrow. Values use Rust's debug display. Growable lists show their items. If a type cannot be displayed or a binding cannot be borrowed, run with `--no-values` before the filename. You can inspect values only in the current call. The debugger cannot evaluate expressions or edit variables.

The stack follows `main` and named Blasto helpers, including recursive calls. A caller shows its last available stop, which can precede a multiline call. A caller with no previous stop shows its name alone with a note. Inline callbacks share the enclosing frame. The driver uses a fresh number for each call, so returning into a second helper on the same line does not confuse it with the first.

Each candidate needs another compiler invocation. Use files of up to 256 lines and 65,536 characters. The preview conservatively rejects `@` and the words `import`, `rust`, `stdin`, `async`, `Task`, `parallelMap` and `debugProbeLine` anywhere in the file, including comments and strings. Keep imports, attributes, asynchronous work, background threads, standard input and Rust blocks out of this example. The debugger runs trusted code with your permissions.

## Run the checks

With `BLASTO` set as above, run `python3 -I tools/debugger/test.py -v`. The [checks](test.py) drive the actual native command loop. They compare normal output and overflow locations, check nested scopes, repeated stops, recursive calls and conditional breakpoints during stepping, quit before printing, and reject unsupported programs. See the [debugger rules](../../spec/examples/native-debugger.blastospec) for value inspection.
