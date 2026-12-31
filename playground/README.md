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

| Entry | Effect |
| --- | --- |
| An expression | Compile and run the saved program with one extra print. |
| `:def` followed by a declaration or test | Check and save it above main. |
| `:keep` followed by a statement | Check and save it inside main. Include the semicolon. |
| `:def` or `:keep` alone | Collect several lines. Finish with `:end` or discard with `:cancel`. |
| `:test` or `:run` | Run tests or run the saved main function. |
| `:undo` or `:clear` | Remove the last saved entry or all entries. |

The REPL saves source in memory. A failed check leaves earlier entries intact. Each run starts a fresh process and repeats all saved statements, including any side effects. Use only trusted local calculations. Undo cannot reverse an earlier run. Standard input is reserved for the session. Use `blasto run` for a program that needs input.

The generated program must fit in 32 KiB. The terminal uses the same 10-second and 256 KiB output limits as the browser. Piped sessions exit with a failure status if a command fails. Run `node --test tests/repl.mjs` from the repository root to check a session.
