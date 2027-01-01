# A desktop sale calculator

Take 20% off a $5.00 item and the window shows **$4.00**. Change the price or the discount and press **Enter** to calculate again. The app works offline.

The [Blasto price helper](../native/price.blasto) calculates the sale price in cents and rounds down to a whole cent. The [Python host](price.py) draws the window with Tkinter, validates entries and formats the result.

## Build a local Linux app

**Source preview after 0.8.0.** Build on the computer where you plan to run the app. Use a Linux host with the source checkout, Rust 1.88 or newer, Cargo, a C linker and Python 3.10 or newer with `ctypes` and Tkinter. A graphical session is required for the window. Run `python3 -m tkinter` to check that Tk can open a window.

From the repository root, choose a new folder under an existing directory.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
python3 -I examples/desktop/package.py --blasto target/release/blasto target/sale-price
python3 -I target/sale-price/price.py
```

The [packaging script](package.py) builds the helper with `--emit=native --function price --release` and checks the example price before copying the app. It refuses an existing output path. It installs nothing and uses no extra Python packages.

Keep the folder together. It contains `price.py`, the [reusable Python binding](../managed/README.md), `native/blasto.h` and `native/libblasto.so`. You can move the folder on the same host and run the Python file from any working directory. Only Python, Tkinter and the compatible host libraries are needed at run time.

## Build on macOS or Windows

**Source preview after 0.8.0.** On Linux the calculator passed the price and keyboard tests. The Windows and macOS checks so far cover library names with a simulated loader. Building the package, loading the real library and opening the window still need native runs on those systems.

The [packager](package.py) runs the compiler on the current computer. The [Python binding](blasto_price.py) looks for just one file in the app's `native` folder. Use Python, Tk and Rust for the same CPU. Choose a fresh output folder for each build.

| Build host | Library beside `blasto.h` |
| --- | --- |
| Linux | `libblasto.so` |
| macOS | `libblasto.dylib` |
| Windows | `blasto.dll` |

On macOS, use Rust 1.88 or newer, Xcode command line tools and Python 3.10 or newer with Tk. Try `python3 -m tkinter` first. Run the [same build commands as on Linux](#build-a-local-linux-app) in the source checkout. Close the window, then run the [package checks](#check-a-package) with `--gui` on the last command.

On Windows x64, use Rust 1.88 or newer with the MSVC toolchain, Visual Studio C++ Build Tools and Python 3.10 or newer with Tk and the Python launcher. From PowerShell in the repository root, try these commands.

```powershell
py -3 -m tkinter
cargo build --release --locked
target/release/blasto.exe test examples/native/price.blasto
py -3 -I examples/desktop/package.py --blasto target/release/blasto.exe target/sale-price
py -3 -I target/sale-price/price.py --check
py -3 -I target/sale-price/price.py
py -3 -I examples/desktop/test.py --blasto target/release/blasto.exe --gui
```

Close each window before continuing. Expect `$4.00` from `--check` and the same price in the app. The [tests](test.py) load the library in a child process so that Windows can remove the temporary package after it exits. If the account cannot create symbolic links, the affected checks show as skipped. Record any skips with the result.

## Try the controls

- Enter dollars using a decimal point, for example `12.50`. Prices can range from zero through `42949672.95`. Use up to two decimal places and leave out currency signs and commas.
- Enter a whole discount from 0 through 100. At 100% off, a price of $0.00 is a valid answer.
- Editing either field clears the previous result. Use **Tab** to move between controls, **Ctrl+A** to select an entry (**Command+A** also works with macOS Tk), and **Enter** to calculate or activate the focused button. A mistake highlights the field and gives a written explanation.
- Press **Esc** or choose **Reset** to restore the $5.00 example.

## Check a package

Run a calculation without opening the window. The first command prints `$4.00`. The second builds a separate temporary package and checks 606 prices, input bounds, error handling, library selection and overwrite protection. Add `--gui` to that command to exercise the keyboard controls on a working display.

```sh
python3 -I target/sale-price/price.py --check
python3 -I examples/desktop/test.py --blasto target/release/blasto
```

The host loads only the fixed library beside the app by its absolute path. It rejects a symlink for the Python binding, kit or library and checks the [versioned C interface](../native/README.md#check-each-call) status before displaying a value. Use only a trusted compiler and app folder. The library runs in the Python process and the small calculation runs on the UI thread.

This [example package](price.blastospec) produces a local app folder. It does not bundle Python or Tk, create an installer, sign a release or publish an application. Rebuild on the destination host if its CPU or system libraries differ.
