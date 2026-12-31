# Use a Blasto price in Flutter and Dart

The [Flutter app](app/lib/main.dart) shows **400 cents** for a 500-cent item at 20% off. Move the slider to 100% and the price becomes **0 cents**. The [Blasto function](../native/price.blasto) calculates the price locally and rounds down to a whole cent. If the library fails, the app shows **Price unavailable** and disables the slider.

**Source preview after 0.8.0.** This example targets Linux x86-64 with Flutter 3.50.4 and Dart 3.14.4. The app uses a lockfile for that SDK. Use Rust 1.88 or newer, Cargo, a C compiler, Python 3.10 or newer and the [Flutter Linux desktop toolchain](https://docs.flutter.dev/platform-integration/linux/setup). Put Flutter's `bin` directory on your path for both `dart` and `flutter`. Flutter may download packages on the first build.

## Build a local app

Run these commands from the repository root. Choose a new output folder. A graphical session and the OpenGL ES runtime (`libGLESv2.so.2` on Linux) are required to open the window. Debian supplies this library in `libgles2`.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
python3 -I examples/flutter/check.py --blasto target/release/blasto --output target/blasto-sale
target/blasto-sale/blasto_sale
```

The [script](check.py) builds the native price library, tests the Dart binding and the Flutter widget, and generates a Linux runner with the installed Flutter SDK. It copies the release bundle and `lib/libblasto.so` into the new folder. Keep that folder together. The app resolves the library beside the executable, so you can launch it from another working directory. Rebuild on the destination host if its CPU or system libraries differ.

## Test without opening a window

Leave off `--output` and use `--flutter` to run the [widget tests](app/test/widget_test.dart) without building a runner. The widget checks cover a real native call, the full discount, cleanup and a failed library load. For the [Dart checks](test/price.dart) alone, a standalone Dart SDK suffices.

```sh
python3 -I examples/flutter/check.py --blasto target/release/blasto --flutter
python3 -I examples/flutter/check.py --blasto target/release/blasto
```

Both commands check 606 prices in the Dart VM and again in a compiled executable. They also exercise signed input boundaries, recovery after bad input, error statuses using a [test library](../mobile/tests/status.c), closing the handle, and missing or symlinked libraries.

## Call the library from Dart

The [Dart FFI package](lib/blasto_price.dart) uses only the Dart SDK. The [app manifest](app/pubspec.yaml) shows how to add a local path dependency on `blasto_price`. With the package available, build a fresh price kit and pass its absolute directory as the first program argument.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price --release -o target/price-kit
```

```dart
import 'dart:io';

import 'package:blasto_price/blasto_price.dart';

void main(List<String> args) {
  final price = BlastoPrice.open(Directory(args.single));
  try {
    print(price.cents(500, 20)); // 400
  } finally {
    price.close();
  }
}
```

Use a trusted kit. Its native code runs synchronously in your process. The [versioned C interface](../native/README.md#check-each-call) receives signed 64-bit input values and validates them before narrowing. Cents outside 0 through 4294967295 or discounts outside 0 through 100 produce a `RangeError`. A failed calculation throws `PriceCalculationFailed`. An incompatible ABI, unexpected reply or call after close throws `StateError`.

This binding covers the price example on Linux. Other platforms require their own native libraries and packaging. Dart compiled for the web cannot use `dart:ffi`.
