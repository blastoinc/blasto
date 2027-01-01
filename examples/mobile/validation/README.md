# Test the packaged price bridge on mobile

A 20% discount on 500 cents should leave **400 cents**. At 100% the answer should be **zero**. Each project runs 606 prices, rejects inputs outside the supported ranges and checks that a valid call still works. Both use the [same Blasto calculation](../../native/price.blasto).

**Source preview after 0.8.0.** The JUnit and XCTest cases passed against Linux host libraries. All five Rust target archives were built and inspected. The NDK linked both Android libraries and the packaged Java class passed the Linux tests. Android instrumentation, Xcode linking, simulators and physical devices still need validation.

## Prepare a test project

Build the CLI from the repository root with `cargo build --release --locked`. Use Python 3.10 or newer. Choose a new output directory for each project. [prepare.py](prepare.py) runs the [existing package builder](../package.py) and includes the current test sources in the output. It never starts a target, signs an app or installs software.

### Android

Follow the [Android packaging prerequisites](../README.md#build-an-android-library) for the JDK, NDK and both Rust targets. From the repository root run the following command.

```sh
python3 -I examples/mobile/validation/prepare.py android --blasto target/release/blasto --output target/price-android-check
```

The [Gradle project](android/build.gradle) consumes `libs/price.aar`. Its test-only app has no launcher activity. The [instrumentation test](android/src/androidTest/java/dev/blasto/validation/PriceBridgeTest.java) calls the [Java checks](../tests/PriceCheck.java) through the AAR's JNI library. The Linux JVM libraries stay out of the project.

**Run only on an approved test target.** Gradle debug-signs and installs the app and its test APK. Use a disposable emulator with API 24 or newer and either x86-64 or arm64. Check `adb devices` first. Keep just the intended target connected because the connected test task can run on multiple devices.

Use JDK 17, Android SDK 35, Gradle 8.9 and a local Gradle cache containing Android Gradle Plugin 8.7.3, AndroidX Test Runner 1.6.2, JUnit 4.13.2 and their dependencies. Set `ANDROID_HOME` to the SDK. Run from the repository root after checking the selected target.

```sh
gradle --offline -p target/price-android-check connectedDebugAndroidTest
```

Look for **one passing test** named `PriceBridgeTest.pricesBoundsAndRecovery` in `target/price-android-check/build/reports/androidTests/connected/debug/`. A compile-only task or zero tests leaves runtime validation open.

### iOS Simulator

Follow the [iOS packaging prerequisites](../README.md#build-an-ios-library) on macOS with Xcode 15 or newer. From the repository root run the following command.

```sh
python3 -I examples/mobile/validation/prepare.py ios --blasto target/release/blasto --output target/price-ios-check
```

The [Swift package](ios/Package.swift) links `BlastoPrice.xcframework` as a local binary target. The generated adapter imports its C module. The XCTest method runs the [Swift checks](../tests/main.swift) against the [price adapter](../../native/Price.swift), including incompatible ABI and failed-calculation cases.

Choose an approved iOS 15 or newer simulator from `xcrun simctl list devices available`. Set `SIMULATOR_ID` to its UDID. The following command builds and runs a test bundle on that simulator. Use Debug so the shared Swift preconditions run.

```sh
cd target/price-ios-check
xcodebuild test -scheme PriceValidation -configuration Debug \
  -destination "platform=iOS Simulator,id=${SIMULATOR_ID:?Set the simulator UDID}" \
  -only-testing:PriceValidationTests/PriceBridgeTests/testPricesBoundsAndRecovery
```

Look for `PriceBridgeTests.testPricesBoundsAndRecovery` and **one test with zero failures**. Record the simulator OS and CPU with the result. The arm64 device archive still needs its own hardware test. These projects provide no distribution signing or store publishing steps.

## Check the sources without mobile SDKs

From the repository root, run `python3 -I examples/mobile/validation/test_prepare.py` to check both project layouts, overwrite protection and failed packaging. This uses [synthetic package fixtures](../tests/package.py).

For the [Linux check](check.py), use the [host JNI prerequisites](../README.md#build-and-test-the-jvm-package), Swift 6.2 with XCTest and local JUnit 4.13.2 and Hamcrest jars. Set `JAVA_HOME`, `JUNIT_JAR` and `HAMCREST_JAR` to the corresponding local paths.

```sh
python3 -I examples/mobile/validation/check.py --blasto target/release/blasto \
  --junit "$JUNIT_JAR" --hamcrest "$HAMCREST_JAR"
```

This runs the actual generated Java test with JUnit and JNI checks, parses the Swift package manifest, and runs the generated XCTest using the host library and matching C module map. It does not execute Gradle or the Apple simulator.

To inspect the static archives too, install both sets of Rust targets listed in the packaging prerequisites and put `ar` and `llvm-objdump` on the path. Append `--archives` to the Linux check. It compares the headers and checks the CPU formats and exported price symbols.

The [iOS checks](../../../spec/examples/mobile-price.blastospec) count the objects in each archive and check each one against the requested CPU and platform. A missing platform, a mix of device and simulator objects or a skipped member stops the check. Older iOS objects can use the same platform marker on arm64 phones and Intel simulators. An arm64 simulator needs an explicit simulator marker. The check prints the object count for each passing Apple target.

This step was checked with LLVM 17 on Linux. Run the [simulator test](#ios-simulator) separately to check the linked library.

## Check the Android package on Linux

To catch a missing Java class or a library in the wrong CPU folder before using an emulator, add `--android-aar` to the Linux check. Use the same host tools and the [Android packaging prerequisites](../README.md#build-an-android-library). This step needs the NDK and both Android Rust targets. You can also combine it with `--archives`.

```sh
python3 -I examples/mobile/validation/check.py --blasto target/release/blasto \
  --junit "$JUNIT_JAR" --hamcrest "$HAMCREST_JAR" --android-aar
```

The [check](check.py) builds a fresh AAR and reads both JNI libraries back from the archive. It checks their CPUs, Android markers, dependencies, 16 KiB alignment and the Java and Dart exports. It also checks that no debug sections remain. The check compiles and runs the 606 JUnit price cases with the archive’s `classes.jar` and the **Linux** JNI library. Use the [Android test](#android) above to run the packaged native code.
