# Preview a restaurant menu in Expo

[Dinner for two at Alder & Ember](../../docs/showcases/steakhouse.md) comes to **$196 tonight** or **$200 tomorrow** before tax and tip. Each guest has an $82 ribeye and one side. Switch from tonight’s $16 asparagus to tomorrow’s $18 mushrooms. The food subtotal changes and the guest count stays the same.

Choose **6 guests** to see tomorrow’s $600 subtotal. Try a changed booking link. **Reserve** disappears until you choose the verified example again. You can still compare prices offline.

This is a local preview for a fictional restaurant. It includes sample hours, prices and an address. Pressing **Reserve** explains the OpenTable handoff without opening a site, saving guest data or booking a table.

## Run the preview

**Source preview after 0.8.0.** Use a source checkout, the Rust host toolchain, Node 24.3 or newer in the 24.x series and npm. The example pins Expo 58.1.5 and React Native 0.88.2. Run these commands from the repository root.

```sh
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
export EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1
cd examples/expo
npm ci --ignore-scripts
npm start
```

Press **w** for a local browser preview. Expo also supports an Android emulator or an iOS simulator with the matching development tools and compatible Expo Go app. The npm install needs network access. The app itself works without a network connection once loaded.

## How Blasto and React Native share the work

The [Blasto program](menu.blasto) prepares six food subtotals for each dinner, from one guest to six. It also evaluates all four combinations of link presence and verification. The [build script](build.mjs) runs its tests and writes the results to a local `menu.json` before Expo starts or exports the app.

The [React Native screen](Restaurant.js) reads that same file on web, iOS and Android. Changing the day, guest count or link dismisses any open booking explanation. On the web, each choice button exposes its state with `aria-pressed`. For example, choosing **Tomorrow** from the initial menu leaves **Tomorrow**, **2 guests** and **Verified** pressed. On Android and iOS the buttons use React Native’s selected state. The sample link controls let you try these situations.

| Link preview | What guests see |
| --- | --- |
| Verified | A Reserve button |
| Changed | No button while the new link awaits review |
| Removed | No button even if an old verification remains |
| Missing | No button when there is no link |

## Change a price while the menu is open

Keep the web preview running with Fast Refresh enabled. In a second terminal at the repository root, start the [watcher](build.mjs) only if you trust the file. It tests and runs a local copy of `menu.blasto` on your computer at startup and after each detected save.

```sh
export BLASTO="$PWD/target/release/blasto"
cd examples/expo
npm run menu:watch
```

1. Wait for `Updated menu.json`. Choose **Tomorrow**, **6 guests** and **Reserve**. Dinner costs **$600**.
2. In [menu.blasto](menu.blasto), change `const mainDollars: u8 = 82;` to `const mainDollars: u8 = 83;` and save. The subtotal becomes **$606**. The [screen](Restaurant.js) keeps your choices and closes the old booking explanation.
3. Undo the edit and save to see **$600** again. Stop the watcher with Ctrl+C.

If a Blasto test fails, the old menu stays open. Fix the file and save again. The [watcher test](watch.test.mjs) also covers a missing file and invalid JSON. The [refresh rules](../../spec/examples/expo-menu.blastospec) cover this single file and the existing menu format. Fast Refresh can lose choices if the page reloads.

For a one-time update, run `npm run menu`. Rebuild exported bundles to include edits. Update the expected values in the [menu tests](test.mjs) and the dinner examples for a permanent price change.

This approach works for a small, fixed set of inputs. Blasto runs on the build computer. The phone reads the results without a WebAssembly runtime or a local API. A live reservation system would still need to verify each current destination and confirm bookings with the provider.

## Open and close the booking preview

With **Verified** selected, focus **Reserve** and press Enter in a browser. The button changes to **Close preview** and reports that it’s expanded. The message explains that no booking was made. Press Space to close it. Focus stays on **Reserve**, which reports that it’s collapsed. The button points to the message with `aria-controls` only while the message is on screen.

On a phone, try the same steps with VoiceOver or TalkBack. Listen for the button’s name and expanded state before and after each double tap. With the message open, choose another party size. Check that the message disappears and **Reserve** is collapsed again. Choose **Missing** and check that the button is gone.

## Check all three exports

From `examples/expo` with `BLASTO` set, run the host checks alone using `npm test`. They check the [dinner examples](../../spec/examples/dinner.blastospec) and compare all 12 prices with each of the four [link states](../../spec/website/growth-reserve.blastospec). The build below runs those checks before exporting to `dist/`. It [checks each Hermes bundle](bundles.mjs) for the restaurant name, both menus, subtotals, hours, link labels and booking preview text.

```sh
npm run build
CHROMIUM_PATH=/usr/bin/chromium npm run test:web
```

Point `CHROMIUM_PATH` at your installed Chromium executable or omit it if Playwright already has its browser installed. The [browser test](web.test.mjs) serves only files from the export, switches the browser offline and tries simulated touch at 320 pixels and keyboard controls at 1024 pixels. It checks the three pressed choices, every food subtotal, booking button availability, expanded state and keyboard focus.

To check the same export in Firefox and Playwright WebKit, use these commands in the same folder.

```sh
npx playwright install firefox webkit
npm run test:web -- firefox
npm run test:web -- webkit
```

For compatible local browser builds, set `FIREFOX_PATH` or `WEBKIT_PATH` and skip the download. Check Safari separately on Apple hardware.

The native exports contain Hermes bytecode. The web export contains JavaScript. A successful export alone does not verify a signed app, simulator, emulator or physical device. No signing credentials, build service, installation on a phone or store publication are part of this example.
