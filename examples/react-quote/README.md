# Get a lunch quote in React

Choose **Get quote** for two lunches with 50 extra cents. The page shows **Lunch for Guest** and **$10.50**. Enter the sample name Ann, three lunches and 200 extra cents to see **$17.00**. The [Blasto menu](../../tools/http-client/menu.blasto) sets the prices. The [React form](app.tsx) displays the reply. No order or payment is placed.

## Run locally

**Source preview after 0.8.0.** Use Node.js 24.15 or newer, npm, Rust 1.88 or newer, Cargo and a native linker. From the repository root, run these commands in Bash.

```sh
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
cd examples/react-quote
npm ci --ignore-scripts
npm start
```

Open the printed loopback address. Stop both servers with Ctrl+C. The first build may need to download Rust dependencies for the HTTP server. Once the dependencies are cached, set `CARGO_NET_OFFLINE=true` to run offline.

The [local host](server.mjs) serves the bundled page and starts the native menu API on a second loopback port. The compiler checks all five expected routes. The server allows the page’s exact origin for [cross-origin requests](../../docs/language/web.md#allow-a-browser-origin). Anyone with access to those local ports can call these public routes. Use fictional names on a trusted machine.

## Preview a menu change

Try a smaller limit without replacing [menu.ts](menu.ts). After setup, change `extra <= 200` to `extra <= 25` in [menu.blasto](../../tools/http-client/menu.blasto). From `examples/react-quote`, run this command.

```sh
npm run dev
```

Open the printed address. **Extra cents** now starts at 25. Choose **Get quote** for two lunches to see **$10.25**. Enter 26 and the form asks for a value from 0 to 25 before sending a request.

On each start the [preview](dev.mjs) copies the menu and its sibling `.blasto` files into a temporary folder. It generates the v2 client there, type-checks the form, then bundles React and builds the local API from those copies. A change that breaks the form, such as renaming `quote.cents`, stops the preview with a TypeScript error. The checked-in client stays untouched.

Use this with the example's single page and same-folder Blasto imports. Stop with Ctrl+C and restart after edits, or use watch mode below. Restore the 200-cent limit after this exercise. To keep an intentional change, regenerate and review the client as described below. The usual start and test commands still check the checked-in client.

## Reload after a save

Start with the original menu and run this command in `examples/react-quote`.

```sh
npm run dev -- --watch
```

1. Open the printed address. Choose **Get quote** to see **$10.50**.
2. Change `extra <= 200` to `extra <= 25` in [the menu](../../tools/http-client/menu.blasto) and save. The previous form still works while the new API compiles.
3. When the page reloads, choose **Get quote** again. Two lunches now cost **$10.25**. Restore the original limit and save to go back to **$10.50**.

The [watcher](dev.mjs) checks `app.tsx`, `tsconfig.json` and the menu folder's regular `.blasto` files twice a second between builds. Saving an imported price alone also rebuilds the preview. A save during a build gets picked up on the next check. The terminal shows errors. After the first successful start, a failed build keeps the working page and API available. Fix the file and save again.

Try the same change after entering **3** lunches and **80** extra cents. The form keeps **3** lunches. The new limit rules out 80 cents, so the form uses the new default of **25**. Choose **Get quote** to see **$15.25**.

The [watch script](reload.js) keeps valid edits to the two number fields in the current tab's history for one reload. It checks each number against the new form. Unchanged, empty and invalid fields get the new defaults. If the browser cannot save the numbers or a newer build has already replaced the expected one, the defaults apply. The script leaves out names, drink searches, lunch choices and earlier replies. A reload can interrupt pending requests. It never submits the form for you.

The address stays the same. Restart for changes to styles, the HTML page, installed packages or tooling. Stop with Ctrl+C. A build in progress may need to finish before cleanup.

## Find a drink

Type `café` under **Find a drink** and press Enter. The menu returns **Café latte**. Try `tea` for **Mint tea** or `soda` for **No match**. Editing the term clears the answer and cancels any pending search. A search leaves the lunch quote alone.

If your keyboard offers a choice of characters, try typing `ちゃ` and choosing `茶`. While you choose, the field says **Finish typing to search.** The form checks the full text when you finish. For `茶`, you’ll see **3 of 60 UTF-8 bytes**. Select **Search** to send it. The sample menu returns **No match**.

The form calls `checkQueryText('drink', 'term', term)` in the generated client. It shows the UTF-8 byte count and the limit from the menu. One 🍵 takes four bytes. Fifteen fit the current 60-byte limit. Add one letter and the form asks for a shorter search before sending anything. If you paste a tab between `mint` and `tea`, the form asks you to remove it and disables Search. Replace the tab with a space to search again. A blank search stays on the page too. Search terms travel in the URL, so keep private details out.

## Choose a lunch special

Select **Suggest lunch** with both boxes empty for **Chicken rice bowl**. Check **Vegetarian** and try again for **Garden pasta**. Add **Spicy** for **Spicy bean tacos**. Clear **Vegetarian** for **Chilli chicken**. These suggestions leave the price and drink alone.

The [form](app.tsx) reads each box with `FormData.has`. This gives the [generated client](menu.ts) both Boolean values even when a box is unchecked. Spicy alone sends `GET /v2/special?vegetarian=false&spicy=true`. The choices appear in the URL. Use sample choices only.

Changing either box clears the dish and cancels a pending lookup. A late answer cannot replace your next suggestion. If the connection fails, choose **Suggest lunch** again to retry with the same boxes checked.

## Follow a quote

[Version 2](../../spec/examples/menu-api.blastospec) takes the extra cents in the query string and a JSON body with the lunch count and an optional note. A blank name omits the note so Blasto supplies “Guest”. The form asks for 1 through 255 lunches and 0 through 200 extra cents. Editing a field clears the previous quote. **Cancel** stops waiting for a pending quote. The server may have already finished calculating it.

The [generated client](menu.ts) supplies `RequestFor<'quote'>` and `ResponseFor<'quote'>` to TypeScript. It also validates the request and the shape of the reply at runtime. Both `npm start` and `npm test` check for a stale client before compiling the form. After an intentional API change, [regenerate the client](../../tools/http-client/README.md), inspect the diff and retest.

```sh
node ../../tools/http-client/generate.mjs ../../tools/http-client/menu.blasto v2 > menu.ts
git diff -- menu.ts
npm run check
```

The form uses `integerLimits('quote', 'query', 'extra')` for the input’s minimum, maximum and validation message. The generated body limit for `guests` comes from `u8`. The form also requires at least one lunch.

## Cancel a quote with the keyboard

Enter a name and press Enter. While the quote is pending, focus moves to **Cancel**. Press Space to cancel. Your entries stay in the form and focus returns to **Get quote**. Press Enter to try again. The local server often answers too quickly to cancel, so the [test](test.mjs) holds a request open for this check.

If you stay on **Cancel**, focus returns to **Get quote** when the server answers or the request fails. If you move to **Find a drink** while waiting, you can keep typing there when the quote arrives.

## When the menu stops replying

If a request is still waiting after ten seconds, the [form](app.tsx)
asks the browser to stop it and shows **Request timed out. Try again.**
Choose **Get quote**, **Search** or **Suggest lunch** to try again
with your entries. The page never retries on its own.

Each form has its own timer. A slow quote leaves the drink search
and lunch choices alone. If you are still on **Cancel**, focus returns
to **Get quote**. A late answer cannot replace the result of a retry.

The [browser tests](test.mjs) hold all three requests open and advance
the clock. A browser can delay timers in a background tab. Stopping the
request cannot undo a server action. This example only looks up prices
and menu items.

## When a quote is too large

If the menu sends more than 1,024 bytes or damaged text, the form shows **Quote unavailable. Try again.** Your entries stay in place. Choose **Get quote** to try again. The [reply limit](../../tools/http-client/README.md#limit-the-reply-size) applies separately to quotes, drink searches and lunch specials. The [tests](test.mjs) check a reply of exactly 1,024 bytes, one extra space and a broken emoji.

## When the menu is busy

If a server asks you to wait nine seconds, the page shows **Menu busy. Try again in 9 seconds.** It keeps your search or quote so you can try it again. The message reports the wait at the time of the reply. The page leaves the buttons available and never resends the request on its own.

The local menu has no rate limit. The [browser tests](test.mjs) supply HTTP 429 for a search and 503 for a quote. Both use the [generated delay](../../tools/http-client/README.md#tell-someone-when-to-try-again) when available. The server can give a number of seconds or a time to try again. For a time, the browser also needs to see the server's `Date` header. If it cannot read the wait, the page suggests trying later.

## Run the checks

```sh
npx playwright install chromium
npm test
```

To reuse an installed Chromium, skip the install and set `CHROMIUM_PATH` to its executable. The [tests](test.mjs) detect a stale client and a renamed response field. Two temporary menus import a price of 600 cents and cap extra charges at 100 and 25 cents. The preview rejects an extra cent over each limit locally. At the limit two lunches cost $13.00 and $12.25 respectively. Both previews leave `menu.ts` alone.

Chromium uses keyboard input and simulated touch to request real quotes, check the allowed origin, verify omitted and escaped names and reject invalid counts before posting. The test holds requests for cancellation and a late reply. It checks keyboard focus after a retry and a malformed reply.

The tests check that a pasted tab and a control character leave Search disabled and that a valid edit works again. The search checks also regenerate a menu with a four-byte limit. One 🍵 fits. Adding a letter disables the button. One check drops a request and retries the same search. Another holds a request while a second search finishes and checks that the older reply cannot replace the answer.

The special checks use Space and simulated taps to try all four dishes. They drop one request, retry it and hold an older answer until a new dish appears.

To repeat the quote, search, special and limit checks in Firefox and Playwright WebKit, run these commands from the same folder.

```sh
npx playwright install firefox webkit
BLASTO_QUOTE_BROWSER=firefox npm test
BLASTO_QUOTE_BROWSER=webkit npm test
```

If you already have compatible builds, set `FIREFOX_PATH` or `WEBKIT_PATH` and skip the download.

Run `npm run test:watch` for the [watch checks](watch.test.mjs) in Chromium. With all three engines installed, use `BLASTO_QUOTE_BROWSER=chromium,firefox,webkit npm run test:watch`. The test saves a new price, breaks the form's response type during the rebuild, and restores it with a 25-cent limit. Two lunches at the new price of 600 cents then cost **$12.25**. A second tab keeps three lunches and shows **$18.25** after a fresh request. Its previous lunch choice and dish disappear.
