# Call the same price rule from Python, Java and C#

Take 20% off 500 cents. Each caller returns **400 cents** using the [Blasto price function](../native/price.blasto). The [versioned C interface](../native/README.md#check-each-call) reports errors separately from a valid zero. No server is needed.

**Source preview after 0.8.0.** These examples were checked on Linux x86-64 with a host Rust toolchain, Python 3.12, OpenJDK 21 and the .NET 10 SDK. Use a trusted source checkout and library folder. The native library runs inside your process.

## Try all three callers

On Linux, from the repository root, use Python 3.10 or newer, a C compiler and the toolchain for each host. Set `JAVA_HOME` to a JDK 17 or newer with JNI headers. Put the .NET 10 SDK on your path. To test just one language, add `--host python`, `--host java` or `--host csharp` to the last command. The Python check needs neither Tk nor a display.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
python3 -I examples/managed/check.py --blasto target/release/blasto
```

The [checks](check.py) use the same 606 price cases for each host. They also try values outside the input range, make another valid call and use an isolated [test library](../mobile/tests/status.c) to check error handling. The checks leave no package to distribute.

## Python

Build a fresh kit for Python or C# from the repository root.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price --release -o target/price-kit
```

Copy [blasto_price.py](../desktop/blasto_price.py) beside your Python script. From the repository root, run a script with these lines to print `400`.

```python
from blasto_price import Price

price = Price("target/price-kit")
print(price.cents(500, 20))
```

Keep the `Price` instance for later calls. Python checks both integers before passing them to `ctypes` so an oversized value cannot wrap around. Use a trusted absolute kit path when the working directory can change. The [desktop calculator](../desktop/README.md) uses the same binding. For a source preview of the Python caller on [macOS and Windows](../desktop/README.md#build-on-macos-or-windows), build a fresh kit on that computer. The combined check has passed on Linux.

### Check the Python caller on one computer

**Source preview after 0.8.0.** Check the [Python caller](tests/check_price.py) without opening a window. Build and run on the same computer with Python 3.10 or newer and Rust 1.88 or newer. Use the same architecture for both. Linux passed with Python 3.12 and 3.13. Windows and macOS still need native runs.

On Linux install a C compiler. On macOS install the Xcode command line tools. Run from the repository root.

```sh
cargo build --release --locked
python3 -I examples/managed/check.py --host python --blasto target/release/blasto
```

On Windows x64 use Rust for MSVC, Visual Studio 2022 C++ Build Tools and the Python launcher. Run in an x64 Developer PowerShell where `cl` is available.

```powershell
cargo build --release --locked
py -3 -I examples/managed/check.py --host python --blasto target/release/blasto.exe
```

Expect `Python passed 606 prices, bounds, status mapping and recovery.` The [checks](check.py) also try a missing folder, a missing library and links to working copies. Record any link checks that Windows skips. Each process exits before the next library takes its place.

## Java

The [JVM package](../mobile/README.md#build-and-test-the-jvm-package) already provides `dev.blasto.price.Price`. Keep the jar and both shared libraries together. These commands create a fresh kit and run [Example.java](Example.java), which prints `400`.

```sh
python3 -I examples/mobile/check.py --blasto target/release/blasto --output target/price-java
"$JAVA_HOME/bin/java" -Djava.library.path="$PWD/target/price-java" -cp target/price-java/price.jar examples/managed/Example.java
```

Use `Price.cents(500L, 20L)` from application code. The same class is available to Kotlin.

### Check the Java caller on one computer

Use the [JVM build tools](../mobile/README.md#build-and-test-the-jvm-package) for Linux or follow the [macOS or Windows steps](../mobile/README.md#build-on-macos-or-windows). After building the CLI, run the Java check from the repository root.

```sh
python3 -I examples/managed/check.py --host java --blasto target/release/blasto
```

On Windows x64 use Developer PowerShell.

```powershell
py -3 -I examples/managed/check.py --host java --blasto target/release/blasto.exe
```

Expect 606 passing prices and a JNI exception check. The script runs `Example.java` against the copied kit and checks for `400`. Omit `--host java` to include Python and C# if their tools are installed. Windows and macOS still need native checks.

## C#

Reference [Blasto.Price.csproj](dotnet/Blasto.Price.csproj) from your .NET 10 project. Copy the `target/price-kit` folder to a new folder named `native` beside the application DLL. The [binding](dotnet/Price.cs) looks in that folder for `libblasto.so` on Linux, `libblasto.dylib` on macOS or `blasto.dll` on Windows. Build the kit on the same system and for the same CPU as the .NET app. Use a normal folder and file. The binding rejects links and Windows reparse points. Keep the binding in its own assembly. It registers a native library resolver for that assembly.

```csharp
using Blasto;

System.Console.WriteLine(Price.Cents(500L, 20L));
```

This prints `400`. The [test project](tests/Check.csproj) shows the project reference and [calls](tests/Check.cs).

## Check the C# app on one computer

**Source preview after 0.8.0.** The [C# check](check.py) ran on Linux x86-64. Simulated file choices on Linux also covered Windows and macOS. Both still need a build and run on the actual system.

Use Rust 1.88 or newer, Python 3.10 or newer and the .NET 10 SDK. Run from the repository root. On Linux install a C compiler. On macOS install the Xcode command line tools.

```sh
cargo build --release --locked
python3 -I examples/managed/check.py --host csharp --blasto target/release/blasto
```

On Windows x64, use Rust for MSVC, Visual Studio 2022 C++ Build Tools and the Python launcher. Use an x64 Developer PowerShell where `cl` is available.

```powershell
cargo build --release --locked
py -3 -I examples/managed/check.py --host csharp --blasto target/release/blasto.exe
```

Expect `C# passed 606 prices, bounds and recovery.` and `C# status mapping passed.` The [check](tests/Check.cs) also runs with a missing library while a working copy is in the current directory. It must refuse that copy. Record any skipped link checks if Windows does not allow creating links. The [test library](../mobile/tests/status.c) supplies error codes only. Never include it in your app.

## Handle errors

Use 0 through 4,294,967,295 cents and a whole discount from 0 through 100. The Java and C# callers pass signed 64-bit values so the native function can validate both before narrowing.

| Problem | Python | Java | C# |
| --- | --- | --- | --- |
| Wrong Python type, including a boolean | `TypeError` | — | — |
| Number out of range | `ValueError` | `IllegalArgumentException` | `ArgumentException` |
| Calculation failed | `ArithmeticError` | `ArithmeticException` | `ArithmeticException` |
| ABI mismatch or unknown status | `RuntimeError` | `IllegalStateException` | `InvalidOperationException` |

A missing or incompatible library can also fail during loading. Check the kit and its CPU architecture first. The bindings are specific to this price signature. Other helpers and platforms need matching bindings and tests.
