# Read a temperature sensor on Linux

At **29°C** the warning is off. At **30°C and 31°C** it is on. A reading outside the sensor range produces an error, so that reading cannot be mistaken for an all-clear.

The [Blasto rule](warning.blasto) checks each signed temperature. The [Linux reader](monitor.c) accepts standard input or a serial port and emits one JSON object per line. Try it with synthetic readings first. There is no network service or hardware requirement for the tests.

## Build and run the simulator

**Source preview after 0.8.0.** Use Linux, Rust 1.88 or newer with rustup, Cargo, a C11 compiler named `cc`, Python 3.10 or newer and Node 22 or newer. The serial test uses a Linux pseudo-terminal. From the repository root choose a new output folder.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
python3 -I examples/iot-monitor/check.py --blasto target/release/blasto --output target/temperature
printf 'T=29\nT=30\r\nnoise\nT=126\nT=31\n' | target/temperature/monitor
```

Expect these five lines from the monitor.

```jsonl
{"celsius":29,"warning":false}
{"celsius":30,"warning":true}
{"error":"syntax"}
{"error":"range"}
{"celsius":31,"warning":true}
```

Keep `monitor` and `libblasto.so` together in a trusted directory. The executable looks for the [native library](../native/README.md) beside itself. Only the matching Linux runtime libraries are needed to read samples. The tests and build tools can stay on the build machine.

## Notice a quiet sensor

Suppose the sensor starts sending `T=30` but pauses after the 3. Ask for a notice after 250 milliseconds without input. Try this with the monitor you built above.

```sh
(printf 'T=3'; sleep 1; printf '0\n') | target/temperature/monitor --idle-ms 250
```

The reader reports the pause once. It keeps the partial line. When the last digit and newline arrive, it reports **30°C** with the warning on.

```jsonl
{"error":"idle"}
{"celsius":30,"warning":true}
```

Use `--idle-ms` once with 1 through 60000 milliseconds in decimal digits, without a sign or leading zeros. You can combine it with `--device`. Choose a wait longer than the usual gap between samples. Leave the option out for the original behavior.

The reader starts waiting before the first byte and again after processing input. Any byte starts a new wait, even part of a bad line. Continuous noise can hide a missing reading. An idle event says nothing about the temperature. Scheduling and slow output can delay the notice, and queued bytes take priority when the reader wakes up.

## Notice a missing temperature

A sensor can keep sending data without giving you a usable temperature. Try `--stale-ms` to wait for a complete reading from −40 through 125°C. Here the sensor sends a bad line and pauses partway through a new reading.

```sh
(printf 'noise\nT=3'; sleep 1; printf '0\n') | target/temperature/monitor --stale-ms 250
```

```jsonl
{"error":"syntax"}
{"error":"stale"}
{"celsius":30,"warning":true}
```

The reader reports the missing temperature once. It keeps the first digit, so the completed reading still turns the warning on. Only a valid temperature starts a new wait. Errors and partial lines leave the timer alone.

Choose one timer. Both accept 1 through 60000 milliseconds and work with `--device`. The stale timer starts before the first reading and restarts after processing a block with a valid reading. The reader checks between 256-byte blocks even when data keeps arriving. Scheduling and slow output can delay a notice. The timer measures what the reader has processed. It cannot tell when the sensor took a sample.

## Try Arm64 Linux under QEMU

Check the same warning on a second CPU architecture without connecting a
board. On x86-64 Linux, use the tools above plus `aarch64-linux-gnu-gcc`,
Arm64 GNU libc headers and static libraries, and `qemu-aarch64` from
QEMU user mode. The local run used Rust 1.88, GCC 14.2 and QEMU 10.0.13.

```sh
rustup target add aarch64-unknown-linux-gnu
python3 -I examples/iot-monitor/check.py --blasto target/release/blasto --arm64 --output target/temperature-check
printf 'T=29\nT=30\r\nnoise\nT=126\nT=31\n' | qemu-aarch64 target/temperature-check/monitor-arm64
```

Expect the same five lines as above. The check first tests the usual
host build. It then builds a Blasto archive for `aarch64-unknown-linux-gnu`,
links it into a static Arm64 executable and runs it with QEMU. Both
monitors must handle 1,999 numeric inputs, malformed data, a long line,
a split reading and a simulated disconnect. The serial checks use a
Linux pseudo-terminal. A real board, its drivers and a physical sensor
still need a separate run.

The output folder contains the host kit plus `monitor-arm64`. Only the
latter is the Arm64 test program. Without `--arm64`, the check needs no
cross-compiler or emulator.

## Connect a serial source

Use a dedicated serial device you already have permission to read. For a Linux single-board computer such as a Raspberry Pi running 64-bit Raspberry Pi OS, build from source on the board or on a matching Linux machine. An x86-64 executable cannot run directly on ARM. The board workflow remains untested.

1. Configure your sensor or USB adapter to send ASCII lines such as `T=29` at its documented speed with eight data bits, no parity, one stop bit and no flow control. Use a device that speaks this format. A sensor sending binary data needs a different reader.
2. Substitute your dedicated port for `/dev/ttyUSB0` in the command below. The reader temporarily changes serial settings and discards buffered input at startup. Wait for `Serial input ready.` on standard error.
3. Compare the events at 29, 30 and 31°C with the sample output. Send a bad line followed by a valid reading. Press **Ctrl+C** to stop and restore the saved serial settings.

```sh
target/temperature/monitor --device /dev/ttyUSB0
```

The reader defaults to **9600 baud**. For a sensor that sends at **115200 baud**, use this command instead.

```sh
target/temperature/monitor --device /dev/ttyUSB0 --baud 115200
```

With `--device`, you can give `--baud` once. Choose `9600`, `19200`, `38400`, `57600` or `115200` exactly as written. Either timer works at every speed. The reader checks the input and output speeds reported by Linux before announcing readiness. It cannot detect the speed of the sensor itself.

## Input and error handling

Each line starts with `T=` followed by a whole number with one to three digits. Use a leading minus for negative readings. End the line with LF or CRLF. Spaces, extra leading zeros, a plus sign, negative zero and fractions are invalid.

| Event | Meaning |
| --- | --- |
| `warning` | A valid reading from −40 through 125°C. The warning starts at 30°C. |
| `syntax` | The line does not match the format. |
| `range` | A parsed temperature falls outside the sensor range. |
| `too_long` | More than seven bytes before LF, counting an optional CR. The reader discards the entire line. |
| `truncated` | Standard input ended partway through a line. |
| `idle` | With `--idle-ms`, the wait for another byte reached the chosen limit. |
| `stale` | With `--stale-ms`, the wait for a valid temperature reached the chosen limit. |

The reader uses a 256-byte input block and at most seven bytes of pending line data. It retains no sample history. Each result is flushed before reading more data. A slow consumer can cause the serial driver to drop bytes. An invalid line produces one error and the reader continues at the next line. A serial disconnect or failed library call stops the program with a nonzero status. By default, silence produces no event. This example provides no heartbeat or safety interlock.

## What the checks cover

Omit `--output` to run the [checks](check.py) in a temporary directory. The same eight inline tests run on native Linux and WASI. Each target also produces a report for the [six nonnegative examples](warning.blastospec). BlastoSpec uses unsigned inputs, so the checks run −41 and −40°C separately.

The C reader is exercised over all 1,999 integers from −999 through 999, malformed bytes, a 1 MiB line, a partial final line and simulated library failures. A 16 MiB stream of noise checks that the stale timer can still fire when there is always another byte to read. A Linux pseudo-terminal tests the default and all five speeds, both timers, split and combined readings, serial settings, recovery, disconnect and clean shutdown.

The [reader rules](monitor.blastospec) cover idle reporting separately from the temperature calculation. The checks cover startup silence, a partial reading, an oversized line, recovery and end of input. The serial test also checks a delay longer than one polling cycle.

The reader was checked on Linux x86-64 and under Arm64 Linux emulation. WASI runs the rule, while Linux handles the port. A bare-metal microcontroller would still need a freestanding runtime, startup code, a memory layout and board-specific I/O. No firmware, `no_std` support, physical warning pin, boot test, flash usage or board RAM measurement is claimed.
