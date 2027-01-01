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
| `deallocations` | Blocks freed, excluding resizes |
| `requested_bytes` | Sum of the requested sizes, including the entire new size on each resize |
| `released_bytes` | Sum of freed sizes and the entire old size on each successful resize |
| `initial_bytes` | Live bytes when the program enters main |
| `peak_bytes` | Highest live byte count during main, including the initial bytes |
| `final_bytes` | Live bytes at return, before the driver prints the report |
| `initial_blocks` | Live blocks at entry |
| `peak_blocks` | Largest number of live blocks during main, including those at entry |
| `final_blocks` | Live blocks at return |

## Follow a buffer as it grows

Suppose the program asks for 8 bytes, grows that buffer to 32 bytes, then frees it. It made one allocation, one resize and one deallocation. At most one block was live. Requested bytes total 40. Released bytes also total 40 because the resize replaced the first 8 bytes and the final free accounted for 32.

The [report rules](../../spec/examples/native-allocations.blastospec) give two ways to check the totals.

```text
initial_blocks + allocations = final_blocks + deallocations
initial_bytes + requested_bytes = final_bytes + released_bytes
```

Even if a resize keeps the same address, it replaces the old size in the report. Released bytes describe the program’s requests. The operating system may still hold that memory. The two peaks can occur at different times. When comparing runs, check how many blocks were already live at entry.

Rust may keep buffers for later use. A nonzero final count alone does not establish a leak. These counts exclude stack space, allocator overhead and allocations outside the Rust global allocator. The peak treats a resize as one change in size. Timing can change under instrumentation. Use the [market benchmark](../market/) for separate timing and process memory measurements.

The [checks](test.py) grow and shrink one buffer while another stays live. They compare the output with ordinary release binaries, exercise integer overflow, bad input and invalid source, then compare a small list with a longer one. Use the same toolchain and inputs when comparing changes. The driver runs the supplied program with your permissions. It supports standalone programs that compile with rustc alone. Cargo dependencies, custom allocators and other targets are outside this example.
