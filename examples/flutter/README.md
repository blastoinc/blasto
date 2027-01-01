# Use a Blasto price in Flutter and Dart

The [Flutter app](app/lib/main.dart) shows **400 cents** for a 500-cent item at 20% off. Move the slider to 100% and the price becomes **0 cents**. The [Blasto function](../native/price.blasto) calculates the price locally and rounds down to a whole cent. If the library fails, the app shows **Price unavailable** and disables the slider.

**Source preview after 0.8.0.** The screen has run in a browser and on Linux x86-64. The Android version has been cross-compiled for Arm64 and x86-64. It still needs an APK build and a device test. The iOS project has separate phone and simulator libraries. Linking and running it still require Xcode. The app uses a lockfile for Flutter 3.50.4 and Dart 3.14.4. Use Rust 1.88 or newer, Cargo and Python 3.10 or newer. Put the Flutter SDK's `bin` directory on your path for both `dart` and `flutter`. Flutter may download packages on the first build.

## Try the web app

From the repository root, choose a new output folder. Use a Flutter SDK
with web support and the standard bundled Roboto fonts.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
python3 -I examples/flutter/check.py --blasto target/release/blasto --web target/sale-web
python3 -m http.server 4173 --bind 127.0.0.1 --directory target/sale-web
```

Open [the sale](http://127.0.0.1:4173/). Try 21% off for **395 cents**.
The [page](app/web/index.html) loads the browser version of the price rule
before starting Flutter. The [Dart binding](lib/web_price.dart) calls
that module synchronously through JavaScript. Flutter compiles to
JavaScript and uses the local CanvasKit renderer. The price rule runs in
WebAssembly. Keep the whole output folder together, including the font
license. If the module fails to load, restore the files and refresh.

### Check the browser build

Use Node.js 22.12 or newer. Run these commands from the repository root.
The tests read the build directly, so you can stop the local server.

```sh
cd examples/flutter
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
node browser.mjs ../../target/sale-web
```

The [browser checks](browser.mjs) run the [same 606 prices](test/cases.dart)
as native Dart, change the discount, interrupt a Wasm load and reload the
page. Set `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` to use a matching
installed browser. The narrow viewport checks the web layout. Test phone
hardware and native mobile packages separately.

## Prepare the Android app

The Android screen uses the same slider. The app loads `libblasto_price.so`
from its Android library package (AAR) and calls the Blasto price function
directly through Dart FFI. Use Flutter 3.50.4 with Android support and the
[Android packaging tools](../mobile/README.md#build-an-android-library).
From the repository root, choose a new folder.

```sh
cargo build --release --locked
python3 -I examples/flutter/check.py --blasto target/release/blasto --android target/sale-android
cd target/sale-android/app
flutter pub get --enforce-lockfile
flutter analyze --no-pub
```

The [script](check.py) creates a Flutter Android project and adds a fresh
`android/app/libs/price.aar` to the app module. Keep the parent folder with
the project. It contains the [Dart package](lib/blasto_price.dart) and the
[shared price checks](test/cases.dart). The app supports `arm64-v8a` and
`x86_64` on Android API 24 or newer.

### Check a test device

Use a configured Android SDK and an approved test phone or emulator.
The commands below build, debug-sign and install a test app. Set
`ANDROID_SERIAL` to the device ID from `flutter devices`. Stop the first
run before starting the second.

```sh
flutter run --no-pub -d "${ANDROID_SERIAL:?Set the device ID}" -t test/check_prices.dart
flutter run --no-pub -d "${ANDROID_SERIAL:?Set the device ID}" -t lib/main.dart
```

The [test screen](app/test/check_prices.dart) should show **606 prices passed**.
It also checks invalid inputs, recovery and closing the library. A failure
shows **Price check failed** and prints the error in the run log.
In the sale screen, check **400 cents** at 20% and **0 cents** at 100%.

On Linux, Flutter compiled both screens ahead of time for both CPUs.
A separate C caller linked to the packaged function for each CPU.
Gradle assembly and execution on Android remain unverified.

## Prepare the iOS app

The same slider should show **400 cents** at 20% off and **0 cents** at
100%. The [Dart binding](lib/blasto_price.dart) looks up the price function
in the running app. Closing the binding stops calls through that handle
and leaves the app's code available to other handles.

Use Flutter 3.50.4 and the three iOS Rust targets below. On macOS, install
Xcode and its command line tools. On Linux you can prepare the project with
`ar` and `llvm-objdump` on your path. Start in the repository root and choose
a new folder.

```sh
cargo build --release --locked
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
python3 -I examples/flutter/check.py --blasto target/release/blasto --ios target/sale-ios
cd target/sale-ios/app
flutter pub get --enforce-lockfile
flutter analyze --no-pub
```

Keep the whole `sale-ios` directory. The [builder](check.py) creates a
Flutter runner and checks each object in three static archives. The
settings in `ios/Flutter/Blasto.xcconfig` select an archive by SDK and CPU.
An Arm64 iPhone and an Arm64 simulator require different builds. The Intel
simulator uses x86-64. The linker keeps the price symbol even though only
Dart calls it. The [Swift example](../mobile/README.md#build-an-ios-library)
packages the same targets in an XCFramework.

### Check an iOS simulator

On a Mac, open an iOS simulator and set `IOS_SIMULATOR_ID` to its ID from
`flutter devices`. Run these commands in the generated `app` directory.
Stop the first run before starting the second.

```sh
flutter run --no-pub -d "${IOS_SIMULATOR_ID:?Set the simulator ID}" -t test/check_prices.dart
flutter run --no-pub -d "${IOS_SIMULATOR_ID:?Set the simulator ID}" -t lib/main.dart
```

The [test screen](app/test/check_prices.dart) should show **606 prices
passed**. Then try both slider values. If the sale shows **Price
unavailable**, check the selected archive and the exported symbol
`_blasto_v1_u32_u8_to_u32_price` in the linked app. Repeat the checks on
a test iPhone with your usual signing setup, including a release build.

Linux checks covered the archives, both Dart kernel files with iOS selected
and [project setup failures](test_ios.py). Xcode linking, simulator runs,
signing and physical phone tests remain open.

## Build a local app on Linux

Use a C compiler and the [Flutter Linux desktop toolchain](https://docs.flutter.dev/platform-integration/linux/setup).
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

Use `BlastoPrice.open` for a Linux kit directory. Use `BlastoPrice.bundled()` for the Android or iOS app or a Linux bundle. On iOS it calls `BlastoPrice.linked()` to find the app's price symbol. Other native platforms require their own libraries and packaging. The [Flutter screen](app/lib/main.dart) selects the JavaScript binding at compile time for web builds.
