# Call one price rule from Kotlin or Swift

A 20% discount on 500 cents leaves **400 cents**. The [Blasto helper](../native/price.blasto) checks the inputs and rounds down to a whole cent. Both adapters pass signed 64-bit numbers across the [versioned C interface](../native/README.md#check-each-call), so an invalid input cannot wrap to a smaller price.

**Source preview after 0.8.0.** The [mobile packaging script](package.py) built an Android library for Arm64 and x86-64 with NDK r28c. Its Java class passed the [Linux checks](validation/README.md#check-the-android-package-on-linux). Running the Android app, building with Xcode and testing on devices remain open.

## Build and test the JVM package

Use Linux with a Rust host toolchain, a C compiler and linker, Python 3.10 or newer, and a JDK 17 or newer with JNI headers. Set `JAVA_HOME` to the JDK folder containing `bin/java` and `include/jni.h`. The checks were run on Linux x86-64 with OpenJDK 21.

From the repository root, choose a fresh output directory.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
python3 -I examples/mobile/check.py --blasto target/release/blasto --output target/price-jvm
```

The [check script](check.py) builds the price library with `--emit=native --function price --release`. It generates a JNI header from [Price.java](jvm/Price.java), compiles the [C bridge](jvm/price_jni.c) against both headers and runs Java with JNI checks enabled. Omit `--output` to run the tests without keeping the package.

The test covers [606 price cases](../migration/compare.py), including the maximum price and a 100% discount. It rejects invalid inputs, then checks another valid call. A separate JVM loads a [test library](tests/status.c) to exercise failure statuses. The test library stays out of the package.

## Build on macOS or Windows

**Source preview after 0.8.0.** Build the kit on the computer that will run it. Use Python 3.10 or newer and a JDK 17 or newer. Set `JAVA_HOME` to that JDK. Match the CPU architecture of Rust, the C compiler and the JDK. Both platforms still need native runs.

On macOS install the Xcode command line tools and run the commands in [Build and test the JVM package](#build-and-test-the-jvm-package). The script checks that the bridge looks for the price library in its own folder. It uses `codesign --force --sign -` with an ad hoc identity for the local bridge only.

On Windows x64 use Rust for MSVC, Visual Studio 2022 C++ Build Tools and the Python launcher. Run in an x64 Developer PowerShell with `lib` and `cl` on the path.

```powershell
cargo build --release --locked
py -3 -I examples/mobile/check.py --blasto target/release/blasto.exe --output target/price-jvm
```

Expect 606 passing prices and a separate JNI exception check. Run `python3 -I examples/mobile/tests/jvm.py` (Windows uses `py -3` in place of `python3`) to check the build commands with simulated tools.

## Call from Kotlin on the JVM

Put `price.jar` on the classpath. Keep both libraries together in one trusted output folder. Set `-Djava.library.path` to that folder when starting Java. For example, from the repository root on Linux or macOS, use `-Djava.library.path="$PWD/target/price-jvm"`.

| Host | JNI bridge | Price library |
| --- | --- | --- |
| Linux | `libblasto_price.so` | `libblasto.so` |
| macOS | `libblasto_price.dylib` | `libblasto.dylib` |
| Windows x64 | `blasto_price.dll` | `blasto.dll` |

The Java API is directly callable from Kotlin.

```kotlin
import dev.blasto.price.Price

fun main() {
    println(Price.cents(500L, 20L))
}
```

This prints `400`. Zero is also a valid price. Handle failures separately.

| JNI exception | Meaning |
| --- | --- |
| `IllegalArgumentException` | Use 0 through 4,294,967,295 cents and a whole discount from 0 through 100. |
| `ArithmeticException` | The calculation failed. |
| `IllegalStateException` | The library reported an incompatible ABI or an unknown status. |
| `UnsatisfiedLinkError` | Check the native libraries, processor type and JNI method name. |

With `kotlinc` on the path, run the same cases through the [Kotlin caller](tests/FromKotlin.kt).

```sh
python3 -I examples/mobile/check.py --blasto target/release/blasto --kotlin
```

## Build an Android library

The [packaging script](package.py) builds a local AAR with the same `Price.cents` API. Run it from the repository root after building the compiler. Use Python 3.10 or newer on a Linux x86-64 or macOS NDK host. Set `JAVA_HOME` to a JDK 17 or newer and `ANDROID_NDK_HOME` to the Android NDK installation, version r28 or newer. The Rust toolchain needs both `aarch64-linux-android` and `x86_64-linux-android` installed.

```sh
python3 -I examples/mobile/package.py android --blasto target/release/blasto --output target/price.aar
```

The script compiles the Java class and generates its JNI header. For each CPU it builds the Blasto static library and uses the NDK to link that library into the JNI bridge. The script checks Android identification, CPU, system dependencies, 16 KiB load alignment and both exports before writing the AAR. Java uses the JNI method. The [Flutter app](../flutter/README.md#prepare-the-android-app) calls the versioned C function in that same library.

The release build leaves out unused code and source-level debug data. It keeps the symbol table and both entry points. In an earlier JNI-only build on Linux with Rust 1.93.1 and NDK r28c, the two-CPU AAR shrank from 2,982,841 to 381,200 bytes. This measures the library archive only. The size of an installed app depends on the app build and the device.

The AAR includes `classes.jar`, the [shrinker rule](jvm/consumer-rules.pro), a manifest for API 24 or newer and one `libblasto_price.so` for each of `arm64-v8a` and `x86_64`. Copy it into your Android app's `libs` folder. In the app module's Kotlin Gradle file, add `implementation(files("libs/price.aar"))` inside `dependencies`. Use the Kotlin call above. Android loads the packaged library with `System.loadLibrary`. Leave out the desktop JVM libraries.

## Build an iOS library

Use macOS with Xcode, its command line tools, Python 3.10 or newer and Rust targets `aarch64-apple-ios`, `aarch64-apple-ios-sim` and `x86_64-apple-ios`. From the repository root, run the following command.

```sh
python3 -I examples/mobile/package.py ios --blasto target/release/blasto --output target/BlastoPrice.xcframework
```

A phone and a simulator can both use arm64. The [packaging script](package.py) checks the CPU and platform of each object in the archive with `ar` and `xcrun objdump`. A single device object in a simulator build stops packaging. The error names the target to rebuild.

The script also checks the price symbol. It combines the two simulator archives with `lipo`, keeps the arm64 device archive separate and runs `xcodebuild -create-xcframework`. It checks the resulting platform list, archives, C headers and module maps.

Add the XCFramework to your Xcode app target as a static library with **Do Not Embed**. Copy [Price.swift](../native/Price.swift) into your target and add `import BlastoPrice` at the top of that copy to use the packaged C module. Then call `try price(cents: 500, discount: 20)`. Handle `PriceError` before showing a result.

The [Flutter iOS project](../flutter/README.md#prepare-the-ios-app) uses the three checked archives directly. Xcode selects the library for the current SDK and CPU. Dart calls the linked price function.

## Exercise the price bridge

[Prepare an Android instrumentation or iOS XCTest project](validation/README.md) with the packaged library and the same 606 price inputs. The guide separates Linux host tests and archive inspection from linking and running the tests on a mobile target.

## Check the packaging logic without mobile SDKs

Both package commands require a fresh output path in an existing directory. They use local tools and leave signing, installation and publication to the app project. To check the archive layouts and failure paths with synthetic data, run the tests below. They create only temporary fixtures. They do not compile mobile code or verify that an app runs.

```sh
python3 -I examples/mobile/tests/package.py
```

Before shipping, run the same price cases on your supported devices, including out-of-range inputs and a valid zero. Keep slow work off the UI thread and recheck any price on the server before charging a customer.

## Check Swift on a host

The [Swift adapter](../native/Price.swift) turns each C failure status into a `PriceError`. With the matching library linked and `blasto.h` in the bridging header, call `try price(cents: 500, discount: 20)` to get `400`.

On a host with `swiftc` and a compatible Rust linker, this command builds the host library and runs [the Swift fixture](tests/main.swift). It needs no JDK.

```sh
python3 -I examples/mobile/check.py --blasto target/release/blasto --swift
```

Kotlin/JVM 2.2.21 with OpenJDK 21 and Swift 6.2 each passed all 606 prices on Linux x86-64. Android and iOS device checks remain open.
