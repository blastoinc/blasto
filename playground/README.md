# Blasto Playground

With Node.js 20+ and Blasto on your PATH, run this from the checkout.

```sh
node playground/server.mjs
```

Open [the playground](http://127.0.0.1:4173/) and click **Run**. Expect `Hello, Blasto!`. Change the greeting, **Check** it and **Test** the example. Switch presets to try another program. Edits last until you reload. Run calls the local entry point even for the API and Worker examples.

**Source preview after 0.8.0.** Try removing the spaces at the start of a line inside a function. Choose **Lint** to find its line number. Choose **Format** to see a copy in Output with the indentation restored. Both leave your draft intact. Copy the result back into the editor to keep it. **Lint** checks layout only. Use **Check** to find type errors.

For all five examples, use the current source build and a native Rust toolchain. Run `cargo build --release --locked` first if needed. The server looks in the Cargo target directory for release and debug builds before trying PATH. Set `BLASTO_BIN` to an absolute path to override it. The first run of a library can download Rust dependencies.

**Only run trusted code.** Programs run with your permissions and environment, including access to files, processes and the network. The server listens on loopback. Keep it private. Each command gets a fresh temporary directory, 10 seconds and 256 KiB of output. The JSON request limit is 32 KiB.

Use `node playground/server.mjs --port 4174` to change ports. Press Ctrl+C to stop.

## Try an expression in a terminal

**Source preview after 0.8.0.** Use the same compiler and Node.js setup as the browser playground. From the repository root, start the [REPL](repl.mjs).

```sh
node playground/repl.mjs
```

Type these lines one at a time.

```text
:def function double(n: u32): u32 { return n * 2; }
:keep const seats = double(3);
seats + 1
```

The last line prints `7`. Use `:show` to see the saved program. Type `:quit` to exit.

### Restore a line you removed

Suppose you removed the line that prints the seat count. Try this in the same terminal.

```text
:clear
:keep const seats = 3;
:keep console.log(seats);
:undo
:show
:redo
:run
```

The preview shows just the seat count inside `main`. Redo restores the print statement. Only `:run` prints `3`.

Each `:undo` removes one saved entry, even when it spans several lines. Use `:redo` once for each entry you want back. Both commands leave the program alone when there is nothing to undo or redo. Saving a new entry or using `:clear` discards the entries you undid. A failed check, a cancelled entry or a temporary calculation leaves them available.

### Find an unused value

Imagine that you saved a seat count and forgot to print it. Try these lines in the terminal session.

```text
:clear
:keep const seats = 3;
:lint --unused
:keep console.log(seats);
:lint --unused
:format
:run
```

The first check points to `seats` on line 2 of `:show`. Saving the print statement clears the finding. The second check reports `No lint issues.` in an interactive terminal. The preview shows the program. Only `:run` prints the answer `3`. A temporary expression such as `seats + 1` does not count as a saved use.

Use `:lint` to check layout alone. For a one-line `:keep`, the REPL adds four spaces inside `main`. For a multiline entry it keeps the spacing you type. Try putting a statement at the left margin inside `main`, then compare `:format` and `:show`. The preview leaves the entry and undo history intact. Both checks follow the [CLI limits](../docs/language/cli.md#format-a-file-and-check-its-layout).

### Terminal commands

| Entry | Effect |
| --- | --- |
| An expression | Compile and run the saved program with one extra print. |
| `:def` followed by a declaration or test | Check and save it above main. |
| `:keep` followed by a statement | Check and save it inside main. Include the semicolon. |
| `:def` or `:keep` alone | Collect several lines. Finish with `:end` or discard with `:cancel`. |
| `:show` or `:format` | Show the saved program or a formatted copy without running it. |
| `:lint` or `:lint --unused` | Check layout, optionally including [unused names](../docs/language/cli.md#find-a-missed-discount). |
| `:test` or `:run` | Run tests or run the saved main function. |
| `:undo` or `:redo` | Remove the last saved entry or restore the last one you undid. |
| `:clear` | Forget all saved and undone entries. |

The REPL saves source in memory. A failed check leaves earlier entries intact. Each run starts a fresh process and repeats all saved statements, including any side effects. Use only trusted local calculations. Undo cannot reverse an earlier run. Standard input is reserved for the session. Use `blasto run` for a program that needs input.

### Recover from a long paste

If a multiline `:def` or `:keep` entry grows past 32 KiB, the [REPL](repl.mjs) reports the problem once. It discards the rest of that entry, including lines that look like commands. Finish with `:end` or `:cancel` to return to the prompt. Try `:show` to check your earlier work. You can still exit with `:quit`.

Each pasted line counts as its UTF-8 bytes plus one newline byte. At `:end`, the whole program must also fit in 32 KiB, including saved entries, indentation and the `main` wrapper.

The terminal uses the same 10-second and 256 KiB output limits as the browser. In a pipe, successful lint is silent. Findings go to standard error. A piped session exits with a failure status if any command fails, even after a later clean check. Run `node --test tests/repl.mjs` from the repository root to check a session.
