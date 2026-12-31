# Call a Blasto calculation from C

A 20% discount on 500 cents leaves 400 cents to pay. The [price helper](price.blasto) calculates that amount. The [C caller](price.c) checks the status before printing it.

**Source preview after 0.8.0.** Build the compiler from this checkout. On Linux with a host Rust toolchain and a C compiler, run these commands from the repository root. Choose a fresh output directory for each build.

```sh
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
target/release/blasto build examples/native/price.blasto --emit=native --function price --release -o target/price-kit
cc -std=c11 -Itarget/price-kit examples/native/price.c -Ltarget/price-kit -lblasto -Wl,-rpath,'$ORIGIN/price-kit' -o target/price
target/price
```

The last command prints `400`. The kit contains `blasto.h` and `libblasto.so` on Linux. Keep the two files together. The exported symbol includes the ABI version, input types, output type and function name. A change to the signature requires relinking the caller.

Try the [Python, Java and C# callers](../managed/README.md) or open the [Linux desktop calculator](../desktop/README.md) to use the same helper.

The [Arm64 Linux temperature monitor](../iot-monitor/README.md#try-arm64-linux-under-qemu) shows how to build an archive on an x86-64 host and test the linked program in QEMU.

## Check each call

The first argument is `BLASTO_ABI_VERSION` (1). Pass each remaining integer as an `int64_t` so the library can check the original value before narrowing it. For this example, cents must fit in `u32` and the discount must be between 0 and 100. The bound in the helper's `@GET` annotation also applies to a native call. The library does no HTTP work.

The function returns a `BlastoResult` with two `int64_t` fields, `status` and `value`, in that order. All data crosses by value. There are no pointers or buffers to release.

| Status | Meaning |
| --- | --- |
| `BLASTO_OK` (0) | Use `value`, including a valid zero. |
| `BLASTO_VERSION_ERROR` (1) | The caller passed an unsupported ABI version. |
| `BLASTO_RANGE_ERROR` (2) | An input exceeded its type or declared bounds. The calculation did not run. |
| `BLASTO_CALCULATION_ERROR` (3) | The calculation failed, for example on overflow, division by zero or exhaustion of its loop budget. |

Every error sets `value` to zero. Checked arithmetic stays enabled in release builds. The wrapper catches Rust panics before they can unwind into C. The Rust panic hook can still print a diagnostic to stderr. This in-process interface cannot recover from process aborts, exhausted memory or a host stack overflow.

## Scope

- Select one explicitly exported, pure helper declared in the entry file. Use a plain name. The result and up to 32 arguments can be `u8`, `u16`, `u32`, `i8`, `i16` or `i32`. Only the selected helper and its public dependencies are linked with the runtime. Keep that graph nonrecursive and at most 64 declarations deep.
- Each call runs synchronously on the caller's thread with a fresh loop budget. Use `--loop-limit` to lower it. The interface has no cancellation or wall-clock timeout. Keep long work off the UI thread. Use only trusted code.
- Leave out inline Rust, Rust dependencies, host I/O modules and `parallelMap`. Use a host Rust toolchain that can produce a dynamic library. For [a static archive](../../docs/language/cli.md#link-a-static-library-into-an-app), add a supported `--target`. The bundled SDK cannot build these libraries.
- Run `cargo test --locked --test native` on Linux with glibc to exercise the C interface, error cases and recovery. The C check uses the [same 606 price cases](../migration/compare.py) as the migration example.

## Swift and Kotlin/Native adapter sketches

[Swift](Price.swift) expects `blasto.h` in a bridging header and the matching library linked into the target. [Kotlin/Native](Price.kt) uses [a cinterop definition](blasto.def) with the kit on the C include and library search paths. Both adapters keep the integer inputs wide and check the status before using the result.

These sketches have not been tested on Apple or Android devices. The [mobile examples](../mobile/README.md) include a JNI binding for Linux and local commands for building an Android AAR or an iOS XCFramework with the platform tools. A Linux library cannot be shipped directly in a phone app.
