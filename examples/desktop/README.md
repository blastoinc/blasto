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

## Try the controls

- Enter dollars using a decimal point, for example `12.50`. Prices can range from zero through `42949672.95`. Use up to two decimal places and leave out currency signs and commas.
- Enter a whole discount from 0 through 100. At 100% off, a price of $0.00 is a valid answer.
- Editing either field clears the previous result. Use **Tab** to move between controls, **Ctrl+A** to select an entry, and **Enter** to calculate or activate the focused button. A mistake highlights the field and gives a written explanation.
- Press **Esc** or choose **Reset** to restore the $5.00 example.

## Check a package

Run a calculation without opening the window. The first command prints `$4.00`. The second builds a separate temporary package and checks 606 prices, input bounds, error handling, library selection and overwrite protection. Add `--gui` to that command to exercise the keyboard controls on a working display.

```sh
python3 -I target/sale-price/price.py --check
python3 -I examples/desktop/test.py --blasto target/release/blasto
```

The host loads only the fixed library beside the app by its absolute path. It rejects a symlink for the Python binding, kit or library and checks the [versioned C interface](../native/README.md#check-each-call) status before displaying a value. Use only a trusted compiler and app folder. The library runs in the Python process and the small calculation runs on the UI thread.

This example produces a local Linux folder. It does not bundle Python or Tk, create an installer, sign a release or publish an application. Rebuild on the destination host if its CPU or system libraries differ.
