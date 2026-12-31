# Check the seating apps in Safari on a Mac

Four guests need one row. Press the right arrow and five need two rows. The default check runs React, Vue, Svelte and Next.js. Use `--more` to check Angular, Astro, SolidJS and Nuxt separately. A missing Wasm file should disable the slider. Restoring the file and reloading should enable it again.

## Build the apps

**Source preview after 0.8.0.** Use a local source build of Blasto, Node.js 24.15 or newer in the 24.x series, npm and a Rust toolchain. From the repository root, run the following in Bash.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
```

Build either group or both. Repeat the appropriate build after editing a starter or the Blasto rule.

```sh
# React, Vue, Svelte and Next.js
(cd examples/frameworks && npm ci --ignore-scripts && npm run build)

# Angular, Astro, SolidJS and Nuxt
(cd examples/web-more && npm ci --ignore-scripts && npm run build)
```

## Run the desktop check

Use a trusted Mac with Safari and Remote Automation already enabled by the owner. Run only one WebDriver session at a time. If the Mac is not ready for automation, leave the settings unchanged and use the [manual checks](../compat/README.md#check-safari-and-physical-devices).

Start a dedicated local driver in one terminal. Keep it running during the check.

```sh
/usr/bin/safaridriver -p 4444
```

In another terminal, start from the repository root. Run the check for each group you built.

```sh
git rev-parse HEAD
sw_vers -productVersion
cd examples/frameworks
# React, Vue, Svelte and Next.js
node safari/check.mjs --safari

# Angular, Astro, SolidJS and Nuxt
node safari/check.mjs --safari --more
```

Record the commit, Mac model, macOS version, Safari version and result for each app. Stop the driver with Ctrl+C when finished. If a check fails, keep the error along with the last successful result.

The [runner](check.mjs) connects only to the W3C WebDriver endpoint at `127.0.0.1:4444`. It requests a fresh macOS Safari session for each app. It sends Right, End and Home to the range control and reads the guest count, label, enabled state and result. Expect 4, 5, 8 and 1 guests in that order. It then serves a Wasm 404 on refresh, checks **Could not load seating.** and a disabled slider, and verifies recovery at four guests. Each app should request Wasm once per load.

The temporary server binds to loopback and reads the built page and static assets from each [default starter](../README.md#check-all-four-apps) or [additional starter](../../web-more/README.md#check-production-builds). For Nuxt it includes the generated JSON payload and build metadata. It never removes the Wasm file. The runner closes each site and requests deletion of its session even on a failed check. It leaves the owner’s driver process running.

## Check the runner without Safari

From `examples/frameworks`, run `node --test safari/test.mjs`. The tests use temporary files and a simulated driver on loopback. They cover both groups, Nuxt assets, missing builds, an unexpected browser, a failed navigation and cleanup. No npm packages or browser builds are required.

Only an actual Safari run verifies Safari. This desktop check leaves iOS, touch input and physical devices to the [device checklist](../compat/README.md#check-safari-and-physical-devices).
