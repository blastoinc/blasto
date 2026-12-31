# Check the seating apps in Safari on a Mac

Four guests need one row. Press the right arrow and five need two rows. The check repeats this change in the production builds of React, Vue, Svelte and Next.js. A missing Wasm file should disable the slider. Restoring the file and reloading should enable it again.

## Run the desktop check

Use a trusted Mac with Safari and Remote Automation already enabled by the owner. Run only one WebDriver session at a time. If the Mac is not ready for automation, leave the settings unchanged and use the [manual checks](../compat/README.md#check-safari-and-physical-devices).

First follow the [starter setup](../README.md#start-one-app) and run `npm run build` in `examples/frameworks`. Rebuild after any change to a starter or the Blasto rule. The check uses Node.js 22.12 or newer and the built-in macOS driver.

Start a dedicated local driver in one terminal. Keep it running during the check.

```sh
/usr/bin/safaridriver -p 4444
```

In another terminal, run the following from the repository root.

```sh
git rev-parse HEAD
sw_vers -productVersion
cd examples/frameworks
node safari/check.mjs --safari
```

Record the commit, Mac model, macOS version, Safari version and result for each app. Stop the driver with Ctrl+C when finished. If a check fails, keep the error along with the last successful result.

The [runner](check.mjs) connects only to the W3C WebDriver endpoint at `127.0.0.1:4444`. It requests a fresh macOS Safari session for each app. It sends Right, End and Home to the range control and reads the guest count, label, enabled state and result. Expect 4, 5, 8 and 1 guests in that order. It then serves a Wasm 404 on refresh, checks **Could not load seating.** and a disabled slider, and verifies recovery at four guests. Each app should request Wasm once per load.

The temporary server binds to loopback and reads only the built page and static assets in `react/dist`, `vue/dist`, `svelte/dist` or `next/out`. It never removes the Wasm file. The runner closes each site and requests deletion of its session even on a failed check. It leaves the owner’s driver process running.

## Check the runner without Safari

From `examples/frameworks`, run `node --test safari/test.mjs`. The tests use temporary files and a simulated driver on loopback. They cover the expected commands, missing builds, an unexpected browser, a failed navigation and cleanup. No npm packages or browser builds are required.

Only an actual Safari run verifies Safari. This desktop check leaves iOS, touch input and physical devices to the [device checklist](../compat/README.md#check-safari-and-physical-devices).
