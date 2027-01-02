//! Floats, bytes, maps, sets, enums, `match` and type parameters. Each program
//! goes through the real CLI, is built as a native binary and has its output
//! compared exactly.
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Output};
use std::sync::atomic::{AtomicUsize, Ordering};

struct Work(PathBuf);

impl Work {
    fn new(source: &str) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let root = std::env::temp_dir().join(format!(
            "blasto types {} {}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&root).unwrap();
        fs::write(root.join("main.blasto"), source).unwrap();
        Self(root)
    }

    fn command(&self, args: &[&str]) -> Output {
        Command::new(env!("CARGO_BIN_EXE_blasto"))
            .current_dir(&self.0)
            .args(args)
            .output()
            .unwrap()
    }
}

impl Drop for Work {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn text(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).unwrap()
}

/// Build and run a program, then check every line it prints.
fn prints(source: &str, args: &[&str], expected: &[&str]) {
    let work = Work::new(source);
    let output = work.command(&[&["run", "main.blasto", "--"], args].concat());
    assert!(
        output.status.success(),
        "{}\n{source}",
        text(output.stderr.clone())
    );
    let printed = text(output.stdout);
    assert_eq!(printed.lines().collect::<Vec<_>>(), expected, "{source}");
}

/// Run the statements inside main, after some declarations.
fn main_prints(declarations: &str, body: &str, expected: &[&str]) {
    let source = format!("{declarations}\nfunction main(): void {{\n{body}\n}}\n");
    prints(&source, &[], expected);
}

fn tests_pass(source: &str, count: u64) {
    let work = Work::new(source);
    let output = work.command(&["test", "main.blasto", "--json"]);
    let report = text(output.stdout);
    let report: Value = serde_json::from_str(&report).unwrap();
    assert_eq!(report["ok"], true, "{report}");
    assert_eq!(report["tests"], count, "{report}");
}

/// The program must not compile. Check where and why.
fn rejected(source: &str, line: u64, code: &str, problem: &str) {
    let work = Work::new(source);
    let output = work.command(&["check", "main.blasto", "--json"]);
    assert!(!output.status.success(), "{source}");
    let error: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(error["code"], code, "{error}");
    assert_eq!(error["line"], line, "{error}");
    let message = error["message"].as_str().unwrap();
    assert!(message.contains(problem), "{problem}: {error}");
    for internal in ["blasto_", "Record_", "Param_", "f64", "Vec<", "Blasto"] {
        assert!(!message.contains(internal), "{internal}: {error}");
    }
}

fn main_rejected(declarations: &str, body: &str, line: u64, code: &str, problem: &str) {
    let source = format!("{declarations}\nfunction main(): void {{\n{body}\n}}\n");
    rejected(&source, line, code, problem);
}

/// The program compiles and then stops with a message.
fn stops(body: &str, problem: &str) {
    let work = Work::new(&format!("function main(): void {{\n{body}\n}}\n"));
    let output = work.command(&["run", "main.blasto"]);
    assert!(!output.status.success(), "{body}");
    let stderr = text(output.stderr);
    assert_eq!(stderr.trim(), problem, "{body}");
}

const SHAPE: &str = "enum Shape { Circle(radius: float), Rect(width: float, height: float), Point }
function area(shape: Shape): float {
    return match (shape) {
        Shape.Circle(radius) => 3.14 * radius * radius,
        Shape.Rect(width, height) => width * height,
        Shape.Point => 0.0,
    };
}";

#[test]
fn floats_calculate_compare_and_print() {
    main_prints(
        "function half(n: float): float { return n / 2.0; }\nfunction same(n: f64): f64 { return n; }",
        r#"console.log(3.14, " ", 0.5, " ", -2.5, " ", 1.0, " ", 1.5e3, " ", 25e-1);
        console.log(half(5.0), " ", same(1.25) + 1.0, " ", 2.0 - 0.5 * 3.0, " ", -7.5 % 2.0);
        console.log(1.5 < 2.5, " ", 1.5 === 1.5, " ", 2.0 !== 2.0, " ", 2.5 >= 3.0);
        console.log(`Total ${0.1 + 0.2}`);
        let n = 10.0;
        n += 2.5; n -= 0.5; n *= 2.0; n /= 5.0; n %= 3.0;
        console.log(n, " ", -n);
        const zero = 0.0;
        console.log(-zero, " ", zero === -zero);"#,
        &[
            "3.14 0.5 -2.5 1 1500 2.5",
            "2.5 2.25 0.5 -1.5",
            "true true false false",
            "Total 0.30000000000000004",
            "1.7999999999999998 -1.7999999999999998",
            "0 true",
        ],
    );
}

#[test]
fn floats_work_in_inputs_lists_interfaces_and_json() {
    let source = r#"interface Reading { place: string; temp: float; }
function average(temps: float[]): float {
    return temps.reduce((sum, temp) => sum + temp, 0.0) / float(temps.length);
}
function main(price: float, count: u8): void {
    console.log(price * float(count));
    const temps: float[] = JSON.parse("[1, 2.5, -3e1]");
    temps.push(0.5);
    console.log(average(temps), " ", JSON.stringify(temps));
    const saved: Reading = JSON.parse("{\"place\":\"Lima\",\"temp\":21.5}");
    console.log(saved.temp + 0.5, " ", JSON.stringify(saved));
    if (const wrong: float[] = JSON.parse("[1e999]")) { console.log(wrong.length); }
    else { console.log("too large"); }
}
test(average([1.0, 2.0]) === 1.5);
"#;
    prints(
        source,
        &["2.5", "3"],
        &[
            "7.5",
            "-6.5 [1,2.5,-30,0.5]",
            r#"22 {"place":"Lima","temp":21.5}"#,
            "too large",
        ],
    );
    tests_pass(source, 1);

    let work = Work::new(source);
    for wrong in ["NaN", "inf", "1e999", "+1", "1.", ".5", "", "0x1"] {
        let output = work.command(&["run", "main.blasto", "--", wrong, "3"]);
        assert_eq!(output.status.code(), Some(2), "{wrong}");
        assert!(text(output.stderr).contains("price: float"), "{wrong}");
    }
}

#[test]
fn float_conversions_are_exact_or_fail() {
    main_prints(
        "",
        r#"const count: u32 = 3;
        console.log(float(count) / 2.0, " ", float("2.25"), " ", float(true));
        console.log(float("soon") ?? 0.5, " ", float("NaN") ?? 0.5);
        if (const n = float("1e3")) { console.log(n); } else { console.log("no"); }
        const large: i64 = 9007199254740993;
        console.log(float(large) ?? -1.0);
        console.log(float(170141183460469231731687303715884105727) ?? -1.0);
        console.log(u32(4.0), " ", u8(Math.round(2.5)), " ", i32(Math.floor(-2.5)));
        if (const n = u8(2.5)) { console.log(n); } else { console.log("not whole"); }
        console.log(Math.ceil(2.1), Math.trunc(-2.9), Math.sqrt(6.25), Math.abs(-1.5));
        console.log(Math.min(1.5, 2.5), Math.max(3, 4), Math.clamp(5.5, 0.0, 1.0));"#,
        &[
            "1.5 2.25 1",
            "0.5 0.5",
            "1000",
            "-1",
            "-1",
            "4 3 -3",
            "not whole",
            "3-22.51.5",
            "1.541",
        ],
    );
}

#[test]
fn floats_never_become_infinite_or_nan() {
    stops(
        "const zero = 0.0;\nconsole.log(1.0 / zero);",
        "division by zero in main at line 3, column 17",
    );
    stops(
        "const zero = 0.0;\nconsole.log(1.0 % zero);",
        "remainder by zero in main at line 3, column 17",
    );
    stops(
        "const big = 1e308;\nconsole.log(big * 10.0);",
        "float result out of range in main at line 3, column 17",
    );
    stops(
        "let big = 1e308;\nbig += big;",
        "float result out of range in main at line 3, column 5",
    );
    stops(
        "console.log(Math.sqrt(-1.0));",
        "square root of a negative number in main at line 2, column 13",
    );
    stops(
        "console.log(float(\"tea\"));",
        "invalid or inexact float in main at line 2, column 13",
    );
}

#[test]
fn floats_and_integers_never_mix() {
    for (body, line, code, problem) in [
        ("console.log(1.5 + 1);", 3, "compile", "expected `float`"),
        ("const n: float = 2;", 3, "compile", "expected `float`"),
        ("const n: u32 = 2.5;", 3, "compile", "found `float`"),
        (
            "const n: u32 = 2;\nconsole.log(n < 2.5);",
            4,
            "compile",
            "found `float`",
        ),
        ("let n = 1.5;\nn++;", 4, "compile", "need an integer"),
        ("console.log(1e999);", 3, "parse", "too large for a float"),
        (
            "console.log(\"a\" + 1.5);",
            3,
            "compile",
            "expected `string`",
        ),
        ("const n: number = 1;", 3, "parse", "or use float"),
    ] {
        main_rejected("", body, line, code, problem);
    }
}

#[test]
fn bytes_hold_encode_and_compare_data() {
    main_prints(
        "interface File { name: string; data: bytes; }
        function join(a: bytes, b: bytes): bytes { return a + b; }",
        r#"const raw = Bytes.fromString("Café");
        console.log(raw.length, " ", raw[0], " ", raw.at(-1) ?? 0, " ", raw[9] ?? 7);
        console.log(Bytes.toHex(raw), " ", Bytes.toBase64(raw), " ", Bytes.toBase64Url(raw));
        console.log(Bytes.toString(raw.slice(0, 3)), " ", raw.slice(4, 99).length);
        console.log(raw === Bytes.fromString("Café"), " ", raw !== raw.slice(0, 2));
        console.log(Bytes.toString(join(Bytes.from([72]), Bytes.fromHex("69"))));
        console.log(Bytes.fromBase64("Pz8+").length, " ", Bytes.fromBase64Url("Pz8-") === Bytes.fromString("??>"));
        let all = Bytes.fromString("a");
        all += Bytes.fromString("b");
        let sum: u32 = 0;
        for (const byte of all) { sum += u32(byte); }
        console.log(sum, " ", all.map(byte => byte + 1).length);
        const file: File = { name: "a.txt", data: all };
        const saved = JSON.stringify(file);
        const back: File = JSON.parse(saved);
        console.log(saved, " ", back === file);
        const list: bytes[] = [all, raw];
        console.log(list.length, " ", list[1].length);"#,
        &[
            "5 67 169 7",
            "436166c3a9 Q2Fmw6k= Q2Fmw6k",
            "Caf 1",
            "true true",
            "Hi",
            "3 true",
            "195 2",
            r#"{"name":"a.txt","data":"YWI="} true"#,
            "2 5",
        ],
    );
}

#[test]
fn invalid_encoded_text_gives_a_reason() {
    main_prints(
        "function why(text: string): string {
            if (const raw: bytes = Bytes.fromHex(text)) { return Bytes.toHex(raw); }
            else (const reason) { return reason; }
        }",
        r#"console.log(why("4869"), ", ", why("486"), ", ", why("zz"));
        for (const text of ["SGk", "SGl=", "SG k", "SGk=="]) {
            console.log(Bytes.toHex(Bytes.fromBase64(text) ?? Bytes.fromString("")), "-");
        }
        for (const text of ["SGk=", "Pz8+", "SGl"]) {
            console.log(Bytes.toHex(Bytes.fromBase64Url(text) ?? Bytes.fromString("")), "-");
        }
        console.log(Bytes.toString(Bytes.from([255])) ?? "not text");"#,
        &[
            "4869, the text is not valid hex, the text is not valid hex",
            "-",
            "-",
            "-",
            "-",
            "-",
            "-",
            "-",
            "not text",
        ],
    );
    stops(
        "const raw = Bytes.fromHex(\"zz\");\nconsole.log(raw.length);",
        "the text is not valid hex in main at line 2, column 13",
    );
    main_rejected(
        "",
        "const raw: bytes = \"tea\";",
        3,
        "compile",
        "expected `bytes`, found `string`",
    );
    main_rejected(
        "",
        "console.log(Bytes.fromString(\"tea\"));",
        3,
        "compile",
        "cannot print this value directly",
    );
}

#[test]
fn maps_store_look_up_and_loop_in_key_order() {
    main_prints(
        "function tally(words: string[]): Map<string, i64> {
            const counts = new Map<string, i64>();
            for (const word of words) { counts.set(word, (counts.get(word) ?? 0) + 1); }
            return counts;
        }
        function total(counts: Map<string, i64>): i64 {
            let sum: i64 = 0;
            for (const [_, count] of counts) { sum += count; }
            return sum;
        }
        function renamed(counts: Map<string, i64>, name: string): Map<string, i64> {
            let copy = counts;
            copy.set(name, 9);
            return copy;
        }
        interface Item { name: string; price: float; }",
        r#"const counts = tally(["tea", "milk", "tea"]);
        for (const [word, count] of counts) { console.log(word, " ", count); }
        console.log(counts.size, counts.length, " ", counts.has("tea"), " ", total(counts));
        console.log(counts.keys().join(","), " ", JSON.stringify(counts.values()), " ", JSON.stringify(counts));
        const more = renamed(counts, "rice");
        console.log(more.size, counts.size, " ", more === counts, " ", counts === tally(["tea", "tea", "milk"]));
        console.log(counts.delete("tea"), " ", counts.delete("tea"), " ", counts.size);
        if (const count = counts.get("tea")) { console.log(count); } else { console.log("none"); }
        const items: Map<u32, Item> = new Map();
        items.set(2, { name: "Tea", price: 2.5 });
        items.set(1, { name: "Milk", price: 1.5 });
        for (const [id, item] of items) { console.log(id, " ", item.name, " ", item.price); }
        items.delete(1);
        console.log(items.size);"#,
        &[
            "milk 1",
            "tea 2",
            "22 true 3",
            r#"milk,tea [1,2] {"milk":1,"tea":2}"#,
            "32 false true",
            "true false 1",
            "none",
            "1 Milk 1.5",
            "2 Tea 2.5",
            "1",
        ],
    );
}

#[test]
fn sets_keep_one_of_each_value() {
    main_prints(
        "function unique(names: string[]): Set<string> { return new Set<string>(names); }
        function shared(a: Set<string>, b: Set<string>): u32 {
            let count: u32 = 0;
            for (const name of a.values()) { if (b.has(name)) { count += 1; } }
            return count;
        }",
        r#"const seen = new Set<string>();
        seen.add("b"); seen.add("a"); seen.add("b");
        console.log(seen.size, seen.length, " ", seen.values().join(","), " ", seen.has("c"));
        console.log(shared(seen, unique(["b", "c", "b"])), " ", JSON.stringify(seen));
        if (seen.delete("a")) { console.log("gone ", seen.size); }
        const numbers = new Set<i8>();
        numbers.add(3); numbers.add(-1);
        console.log(numbers.values()[0]);"#,
        &["22 a,b false", r#"1 ["a","b"]"#, "gone 1", "-1"],
    );
}

#[test]
fn set_combinations_own_only_their_results() {
    main_prints(
        r#"function combine<T>(a: Set<T>, b: Set<T>): Set<T> {
            return a.union(b);
        }"#,
        r#"const a = new Set(["Ada", "Bo", "Ada"]);
        const b = new Set(["Cy", "Bo"]);
        const c = a.union(b);
        c.add("Di");
        const d = (combine(a, b).difference(a.intersection(b)));
        d.delete("Cy");
        const e = true ? a.symmetricDifference(b) : a.union(b);
        e.clear();
        console.log(c.values().join(", "), " / ", d.values().join(", "), " / ", e.size);
        console.log(a.values().join(", "), " / ", b.values().join(", "));
        const n = new Set([true]).union(new Set([false])).size;
        console.log(n + 1);
        console.log(a.difference(a).size, " ", a.intersection(new Set<string>()).size);"#,
        &["Ada, Bo, Cy, Di / Ada / 0", "Ada, Bo / Bo, Cy", "3", "0 0"],
    );
}

#[test]
fn set_combinations_count_only_distinct_result_values() {
    main_prints(
        "",
        r#"const left = new Set<u32>();
        const right = new Set<u32>();
        for (let i: u32 = 0; i < 1024; i++) {
            left.add(i);
            if (i > 0) { right.add(i); }
        }
        console.log(left.union(right).size, " ", left.symmetricDifference(right).size);
        const full = new Set<string>();
        full.add("🍵".repeat(262144));
        const copy = full.union(full);
        console.log(copy.size, " ", copy.symmetricDifference(full).size);
        copy.clear();
        copy.add("x");
        console.log(copy.size, " ", full.size);"#,
        &["1024 1", "1 0", "1 1"],
    );
    stops(
        r#"const a = new Set<u32>();
for (let i: u32 = 0; i < 1024; i++) { a.add(i); }
const b = new Set<u32>();
b.add(1024);
console.log(a.union(b).size);"#,
        "set limit exceeded (1024 values) in main at line 6, column 15",
    );
    stops(
        r#"const a = new Set<string>();
a.add("🍵".repeat(262144));
const b = new Set(["x"]);
console.log(a.symmetricDifference(b).size);"#,
        "set text limit exceeded (1 MiB) in main at line 5, column 15",
    );
}

#[test]
fn set_combinations_preserve_bound_calls_and_forward_helpers() {
    prints(
        r#"trait Price { difference(n: u32): u32; }
        interface Bill implements Price { cents: u32; }
        function Bill.difference(item: Bill, n: u32): u32 { return item.cents - n; }
        function left<T extends Price>(item: T): u32 { return item.difference(2); }
        function main(): void {
            const bill: Bill = { cents: 7 };
            const bag = new Set<u32>();
            const plus = (n: u32): u32 => n + 1;
            console.log(left(bill), " ", bag.union(plus), " ", bag.size);
        }
        function bag.union(f: (n: u32) => u32): u32 { return f(1); }"#,
        &[],
        &["5 2 0"],
    );
}

#[test]
fn set_comparisons_borrow_both_inputs_and_accept_temporary_sets() {
    main_prints(
        r#"function covers(left: Set<u32>, right: Set<u32>): boolean {
            return left.isSupersetOf(right) && right.isSubsetOf(left);
        }"#,
        r#"const all = new Set<u32>();
        const even = new Set<u32>();
        const odd = new Set<u32>();
        console.log(covers(all, even), " ", all.isDisjointFrom(all));
        for (let i: u32 = 0; i < 1024; i++) {
            all.add(i);
            if (i % 2 === 0) { even.add(i); } else { odd.add(i); }
        }
        console.log(covers(all, even), " ", even.isDisjointFrom(odd));
        console.log(all.isSubsetOf(even), " ", odd.isSupersetOf(all));
        console.log(all.isSubsetOf(all), " ", odd.isDisjointFrom(odd));
        even.add(1);
        console.log(even.isDisjointFrom(odd), " ", all.size, " ", odd.size);
        const lunch = new Set(["茶", "🍵", "茶"]);
        console.log(new Set(["茶"]).isSubsetOf(lunch), " ", lunch.size);
        console.log(new Set([true]).isDisjointFrom(new Set([false])));"#,
        &[
            "true true",
            "true true",
            "false false",
            "true false",
            "false 1024 512",
            "true 2",
            "true",
        ],
    );
}

#[test]
fn set_comparisons_keep_dotted_helpers_and_bound_trait_calls() {
    prints(
        r#"trait Member { isSubsetOf(n: u32): boolean; }
        interface Row implements Member { places: u32; }
        function Row.isSubsetOf(item: Row, n: u32): boolean { return item.places <= n; }
        function fits<T extends Member>(item: T): boolean { return item.isSubsetOf(2); }
        function main(): void {
            const row: Row = { places: 2 };
            const bag = new Set<string>();
            console.log(fits(row));
            console.log(bag.isSubsetOf(4));
            console.log(bag.size);
        }
        function bag.isSubsetOf(n: u32): u32 { return n + 1; }"#,
        &[],
        &["true", "5", "0"],
    );
}

#[test]
fn set_comparison_names_allow_callbacks_for_forward_declared_helpers() {
    prints(
        r#"function main(): void {
            const bag = new Set<u32>();
            const plus = (n: u32): u32 => n + 1;
            console.log(bag.isSubsetOf(plus));
            console.log(bag.isSupersetOf(2, plus));
            bag.isDisjointFrom(plus);
        }
        function bag.isSubsetOf(f: (n: u32) => u32): u32 { return f(1); }
        function bag.isSupersetOf(n: u32, f: (n: u32) => u32): u32 { return f(n); }
        function bag.isDisjointFrom(f: (n: u32) => u32): void { console.log(f(3)); }"#,
        &[],
        &["2", "3", "4"],
    );
    main_rejected(
        "",
        "const bag = new Set<u32>();\nconst plus = (n: u32): u32 => n + 1;\nconsole.log(bag.isSubsetOf(plus));",
        5,
        "parse",
        "call `plus` or pass it as a callback",
    );
}

#[test]
fn set_keys_and_values_make_independent_sorted_copies() {
    main_prints(
        "",
        r#"const seats = new Set<u32>([10, 2, 10]);
        let numbers: u32[] = seats.keys();
        numbers.push(5);
        console.log(JSON.stringify(seats.keys()), " ", JSON.stringify(seats.values()));
        seats.clear();
        console.log(JSON.stringify(numbers), " ", seats.keys().length);
        console.log(JSON.stringify(new Set([true, false, true]).keys()));"#,
        &["[2,10] [2,10]", "[2,10,5] 0", "[false,true]"],
    );
}

#[test]
fn get_or_insert_keeps_the_first_value_and_evaluates_arguments_in_order() {
    main_prints(
        "",
        r#"const prices = new Map<string, u32>();
        prices.getOrInsert("Tea", 150);
        console.log(prices.getOrInsert("Tea", 175), " ", prices.getOrInsert("Milk", 125));
        prices.set("Tea", 0);
        console.log(prices.getOrInsert("Tea", 200), " ", prices.size);
        const notes = new Map<u8, string>();
        console.log(notes.getOrInsert(1, "") === "", notes.getOrInsert(1, "later") === "");
        const flags = new Map<string, boolean>();
        flags.set("A", false);
        flags.set("B", true);
        const key = flags.getOrInsert(flags.delete("B") ? "C" : "B", flags.has("B"));
        console.log(key, " ", flags.size);
        console.log(flags.getOrInsert("A", prices.delete("Tea")), " ", prices.size);
        console.log(prices.getOrInsert("Tea", prices.getOrInsert("Milk", 200,)));
        prices.clear();
        console.log(prices.getOrInsert("Tea", 175));"#,
        &[
            "150 125", "0 2", "truetrue", "false 2", "false 1", "125", "175",
        ],
    );
}

#[test]
fn get_or_insert_copies_nested_values_and_saves_records() {
    main_prints(
        "interface Drink { cents: u32; }",
        r#"const menu = new Map<string, Drink>();
        const cup = menu.getOrInsert("Tea", { cents: 150 });
        console.log(cup.cents, " ", menu.getOrInsert("Tea", { cents: 175 }).cents);
        const groups = new Map<boolean, u32[]>();
        let first = groups.getOrInsert(false, [1, 2]);
        first.set(0, 3);
        let second = groups.getOrInsert(false, []);
        second.set(1, 4);
        console.log(JSON.stringify(first), " ", JSON.stringify(second));
        console.log(JSON.stringify(groups.getOrInsert(false, [9])));"#,
        &["150 150", "[3,2] [1,4]", "[1,2]"],
    );
}

#[test]
fn get_or_insert_checks_limits_only_for_a_missing_key() {
    main_prints(
        "",
        r#"const seats = new Map<u32, u32>();
        for (let i: u32 = 0; i < 1024; i++) { seats.getOrInsert(i, i); }
        console.log(seats.getOrInsert(0, 3), " ", seats.size);
        const labels = new Map<u32, string>();
        labels.getOrInsert(1, "🍵".repeat(262144));
        console.log(labels.getOrInsert(1, "later").length);"#,
        &["0 1024", "262144"],
    );
    stops(
        "const m = new Map<u32, u32>();\nfor (let i: u32 = 0; i < 1024; i++) { m.set(i,i); }\nconsole.log(m.getOrInsert(1024, 1));",
        "map limit exceeded (1024 entries) in main at line 4, column 15",
    );
    stops(
        "const m = new Map<u32, string>();\nm.set(1, \"a\".repeat(1048576));\nm.getOrInsert(2, \"x\");",
        "map text limit exceeded (1 MiB) in main at line 4, column 3",
    );
}

#[test]
fn get_or_insert_keeps_dotted_helpers_and_bound_methods() {
    prints(
        r#"trait Quote { getOrInsert(): u32; }
        interface Cup implements Quote { price: u32; }
        function Cup.getOrInsert(cup: Cup): u32 { return cup.price; }
        function offer<T extends Quote>(cup: T): u32 { return cup.getOrInsert(); }
        function main(): void {
            const cup: Cup = { price: 80 };
            const prices = new Map<string, u32>();
            console.log(prices.getOrInsert(offer(cup)), " ", prices.size);
        }
        function prices.getOrInsert(n: u32): u32 { return n + 5; }"#,
        &[],
        &["85 0"],
    );
}

#[test]
fn get_or_insert_requires_a_local_map_and_two_typed_arguments() {
    for call in [
        "m.getOrInsert()",
        "m.getOrInsert(1)",
        "m.getOrInsert(1, 2, 3)",
    ] {
        main_rejected(
            "",
            &format!("const m = new Map<u32, u32>();\n{call};"),
            4,
            "parse",
            "key and a default value",
        );
    }
    for (body, expected) in [
        (
            r#"m.getOrInsert("Tea", "one");"#,
            "expected `u32`, found `string`",
        ),
        (r#"console.log(m.getOrInsert(3, 5));"#, "expected `string`"),
        (
            "const s = new Set<u32>(); s.getOrInsert(1, 1);",
            "requires a Map",
        ),
    ] {
        main_rejected(
            "",
            &format!("const m = new Map<string, u32>();\n{body}"),
            4,
            "compile",
            expected,
        );
    }
    main_rejected(
        "",
        "console.log(new Map<u32, u32>().getOrInsert(1, 2));",
        3,
        "parse",
        "named Map",
    );
    rejected("function read(m: Map<u32, u32>): u32 { return m.getOrInsert(1, 1); }\nfunction main(): void {}", 1, "compile", "cannot change its parameter");
}

#[test]
fn clear_empties_only_the_named_collection() {
    main_prints(
        "",
        r#"const orders = new Map<string, u32[]>();
        const guests = new Set<string>();
        orders.set("Tea", [1, 2]);
        guests.add("Jo");
        let saved = orders;
        let names = guests;
        orders.clear();
        guests.clear();
        orders.clear();
        guests.clear();
        console.log(orders.size, guests.length, " ", orders.has("Tea"), " ", guests.delete("Jo"));
        console.log(JSON.stringify(orders), " ", JSON.stringify(guests));
        orders.set("Tea", [3]);
        guests.add("Mia");
        console.log(JSON.stringify(orders), " ", JSON.stringify(guests));
        console.log(JSON.stringify(saved), " ", JSON.stringify(names));"#,
        &[
            "00 false false",
            "{} []",
            r#"{"Tea":[3]} ["Mia"]"#,
            r#"{"Tea":[1,2]} ["Jo"]"#,
        ],
    );
}

#[test]
fn clear_restores_the_entry_and_utf8_limits() {
    main_prints(
        "",
        r#"const orders = new Map<u32, string>();
        const guests = new Set<string>();
        const full = "🍵".repeat(262144);
        orders.set(1, full);
        guests.add(full);
        orders.clear();
        guests.clear();
        for (let i: u32 = 0; i < 1024; i++) {
            orders.set(i, i.toString());
            guests.add(i.toString());
        }
        console.log(orders.size, " ", guests.size);
        orders.clear();
        guests.clear();
        orders.set(2, full);
        guests.add(full);
        console.log(orders.size, " ", guests.size);"#,
        &["1024 1024", "1 1"],
    );
}

#[test]
fn clear_keeps_dotted_helpers_and_bound_trait_calls() {
    prints(
        r#"trait Balance { clear(): u32; }
        interface Bill implements Balance { due: u32; }
        function Bill.clear(item: Bill): u32 { return item.due; }
        function price<T extends Balance>(item: T): u32 { return item.clear(); }
        function main(): void {
            const bill: Bill = { due: 7 };
            const items = new Set<u32>();
            items.add(1);
            items.clear(price(bill));
            console.log(items.size);
        }
        function items.clear(x: u32): void { console.log(x); }"#,
        &[],
        &["7", "1"],
    );
}

#[test]
fn a_full_map_or_set_stops_the_program() {
    stops(
        "const all = new Map<u32, u32>();\nfor (let i: u32 = 0; i < 1025; i++) {\nall.set(i, i);\n}",
        "map limit exceeded (1024 entries) in main at line 4, column 5",
    );
    stops(
        "const all = new Set<u32>();\nfor (let i: u32 = 0; i < 1025; i++) {\nall.add(i);\n}",
        "set limit exceeded (1024 values) in main at line 4, column 5",
    );
}

#[test]
fn map_and_set_mistakes_are_explained() {
    let map = "const counts = new Map<string, u32>();\n";
    for (body, line, code, problem) in [
        ("counts.clear(1);", 4, "parse", "without arguments"),
        (
            "console.log(new Set<u32>().keys(1));",
            4,
            "parse",
            "without arguments",
        ),
        (
            "console.log([1].keys().length);",
            4,
            "compile",
            "`.keys()` requires a Map or a Set",
        ),
        (
            "console.log(counts.union(new Set<u32>()));",
            4,
            "compile",
            "`.union()` requires two Sets of the same type",
        ),
        (
            "console.log(new Set<u32>().difference(new Set<u8>()));",
            4,
            "compile",
            "expected `Set<u32>`, found `Set<u8>`",
        ),
        (
            "console.log(new Set<u32>().isSubsetOf());",
            4,
            "parse",
            "needs one Set of the same type",
        ),
        (
            "console.log(counts.isDisjointFrom(new Set<u32>()));",
            4,
            "compile",
            "requires two Sets of the same type",
        ),
        (
            "console.log(new Set<u32>().isSubsetOf([1]));",
            4,
            "compile",
            "expected `Set<u32>`",
        ),
        (
            "console.log(new Set<u32>().isSupersetOf(new Set<u8>()));",
            4,
            "compile",
            "expected `Set<u32>`, found `Set<u8>`",
        ),
        (
            "console.log(counts.clear());",
            4,
            "parse",
            "as its own statement",
        ),
        (
            "const items = [1];\nitems.clear();",
            5,
            "compile",
            "`.clear()` requires a Map or a Set",
        ),
        ("counts.get(\"a\");", 4, "parse", ".get()"),
        ("console.log(counts.get(\"a\"));", 4, "parse", ".get()"),
        ("counts.set(1, 2);", 4, "compile", "expected `string`"),
        ("counts.set(\"a\", \"b\");", 4, "compile", "expected `u32`"),
        (
            "counts.add(\"a\");",
            4,
            "compile",
            "`.add()` requires a Set",
        ),
        ("console.log(counts);", 4, "compile", "cannot print"),
        (
            "console.log([1].has(1));",
            4,
            "compile",
            "`.has()` requires a Map or a Set",
        ),
        (
            "for (const name of counts) {}",
            4,
            "compile",
            "`const [key, value] of map`",
        ),
        (
            "const all = new Map<Set<u8>, u32>();",
            4,
            "parse",
            "a Map key or Set value",
        ),
        (
            "const all = new Map<float, u32>();",
            4,
            "parse",
            "A Map key or Set value",
        ),
        (
            "const all = new Map<string, Set<u8>>();\nall.set(\"a\", 1);",
            5,
            "compile",
            "expected `Set<u8>`, found integer",
        ),
        ("const all = new Date();", 4, "parse", "`new` makes a Map"),
    ] {
        main_rejected("", &format!("{map}{body}"), line, code, problem);
    }
    rejected(
        "function add(all: Set<u8>): u32 {\n    all.add(1);\n    return all.size;\n}\nfunction main(): void {}",
        2,
        "compile",
        "cannot change its parameter `all`",
    );
}

#[test]
fn enums_and_match_choose_by_variant() {
    main_prints(
        &format!(
            "{SHAPE}
interface Drawing {{ name: string; shape: Shape; }}
function name(shape: Shape): string {{
    return match (shape) {{ Shape.Point => \"dot\", Shape.Rect(width, _) => `wide ${{width}}`, _ => \"other\" }};
}}"
        ),
        r#"console.log(area(Shape.Circle(2.0)), " ", area(Shape.Rect(2.0, 1.5)), " ", area(Shape.Point));
        console.log(name(Shape.Point), " ", name(Shape.Rect(3.0, 1.0)), " ", name(Shape.Circle(1.0)));
        const shapes = [Shape.Point, Shape.Circle(1.0)];
        console.log(shapes.map(area).reduce((a, b) => a + b, 0.0), " ", shapes[0] === Shape.Point, " ", Shape.Circle(1.0) === Shape.Circle(2.0));
        const drawing: Drawing = { name: "a", shape: Shape.Rect(1.0, 2.5) };
        const saved = JSON.stringify(drawing);
        const back: Drawing = JSON.parse(saved);
        console.log(saved, " ", back === drawing);
        const list: Shape[] = JSON.parse("[\"Point\",{\"Circle\":{\"radius\":2}}]");
        console.log(list.length, " ", JSON.stringify(list));
        for (const text of ["\"Oval\"", "\"Circle\"", "{\"Circle\":{}}", "{\"Circle\":{\"radius\":\"a\"}}", "{}"]) {
            if (const shape: Shape = JSON.parse(text)) { console.log(area(shape)); } else { console.log("bad"); }
        }"#,
        &[
            "12.56 3 0",
            "dot wide 3 other",
            "3.14 true false",
            r#"{"name":"a","shape":{"Rect":{"width":1,"height":2.5}}} true"#,
            r#"2 ["Point",{"Circle":{"radius":2}}]"#,
            "bad",
            "bad",
            "bad",
            "bad",
            "bad",
        ],
    );
}

#[test]
fn match_works_with_numbers_text_and_statements() {
    let source = r#"enum Step { Skip, Stop, Take(count: u32) }
function size(count: i32): string {
    match (count) {
        0 => { return "none"; }
        1 | 2 => { return "few"; }
        -1 => { return "owed"; }
        _ => { return "many"; }
    }
}
function run(steps: Step[]): u32 {
    let total: u32 = 0;
    for (const step of steps) {
        match (step) {
            Step.Skip => { continue; }
            Step.Stop => { break; }
            Step.Take(count) => {
                const twice = count * 2;
                total += twice;
            }
        }
    }
    return total;
}
function drink(name: string, hot: boolean): string {
    return match (name) {
        "tea" | "coffee" => match (hot) { true => "mug", false => "glass" },
        _ => "cup",
    };
}
test(size(0) === "none");
test(size(2) === "few");
test(size(-1) === "owed");
test(size(7) === "many");
test(run([Step.Take(2), Step.Skip, Step.Take(3), Step.Stop, Step.Take(9)]) === 10);
test(drink("tea", true) === "mug");
test(drink("coffee", false) === "glass");
test(drink("water", true) === "cup");
function main(): void {}"#;
    tests_pass(source, 8);
}

#[test]
fn a_match_must_handle_every_case() {
    let start = "const shape = Shape.Point;\n";
    for (arms, problem) in [
        (
            "Shape.Circle(_) => 1, Shape.Point => 2",
            "does not handle `Shape.Rect`",
        ),
        (
            "Shape.Point => 2",
            "does not handle `Shape.Circle`, `Shape.Rect`",
        ),
        ("_ => 1, Shape.Point => 2", "can never run"),
        (
            "Shape.Point => 1, Shape.Point => 2, _ => 3",
            "already handles `Shape.Point`",
        ),
        ("Shape.Oval => 1, _ => 2", "no variant `Oval`"),
        ("Shape.Circle => 1, _ => 2", "holds 1 value"),
        ("Shape.Rect(a) => 1, _ => 2", "holds 2 values"),
        ("Shape.Rect(a, a) => 1, _ => 2", "different name"),
        ("Shape.Point() => 1, _ => 2", "pattern"),
        ("Shape.Point => 1, 3 => 2, _ => 3", "same enum"),
        ("Other.Point => 1, _ => 2", "unknown enum `Other`"),
        ("shape => 1", "expected a pattern"),
        ("Shape.Point => 1 _ => 2", "commas"),
    ] {
        let body = format!("{start}console.log(match (shape) {{ {arms} }});");
        // The declarations take nine lines and main adds one.
        let work = Work::new(&format!("{SHAPE}\nfunction main(): void {{\n{body}\n}}"));
        let output = work.command(&["check", "main.blasto", "--json"]);
        let error: Value = serde_json::from_slice(&output.stdout).unwrap();
        assert_eq!(error["ok"], false, "{arms}");
        assert_eq!(error["line"], 11, "{arms}: {error}");
        if arms != "Shape.Point() => 1, _ => 2" {
            let message = error["message"].as_str().unwrap();
            assert!(message.contains(problem), "{arms}: {error}");
        }
    }
    for (body, line, code, problem) in [
        (
            "console.log(match (3) { 3 => 1 });",
            3,
            "parse",
            "needs a final `_` arm",
        ),
        (
            "console.log(match (true) { true => 1 });",
            3,
            "parse",
            "does not handle `false`",
        ),
        (
            "console.log(match (1.5) { 1.5 => 1, _ => 2 });",
            3,
            "parse",
            "cannot be a float",
        ),
        (
            "console.log(match (1) { \"a\" => 1, _ => 2 });",
            3,
            "compile",
            "",
        ),
        (
            "console.log(match (1) {\n1 => \"a\",\n_ => 2,\n});",
            5,
            "compile",
            "expected `string`, found integer",
        ),
        (
            "match (1) {\n1 => console.log(1),\n_ => {}\n}",
            4,
            "parse",
            "in braces",
        ),
    ] {
        main_rejected("", body, line, code, problem);
    }
}

#[test]
fn enum_mistakes_are_explained() {
    for (source, line, code, problem) in [
        (
            "enum Tree {\n    Leaf,\n    Node(left: Tree),\n}",
            1,
            "parse",
            "cannot contain itself",
        ),
        ("enum Empty {}", 1, "parse", "at least one variant"),
        ("enum Light { Red, Red }", 1, "parse", "duplicate variant"),
        ("enum Light { red }", 1, "parse", "uppercase"),
        ("enum Light { Red = 1 }", 1, "parse", "not a number"),
        ("enum Light { Red(u32) }", 1, "parse", "give it a type"),
        ("enum Light<T> { Red }", 1, "parse", "type parameters"),
        (
            "enum Light { Red }\ninterface Light { a: u8; }",
            2,
            "parse",
            "duplicate type name",
        ),
        (
            "enum Light { Red(on: boolean) }\nfunction a(): Light { return Light.Red(1); }",
            2,
            "compile",
            "expected `boolean`",
        ),
        (
            "enum Light { Red(on: boolean) }\nfunction a(): Light { return Light.Red; }",
            2,
            "parse",
            "needs 1 value",
        ),
    ] {
        rejected(
            &format!("{source}\nfunction main(): void {{}}"),
            line,
            code,
            problem,
        );
    }
}

#[test]
fn type_parameters_stand_for_any_value() {
    main_prints(
        "enum Light { Red, Green }
        interface Box<T> { value: T; }
        interface Pair<A, B> { left: A; right: B; }
        function identity<T>(value: T): T { return value; }
        function swap<A, B>(pair: Pair<A, B>): Pair<B, A> { return { left: pair.right, right: pair.left }; }
        function open<T>(box: Box<T>): T { return box.value; }
        function last<T>(items: T[], other: T): T { return items.at(-1) ?? other; }
        function count<T>(items: T[], wanted: T): u32 {
            let found: u32 = 0;
            for (const item of items) { if (item === wanted) { found += 1; } }
            return found;
        }
        function bump<K>(counts: Map<K, u32>, key: K): Map<K, u32> {
            let next = counts;
            next.set(key, (next.get(key) ?? 0) + 1);
            return next;
        }
        function cart.pick<T>(first: T, second: T, one: boolean): T { return one ? first : second; }
        function save<T>(value: T): string { return JSON.stringify(value); }",
        r#"console.log(identity<string>("hi"), " ", identity(3), " ", identity(true), " ", identity(2.5));
        console.log(identity(Light.Red) === Light.Red);
        const swapped = swap({ left: "a", right: 7 });
        console.log(swapped.left + 1, " ", swapped.right);
        const deep: Box<Box<string>> = { value: { value: "deep" } };
        console.log(open(open(deep)), " ", save(deep));
        console.log(last(["a", "b"], "z"), " ", count([1, 2, 1], 1));
        const boxes: Box<u32>[] = JSON.parse("[{\"value\":4}]");
        console.log(open(last(boxes, { value: 0 })));
        console.log(bump(bump(new Map<string, u32>(), "a"), "a").get("a") ?? 0);
        console.log(cart.pick<string>("x", "y", false), cart.pick(1, 2, true));
        console.log([1, 2].map(identity).length);"#,
        &[
            "hi 3 true 2.5",
            "true",
            "8 a",
            r#"deep {"value":{"value":"deep"}}"#,
            "b 2",
            "4",
            "2",
            "y1",
            "2",
        ],
    );
}

#[test]
fn type_parameter_mistakes_are_explained() {
    for (source, line, code, problem) in [
        (
            "function add<T>(a: T, b: T): T {\n    return a + b;\n}",
            2,
            "compile",
            "can stand for any type",
        ),
        (
            "function same<T>(a: T): T { return a; }\nfunction b(): u32 { return same(\"a\"); }",
            2,
            "compile",
            "expected `u32`, found `string`",
        ),
        (
            "function same<T>(a: T): T { return a; }\nfunction b(): u32 { return same<string>(1); }",
            2,
            "compile",
            "",
        ),
        (
            "function same<T>(a: T): T { return a; }\nfunction b(): u32 { return same<u32, u32>(1); }",
            2,
            "parse",
            "`same` needs 1 type argument",
        ),
        (
            "function one(a: u32): u32 { return a; }\nfunction b(): u32 { return one<u32>(1); }",
            2,
            "parse",
            "takes no type arguments",
        ),
        (
            "function none<T>(a: u32): u32 { return a; }",
            1,
            "parse",
            "use type parameter `T`",
        ),
        (
            "function low<t>(a: t): t { return a; }",
            1,
            "parse",
            "uppercase",
        ),
        ("interface Box<T> { a: u32; }", 1, "parse", "use type parameter `T`"),
        (
            "interface Box<T> { value: T; }\nfunction a(b: Box): u32 { return 1; }",
            2,
            "parse",
            "`Box` needs 1 type argument",
        ),
        (
            "interface Box<T> { value: T; }\nfunction a(): Box<string> { return { value: 1 }; }",
            2,
            "compile",
            "expected `string`",
        ),
    ] {
        rejected(
            &format!("{source}\nfunction main(): void {{}}"),
            line,
            code,
            problem,
        );
    }
    rejected(
        "function main<T>(value: string): void {}",
        1,
        "parse",
        "only a helper or an interface",
    );
}

#[test]
fn new_words_are_still_free_for_existing_names() {
    main_prints(
        "interface Size { size: u32; get: u32; }
        function float(cups: u32): u32 { return cups + 1; }
        function match(cups: u32): u32 { return cups * 2; }
        function counts.get(name: string): u32 { return 9; }",
        r#"const enum = 1; const bytes = 2; const new = 3; const f64 = 4; const counts = 5;
        const box: Size = { size: 6, get: 7 };
        console.log(float(1), match(2), enum, bytes, new, f64, counts, box.size, box.get, counts.get("a"));
        console.log(enum < f64, match(3));"#,
        &["2412345679", "true6"],
    );
}

#[test]
fn modules_docs_and_reviews_include_the_new_types() {
    let work = Work::new(
        "import { Size, Box, cost } from \"./sizes.blasto\";
function main(): void {
    const box: Box<Size> = { value: Size.Big(2) };
    console.log(cost(box.value));
}",
    );
    let sizes = "export enum Size { Small, Big(cups: u32) }
export interface Box<T> { value: T; }
export function identity<T>(value: T): T { return value; }
export function cost(size: Size): float {
    return match (size) { Size.Small => 1.5, Size.Big(cups) => 1.25 * float(cups) };
}
";
    fs::write(work.0.join("sizes.blasto"), sizes).unwrap();
    let output = work.command(&["run", "main.blasto"]);
    assert_eq!(text(output.stdout), "2.5\n");

    let docs = text(work.command(&["doc", "main.blasto", "--json"]).stdout);
    let docs: Value = serde_json::from_str(&docs).unwrap();
    assert_eq!(docs["enums"][0]["name"], "Size");
    assert_eq!(docs["enums"][0]["variants"][1], "Big(cups: u32)");
    assert_eq!(docs["records"][0]["type_parameters"][0], "T");
    let signatures = docs["functions"].to_string();
    assert!(signatures.contains("function identity<T>(value: T): T"));

    let map = work.command(&["map", ".", "--find", "Size", "--source", "--json"]);
    let map: Value = serde_json::from_slice(&map.stdout).unwrap();
    assert_eq!(map["matches"][0]["kind"], "enum");
    assert_eq!(
        map["matches"][0]["source"],
        "export enum Size { Small, Big(cups: u32) }"
    );

    let private = sizes.replacen("export enum", "enum", 1);
    fs::write(work.0.join("sizes.blasto"), private).unwrap();
    let output = work.command(&["check", "main.blasto", "--json"]);
    let error: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(error["ok"], false, "{error}");
    assert!(error["message"].as_str().unwrap().contains("Size"));

    let before = "enum Light { Red }\nfunction main(): void {}\n";
    fs::write(work.0.join("before.blasto"), before).unwrap();
    let after = before.replace("Red", "Red, Green");
    fs::write(work.0.join("after.blasto"), after).unwrap();
    let diff = work.command(&["diff", "before.blasto", "after.blasto", "--json"]);
    let diff: Value = serde_json::from_slice(&diff.stdout).unwrap();
    assert_eq!(diff["api_changed"], true);
    assert_eq!(diff["enums"][0]["kind"], "changed");
}

#[test]
fn rust_blocks_and_doc_tests_can_use_the_new_values() {
    let source = r#"enum Light { Red }
/// test(half(5.0) === 2.5);
function half(n: float): float { return rust(float) { n / 2.0 }; }
function size(raw: bytes): u32 { return rust(u32) { raw.len() as u32 }; }
test(half(1.0) === 0.5);
test(size(Bytes.fromString("Tea")) === 3);
function main(): void { console.log(rust(float) { f64::NAN }); }"#;
    tests_pass(source, 2);
    let work = Work::new(source);
    let output = work.command(&["test", "main.blasto", "--doc", "--json"]);
    let report: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["ok"], true, "{report}");
    let output = work.command(&["run", "main.blasto"]);
    assert!(!output.status.success());
    assert!(text(output.stderr).contains("float result out of range"));
    main_prints(
        "",
        r#"const zero = rust { -0.0f64 };
        console.log(zero, " ", JSON.stringify([zero, Math.abs(-0.0)]));"#,
        &["0 [0,0]"],
    );
}

#[test]
fn floats_normalize_zero_and_check_integer_boundaries() {
    main_prints(
        "",
        r#"console.log(JSON.stringify([Math.ceil(-0.1), Math.round(-0.1), Math.trunc(-0.1)]));
        console.log(Math.round(-2.5), " ", i64(-9223372036854775808.0));
        if (const n = i64(9223372036854775808.0)) { console.log(n); } else { console.log("signed overflow"); }
        if (const n = u64(18446744073709551616.0)) { console.log(n); } else { console.log("unsigned overflow"); }
        const values: float[] = JSON.parse("[-0,0.25,1E+2]");
        console.log(JSON.stringify(values));
        for (const json of ["[-01]", "[1e+]", "[+1]"]) {
            if (const bad: float[] = JSON.parse(json)) { console.log(bad.length); } else { console.log("bad"); }
        }"#,
        &[
            "[0,0,0]",
            "-3 -9223372036854775808",
            "signed overflow",
            "unsigned overflow",
            "[0,0.25,100]",
            "bad",
            "bad",
            "bad",
        ],
    );
}

#[test]
fn bytes_slices_and_json_preserve_only_canonical_base64() {
    main_prints(
        "",
        r#"const raw = Bytes.fromString("é");
        console.log(raw.slice(2, 1).length, " ", raw.slice(3, 4).length);
        console.log(Bytes.toString(raw.slice(0, 1)) ?? "split");
        const data: bytes[] = JSON.parse('["","/w=="]');
        console.log(JSON.stringify(data), " ", Bytes.toBase64Url(data[1]));
        for (const json of ['["/x=="]', '["_w=="]', '["A==="]', '["/w"]']) {
            if (const bad: bytes[] = JSON.parse(json)) { console.log(bad.length); } else { console.log("bad"); }
        }"#,
        &[
            "0 0",
            "split",
            r#"["","\/w=="] _w"#,
            "bad",
            "bad",
            "bad",
            "bad",
        ],
    );
}

#[test]
fn bytes_limits_apply_to_the_result() {
    stops(
        "const half = Bytes.fromString(\"x\".repeat(524288));\nconst full = half + half;\nconst extra = full + Bytes.from([1]);",
        "bytes result exceeds 1 MiB in main at line 4, column 20",
    );
    stops(
        "const raw = Bytes.fromString(\"x\".repeat(786433));\nconsole.log(Bytes.toBase64(raw).length);",
        "text result exceeds 1 MiB in main at line 3, column 13",
    );
}

#[test]
fn record_union_constructors_and_narrowing_name_the_required_member() {
    let declarations = "interface Cash { cents: u32; }
interface Card { points: u32; }
type Payment = Cash | Card;";
    for (body, problem) in [
        ("const p: Payment = { cents: 2 };", "Payment.Cash(value)"),
        ("const p = Payment.Card();", "Payment.Card(value)"),
        ("const p = Payment.Cash({ points: 2 });", "unknown field `points`"),
        ("const p = Payment.Cash({ cents: 2 }); console.log(match (p) { Payment.Cash(cash) => cash.cents });", "Payment.Card"),
    ] {
        main_rejected(declarations, body, 5, "parse", problem);
    }
    main_prints(
        declarations,
        r#"const payments: Payment[] = JSON.parse('[{"Cash":{"cents":0}},{"Card":{"points":5}}]');
for (const p of payments) {
    match (p) {
        Payment.Cash(cash) => { console.log(cash.cents); }
        Payment.Card(card) => { console.log(card.points); }
    }
}"#,
        &["0", "5"],
    );
}

#[test]
fn record_union_exports_docs_and_api_changes_preserve_the_members() {
    let work = Work::new(
        r#"import { Cash, Card, Payment } from "./payment.blasto";
function main(): void {
    const paid = Payment.Card({ cents: 10 });
    console.log(JSON.stringify(paid));
}"#,
    );
    let types = "export interface Cash { cents: u32; }
export interface Card { cents: u32; }
export type Payment = Cash | Card;";
    fs::write(work.0.join("payment.blasto"), types).unwrap();
    let run = work.command(&["run", "main.blasto"]);
    assert!(run.status.success(), "{}", text(run.stderr));
    assert_eq!(text(run.stdout), "{\"Card\":{\"cents\":10}}\n");
    let docs: Value =
        serde_json::from_slice(&work.command(&["doc", "main.blasto", "--json"]).stdout).unwrap();
    assert_eq!(docs["enums"][0]["union"], true);
    assert_eq!(
        docs["enums"][0]["variants"],
        serde_json::json!(["Cash", "Card"])
    );
    let map = Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&work.0)
        .env("HOME", &work.0)
        .env("USERPROFILE", &work.0)
        .args(["map", ".", "--find", "Payment", "--source", "--json"])
        .output()
        .unwrap();
    let map: Value = serde_json::from_slice(&map.stdout).unwrap();
    assert_eq!(map["matches"][0]["union"], true);
    assert_eq!(
        map["matches"][0]["source"],
        "export type Payment = Cash | Card;"
    );

    let before = format!("{types}\nfunction main(): void {{}}");
    let after = before.replace(
        "type Payment = Cash | Card;",
        "enum Payment { Cash(value: Cash), Card(value: Card) }",
    );
    fs::write(work.0.join("before.blasto"), before).unwrap();
    fs::write(work.0.join("after.blasto"), after).unwrap();
    let diff = work.command(&["diff", "before.blasto", "after.blasto", "--json"]);
    let diff: Value = serde_json::from_slice(&diff.stdout).unwrap();
    assert_eq!(diff["api_changed"], true);
    assert_eq!(diff["enums"][0]["kind"], "changed");

    let private = types.replacen("export interface", "interface", 1);
    fs::write(work.0.join("payment.blasto"), private).unwrap();
    let check = work.command(&["check", "main.blasto", "--json"]);
    assert!(!check.status.success());
    assert!(text(check.stdout).contains("Cash"));
}

#[test]
fn outcomes_keep_missing_values_and_errors_distinct() {
    let source = include_str!("../examples/outcomes.blasto");
    prints(
        source,
        &[],
        &["2 seats left", "Waiting for a reply", "Too many guests"],
    );
    tests_pass(source, 4);
}

#[test]
fn generic_outcomes_own_lists_and_round_trip_tagged_json() {
    prints(
        r#"
interface Reservation { reply: Result<Option<u32>, string>; }
function wrap<T>(x: T): Option<T> { return Option.Some(x); }
function pick<T>(x: Option<T>, other: T): T {
    return match (x) { Option.Some(value) => value, Option.None => other };
}
function main(): void {
    const saved: Reservation = { reply: Result.Ok(wrap(4)) };
    const encoded = JSON.stringify(saved);
    const decoded: Reservation = JSON.parse(encoded);
    console.log(encoded);
    console.log(saved === decoded);
    console.log(pick(wrap("yes"), "never"));
    const items: Option<string[]> = Option.Some(["a", "b"]);
    console.log(JSON.stringify(items));
    const blank: Option<string[]> = Option.Some([]);
    console.log(JSON.stringify(blank));
    const unexpected: Result<u32, string> = Result.Err("offline");
    console.log(JSON.stringify(unexpected));
    const empty: Option<u8> = Option.None;
    console.log(JSON.stringify(empty));
    if (const bad: Result<u32, string> = JSON.parse('{"Ok":{"value":1},"Err":{"error":"oops"}}')) {
        console.log("wrong");
    } else { console.log("rejected"); }
}"#,
        &[],
        &[
            r#"{"reply":{"Ok":{"value":{"Some":{"value":4}}}}}"#,
            "true",
            "yes",
            r#"{"Some":{"value":["a","b"]}}"#,
            r#"{"Some":{"value":[]}}"#,
            r#"{"Err":{"error":"offline"}}"#,
            r#""None""#,
            "rejected",
        ],
    );
}

#[test]
fn outcomes_leave_existing_names_available() {
    main_prints(
        "enum Option { Blue, Red } interface Result { n: u32; }",
        "const x: Result = { n: 4 }; console.log(x.n); console.log(Option.Red === Option.Blue);",
        &["4", "false"],
    );
    main_prints(
        "function Result.Ok(x: u32): u32 { return x + 1; }",
        "console.log(Result.Ok(2));",
        &["3"],
    );
}

#[test]
fn outcomes_check_types_payloads_and_exhaustiveness() {
    for (body, code, reason) in [
        ("const x: Result<string> = Result.Ok(\"hi\");","parse","2 type arguments"),
        ("const x: Option<u8, u8> = Option.None;","parse","1 type argument"),
        ("const x: Option<u32> = Option.Some(\"hi\");","compile","expected `u32`"),
        ("const x: Result<u32, string> = Result.Err(42);","compile","expected `string`"),
        ("const x: Option<u32> = Option.None();","parse","holds no values"),
        ("const x: Option<u32> = Option.Some(4); console.log(match (x) { Option.Some(n) => n });","parse","Option.None"),
        ("const x: Result<u32, string> = Result.Ok(4); console.log(match (x) { Result.Ok(n) => n });","parse","Result.Err"),
        ("const x: Option<u32> = Option.Some(4); console.log(match (x) { Option.Some => 1, Option.None => 2 });","parse","holds 1 value"),
    ] { main_rejected("",body,3,code,reason); }
}

#[test]
fn nested_replies_keep_inner_bindings_local() {
    let source = include_str!("../examples/nested-reply.blasto");
    prints(source, &[], &["Full", "3 seats left", "No reply", "Closed"]);
    tests_pass(source, 4);
    main_prints(
        "enum Ticket { Pair(row: string, seats: u32), Cancelled }
         enum Reply { Found(ticket: Ticket), Missing }",
        r#"const row = "old";
        const answer = Reply.Found(Ticket.Pair("A", 2));
        match (answer) {
            Reply.Found(Ticket.Pair(row, n)) if (n > 2) => { console.log("large"); }
            Reply.Found(Ticket.Pair(row, n,),) => { console.log(row, n); }
            Reply.Found(Ticket.Cancelled) | Reply.Missing => { console.log("none"); }
        }
        console.log(row);
        console.log(match (answer) {
            Reply.Found(Ticket.Cancelled) => "gone",
            Reply.Found(_) => "found",
            Reply.Missing => "none",
        });
        const saved: Option<Result<u32, string>> = Option.Some(Result.Err("busy"));
        console.log(match (saved) {
            Option.Some(Result.Ok(_)) | Option.None => "ok",
            Option.Some(Result.Err(reason)) => reason,
        });"#,
        &["A2", "old", "found", "busy"],
    );
}

#[test]
fn nested_arms_need_complete_non_overlapping_cases() {
    for (arms, reason) in [
        ("Result.Ok(Option.Some(_)) => 1, Result.Err(_) => 2", "Result.Ok(Option.None)"),
        ("Result.Ok(Option.None) => 1, Result.Ok(Option.Some(n)) if (n > 0) => 2, Result.Err(_) => 3", "Option.Some"),
        ("Result.Ok(Option.None) => 1, Result.Ok(Option.None) => 2, _ => 3", "already handles"),
        ("Result.Ok(Option.None) | Result.Ok(Option.None) => 1, _ => 2", "already handles"),
        ("Result.Ok(_) => 1, Result.Ok(Option.None) => 2, _ => 3", "already handles"),
        ("Result.Ok(Option.Some(_)) => 1, Result.Ok(Option.None) => 2, Result.Ok(_) => 3, _ => 4", "already handles"),
        ("Result.Ok(Option.Some(n)) | Result.Ok(Option.None) => 1, _ => 2", "several patterns"),
        ("Result.Ok(Option.Some) => 1, _ => 2", "holds 1 value"),
        ("Result.Ok(Option.Empty) => 1, _ => 2", "has no variant"),
        ("Result.Ok(Option.None) => 1, Result.Ok(Result.Ok(_)) => 2, _ => 3", "variants of `Option`"),
        ("Result.Ok(Option.Some(_), _) => 1, _ => 2", "only value"),
        ("Result.Ok(Option.Some(Option.None)) => 1, _ => 2", "nest one variant"),
    ] {
        let src = format!("function read(x: Result<Option<u32>, string>): u32 {{\nreturn match (x) {{ {arms} }};\n}}\nfunction main(): void {{}}");
        rejected(&src, 2, "parse", reason);
    }
}

#[test]
fn guards_can_read_outcome_payloads() {
    main_prints(
        r#"function label(reply: Result<u32, string>): string {
            return match (reply) {
                Result.Ok(n) if (n > 4) => "Two tables",
                Result.Ok(_) => "One table",
                Result.Err(reason) if (reason === "") => "Check booking",
                Result.Err(reason) => reason,
            };
        }"#,
        r#"console.log(label(Result.Ok(5)));
        console.log(label(Result.Ok(4)));
        console.log(label(Result.Err("")));
        console.log(label(Result.Err("Cancelled")));"#,
        &["Two tables", "One table", "Check booking", "Cancelled"],
    );
}

#[test]
fn guarded_matches_check_in_order_and_fall_through() {
    let source = include_str!("../examples/match-guards.blasto");
    prints(source, &[], &["Two tables"]);
    tests_pass(source, 3);
    main_prints(
        "enum Guest { Named(name: string), Waiting }
        function small(n: u32): boolean { return 10 / n > 1; }",
        r#"const guest = Guest.Named("Ann");
        const name = "Jo";
        match (guest) {
            Guest.Named(name) if (name === "Pat") => { console.log("Pat"); }
            Guest.Named(name) if (name === "Ann") => { console.log(name); }
            _ => { console.log("none"); }
        }
        console.log(name);
        console.log(match (0) { 1 | 2 if (small(0)) => 1, _ => 2 });
        console.log(match ("tea") { "tea" if (false) => 0, "tea" => 1, _ => 2 });
        console.log(match (true) { _ if (false) => 0, true => 1, false => 2 });"#,
        &["Ann", "Jo", "2", "1", "1"],
    );
}

#[test]
fn guards_do_not_make_a_match_exhaustive() {
    for (arms, reason) in [
        (
            "Shape.Point if (true) => 1, Shape.Circle(_) => 2, Shape.Rect(_, _) => 3",
            "Shape.Point",
        ),
        (
            "Shape.Point => 0, Shape.Point if (false) => 1, _ => 2",
            "already handles",
        ),
        (
            "Shape.Point if (true) => 0, _ if (false) => 1",
            "Shape.Point",
        ),
        ("Shape.Point if true => 0, _ => 2", "expected"),
    ] {
        let src = format!("enum Shape {{ Point, Circle(n: u32), Rect(h: u32, w: u32) }}\nfunction main(): void {{ console.log(match (Shape.Point) {{ {arms} }}); }}");
        rejected(&src, 2, "parse", reason);
    }
    main_rejected(
        "",
        "console.log(match (true) { true if (true) => 1, false => 2 });",
        3,
        "parse",
        "true",
    );
    main_rejected(
        "",
        "console.log(match (1) { _ if (2) => 1, _ => 2 });",
        3,
        "compile",
        "boolean",
    );
}

#[test]
fn helpers_require_the_declared_fields_and_keep_the_concrete_record() {
    let source = include_str!("../examples/priced.blasto");
    prints(source, &[], &["250", "600"]);
    tests_pass(source, 2);
    let work = Work::new(source);
    let out = work.command(&["doc", "main.blasto", "--json"]);
    assert!(out.status.success());
    assert!(text(out.stdout).contains("pair<T extends Priced>(item: T): u32"));
    main_prints(
        r#"interface Named { name: string; }
interface Tag { id: u32; }
interface Plum { id: u32; name: string; }
function label<T extends Named, U extends Tag>(item: T, tag: U): string { return item.name + tag.id.toString(); }
function keep<T extends Named>(item: T): T { return item; }"#,
        r#"const plum: Plum = { id: 3, name: "Plum" };
const same = keep(plum);
console.log(label(plum, same));
console.log(same.id);"#,
        &["Plum3", "3"],
    );
}

#[test]
fn generic_helpers_require_matching_price_lists() {
    let source = include_str!("../examples/order-subtotal.blasto");
    prints(source, &[], &["375", "250"]);
    tests_pass(source, 2);
    main_prints(
        r#"interface Labels { names: string[]; }
interface Trip { names: string[]; guests: u32; }
function first<T extends Labels>(trip: T): string { return trip.names[0] ?? "none"; }
function keep<T extends Labels>(trip: T): T { return trip; }"#,
        r#"const trip: Trip = { names: ["Bo", "Jo"], guests: 2 };
const empty: Trip = { names: [], guests: 0 };
const copy = keep(trip);
console.log(first(copy));
console.log(first(empty));
console.log(copy.guests);"#,
        &["Bo", "none", "2"],
    );
    for field in ["prices: u16[]", "prices?: u32[]", "prices: u32[] | null"] {
        let source = format!("interface Order {{ prices: u32[]; }}\ninterface Cart {{ {field}; }}\nfunction keep<T extends Order>(it: T): T {{ return it; }}\nfunction main(): void {{ const cart: Cart = {{ prices: [2] }}; const saved = keep(cart); }}");
        rejected(&source, 4, "compile", "required field named `prices`");
    }
    for field in [
        "prices: u32[][]",
        "prices: Item[]",
        "size: u8[]",
        "prices?: u32[]",
    ] {
        let source = format!("interface Item {{ id: u32; }}\ninterface Order {{ {field}; }}\nfunction keep<T extends Order>(it: T): T {{ return it; }}\nfunction main(): void {{}}");
        rejected(&source, 3, "parse", "required scalar fields");
    }
}

#[test]
fn a_bounded_helper_can_index_a_concrete_list_of_records() {
    prints(
        r#"interface Named { name: string; }
interface Cart { items: Named[]; }
function label<T extends Named>(tag: T, cart: Cart, i: u32): string {
    return tag.name + cart.items[i].name;
}
function main(): void {
    const tag: Named = { name: "Tea: " };
    const cart: Cart = { items: [{ name: "Mint" }, { name: "Rose" }] };
    console.log(label(tag, cart, 1));
}"#,
        &[],
        &["Tea: Rose"],
    );
}

#[test]
fn an_interface_bound_checks_even_fields_the_helper_does_not_read() {
    for (field, value) in [
        ("other: u32", "other: 2"),
        ("cents: string", "cents: \"tea\""),
        ("cents?: u32", "cents: 2"),
        ("cents: u32 | null", "cents: 2"),
    ] {
        let source = format!("interface Price {{ cents: u32; }}\ninterface Product {{ {field}; }}\nfunction keep<T extends Price>(it: T): T {{ return it; }}\nfunction main(): void {{ const x: Product = {{ {value} }}; const y = keep(x); }}");
        rejected(&source, 4, "compile", "required field named `cents`");
    }
    rejected("interface Price { cents: u32; }\nfunction cost<T extends Price>(it: T): u32 { return it.missing; }\nfunction main(): void {}", 2, "compile", "cannot read `missing`");
    rejected(
        "function cost<T extends Missing>(it: T): u32 { return 1; }\nfunction main(): void {}",
        1,
        "parse",
        "visible interface",
    );
    rejected("interface Price { cents?: u32; }\nfunction cost<T extends Price>(it: T): u32 { return 1; }\nfunction main(): void {}", 2, "parse", "required scalar fields");
    rejected(
        "interface Box<T extends Price> { item: T; }\nfunction main(): void {}",
        1,
        "parse",
        "on a helper",
    );
}

#[test]
fn an_imported_helper_reads_the_required_field_from_each_list_item() {
    let work = Work::new(
        r#"import { total } from "./prices.blasto";
interface Tea { name: string; cents: u32; }
function main(): void {
    const teas: Tea[] = [{ name: "Mint", cents: 3 }, { name: "Ice", cents: 7 }];
    console.log(total(teas));
}"#,
    );
    fs::write(
        work.0.join("prices.blasto"),
        r#"export interface Priced { cents: u32; }
export function total<T extends Priced>(items: T[]): u32 {
    let sum: u32 = 0;
    for (const item of items) { sum = sum + item.cents; }
    return sum;
}"#,
    )
    .unwrap();
    let output = work.command(&["run", "main.blasto", "--"]);
    assert!(output.status.success(), "{}", text(output.stderr));
    assert_eq!(text(output.stdout).trim(), "10");
}

#[test]
fn trait_calls_select_the_explicit_implementation() {
    let source = include_str!("../examples/shipping.blasto");
    prints(source, &[], &["500", "800"]);
    tests_pass(source, 2);
    // Forward helpers, two methods and a namespace with the same spelling.
    main_prints(
        r#"trait Ticket { label(): string; valid(): boolean; }
function show<T extends Ticket>(x: T, local: boolean): string {
    if (local) {
        const x: Pass = { seat: "B" };
        return x.label();
    }
    return x.valid() ? x.label() : "expired";
}
function x.label(): string { return "namespace"; }
interface Pass implements Ticket { seat: string; }
function Pass.label(p: Pass): string { return p.seat; }
function Pass.valid(p: Pass): boolean { return true; }"#,
        r#"const x: Pass = { seat: "A" }; console.log(show(x, true)); console.log(show(x, false)); console.log(x.label());"#,
        &["namespace", "A", "namespace"],
    );
}

#[test]
fn trait_inputs_follow_the_declared_order_and_run_once() {
    let source = include_str!("../examples/box-rates.blasto");
    prints(source, &[], &["500", "800", "950"]);
    tests_pass(source, 3);
    let work = Work::new(
        r#"trait Rate { price(count: u32, label: string, rush: boolean): u32; }
interface Van implements Rate { fee: u32; }
function Van.price(v: Van, n: u32, note: string, fast: boolean): u32 {
    return fast && note === "today" ? v.fee * n : v.fee;
}
function count(index: u32): u32 {
    const counts: u32[] = [2];
    return counts[index];
}
function note(index: u32): string {
    const notes: string[] = ["today"];
    return notes[index];
}
function total<T extends Rate>(v: T, index: u32): u32 {
    return v.price(count(index), note(index), true);
}
test(total({ fee: 5 }, 0) === 10);
function main(): void {
    const van: Van = { fee: 5 };
    console.log(total(van, 1));
}"#,
    );
    let output = work.command(&["test", "main.blasto", "--coverage", "--json"]);
    assert!(output.status.success(), "{}", text(output.stderr));
    let report: Value = serde_json::from_slice(&output.stdout).unwrap();
    let calls = &report["coverage"]["calls"];
    for name in ["count", "note", "Van.price", "total"] {
        assert_eq!(calls[name], 1, "{report}");
    }

    // Both argument reads are out of bounds. Only the first should fail.
    let output = work.command(&["run", "main.blasto"]);
    assert!(!output.status.success());
    let message = text(output.stderr);
    assert!(
        message.contains("list index out of bounds in count"),
        "{message}"
    );
    assert!(!message.contains("out of bounds in note"), "{message}");
}

#[test]
fn trait_methods_read_lists_from_helpers_literals_and_locals() {
    let source = include_str!("../examples/parcel-rates.blasto");
    prints(source, &[], &["50", "100"]);
    tests_pass(source, 3);
    main_prints(
        r#"trait Label {
    show(words: string[], position: u32, flags: boolean[]): string;
}
function order<T extends Label>(desk: T, ok: boolean[]): string {
    return desk.show(words(), 1, ok) + desk.show(["!"], 0, [true]);
}
interface Desk implements Label { fallback: string; }
function Desk.show(item: Desk, names: string[], i: u32, ready: boolean[]): string {
    return ready[i] ? names[i] : item.fallback;
}
function words(): string[] {
    const list: string[] = ["Tea", "Café"];
    return list;
}"#,
        r#"const desk: Desk = { fallback: "Wait" };
    const flags: boolean[] = [];
    flags.push(false);
    flags.push(true);
    console.log(order(desk, flags));
    flags[1] = false;
    console.log(order(desk, flags));"#,
        &["Café!", "Wait!"],
    );
}

#[test]
fn trait_methods_distinguish_a_free_quote_from_no_quote_and_an_error() {
    let source = include_str!("../examples/shipping-quote.blasto");
    prints(
        source,
        &[],
        &["Free", "450 cents", "Pickup only", "Add a box"],
    );
    tests_pass(source, 5);
    main_prints(
        r#"trait Stock { locate(index: u32): Option<string>; }
interface Shelf implements Stock { name: string; }
function Shelf.locate(s: Shelf, i: u32): Option<string> {
    return i === 0 ? Option.Some(s.name) : Option.None;
}
function label<T extends Stock>(s: T, i: u32): string {
    return match (s.locate(i)) {
        Option.Some(name) => name,
        Option.None => "Empty",
    };
}"#,
        r#"const shelf: Shelf = { name: "Tea" };
    console.log(label(shelf, 0));
    console.log(label(shelf, 1));"#,
        &["Tea", "Empty"],
    );
}

#[test]
fn trait_outcomes_check_each_type_before_a_call() {
    for ty in ["Option<u32>", "Result<u8, string>", "Result<u32, boolean>"] {
        rejected(
            &format!("trait Rate {{ quote(): Result<u32, string>; }}\ninterface Van implements Rate {{ fee: u32; }}\nfunction Van.quote(v: Van): {ty} {{ return v.fee; }}\nfunction main(): void {{}}"),
            2, "parse", "function Van.quote(item: Van): Result<u32, string>",
        );
    }
    rejected(
        "trait Rate { quote(): Option<u32>; }\ninterface Option<T> { value: T; }\nfunction main(): void {}",
        1, "parse", "a trait method must return",
    );
}

#[test]
fn trait_methods_accept_optional_and_fallible_inputs() {
    let source = include_str!("../examples/price-tag.blasto");
    prints(
        source,
        &[],
        &[
            "Tea is free",
            "Tea costs 150 cents",
            "Ask at the counter",
            "Menu offline",
        ],
    );
    tests_pass(source, 5);
    main_prints(
        r#"trait Sign {
    show(lines: string[], name: Option<string>, amount: Result<u32, string>): string;
}
interface Board implements Sign { fallback: string; }
function Board.show(b: Board, lines: string[], name: Option<string>, amount: Result<u32, string>): string {
    const title = match (name) {
        Option.Some(label) => label,
        Option.None => b.fallback,
    };
    return match (amount) {
        Result.Ok(value) => `${lines[0]} ${title} ${value}`,
        Result.Err(reason) => reason,
    };
}
function pair<T extends Sign>(s: T, item: Option<string>): string {
    const rows: string[] = ["Today"];
    const first = s.show(rows, item, Result.Ok(0));
    const second = s.show(rows, item, Result.Ok(25));
    const third = s.show(rows, Option.None, Result.Err("Later"));
    return `${first}, ${second}, ${third}`;
}"#,
        r#"const sign: Board = { fallback: "Soup" };
    const name: Option<string> = Option.Some("Tea");
    console.log(pair(sign, name));
    console.log(pair(sign, Option.None));"#,
        &[
            "Today Tea 0, Today Tea 25, Later",
            "Today Soup 0, Today Soup 25, Later",
        ],
    );
}

#[test]
fn trait_inputs_check_outcome_arguments_and_require_builtin_types() {
    for ty in [
        "Result<Option<u8>, string>",
        "Result<Option<u32>, boolean>",
        "Option<u32>",
    ] {
        rejected(
            &format!("trait Tag {{ label(price: Result<Option<u32>, string>): string; }}\ninterface Board implements Tag {{ item: string; }}\nfunction Board.label(b: Board, price: {ty}): string {{ return b.item; }}\nfunction main(): void {{}}"),
            2, "parse", "function Board.label(item: Board, price: Result<Option<u32>, string>): string",
        );
    }
    for (ty, shadow) in [
        ("Option<u32>[]", ""),
        ("Option<u32>", "interface Option<T> { item: T; }"),
        (
            "Result<u32, string>",
            "interface Result<T, E> { item: T; error: E; }",
        ),
    ] {
        rejected(
            &format!(
                "trait Tag {{ label(price: {ty}): string; }}\n{shadow}\nfunction main(): void {{}}"
            ),
            1,
            "parse",
            "a trait method takes",
        );
    }
    rejected(
        r#"trait Tag { label(price: Option<u32>): string; }
function display<T extends Tag>(tag: T, value: Option<u8>): string {
    return tag.label(value);
}
function main(): void {}"#,
        3,
        "compile",
        "expected `Option<u32>`, found `Option<u8>`",
    );
}

#[test]
fn helper_and_trait_argument_errors_use_blasto_types() {
    for ty in [
        "string",
        "boolean",
        "u32",
        "u32[]",
        "u32[][]",
        "Option<u32>[]",
    ] {
        for call in ["label(value)", "tag.label(value)"] {
            let source = format!(
                r#"trait Tag {{ label(price: Option<u32>): string; }}
function label(price: Option<u32>): string {{ return "price"; }}
function display<T extends Tag>(tag: T, value: {ty}): string {{
    return {call};
}}
function main(): void {{}}"#
            );
            rejected(
                &source,
                4,
                "compile",
                &format!("expected `Option<u32>`, found `{ty}`"),
            );
        }
    }
}

#[test]
fn fixed_and_growable_arguments_display_the_same_list_type() {
    for input in [r#"["Tea"]"#, "fixed", "names"] {
        rejected(
            &format!(
                r#"function label(price: Option<u32>): string {{ return "price"; }}
function main(): void {{
    const fixed = ["Tea"];
    const names: string[] = ["Tea"];
    console.log(label({input}));
}}"#
            ),
            5,
            "compile",
            "expected `Option<u32>`, found `string[]`",
        );
    }
}

#[test]
fn trait_methods_return_independent_lists() {
    let source = include_str!("../examples/parcel-fees.blasto");
    prints(source, &[], &["[50]", "[40,60]"]);
    tests_pass(source, 4);
    main_prints(
        r#"trait Labels { names(): string[]; }
interface Desk implements Labels { title: string; }
function Desk.names(d: Desk): string[] {
    const words: string[] = [d.title];
    return words;
}
function labels<T extends Labels>(desk: T): string[] {
    return desk.names();
}"#,
        r#"const desk: Desk = { title: "Café" };
    const first = labels(desk);
    const second = labels(desk);
    first.push("Tea");
    console.log(first[1]);
    console.log(second.length);
    console.log(second[0]);"#,
        &["Tea", "1", "Café"],
    );
}

#[test]
fn inferred_trait_results_allow_list_edits_but_keep_scalar_reads() {
    main_prints(
        r#"trait Copy { duplicate(names: string[]): string[]; }
interface Shelf implements Copy { label: string; }
function Shelf.duplicate(s: Shelf, words: string[]): string[] {
    return words;
}
function copy<T extends Copy>(s: T, items: string[]): string[] {
    const words = s.duplicate(items);
    words.push("Mint");
    const more = (s.duplicate(words));
    more.push("Tea");
    const chosen = items.length > 0 ? s.duplicate(more) : s.duplicate(items);
    chosen.push("Coffee");
    const size = s.duplicate(items).length;
    const first = s.duplicate(items)[0];
    if (size === 1 && first === "Café") {
        chosen.push("Hot");
    }
    return chosen;
}"#,
        r#"const shelf: Shelf = { label: "Tea" };
    const names: string[] = ["Café"];
    const copied = copy(shelf, names);
    console.log(names.length);
    console.log(copied.length);"#,
        &["1", "5"],
    );
}

#[test]
fn trait_list_results_check_the_shape_and_item_type_even_without_a_call() {
    for ty in ["u32", "u8[]", "u32[][]", "bytes"] {
        rejected(
            &format!("trait Rate {{ fees(): u32[]; }}\ninterface Van implements Rate {{ fee: u32; }}\nfunction Van.fees(v: Van): {ty} {{ return v.fee; }}\nfunction main(): void {{}}"),
            2, "parse", "function Van.fees(item: Van): u32[]",
        );
    }
    for ty in ["u32[][]", "Map<string, u32>", "bytes", "Set<u32>"] {
        rejected(
            &format!("trait Rate {{ fees(): {ty}; }}\nfunction main(): void {{}}"),
            1,
            "parse",
            "a list of scalar values",
        );
    }
}

#[test]
fn trait_list_inputs_check_the_shape_and_the_item_type() {
    for ty in ["u32", "u8[]", "u32[][]"] {
        rejected(
            &format!("trait Rate {{ cost(weights: u32[]): u32; }}\ninterface Van implements Rate {{ fee: u32; }}\nfunction Van.cost(v: Van, items: {ty}): u32 {{ return v.fee; }}\nfunction main(): void {{}}"),
            2, "parse", "function Van.cost(item: Van, weights: u32[]): u32",
        );
    }
    for ty in ["u32[][]", "Map<string, u32>", "bytes", "Set<u32>"] {
        rejected(
            &format!("trait Rate {{ cost(items: {ty}): u32; }}\nfunction main(): void {{}}"),
            1,
            "parse",
            "lists of scalar values",
        );
    }
    rejected(
        r#"trait Rate { cost(weights: u32[]): u32; }
function price<T extends Rate>(van: T, names: string[]): u32 {
    return van.cost(names);
}
function main(): void {}"#,
        3,
        "compile",
        "expected `u32[]`, found `string[]`",
    );
}

#[test]
fn bytes_are_not_list_arguments_even_when_the_program_uses_nested_lists() {
    rejected(
        r#"trait Rate { cost(weights: u8[]): u32; }
function price<T extends Rate>(van: T, data: bytes): u32 {
    return van.cost(data);
}
function main(): void {}"#,
        3,
        "compile",
        "expected a list argument, not `bytes`",
    );
    rejected(
        r#"function cost(weights: u8[]): u32 { return weights.length; }
function price(data: bytes, rows: u8[][]): u32 {
    return cost(data);
}
function main(): void {}"#,
        3,
        "compile",
        "expected a list argument, not `bytes`",
    );
}

#[test]
fn trait_errors_show_the_expected_signature_and_call_size() {
    rejected(
        "trait Rate { price(item: u32, rush: boolean): u32; }\ninterface Van implements Rate { fee: u32; }\nfunction Van.price(x: Van, rush: boolean, count: u32): u32 { return count; }\nfunction main(): void {}",
        2, "parse", "define function Van.price(item_: Van, item: u32, rush: boolean): u32",
    );
    rejected(
        "trait Rate { price(n: u32): u32; }\nfunction cost<T extends Rate>(v: T): u32 { return v.price(); }\nfunction main(): void {}",
        2, "parse", "Rate.price expects 1 argument",
    );
}

#[test]
fn trait_requirements_are_checked_even_without_a_method_call() {
    for method in [
        "",
        "function Box.cost(x: Box): string { return \"wrong\"; }",
        "function Box.cost(x: u32): u32 { return x; }",
        "function Box.cost(x: Box, n: u32): u32 { return n; }",
        "async function Box.cost(x: Box): Promise<u32> { return 1; }",
        "function Box.cost<T>(x: T): u32 { return 1; }",
    ] {
        rejected(&format!("trait Price {{ cost(): u32; }}\ninterface Box implements Price {{ cents: u32; }}\n{method}\nfunction main(): void {{}}"),
        2, "parse", "define function Box.cost(item: Box): u32");
    }
    rejected(
        "trait Price { cost(): u32; cost(): u32; }\nfunction main(): void {}",
        1,
        "parse",
        "duplicate method",
    );
    rejected("trait Price { cost(): u32; }\ninterface Box { cents: u32; }\nfunction Box.cost(x: Box): u32 { return x.cents; }\nfunction keep<T extends Price>(x: T): T { return x; }\nfunction main(): void { const b: Box = { cents: 1 }; const c = keep(b); }",5,"compile","implements Price");
}

#[test]
fn list_entries_pair_u32_positions_with_local_copies() {
    main_prints(
        r#"interface Row { label: string; }
        function ranked(values: u32[]): u32 {
            let sum: u32 = 0;
            for (let [i, value] of values.entries()) {
                if (i === 1) continue;
                value += 1;
                sum += (i + 1) * value;
            }
            return sum;
        }"#,
        r#"const values: u32[] = [2, 4, 6];
        const empty: u32[] = [];
        console.log(ranked(values), " ", ranked(empty), " ", values[0]);
        const rows: Row[] = [{label: "Tea"}, {label: "Milk"}];
        for (const [_, row] of rows.entries()) { console.log(row.label); }
        const fixed = [8, 9];
        for (const [i, _] of fixed.entries()) { console.log(i); break; }"#,
        &["24 0 2", "Tea", "Milk", "0"],
    );
}

#[test]
fn set_loops_visit_a_sorted_snapshot_and_bind_independent_values() {
    main_prints(
        r#"function show(names: Set<string>): void {
            for (const name of names) { console.log(name); }
        }"#,
        r#"const names = new Set<string>();
        show(names);
        names.add("Zoë");
        names.add("Sam");
        names.add("Zoë");
        show(names);
        for (const name of names) {
            names.clear();
            names.add("Jo");
            console.log(name);
        }
        show(names);
        const seats = new Set([9, 3, 3]);
        for (let seat of seats) {
            seat++;
            console.log(seat);
        }
        console.log(JSON.stringify(seats));
        for (const flag of new Set([true, false, true])) {
            console.log(flag);
        }"#,
        &[
            "Sam", "Zoë", "Sam", "Zoë", "Jo", "4", "10", "[3,9]", "false", "true",
        ],
    );
}

#[test]
fn set_loops_count_each_distinct_value_even_on_break() {
    let source = include_str!("../examples/guest-roll.blasto")
        .replace("console.log(name);", "console.log(name); break;");
    for program in [
        &source,
        &source.replace("of guests)", "of guests.values())"),
        &source.replace("name of guests)", "[_, name] of guests.entries())"),
    ] {
        let work = Work::new(program);
        let ok = work.command(&["run", "main.blasto", "--loop-limit", "2"]);
        assert!(ok.status.success(), "{ok:?}");
        assert_eq!(text(ok.stdout), "Jo\n");
        let short = work.command(&["run", "main.blasto", "--loop-limit", "1"]);
        assert!(
            !short.status.success() && short.stdout.is_empty(),
            "{short:?}"
        );
        assert!(text(short.stderr).contains("loop limit exceeded (1 iteration)"));
    }
}

#[test]
fn set_entries_repeat_the_value_in_independent_bindings() {
    main_prints(
        r#"function show(seats: Set<string>): void {
            for (let [code, label] of seats.entries()) {
                label = `Seat ${label}`;
                console.log(code, " | ", label);
            }
        }"#,
        r#"const seats = new Set<string>();
        show(seats);
        seats.add("B2");
        seats.add("A1");
        seats.add("B2");
        show(seats);
        for (const [code, _] of seats.entries()) {
            seats.clear();
            seats.add("C3");
            console.log(code);
        }
        show(seats);
        const counts = new Set([7, 3, 3]);
        for (let [first, second] of counts.entries()) {
            first++;
            console.log(first, " ", second);
        }
        console.log(JSON.stringify(counts));"#,
        &[
            "A1 | Seat A1",
            "B2 | Seat B2",
            "A1",
            "B2",
            "C3 | Seat C3",
            "4 3",
            "8 7",
            "[3,7]",
        ],
    );
}

#[test]
fn map_entries_use_sorted_snapshot_and_keep_local_bindings() {
    main_prints(
        r#"interface Drink { name: string; }
        function printMenu(menu: Map<u32, Drink>): void {
            for (const [id, drink] of menu.entries()) {
                console.log(id, " ", drink.name);
            }
        }"#,
        r#"const menu = new Map<u32, Drink>();
        printMenu(menu);
        menu.set(9, {name: "Tea"});
        menu.set(3, {name: "Milk"});
        printMenu(menu);
        for (let [id, drink] of menu.entries()) {
            menu.clear();
            id++;
            console.log(id, " ", drink.name);
        }
        console.log(menu.size);
        const orders = new Map<string, u32>();
        orders.set("Milk", 7);
        for (let [_, count] of orders.entries()) { count++; console.log(count); }
        console.log(orders.get("Milk") ?? 0);"#,
        &["3 Milk", "9 Tea", "4 Milk", "10 Tea", "0", "8", "7"],
    );
    rejected(
        "function main(): void {\nconst total: u32 = 5;\nfor (const [i, name] of total.entries()) {}\n}",
        3,
        "compile",
        "`.entries()` requires a list, array, Map or Set",
    );
}

#[test]
fn map_entries_charge_the_whole_snapshot_even_on_break() {
    let source = include_str!("../examples/tea-orders.blasto").replace(
        "console.log(name, \" \", count);",
        "console.log(name, \" \", count); break;",
    );
    for program in [&source, &source.replace("orders.entries()", "orders")] {
        let work = Work::new(program);
        let ok = work.command(&["run", "main.blasto", "--loop-limit", "2"]);
        assert!(ok.status.success(), "{ok:?}");
        assert_eq!(text(ok.stdout), "Cake 1\n");
        let short = work.command(&["run", "main.blasto", "--loop-limit", "1"]);
        assert!(
            !short.status.success() && short.stdout.is_empty(),
            "{short:?}"
        );
        assert!(text(short.stderr).contains("loop limit exceeded (1 iteration)"));
    }
}

#[test]
fn dotted_map_helper_keeps_precedence_over_indexed_iteration() {
    main_prints(
        r#"function cart.entries(): Map<string, u32> {
            const prices = new Map<string, u32>();
            prices.set("Tea", 4);
            return prices;
        }"#,
        r#"const cart: u32[] = [9];
        for (const [name, price] of cart.entries()) {
            console.log(name, " ", price);
        }"#,
        &["Tea 4"],
    );
}

#[test]
fn list_entries_charge_the_same_budget_as_a_list_loop() {
    let work = Work::new(include_str!("../examples/numbered-items.blasto"));
    let ok = work.command(&["run", "main.blasto", "--loop-limit", "3"]);
    assert!(ok.status.success(), "{ok:?}");
    assert_eq!(text(ok.stdout), "1. Mia\n2. Jo\n3. Lee\n");
    let short = work.command(&["run", "main.blasto", "--loop-limit", "2"]);
    assert!(
        !short.status.success() && short.stdout.is_empty(),
        "{short:?}"
    );
    assert!(text(short.stderr).contains("loop limit exceeded (2 iterations)"));
}
