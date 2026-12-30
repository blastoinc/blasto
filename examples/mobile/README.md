# Call one price rule from Kotlin or Swift

A 20% discount on 500 cents leaves **400 cents**. The [Blasto helper](../native/price.blasto) checks the inputs and rounds down to a whole cent. Both adapters pass signed 64-bit numbers across the [versioned C interface](../native/README.md#check-each-call), so an invalid input cannot wrap to a smaller price.

**Source preview after 0.8.0.** The tested package runs on a Linux JVM. The Android and iOS sections describe what a device build still needs.

## Build and test the JVM package

Use Linux with a Rust host toolchain, a C compiler and linker, Python 3.10 or newer, and a JDK with JNI headers. Set `JAVA_HOME` to the JDK folder containing `bin/java` and `include/jni.h`. The checks were run on Linux x86-64 with OpenJDK 21.

From the repository root, choose a fresh output directory.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
python3 -I examples/mobile/check.py --blasto target/release/blasto --output target/price-jvm
```

The [check script](check.py) builds the price library with `--emit=native --function price --release`. It generates a JNI header from [Price.java](jvm/Price.java), compiles the [C bridge](jvm/price_jni.c) against both headers and runs Java with JNI checks enabled. Omit `--output` to run the tests without keeping the package.

The test covers [606 price cases](../migration/compare.py), including the maximum price and a 100% discount. It rejects invalid inputs, then checks another valid call. A separate JVM loads a [test library](tests/status.c) to exercise failure statuses. The test library stays out of the package.

## Call from Kotlin on the JVM

Put `price.jar` on the classpath. Keep `libblasto_price.so` and `libblasto.so` together in the trusted output folder. Start the JVM with `-Djava.library.path="$PWD/target/price-jvm"` from the repository root. The Java API is directly callable from Kotlin.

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

### Android requirements

The [Java facade](jvm/Price.java) and JNI bridge are the host adapter. An Android app also needs an Android build of the Blasto library for each supported CPU. Compile the bridge with the Android NDK using that library's matching `blasto.h` and the generated `dev_blasto_price_Price.h`. Package both shared libraries for the same Android ABI. Include [the shrinker rule](jvm/consumer-rules.pro) to preserve the JNI class and method names. Android loads the packaged libraries through `System.loadLibrary`.

The compiler currently builds for its host only. The Linux shared libraries cannot be used in an Android app, even on an x86-64 emulator. This example does not produce an APK or AAR.

## Check Swift on a host

The [Swift adapter](../native/Price.swift) turns each C failure status into a `PriceError`. With the matching library linked and `blasto.h` in the bridging header, call `try price(cents: 500, discount: 20)` to get `400`.

On a host with `swiftc` and a compatible Rust linker, this command builds the host library and runs [the Swift fixture](tests/main.swift). It needs no JDK.

```sh
python3 -I examples/mobile/check.py --blasto target/release/blasto --swift
```

An iOS app still needs compatible device and simulator libraries, Xcode integration and signing. Kotlin/JVM 2.2.21 with OpenJDK 21 and Swift 6.2 each passed all 606 prices on Linux x86-64. Android and iOS device checks remain open. Keep slow work off the UI thread and recheck any price on the server before charging a customer.
