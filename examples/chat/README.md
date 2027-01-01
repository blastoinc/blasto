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

## Read older notes

Send enough notes to fill the list. Scroll up in Maya’s tab, then send another note from Owen’s tab. Maya can keep reading the same line. **Jump to latest** returns her to the end and follows new notes again. It leaves the draft alone.

With a keyboard, focus **Recent notes** and use Page Up. Press Tab to reach **Jump to latest**, then Enter to return to the list. Scrolling to the end also resumes following new notes.

The room keeps 20 notes. The [page](client.js) uses the first visible note’s ID to find it again after a reconnect. If that note has dropped out, the list starts at the oldest note left. Reloading the page opens at the latest note.

## Keep the room open during a restart

Use Node.js 24.15 or later for this exercise. Stop the first server. In `examples/chat`, build once and create a fresh private folder on a local disk. Run these commands in a shell such as Bash.

```sh
npm run build
mkdir -m 700 history-shared
node server.mjs --shared "$PWD/history-shared" 3131
```

In a second terminal in the same folder, start another copy.

```sh
node server.mjs --shared "$PWD/history-shared" 3132
```

Open [Maya’s tab](http://127.0.0.1:3131/) and [Owen’s tab](http://127.0.0.1:3132/). Choose **Owen** in the second tab. Send **Blue glaze?** as Maya. Begin typing a new draft in her tab. Stop the first server with Ctrl+C. Reply **Yes!** as Owen, then restart the first server with the same command. Maya sees the reply once and keeps her draft.

The [shared history](shared.mjs) keeps up to 20 notes in `studio.sqlite` as unencrypted text. Both servers review the latest note and save changes under a SQLite write lock. A busy or failed save leaves the draft in place. While readers are connected, each server checks for changes every 100 milliseconds and sends the notes each reader missed. A missing or expired ID gets the current snapshot. Leave out the port to let the system choose one.

Use only synthetic data. Keep the folder private to these processes on one machine. Stop both servers before moving or deleting the database. This mode has its own history and cannot be combined with `--save`.

## Try again after a lost reply

Suppose Maya sends **At noon?** and loses her connection before the room confirms it. Owen sees her note and replies **Perfect.** Maya still has her draft. Once connected, she can press **Send** again in the same tab. The room confirms her original note and clears the draft. Owen sees **At noon?** only once.

If the connection stays open but the reply never arrives, the page waits 10 seconds. It then unlocks the draft and reconnects the sender. Incoming notes can still arrive while you wait. A late reply from the old connection cannot clear a new draft.

Adding or removing spaces around **At noon?** still counts as a retry. Changing **At noon?** to **At noon today?** or choosing a different guest starts a new request. The server checks the current draft each time. If a pasted tab causes an error, remove the tab and try again.

## Reload after sending

If a reply goes missing, reload the same tab. Check the room before pressing **Send** again. The [page](client.js) restores the guest and the last submitted note when browser storage is available. It waits for you to decide whether to retry. It never sends a note on reload.

The tab keeps one unconfirmed note, guest and send ID in plain text in `sessionStorage`. Acknowledgment, changing the guest or editing the wording removes that saved copy. The page does not save unsent edits. Use made-up notes only. Closing the tab or blocking storage can lose the copy. With storage blocked you can still retry on the open page.

A retry works while the original note is among the last 20 notes. Stopping a server without saving clears that history. Check the room first because sending again after the note expires can post a new copy.

## How a note travels

1. The [page](client.js) sends a draft, guest name and a random `sendId` over a WebSocket at `/send`. The [Node.js host](server.mjs) accepts only the local page's origin. This is a browser check. A local program can supply the same origin.
2. The [history helper](history.mjs) checks the text format. [Blasto](room.blasto) checks the guest, rejects blank notes and notes over 120 Unicode scalar values, and compares the trimmed text and guest with the previous note. The [build script](build.mjs) uses the [private npm package](../../docs/language/cli.md#share-a-private-npm-package) format. The server loads its Wasm once and starts a fresh instance for each check.
3. With saving on, a file replacement or database commit finishes before the server shares the note. The host sends a server-sent event to each tab at `/events` and returns the note ID to the sender over the socket. Only that acknowledgment clears the draft. After a lost acknowledgment, check the room before sending again.
4. The browser reconnects the WebSocket and the event stream independently. If the stream resumes with a known `Last-Event-ID`, the host sends just the notes after that ID. A new reader or an expired ID gets a snapshot of the last 20 notes. Older messages are gone.

The host saves the optional `sendId` (a lowercase version 4 UUID) with the note. Only the server's note ID appears in the feed. A repeated send ID must match the saved guest and trimmed text. Older files and clients without send IDs still work. Run the same version on both servers to keep retry support.

The [chat rules](../../spec/examples/chat.blastospec) describe the expected behavior. Each connection may send eight messages per one-second window. The server limits a WebSocket message to 2,048 bytes and accepts up to eight sockets and eight event streams. A browser can impose a lower connection limit. These limits apply per server. Writes are synchronous. Accounts, coordination across machines and recovery after disk failure are outside this example.

## Run the host and browser checks

```sh
npm test
npx playwright install chromium
npm run test:browser
```

For an existing Chromium installation, set `CHROMIUM_PATH` to its executable and skip the install. Set `BLASTO` to the absolute path of a source build if it is outside your path.

The [host tests](test.mjs) use real local sockets and event streams. They cover replay, invalid input, connection limits and save failures. The [browser test](browser.mjs) opens two tabs, restarts the server and checks that the draft survives. It also drops a receipt, reloads after another guest replies and checks that no note goes out on reload. The server rejects a tab character and accepts the retry with extra spaces. A second reload leaves the draft empty. Both guests see one copy. The test also holds a reply on an open socket and delivers it during a later send. The new draft stays put until its own reply arrives. These tests use temporary folders. With Node.js 24 or later they also cover two processes competing to send the same note, a locked database and two tabs connected to different servers during a restart.

To repeat the browser checks in Firefox and Playwright WebKit, run these commands in the same folder.

```sh
npx playwright install firefox webkit
BLASTO_CHAT_BROWSER=firefox npm run test:browser
BLASTO_CHAT_BROWSER=webkit npm run test:browser
```

The [browser checks](browser.mjs) read a note on a narrow screen as a wrapped line drops out, reconnect for a new snapshot and try the jump button with a draft in place.

For compatible local builds, set `FIREFOX_PATH` or `WEBKIT_PATH` and skip the download.
