# Import a package

**Source preview.** A shop keeps the price of one bag in its own program. A shared package can hold that calculation so another program can use it too.

Save a package with `src/lib.blasto`:

```blasto
export function price(): u32 {
    return 6;
}
```

In your program, import the name:

```blasto
import { price } from "pkg:acme/prices@v1";

function main(): void {
    console.log(price());
}
```

```output
6
```

The path starts with `pkg:`. `acme` is the owner, `prices` is the repo and `v1` is the version. Blasto downloads the package once, saves the exact commit in `blasto.lock` and reuses that copy later. A second build can work offline.

`blasto:stripe` still means the Stripe module that comes with the compiler. A package named `pkg:org/stripe@v1` is a different import. One never silently replaces the other.

From the repository root, build the preview. For a local trial, put a git copy of the package in a mirror folder:

```sh
cargo build --release --locked
BLASTO_PKG_MIRROR=/path/to/mirror target/release/blasto run main.blasto
```

The last command prints `6`.

- Use letters, digits, `_` and `-` in the owner and repo. Add a version, tag, branch or commit after `@`.
- Add a subpath to load one file, as in `"pkg:acme/shop/prices@v1"`.
- Keep `main`, tests and routes in your entry file. The package is a library.
- A file in the package can import `./tax.blasto` from the same package, and it can import `blasto:` modules. It cannot leave the package folder.
- The same package builds as a native program and as a Cloudflare Worker when it uses Worker-safe modules.
- Set `BLASTO_PKG_CACHE` or `--pkg-cache` to choose the cache folder. Use `--pkg-offline` or `BLASTO_PKG_OFFLINE=1` to refuse a download.
- Parent paths, names that start with `-` and unknown versions are errors. The error does not repeat a rejected path.

## Keep dependency versions fixed

**Source preview after 0.8.0.** Check the imported names and source, run `blasto check main.blasto` once and review the new pins in `blasto.lock`. Commit that file with the project. A clean checkout can restore a missing package at the recorded commit.

```sh
blasto check main.blasto --pkg-locked
blasto run main.blasto --pkg-locked --pkg-offline
```

With the example above and access to the package mirror, the check succeeds and the run prints `6`. Use the same cache for both commands.

| Flag | Missing pin | Missing package in the cache |
| --- | --- | --- |
| No flag | Resolve and pin the requested version | Fetch the pinned commit if present |
| `--pkg-locked` | Stop before resolving that import | Restore the pinned commit and verify its contents |
| `--pkg-offline` | Stop | Stop |

The lock applies to each `pkg:` path, including imports in other files. A new subpath needs its own pin. The compiler leaves unused pins alone. A project with no package imports needs no lockfile. These flags apply to Blasto packages. Rust dependencies have separate build settings.

Keep prompt generation, automated repairs and live hotfixes to single-file programs.

## See which packages a program uses

**Source preview after 0.8.0.** To find the exact version of the price helper in the shop, use the same cache and project as above.

```sh
blasto packages main.blasto
blasto packages main.blasto --json
```

The first command prints one line with `pkg:acme/prices@v1`, the full commit ID from your mirror and `src/lib.blasto`. The JSON report has `ok` set to true and a `packages` object. Look up the import in that object to read its `commit`, `entry` and `sha256` content hash.

The list follows imports through local files and packages. Each `pkg:` path appears once in alphabetical order. Two paths into the same package have separate pins. The list skips unused pins, standard modules and Rust crates. Omit the file to start at `src/main.blasto`. Use `--pkg-cache` to choose a different cache folder.

The command reads local files and checks the cached contents against the lockfile. It never downloads packages, changes pins, compiles or runs the program. A missing pin, changed cache or unreadable import stops the report before it prints a list. Review the import before restoring a missing package. Run `blasto check` separately to check types and exported names.

## Find out why a package is used

**Source preview after 0.8.0.** A shop uses the prices package, but you cannot find it in the main file. To see which import brings it in, copy the full package name from the list above.

```sh
blasto packages main.blasto --why pkg:acme/prices@v1
```

For the first example on this page, the answer is just `pkg:acme/prices@v1`. That file imports prices directly.

Now suppose the main file imports `./order.blasto`. That file uses the orders package, which in turn imports prices. The [offline shop test](../../tests/packages.rs) checks this answer.

```text
./order.blasto -> pkg:acme/orders@v1 -> pkg:acme/prices@v1
```

Read from left to right, starting at the entry file. Each step is the import as written in the previous file. Paths beginning with `./` are relative to that file, even inside a package. When several paths reach the same import, the command shows one with the fewest steps. Source order breaks ties.

Add `--json` to keep the complete package list and get the same steps in a `chain` array. Include the version and any subpath in the name you ask for. An unused pin or a different import that points to the same file does not count. The command checks all reachable imports offline before showing an answer. It fails if a dependency cannot be read or the program does not use that import.
