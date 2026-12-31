# Count heap allocations in a native CLI

Try a guest list with three names. The program prints `3`. The last line on standard error gives the allocation counts as JSON.

**Source preview after 0.8.0.** Use a trusted checkout, Python 3.10 or newer and the same Rust toolchain on your path as the compiler. Start at the repository root on a 64-bit Linux host.

```sh
cargo build --release --locked
printf 'Mia,Jo,Lee\n' | python3 -I benchmarks/allocations/run.py --blasto target/release/blasto examples/guests.blasto
python3 -I benchmarks/allocations/test.py target/release/blasto
```

Replace the file with your own standalone CLI and put any program arguments after the file name. Standard input and output go directly to the program. Compiler warnings can precede the report. Check the exit code before reading the last line. A compile error, panic or early process exit produces no report.

## Read the results

The [runner](run.py) builds a temporary Rust module with `--emit=rust`. Its original lines and ban on unsafe code stay intact. A separate [measurement driver](driver.rs) wraps Rust's system allocator. It compiles with optimization and checked arithmetic. It counts requests from entry into the generated main function through its return, including application input, output, runtime helpers and joined threads.

| JSON field | What it measures |
| --- | --- |
| `allocations` | Successful allocations, including zero-filled requests |
| `reallocations` | Successful requests to resize a block |
| `requested_bytes` | Sum of the requested sizes, including the entire new size on each resize |
| `initial_bytes` | Live bytes when the program enters main |
| `peak_bytes` | Highest live byte count during main, including the initial bytes |
| `final_bytes` | Live bytes at return, before the driver prints the report |

Rust may keep buffers for later use. A nonzero final count alone does not establish a leak. These counts exclude stack space, allocator overhead and allocations outside the Rust global allocator. The peak treats a resize as one change in size. Timing can change under instrumentation. Use the [market benchmark](../market/) for separate timing and process memory measurements.

The [checks](test.py) compare the output with ordinary release binaries, exercise integer overflow, bad input and invalid source, then compare a small list with a longer one. Use the same toolchain and inputs when comparing changes. The driver runs the supplied program with your permissions. It supports standalone programs that compile with rustc alone. Cargo dependencies, custom allocators and other targets are outside this example.
