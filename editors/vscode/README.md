# Blasto for VS Code and Cursor

Open a `.blasto` file to see highlighted code. Hover over a function, start typing its name for completions or press F12 on a call to find its definition. Open the Problems panel to see diagnostics. BlastoSpec files (`.blastospec`) get JSON highlighting and diagnostics only. The server checks specs up to 64 KiB. A server built after 0.8.0 also checks version 5 service specs up to 256 KiB. It marks syntax errors inline and reports schema errors at the start of the file.

With a source build after 0.8.0, open [the sensor warning](../../examples/iot-monitor/warning.blasto). Change `return 2;` to `return 256;`. Look in **Problems** for the [range error](../../docs/language/cli.md#see-errors-as-you-type) on `256`. Undo the edit to clear it.

With a source build after 0.8.0, follow an error on an import to the file, line and column shown in **Problems**. If two imports reach the same broken helper, the editor marks the first one. Fix the local helper and the [diagnostics](../../docs/language/cli.md#see-errors-as-you-type) in open files that import it update automatically. Try this in the [pickup example](../../examples/calendar-money/main.blasto) before saving your changes.

With a source build after 0.8.0, open [the market prices](../../examples/market/prices.blasto). Choose **Go to Symbol in Editor** and select `subtotal`. The Outline view also lists `Order` and `pickup`. Change the name of `pickup` and watch the list update before you save. The outline shows top-level declarations in the current file up to 1 MiB.

## See the next input

With a CLI built from source after 0.8.0, open the [bakery](../../examples/jobs/bakery.blasto) and find `replace(saved, extend(job, now))`. Place the cursor just after `extend(job,` and choose **Trigger Parameter Hints**. Look for `due: u64`. Move just past the closing parenthesis of `extend` and try again. The outer call expects `job: Job`.

Typing `(` or `,` also asks for a [hint](../../docs/language/cli.md#see-the-next-input). The editor can show it before you finish a call.

Try both inputs of `names.with(-1, name)` in [the guest list](../../examples/change-guest.blasto). The [method hint](../../docs/language/cli.md#check-a-method-input) starts at `i64` for the position and moves to `string` for the new name.

In [parcel rates](../../examples/parcel-rates.blasto), try the command after `method.quote(`. The hint shows `weights: u32[]` from the `Shipping` trait. In [the price tag](../../examples/price-tag.blasto), the hint after `tag.label(` highlights the whole `price: Result<Option<u32>, string>` input.

The same command works for [standard library calls](../../docs/language/cli.md#check-a-library-input). Try it after `join("cafe",` in [the menu path](../../examples/docs/path.blasto). It highlights `child: string` even when you give `join` a different name in the import.

## When another tool updates a helper

With the source extension and a CLI built after 0.8.0, open a copy of [the market folder](../../examples/market/README.md) in a trusted workspace. Keep [main.blasto](../../examples/market/main.blasto) open. If another tool removes the closed [price helper](../../examples/market/prices.blasto), **Problems** shows the missing import. Restoring the helper clears the error without reopening the program.

The extension watches workspace `.blasto` files. If you have the helper open, Blasto uses the text in the editor. A file outside the workspace or excluded by your editor's watcher may need a manual recheck. Edit or reopen the importing file in that case.

## Install the source preview

Use a trusted checkout and a desktop editor compatible with VS Code 1.82 or later. The extension needs a local Blasto build with the `lsp` command. The VSIX includes the language client. Build the compiler separately from the repository root with Rust, Node.js 22 and npm installed.

```sh
cargo build --release --locked
target/release/blasto --version
target/release/blasto --help
cd editors/vscode
npm ci
npx --yes @vscode/vsce@3.6.2 package --out blasto.vsix
```

In VS Code or Cursor, run **Extensions: Install from VSIX...** in the Command Palette and select `editors/vscode/blasto.vsix`. Alternatively, from the extension directory, run `code --install-extension blasto.vsix` or `cursor --install-extension blasto.vsix`.

In User Settings, set `blasto.executablePath` to the absolute path of the executable you just built. On Windows use `blasto.exe`. For example, on Linux your settings JSON might contain

```json
{
  "blasto.executablePath": "/home/sam/blasto/target/release/blasto"
}
```

The default is `blasto` on the editor's PATH. Run **Developer: Reload Window** after changing the setting. Open `examples/market/main.blasto` and try F12 on a call to `apples`.

## Test the extension in VS Code

Use a trusted source checkout on a Linux desktop. Build the release CLI as above and install the pinned client with `npm ci --ignore-scripts` in this directory. From the repository root, give the [test runner](../../tests/vscode.mjs) the desktop executable from an extracted VS Code build and the Blasto executable.

```sh
node tests/vscode.mjs /path/to/VSCode-linux-x64/code target/release/blasto
```

The runner opens a temporary profile with copies of eight examples. It removes that folder after the editor exits. The [extension test](../../tests/vscode-host.cjs) restores `trim` in [the drink search](../../examples/menu-search.blasto), checks the error disappears, then finds and renames the local counter in [the guest list](../../examples/guests.blasto). It checks the four uses of `Shipping`, including its declaration, and both implementing interfaces. It checks that each `quote` in [parcel rates](../../examples/parcel-rates.blasto) finds the same four locations. From the signature and call, it also finds the two implementations. It checks completion, hover and definitions in [the ticket reply](../../examples/nested-ticket.blasto), then misspells each field and applies the suggested Quick Fix. It checks the original text returns and the fix disappears. It checks [parameter hints](#see-the-next-input) at `method.quote(`, at both inputs of `with`, at five positions in the bakery and before and after renaming the path import. It also changes the available count in the bakery to 256, checks the editor marks all three digits and restores 0 to clear the error. Finally it adds the missing price helper to [the market](../../examples/market/main.blasto) and checks the imported input after the error clears. A successful run prints the editor version and the checks that passed.

### Check a local VSIX

To check what the package includes, build `editors/vscode/blasto.vsix` with the steps under [Install the source preview](#install-the-source-preview). Only test a trusted local build. From the repository root, run the same checks with the package path at the end.

```sh
node tests/vscode.mjs /path/to/VSCode-linux-x64/code target/release/blasto editors/vscode/blasto.vsix
```

The [runner](../../tests/vscode.mjs) calls the `bin/code` installer next to the desktop executable. It installs the VSIX in an empty temporary extensions folder. The development host loads those installed files. The [test](../../tests/vscode-host.cjs) checks the loaded path before asking for completions. A successful run prints `Installed VSIX` and the test result. Your normal editor profile stays separate.

The checks use VS Code commands and the extension API. Try the steps below to check the keyboard shortcuts and the views in your editor.

## Find the price of an item

With a server built after 0.8.0, open [the market calculation](../../examples/market/prices.blasto). Place the cursor just after the dot in `order.unitCents` and request completions. The editor offers `unitCents` and `quantity`. Hover over either field to see its type. **Go to Definition** takes you to that field inside `Order`.

In the [worksheet](../../examples/desktop-sheet/order.blasto), try the same steps on `item.cents` inside the loop. The input is `items: Item[]`, so each row offers `bunches` and `cents`.

In [the drink menu](../../examples/drink-menu.blasto), find the loop over `menu.values()`. Type `cup.` to see `name` and `cents`. Hover over `cents` to see its type or press F12 to jump to the field in `Drink`.

In [the library report](../../examples/job_101.blasto), find `const loan = loans[index];`. On the next line, request completions after `loan.` to see `title`, `dueDay` and `returned` from the `Loan` interface. Try the same thing in `loans.map(loan => loan.dueDay)`. In [the price lookup](../../examples/job_010.blasto), hover over `row.item` in the search and `price.cents` in the success block. Each field links to its declaration in `Price`.

Try **Go to Definition** on `seat` inside the repeated seat message in [the ticket check](../../examples/job_047.blasto). It takes you to `seat: u32` in the first line.

In [the ticket reply](../../examples/nested-ticket.blasto), put the cursor after the dot in `ticket.seats` and press Ctrl+Space. Look for `seats: u32`. Hover over `seats` in the message to see the same type. Press F12 on `reason` in the error case to find the field in `Problem`.

In the same message, change `ticket.seats` to `ticket.saets`. The editor underlines only `saets`. Place the cursor on the underline and press Ctrl+. to open **Quick Fix**. Choose **Change field to `seats`**. Only this occurrence changes. The underline clears without saving. Try the same steps with `problem.reson` and `problem.reason`.

In [the seat reply](../../examples/seat-reply.blasto), press F12 on `row` in `seats.map(seat => seat.row)`. It opens the field in `Seat`. Press F12 on `reason` in the other case to see the field in `Problem`.

In [the ticket reader](../../examples/read-ticket.blasto), try the same lookup inside the `if` branch. The ticket is available there after a successful read.

## Complete a name after a dot

With a server built after 0.8.0, type `Math.` to see math helpers. In [the ticket example](../../examples/match-guards.blasto), try `Ticket.` to choose between `Group` and `Cancelled`. Selecting `Group` keeps the existing prefix. Supply the group size yourself. See [editor limits](../../docs/language/cli.md#see-errors-as-you-type).

Open [the drink search](../../examples/menu-search.blasto). Delete `trim` from `term.trim()`, leave the parentheses in place and request completions after the dot. Choose `trim` and hover over it to see `trim(): string`. The list also includes `length`, which takes no parentheses.

Open [the price example](../../examples/priced.blasto). Inside `pair`, complete `item.` and choose `cents`. Press F12 on `cents` to find the field in `Priced`. Tea and cake both have a price. Only cake has `slices`, so the helper cannot rely on it. See [required fields](../../docs/language/types.md#require-fields-on-a-type-parameter).

In [parcel rates](../../examples/parcel-rates.blasto), try `method.` inside `shippingFee`. Choose `quote` and hover over it to see the list of weights it takes. Press F12 on `quote` to reach its declaration in `Shipping`. To see how a particular fee is calculated, open `Pickup.quote` or `Delivery.quote` in the same file.

In [the seat finder](../../examples/available-rows.blasto), request completions just after `seats.` in `frontRow`. Choose `findIndex`. Hover over the name to see what to do when no row has two free seats. Try `findLastIndex` to start at the back. For an exact match, try `stops.` in [the bus route](../../examples/last-stop.blasto) and choose `lastIndexOf`.

In [the tea orders](../../examples/tea-orders.blasto), put the cursor just after the dot in `orders.set("Tea", 2)`. Choose `set` to replace just the method name. Hover over `entries` to see the key and value types in the loop. The [editor guide](../../docs/language/cli.md#see-errors-as-you-type) explains which maps have suggestions.

In [the packing list](../../examples/pack-a-bag.blasto), request completions just after `bag.` in `bag.isDisjointFrom(skip)`. Hover over `isDisjointFrom` to see why the bag must have nothing in common with the list of items to leave out. A function input offers only the Set operations that leave it unchanged.

## Find calls and rename a helper or a variable

With a server built from source after 0.8.0, open [the guest list](../../examples/guests.blasto). Put the cursor on `count` in `function count`. Press Shift+F12 to see where it is called. Press F2 and try `countGuests`. The three tests and the call in `main` change along with the declaration. The local variable named `count` in `guests` stays the same.

In [parcel rates](../../examples/parcel-rates.blasto), put the cursor on `Shipping` in `T extends Shipping`. Press F12 to find the trait. Press Shift+F12 to see the declaration, two `implements` lines and the bound on `T`. Choose **Go to Implementations** to open the `Pickup` and `Delivery` interfaces. The editor uses the open text, so you can check a change before saving.

In [parcel rates](../../examples/parcel-rates.blasto), press Shift+F12 on `quote` in `method.quote(weights)`. You should see the signature in `Shipping`, the methods for `Pickup` and `Delivery`, and the call in `shippingFee`. Select `Pickup` in `Pickup.quote` to look up just that helper. Rename stays unavailable for trait methods.

To see how the prices differ, choose **Go to Implementations** on `quote` in the [shipping rule](../../examples/parcel-rates.blasto) or the call inside `shippingFee`. Open `Pickup.quote` to see the flat fee or `Delivery.quote` to see the charge by weight. On a direct call such as `Pickup.quote(pickup, parcels)`, use **Go to Definition**.

Now place the cursor on the second `count` in `count = count + 1;`. Press F12 to jump to `let count = 0;`. Shift+F12 finds the local counter's reads and writes. Press F2 and change the counter to `total`. You should see four edits. The helper and its calls keep their names. In [the waiting list](../../examples/waiting-list.blasto), try the same commands on each `guest`. The two successful reads and the loop each introduce a different guest.

In [the packing slip](../../examples/job_021.blasto), put the cursor on `lines` in `{% for line in lines %}`. Press F12 to jump to the empty list. Shift+F12 also finds the call to `lines.push`. Press F2 and enter `rows`. The list, the call to `lines.push` and the loop change together. To rename the item too, press F2 on `line` inside `{{ line }}` and enter `entry`. The item in the loop header changes with it.

In [the menu](../../examples/job_067.blasto), press F2 on `sides` in `main` and try `extras`. The list and three calls change. The input of `menu` keeps its name. To rename that input separately, press F2 on `sides` inside `{% for item in sides %}` and try `sideDishes`. Press Shift+F12 on the first loop’s `item`. You should see just the loop header and its list entry. Press F2 and try `side`. The drink loop and the main dish keep their names.

Open each app’s entry file to find references to an exported function. The search follows its imports, including closed files. It uses unsaved edits and skips projects it cannot map. Rename works on local `let` and `const` statements and plain private helpers in entry files. Review the [editor limits](../../docs/language/cli.md#see-errors-as-you-type) and run your tests after applying an edit.

## How it works

In a trusted workspace, opening either file type starts `blasto lsp` over standard input and output. The client sends the full text of open files on changes, including unsaved edits. The server advertises the available features. If the server fails to start, check that the configured executable lists `lsp` in its help and look for Blasto in the Output panel.
