//! Exercise parallelMap through the native CLI. No cross toolchain or server is required.
use serde_json::Value;
use std::fs;
use std::process::{Command, Output};
use std::sync::atomic::{AtomicUsize, Ordering};

fn invoke(source: &str, command: &str, args: &[&str], status: i32) -> Output {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let dir = std::env::temp_dir().join(format!(
        "blasto parallel map {} {}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir(&dir).unwrap();
    let file = dir.join("items.blasto");
    fs::write(&file, source).unwrap();
    let mut cli = Command::new(env!("CARGO_BIN_EXE_blasto"));
    cli.current_dir(&dir)
        .args([command, "items.blasto"])
        .args(args);
    if command == "build" {
        // Target rejection must precede rustc, Cargo and any bundle generation.
        cli.env("PATH", &dir).args(["-o", "artifact"]);
    }
    let output = cli.output().unwrap();
    fs::remove_file(file).unwrap();
    fs::remove_dir(dir).unwrap();
    assert_eq!(
        output.status.code(),
        Some(status),
        "{source}\n{command} {args:?}: {output:?}"
    );
    output
}

fn report(source: &str, command: &str, args: &[&str], status: i32) -> Value {
    let output = invoke(source, command, &[args, &["--json"]].concat(), status);
    serde_json::from_slice(&output.stdout).unwrap()
}

const ITEMS: &str = r##"interface Item { name: string; price: u32; }
function labels(prefix: string): string {
    const items: Item[] = [{ name: "Tea", price: 4 }, { name: "Pie", price: 1 }, { name: "Tea", price: 2 }];
    const sale = items.parallelMap(discount, 2);
    return sale.parallelMap(item => prefix + item.name + item.price.toString(), 8).join(", ");
}
function discount(item: Item): Item { return { name: item.name, price: item.price - 1 }; }
function double(n: u32): u32 { return n * 2; }
function divide(n: u32): u32 { return 10 / n; }
test(labels("+") === "+Tea3, +Pie0, +Tea1");
test([3, 0, 2, 1, 4].parallelMap(double, 2).map(n => n.toString()).join(",") === "6,0,4,2,8");
test([1, 2].filter(n => n > 2).parallelMap(divide, 2).length === 0);
test(true || [0, 0].parallelMap(divide, 2).length > 0 === true);
function main(): void {
    const values: u32[] = [3, 0, 2, 1, 4];
    console.log(JSON.stringify(values.parallelMap(n => n * 2, 2)));
    console.log(JSON.stringify(values.map(double)));
    console.log(labels("#"));
}"##;

#[test]
fn native_preserves_order_and_supports_record_results_and_captures() {
    let output = invoke(ITEMS, "run", &[], 0);
    assert_eq!(
        String::from_utf8(output.stdout)
            .unwrap()
            .replace("\r\n", "\n"),
        "[6,0,4,2,8]\n[6,0,4,2,8]\n#Tea3, #Pie0, #Tea1\n"
    );
}

#[test]
fn native_tests_count_each_call_and_skip_empty_or_unvisited_inputs() {
    let result = report(ITEMS, "test", &["--coverage"], 0);
    assert_eq!(result["tests"], 4);
    let calls = &result["coverage"]["calls"];
    assert_eq!(calls["discount"], 3);
    assert_eq!(calls["double"], 5);
    assert_eq!(calls["divide"], 0);
}

#[test]
fn a_local_arrow_can_be_reused_across_workers_and_direct_calls() {
    let source = r#"function main(): void {
    const fee: u32 = 2;
    const addFee = (price: u32): u32 => price + fee;
    const prices = [3, 7];
    console.log(JSON.stringify(prices.parallelMap(addFee, 2)));
    console.log(addFee(4));
}"#;
    let output = invoke(source, "run", &[], 0);
    assert_eq!(
        String::from_utf8(output.stdout)
            .unwrap()
            .replace("\r\n", "\n"),
        "[5,9]\n6\n"
    );
}

#[test]
fn requires_a_pure_callback_and_a_bounded_literal_worker_count() {
    for call in [
        "parallelMap(double)",
        "parallelMap(double, 0)",
        "parallelMap(double, 1)",
        "parallelMap(double, 9)",
        "parallelMap(double, 20)",
        "parallelMap(n => n * 2, workers)",
        "parallelMap(n => n * 2, 2 + 1)",
        "parallelMap(double, 2, 3)",
        "parallelMap(show, 2)",
        "map(double, 2)",
    ] {
        let source = format!(
            "function main(): void {{\n    const workers = 2;\n    const result = [2, 3].{call};\n}}\n\
             function double(n: u32): u32 {{ return n * 2; }}\n\
             function show(n: u32): void {{ console.log(n); }}"
        );
        let error = report(&source, "check", &[], 1);
        assert_eq!(error["code"], "parse", "{call}: {error}");
        assert_eq!(error["line"], 3, "{call}: {error}");
        if call == "parallelMap(show, 2)" {
            assert!(
                error["message"].as_str().unwrap().contains("void"),
                "{error}"
            );
        }
    }
}

fn runtime_error(source: &str, args: &[&str], reason: &str) {
    let error = report(source, "test", args, 1);
    assert_eq!(error["code"], "runtime", "{error}");
    assert!(
        error["message"].as_str().unwrap().contains(reason),
        "{error}"
    );
}

#[test]
fn workers_propagate_checked_overflow_in_release() {
    let source = "function double(n: u8): u8 { return n * 2; }
test([u8(1), u8(128)].parallelMap(double, 2).length === 2);
function main(): void {}";
    runtime_error(source, &["--release"], "overflow");
}

#[test]
fn rejects_nested_workers_even_through_a_helper() {
    let source = "function nested(n: u32): u32 {
    if (n === 0) { return 0; }
    return [n, n].parallelMap(x => x, 2).length;
}
test([0, 1].parallelMap(nested, 2).length === 2);
function main(): void {}";
    runtime_error(source, &[], "nested parallel");
}

#[test]
fn one_loop_budget_covers_caller_and_workers_and_resets_between_tests() {
    // The two items and their unequal amounts of work use exactly one million iterations.
    let source = "function count(steps: u32): u32 {
    for (let i = 0; i < steps; i++) {}
    return steps;
}
function work(extra: u32): u32 {
    for (let i = 0; i < extra; i++) {}
    return [600000, 399998].parallelMap(count, 2).length;
}
test(work(0) === 2);
test(work(0) === 2);
function main(): void {}";
    let short = source.replace("600000, 399998", "2, 1");
    assert_eq!(
        report(&short, "test", &["--loop-limit", "5"], 0)["tests"],
        2
    );
    runtime_error(
        &short,
        &["--loop-limit", "4"],
        "loop limit exceeded (4 iterations)",
    );
    assert_eq!(report(source, "test", &[], 0)["tests"], 2);
    runtime_error(
        &source.replacen("work(0)", "work(1)", 1),
        &[],
        "loop limit exceeded",
    );
}

#[test]
fn checks_the_total_text_size_when_combining_worker_results() {
    // Each result fits by itself. Together they exceed the list limit by two bytes.
    let source = r#"function grow(start: string): string {
    let part = start;
    for (let i = 0; i < 19; i++) { part = part + part; }
    return part + "!";
}
test(["a", "b"].parallelMap(grow, 2).length === 2);
function main(): void {}"#;
    runtime_error(source, &[], "list text limit exceeded");
}

#[test]
fn unsupported_builds_explain_the_native_requirement_before_starting_tools() {
    let source = r#"@GET("/")
function price(): u32 { return [2, 3].parallelMap(n => n * 2, 2)[0]; }
function main(): void { console.log(price()); }"#;
    for args in [
        &["--target", "wasm32-wasip1"][..],
        &["--target", "x86_64-unknown-linux-gnu"],
        &["--emit=server"],
        &["--emit=browser", "--function", "price"],
        &["--emit=cgi"],
        &["--emit=worker"],
    ] {
        let output = invoke(source, "build", args, 1);
        let message = String::from_utf8_lossy(&output.stderr);
        assert!(
            message.contains("parallelMap") && message.contains("native"),
            "{args:?}: {message}"
        );
    }
}

#[test]
fn dotted_helpers_still_accept_values_when_the_namespace_shares_a_local_name() {
    let source = r#"function main(): void {
    const list = [1, 2];
    const price = 3;
    console.log(list.parallelMap(2, 5), list.parallelMap(price, 2));
    console.log(list.parallelMap((price: u32) => price * 2, 2)[1]);
}
function list.parallelMap(n: u32, m: u32): u32 { return n + m; }"#;
    let output = invoke(source, "run", &[], 0);
    assert_eq!(
        String::from_utf8(output.stdout)
            .unwrap()
            .lines()
            .collect::<Vec<_>>(),
        ["75", "4"]
    );
}

#[allow(dead_code)]
mod runtime {
    include!("../src/lists.rs.template");
    const BLASTO_LIMIT: i128 = 1_000_000;
    include!("../src/parallel.rs.template");
    include!("../src/tasks.rs.template");

    #[test]
    fn background_work_starts_before_join_and_drop_waits_for_completion() {
        use std::sync::mpsc::{channel, Receiver, Sender};
        use std::time::Duration;
        let (start, started) = channel();
        let (go, wait) = channel();
        let (done, finished) = channel();
        fn worker((start, wait, done): (Sender<()>, Receiver<()>, Sender<()>)) {
            start.send(()).unwrap();
            wait.recv_timeout(Duration::from_secs(5)).unwrap();
            done.send(()).unwrap();
        }
        let task = blasto_spawn(worker, (start, wait, done));
        started.recv_timeout(Duration::from_secs(5)).unwrap();
        go.send(()).unwrap();
        drop(task);
        finished.try_recv().unwrap();
        assert_eq!(BLASTO_ACTIVE_TASKS.get(), 0);
    }

    #[test]
    fn handles_and_parallel_maps_share_both_worker_limits() {
        use std::panic::catch_unwind;
        let mut jobs = Vec::new();
        for n in 0..8 {
            jobs.push(blasto_spawn(|x| x, n));
        }
        assert!(catch_unwind(|| blasto_spawn(|x| x, 0)).is_err());
        assert!(catch_unwind(|| blasto_parallel_map(&[1], |x| x, 2)).is_err());
        assert_eq!(jobs.pop().unwrap().join(), 7);
        assert_eq!(blasto_parallel_map(&[1], |x| x, 2)[0], 1);
        drop(jobs);
        assert_eq!(BLASTO_ACTIVE_TASKS.get(), 0);
        assert_eq!(BLASTO_WORKERS_LEFT.get(), Some(1024 - 9));
        BLASTO_WORKERS_LEFT.set(Some(1));
        assert_eq!(blasto_spawn(|x| x, 5).join(), 5);
        assert!(catch_unwind(|| blasto_spawn(|x| x, 0)).is_err());
        assert!(catch_unwind(|| blasto_parallel_map(&[1], |x| x, 2)).is_err());
        BLASTO_REMAINING.set(BLASTO_LIMIT);
        assert_eq!(BLASTO_WORKERS_LEFT.get(), Some(1024));
    }

    #[test]
    fn a_worker_failure_during_unwinding_preserves_the_caller_failure() {
        let error = std::panic::catch_unwind(|| {
            let _job = blasto_spawn(|_| panic!("worker"), 0);
            panic!("caller")
        })
        .unwrap_err();
        assert_eq!(error.downcast_ref::<&str>(), Some(&"caller"));
        assert_eq!(BLASTO_ACTIVE_TASKS.get(), 0);
    }

    #[test]
    fn workers_overlap_and_share_a_launch_limit_that_resets() {
        use std::sync::{Condvar, Mutex};
        use std::time::Duration;
        // Time out if an implementation processes both items serially.
        let arrived = Mutex::new(Vec::new());
        let ready = Condvar::new();
        BLASTO_WORKERS_LEFT.set(Some(2));
        let result = blasto_parallel_map(
            &[7, 3],
            |n| {
                let mut ids = arrived.lock().unwrap();
                ids.push(std::thread::current().id());
                ready.notify_all();
                let (ids, _) = ready
                    .wait_timeout_while(ids, Duration::from_secs(5), |ids| ids.len() < 2)
                    .unwrap();
                assert_eq!(ids.len(), 2);
                assert_ne!(ids[0], ids[1]);
                n
            },
            2,
        );
        assert_eq!(&result[..], &[7, 3]);
        assert_eq!(BLASTO_WORKERS_LEFT.get(), Some(0));
        assert!(std::panic::catch_unwind(|| blasto_parallel_map(&[1], |n| n, 2)).is_err());
        BLASTO_REMAINING.set(BLASTO_LIMIT);
        assert_eq!(BLASTO_WORKERS_LEFT.get(), Some(1024));
    }
}

#[test]
fn task_inputs_are_evaluated_once_and_moved_to_a_named_worker() {
    let source = r#"function quote(label: string): string {
    const total = Task.spawn(double, first(5));
    const name = Task.spawn(tag, label);
    return Task.join(name) + Task.join(total).toString();
}
function first(n: u32): u32 { return n + 1; }
function double(n: u32): u32 { return n * 2; }
function tag(item: string): string { return item + " "; }
test(quote("Tea") === "Tea 12");
function main(): void { console.log(quote("Coffee")); }"#;
    let result = report(source, "test", &["--coverage"], 0);
    assert_eq!(result["tests"], 1);
    for name in ["first", "double", "tag", "quote"] {
        assert_eq!(result["coverage"]["calls"][name], 1, "{result}");
    }
    let output = invoke(source, "run", &[], 0);
    assert_eq!(
        String::from_utf8(output.stdout).unwrap().trim(),
        "Coffee 12"
    );
}

#[test]
fn caller_task_and_parallel_map_share_one_budget() {
    let source = r#"function count(n: u32): u32 {
    for (let i = 0; i < n; i++) {}
    return n;
}
function total(): u32 {
    const job = Task.spawn(count, 3);
    const local = count(2);
    const mapped = [1, 2].parallelMap(count, 2);
    return Task.join(job) + local + mapped[0] + mapped[1];
}
test(total() === 8);
test(total() === 8);
function main(): void {}"#;
    assert_eq!(
        report(source, "test", &["--loop-limit", "10"], 0)["tests"],
        2
    );
    runtime_error(
        source,
        &["--loop-limit", "9"],
        "loop limit exceeded (9 iterations)",
    );
}

#[test]
fn failed_tasks_propagate_on_explicit_join_and_early_return() {
    let source = r#"function double(n: u8): u8 { return n * 2; }
function total(): u8 {
    const job = Task.spawn(double, 128);
    return Task.join(job);
}
test(total() === 1);
function main(): void { console.log(total()); }"#;
    runtime_error(source, &["--release"], "overflow");
    runtime_error(
        &source.replace("Task.join(job)", "1"),
        &["--release"],
        "overflow",
    );
    let output = invoke(source, "run", &["--release"], 101);
    assert!(String::from_utf8_lossy(&output.stderr).contains("multiplication overflow in double"));
}

#[test]
fn workers_cannot_launch_tasks_or_nested_parallel_maps() {
    let source = r#"function double(n: u32): u32 { return n * 2; }
function work(n: u32): u32 {
    const nested = Task.spawn(double, n);
    return Task.join(nested);
}
function total(): u32 {
    const job = Task.spawn(work, 3);
    return Task.join(job);
}
test(total() === 6);
function main(): void {}"#;
    runtime_error(source, &[], "nested background tasks");
    runtime_error(
        &source.replace("test(total()", "test([3].parallelMap(work, 2)[0]"),
        &[],
        "nested background tasks",
    );
    let in_task = source
        .replace("const nested = Task.spawn(double, n);", "")
        .replace("Task.join(nested)", "[n].parallelMap(double, 2)[0]");
    runtime_error(&in_task, &[], "nested parallel maps");
}

#[test]
fn task_programs_reject_other_hosts_and_host_dependencies() {
    let source = r#"export function double(n: u32): u32 { return n * 2; }
@GET("/")
export function price(): u32 {
    const job = Task.spawn(double, 3);
    return Task.join(job);
}
function main(): void { console.log(price()); }"#;
    for args in [
        &["--target", "wasm32-wasip1"][..],
        &["--target", "x86_64-unknown-linux-gnu"],
        &["--emit=server"],
        &["--emit=browser", "--function", "price"],
        &["--emit=native", "--function", "price"],
        &["--emit=cgi"],
        &["--emit=worker"],
        &["--emit=worker-module"],
    ] {
        let error = invoke(source, "build", args, 1);
        assert!(
            String::from_utf8_lossy(&error.stderr).contains("Task.spawn requires a native CLI"),
            "{args:?}: {error:?}"
        );
    }
    for prefix in [
        "import { readText } from \"blasto:fs\"; function read(): string { return readText(\"x\") ?? \"\"; }",
        "import { slugify } from \"rust:slug@0.1\";",
        "import { total } from \"rust:dylib:prices\";",
        "rust { fn native() {} }",
    ] {
        let error = invoke(&format!("{prefix}\n{source}"), "build", &[], 1);
        assert!(String::from_utf8_lossy(&error.stderr).contains("without blasto: imports"), "{error:?}");
    }
}
