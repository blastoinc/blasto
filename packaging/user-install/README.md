# Keep a local Blasto build for one user

Keep a working compiler after rebuilding or cleaning your checkout.
The [helper](install.py) copies one trusted local build to your user
folder. You can check it, replace it with a new build or remove the copy
without editing PATH, shell profiles, the registry or another installation.

This source preview after 0.8.0 needs Python 3.11 or newer and an
already built compiler for your machine. Use your ordinary account and
the standard local profile folders shown below. Run these commands from
the repository root. The helper never downloads or runs the compiler.
It leaves Rust and system build tools alone.

For public downloads see the [Windows MSI](../windows/README.md) or
[Homebrew guide](../homebrew/README.md). This helper is for trusted
local builds. It does not verify a publisher or replace platform security
checks.

## Linux x86-64

Start with a trusted local build that you can run on this computer.
Keep Rust and your native linker available for compiling programs.

```sh
python3 -I packaging/user-install/install.py install target/release/blasto
python3 -I packaging/user-install/install.py verify
"$HOME/.blasto-local/blasto" --version
```

After rebuilding, use `upgrade` to replace the private copy.

```sh
python3 -I packaging/user-install/install.py upgrade target/release/blasto
```

To remove just this copy, run the following command.

```sh
python3 -I packaging/user-install/install.py uninstall
```

The helper checks the basic x86-64 ELF header and requires the owner's
execute bit. It copies the file contents with owner-only permissions.
It does not check for a compatible system loader or shared libraries.

## Windows x64

In PowerShell, start with your own `target\release\blasto.exe`.
The user copy goes under `AppData\Local\Blasto Local` in your home folder.

```powershell
py -3 -I packaging\user-install\install.py install .\target\release\blasto.exe
py -3 -I packaging\user-install\install.py verify
& "$HOME\AppData\Local\Blasto Local\blasto.exe" --version
```

After building a different compiler, close programs using the old copy
and run the upgrade command.

```powershell
py -3 -I packaging\user-install\install.py upgrade .\target\release\blasto.exe
```

Remove just the user copy when you no longer need it.

```powershell
py -3 -I packaging\user-install\install.py uninstall
```

## Mac with Apple silicon

Use native arm64 Python and a single-architecture arm64 build.

```sh
python3 -I packaging/user-install/install.py install target/release/blasto
python3 -I packaging/user-install/install.py verify
"$HOME/Library/Application Support/Blasto Local/blasto" --version
```

After rebuilding, replace your user copy.

```sh
python3 -I packaging/user-install/install.py upgrade target/release/blasto
```

Remove that copy when you no longer need it.

```sh
python3 -I packaging/user-install/install.py uninstall
```

## What gets checked

- The helper checks the filename and basic executable header. If you
  already have the expected SHA-256 of the **executable** from a trusted
  build record, append `--sha256` and that value to `install` or `upgrade`.
  A checksum for an archive or MSI covers different bytes.
- The copy must match the checked input. The folder holds the CLI and a
  deterministic `blasto-local.sha256` receipt. `verify` prints the installed
  path and digest. An unchanged build is safe to install again. A different
  build needs an explicit `upgrade`. Choose the intended build yourself.
  The helper does not compare version numbers.
- An unexpected file, changed compiler, missing receipt, symlink or Windows
  reparse point in the managed location stops the operation. Keep other
  files outside this folder. Use a trusted local home directory without
  redirected profile folders. The receipt guards against accidental changes.
  Someone able to rewrite both files could replace it too.
- Upgrades stage a checked copy on the same filesystem and atomically
  replace the executable. A temporary receipt recognizes both builds
  during this step. If the final receipt write fails, run `verify` to
  check which build is present, then repeat the intended upgrade.
- A sibling folder named `.blasto-local-lock` keeps two runs from writing
  at once. A forced stop can leave the lock or a staging folder behind.
  Check that no installer is running before removing an empty stale lock.
  Inspect any leftover staging folder separately. The helper never
  recursively deletes the installation or changes file permissions to
  force removal.

## Test with a disposable home

Run `python3 -I packaging/user-install/test.py` or
`py -3 -I packaging\user-install\test.py` from the repository root.
These tests create temporary user folders and synthetic executable
headers. They never launch the fixtures. On Linux the Linux layout uses the native copy operation.
The other two layouts use a portable copy for testing. Tests simulate a locked binary and interruption
between the executable and receipt updates.

On Linux x86-64 a separate run in a disposable home installed a debug
build, upgraded to a release build and removed the copy. Both installed
compilers ran the [pickup example](../../examples/calendar-money/README.md).

Before distributing the helper, run the tests on Windows x64 and Apple
silicon to exercise the native copy operations. In disposable standard
accounts, check a trusted compiler's version by full path before and after
an upgrade. Confirm Windows file locking and recovery after closing a
running compiler. Check the Mac file's execute permission and extended
attributes. Verify that uninstall leaves unrelated files, other Blasto
installations and the user's environment intact.
