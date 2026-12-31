# Share studio notes between two tabs

Maya asks “Blue glaze?” in one tab. Owen sees it in another and replies “Yes!” Both tabs update without reloading. If Maya sends the same note twice in a row, the second copy stays in her draft.

**Local demo, source preview after 0.8.0.** All messages are plain text. The two names are pretend guests. Anyone on this computer can use either name and read the room. Use made-up notes only. Keep this example on the loopback interface.

## Try it

Use Node.js 22.12 or newer, npm and Rust. In a terminal at the top of the checkout, run the following commands.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/chat
npm ci --ignore-scripts
blasto test room.blasto
npm start
```

The five Blasto tests should pass. Open [the room](http://127.0.0.1:3131/) twice and choose **Owen** in the second tab. Wait for **Connected** before sending a note. Try sending `<b>Blue</b>` to see the tags as text. Press Ctrl+C to stop the server.

By default, stopping the server clears the room. To keep up to 20 recent notes between runs, use `npm start -- --save` in this folder. Leave both tabs open, stop the server and start again with the same option. Drafts stay in the open tabs. The server saves accepted messages as unencrypted text in the ignored `history/notes.json`. Run one server per folder. Stop it before moving or removing the file. A broken file stops startup.

## How a note travels

1. The [page](client.js) sends a draft and guest name over a WebSocket at `/send`. The [Node.js host](server.mjs) accepts only the local page's origin. This is a browser check. A local program can supply the same origin.
2. The [history helper](history.mjs) checks the text format. [Blasto](room.blasto) checks the guest, rejects blank notes and notes over 120 Unicode scalar values, and compares the trimmed text and guest with the previous note. The [build script](build.mjs) uses the [private npm package](../../docs/language/cli.md#share-a-private-npm-package) format. The server loads its Wasm once and starts a fresh instance for each check.
3. With saving on, a local file replacement finishes before the server shares the note. The host sends a server-sent event to each tab at `/events` and returns the note ID to the sender over the socket. Only that acknowledgment clears the draft. After a lost acknowledgment, check the room before sending again.
4. The browser reconnects the WebSocket and the event stream independently. If the stream resumes with a known `Last-Event-ID`, the host sends just the notes after that ID. A new reader or an expired ID gets a snapshot of the last 20 notes. Older messages are gone.

The [chat rules](../../spec/examples/chat.blastospec) describe the expected behavior. Each connection may send eight messages per one-second window. The server limits a WebSocket message to 2,048 bytes and accepts up to eight sockets and eight event streams. A browser can impose a lower connection limit. This single-process example uses synchronous local writes and has no account checks, cross-process coordination or crash recovery guarantee.

## Run the host and browser checks

```sh
npm test
npx playwright install chromium
npm run test:browser
```

For an existing Chromium installation, set `CHROMIUM_PATH` to its executable and skip the install. Set `BLASTO` to the absolute path of a source build if it is outside your path.

The [host tests](test.mjs) use real local sockets and event streams. They cover replay, invalid input, connection limits and save failures. The [browser test](browser.mjs) opens two tabs, restarts the server, adds another message and checks that the draft survives and each note appears once. These tests use temporary folders.
