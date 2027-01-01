# Open a little stationery shop

Add one pocket notebook and two rolls of paper tape. The cart should total **$19.50**. Select **Place demo order** to save a receipt. Reload the page to see the same receipt, or choose **Shop again** to start another cart.

**Local demo, source preview after 0.8.0.** Every item and order is fictional. No payments, accounts, personal details or external services are involved. Anyone on this computer can view the receipts and order the remaining items. Keep the server on the loopback address.

## Try the shop

Use Rust with Cargo and Node.js 24.15 or newer. From the repository root, run these commands.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
export PATH="$PWD/target/release:$PATH"
cd examples/local-shop
npm ci --ignore-scripts
npm start
```

Open <http://127.0.0.1:3133/>. Use **+** or **−** to change a quantity. Removing the last piece removes the line. Each new shop has three notebooks, five pencil sets and four rolls of tape.

Try adding the last notebook in two tabs before placing either order. The first tab gets the notebook. When the second tab tries to order it, the shop shows the new stock and keeps the cart editable. Remove the notebook and pick another item.

If the page cannot load the shop or a saved receipt, choose **Try again**. This keeps the receipt address and retries loading the page data. It sends no order. If a confirmation is still missing, choose **Retry same order** to check that order. If the receipt number is wrong, check the address or use the **Dot & Line** link to open the shop.

Stop the server with Ctrl+C. Stock and receipts stay in `data/shop.sqlite`. Restart the shop and open the saved address for a receipt, such as `http://127.0.0.1:3133/#receipt-1`. To start over, stop the server, close the demo tabs and move the whole `data` directory aside. The next start creates a fresh shop.

## Return to your cart

Add one notebook and two rolls of tape. Reload the same tab before placing the order. The cart still shows **$19.50** and you can edit it. Reloading sends no order. If another tab bought the last notebook, remove the notebook before checking out.

The [browser](client.js) saves only the three quantities for a draft. It reads stock again and uses the current prices. An invalid draft opens as an empty cart. If a change cannot be saved, keep the page open. Closing the tab can lose a draft. Duplicating a tab can copy its starting list.

If the [pricing rules](shop.blasto), stock or receipt stop downloading, the shop offers **Try again**. The [client](client.js) passes an [eight-second signal](../../docs/language/cli.md#cancel-a-wasm-load) to the generated loader. Each read includes the response body. If compilation is already running, the loader waits for it to finish and discards the result on timeout. A background tab may take longer. Retrying reads the data again and keeps your saved cart. It sends no order.

A pending order takes priority over a draft. Use **Retry same order** to check the original order. A successful checkout clears the draft. If you open an older receipt while shopping, **Shop again** returns to the unfinished cart.

## Check a receipt before clearing the cart

One notebook and two rolls of tape cost **$19.50**. If the lines add up to $19.50 but the reply says $19.51, the shop keeps your cart. Choose **Retry same order**. If the server already saved it, the retry brings back the original receipt without taking any more stock. You can reload this tab before retrying.

[Blasto](shop.blasto) checks each quantity times the saved unit price and adds the lines in whole cents. The [browser](client.js) checks the order key, the stock and the quantities in catalog order. A new receipt must also match the current titles and prices. A saved receipt keeps the titles and prices from checkout. When you open a saved receipt, its number must match the address. **Try again** repeats the read only.

These checks catch inconsistent replies in a trusted local demo. They cannot prove that a consistent receipt is authentic. The key identifies a retry and stays out of the receipt address and saved receipt reads.

## Finish checkout after a tab error

If the shop saved the order but the browser could not update the tab,
the receipt stays on screen. Choose **Retry tab update**. This finishes
saving the receipt address and clearing the draft and pending request.
It sends no order. When **Shop again** appears, you can start a new cart.

If the shop declined the order, the same button keeps the reason in view.
After the tab update, remove any unavailable items from the original cart.

Keep the tab open while retrying. A reload can lose the answer even when
the tab still has the pending request. In that case **Retry same order**
sends the original key and counts. The [shop](server.mjs) returns any
receipt it already saved for that request without taking more stock.

## Follow an order

1. [Blasto](shop.blasto) defines the products, checks quantities and calculates each line and the total in integer cents. The [build script](build.mjs) compiles these rules into one WebAssembly module. The browser and server each load the same module.
2. The [browser](client.js) previews the cart. At checkout it saves the three counts and a new random order key in tab storage before sending them. Editing pauses until the server confirms or rejects the order.
3. The [Node.js host](server.mjs) accepts a same-origin JSON request of at most 512 bytes. It starts a SQLite write transaction, reads current stock and calls Blasto. The generated binding checks the exact cart fields and integer ranges. The server calculates its own prices.
4. A successful order records quantities, titles, unit prices, line totals and the total at checkout. The receipt and stock deduction commit together. A unique order key prevents duplicate receipts. Changing the contents of a completed order and reusing its key fails.
5. If the reply is lost, press **Retry same order** in that tab. Even after a reload this button resends the original request. The server returns the same receipt without taking more stock. Keep the tab open until confirmed. Closing it can lose the retry key.

The [shop rules](shop.blastospec) describe the local API. This small demo uses synchronous database calls, a fixed catalog and a single currency. It has no shipping, refunds, restocking, access control or customer records.

## Verify locally

From this folder, run the following checks after installing the dependencies. To reuse an installed Chromium, set `CHROMIUM_PATH` to its executable and skip the download. Set `BLASTO` to an absolute compiler path for npm scripts if needed.

```sh
blasto spec check shop.blastospec
blasto check shop.blasto
blasto test shop.blasto
blasto test shop.blasto --target wasm32-wasip1
npx playwright install chromium
npm test
```

The [host tests](test.mjs) run against temporary databases and local ports. They cover invalid requests, competing orders, duplicate submissions, rollback and restart. The [browser checks](browser.mjs) use Chromium with its sandbox enabled by default. To add Firefox and Playwright WebKit, run these commands in Bash. The optional `FIREFOX_PATH` and `WEBKIT_PATH` overrides need builds that match Playwright.

```sh
npx playwright install chromium firefox webkit
BLASTO_TEST_BROWSERS=chromium,firefox,webkit npm test
```

Each browser opens a desktop and a phone-sized page. The test interrupts the rules download, holds a second download open while a $39.75 draft is waiting, loses a confirmation after the order is saved and interrupts the stock check after a reload. It recovers the same pending order, reopens the receipt after two failed reads and checks a stale cart. The phone-sized page uses simulated touch. The tests leave the demo database untouched.

The [draft checks](browser.mjs) reload before checkout, after a stock rejection and after removing the last item. They also try damaged data, an extra price field, an impossible quantity and a failed storage write.

The [receipt checks](browser.mjs) change ten replies to the same order. A reload and manual retry recover one receipt. The tests also try a different receipt number, a wrong total and an older price.

The [checkout checks](browser.mjs) interrupt both the first tab update
and a manual retry. They count requests across two saved orders and one
declined order. They also check that each saved order opens the correct
receipt on reload and the declined order keeps its cart.
