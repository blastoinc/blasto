//! Every short string and list method, with accents, empty values and
//! mistakes. Each program goes through the real CLI.
#[path = "support/program.rs"]
mod program;
use program::*;

/// One true statement for each method and edge case.
const TEXT: &[&str] = &[
    r#""  Tea ".trim() === "Tea""#,
    r#""\t Tea ".trimStart() === "Tea ""#,
    r#""  Tea \n".trimEnd() === "  Tea""#,
    r#""".trimStart() + "   ".trimEnd() === """#,
    r#""a,b,,c".split(",") === ["a", "b", "", "c"]"#,
    r#""tea-tea".replace("tea", "milk") === "milk-tea""#,
    r#""tea".replace("cake", "x") === "tea""#,
    r#""éa é".replace("é", "") === "a é""#,
    r#""tea-tea".replaceAll("tea", "milk") === "milk-milk""#,
    r#""Café".startsWith("Caf") === true"#,
    r#""Café".endsWith("é") === true"#,
    r#"("Café".contains("af") && !"Café".contains("AF")) === true"#,
    r#""Café".contains("") === true"#,
    r#""CAFÉ Tea".toLower() === "cafÉ tea""#,
    r#""café Tea".toUpper() === "CAFé TEA""#,
    r#""Café".slice(1, 3) === "af""#,
    r#""Café".slice(-3, -1) === "af""#,
    r#""7".padStart(3, "0") === "007""#,
    r#""é".padStart(3) === "  é""#,
    r#""ab".padStart(7, "xyz") === "xyzxyab""#,
    r#""ab".padEnd(5, "é-") === "abé-é""#,
    r#""abc".padEnd(2) === "abc""#,
    r#""abc".padStart(9, "") === "abc""#,
    r#""Café".chars() === 4"#,
    r#"("Café tea".indexOf("tea") ?? 99) === 5"#,
    r#"("tea".indexOf("") ?? 99) === 0"#,
    r#"("tea".indexOf("Tea") ?? 99) === 99"#,
    r#"("Café 🍵 tea 🍵".lastIndexOf("🍵") ?? 99) === 11"#,
    r#"("aaa".lastIndexOf("aa") ?? 99) === 1"#,
    r#"("🍵é".lastIndexOf("") ?? 99) === 2"#,
    r#"("".lastIndexOf("") ?? 99) === 0"#,
    r#"("tea".lastIndexOf("Tea") ?? 99) === 99"#,
];

const LISTS: &[&str] = &[
    "[1, 2, 3].map(n => n * 2) === [2, 4, 6]",
    "[1, 2, 3].filter(n => n > 1) === [2, 3]",
    "[1, 2, 3].reduce((sum, n) => sum + n, 0) === 6",
    "([1, 2, 3].find(n => n > 1) ?? 9) === 2",
    "([1, 2].any(n => n === 2) && ![1, 2].any(n => n > 2)) === true",
    "([1, 2].all(n => n > 0) && ![1, 2].all(n => n > 1)) === true",
    "[1, 2, 3].flatMap(n => n > 1 ? [n, n] : []) === [2, 2, 3, 3]",
    "[[1], [2, 3]].flatMap(row => row) === [1, 2, 3]",
    "[3, 1, 2].sort() === [1, 2, 3]",
    r#"["pear", "Fig", "apple"].sort() === ["Fig", "apple", "pear"]"#,
    "[2.5, -1.0, 0.5].sort() === [-1.0, 0.5, 2.5]",
    "[true, false].sort() === [false, true]",
    r#"["pear", "fig", "kiwi"].sortBy(word => word.length) === ["fig", "pear", "kiwi"]"#,
    "[1, 3, 2].sortBy(n => -n) === [3, 2, 1]",
    "[1, 2, 3].reverse() === [3, 2, 1]",
    "[1, 2, 3].with(1, 4) === [1, 4, 3]",
    "[1, 2, 3].with(-3, 9).reverse().with(-1, 5,) === [3, 2, 5]",
    "[false].with(0, true) === [true]",
    r#"["é".repeat(524288), ""].with(0, "Jo") === ["Jo", ""]"#,
    r#"["Tea", "Cake"].with(-1, "🍵").join(", ") === "Tea, 🍵""#,
    "[[1], [2, 3]].with(0, [4, 5]) === [[4, 5], [2, 3]]",
    "[1, 2, 3].slice(1, 3) === [2, 3]",
    "[1, 2, 3, 4, 5].chunk(2) === [[1, 2], [3, 4], [5]]",
    "[1, 2].chunk(9) === [[1, 2]]",
    "[2, 1, 2, 1].unique() === [2, 1]",
    "[[1], [2], [1]].unique() === [[1], [2]]",
    "[1, 2, 3].zip([4, 5]) === [[1, 4], [2, 5]]",
    r#"["a", "b"].zip([1, 2], (word, n) => `${word}${n}`) === ["a1", "b2"]"#,
    r#"["a", "b"].join("-") === "a-b""#,
    "([1, 2].contains(2) && ![1, 2].contains(3)) === true",
    r#"(["a", "b", "b"].indexOf("b") ?? 9) === 1"#,
    "([[1], [2]].indexOf([2]) ?? 9) === 1",
    "([1].indexOf(5) ?? 9) === 9",
    "([1, 2, 1].lastIndexOf(1) ?? 9) === 2",
    "([false, true].lastIndexOf(false) ?? 9) === 0",
    "([[1], [2], [1]].lastIndexOf([1]) ?? 9) === 2",
    "([1].lastIndexOf(5) ?? 9) === 9",
];

fn program(cases: &[&str]) -> String {
    let tests = cases.iter().map(|case| format!("test({case});\n"));
    tests.collect::<String>() + "function main(): void {}\n"
}

#[test]
fn text_methods_give_the_documented_answers() {
    tests_pass(&program(TEXT), TEXT.len() as u64);
}

#[test]
fn list_methods_give_the_documented_answers() {
    tests_pass(&program(LISTS), LISTS.len() as u64);
}

#[test]
#[ignore = "requires the wasm32-wasip1 Rust target and Node.js 22+"]
fn methods_give_the_same_answers_on_wasi() {
    wasi_tests_pass(&program(TEXT), TEXT.len() as u64);
    wasi_tests_pass(&program(LISTS), LISTS.len() as u64);
}

const SHOP: &str = r#"interface Item { name: string; price: u32; }
interface Cart { items: Item[]; tags: string[]; }
function price(item: Item): u32 { return item.price; }
function label(name: string, price: u32): string { return `${name}: ${price}`; }
function both(cart: Cart): string { return cart.items.map(item => item.name).join("+"); }"#;

const USE: &str = r#"const names = ["Tea", "Cake", "Milk"];
const items = names.zip([4, 6, 3], (name, price) => ({ name, price }));
console.log(items.sortBy(price)[0].name, " ", items.sortBy(item => item.name)[0].name, " ", items[0].name);
console.log(names.zip([1, 2, 3], label).join(", "));
const carts: Cart[] = items.chunk(2).map(group => ({ items: group, tags: ["new", "new"] }));
console.log(carts.map(both).join(" "), " ", carts.flatMap(cart => cart.items).length);
console.log(carts.flatMap(cart => cart.tags).unique().join(""));
if (const place = names.indexOf("Cake")) { console.log("at ", place); } else { console.log("none"); }
if (const stop = names.lastIndexOf("Tea")) { console.log(stop); } else { console.log("none"); }
if (const at = "tea".lastIndexOf("x")) { console.log(at); } else { console.log("missing"); }
if (const place = "tea".indexOf("x")) { console.log("at ", place); } else { console.log("none"); }
let list: string[] = [];
console.log(list.sort().length + list.reverse().length + list.unique().length + list.chunk(2).length);
list.push("b");
list.push("a");
const sorted = list.sort();
const edited = list.with(-1, list[0]);
console.log(items.with(0, items[1])[0].name, " ", items[0].name);
list.push("c");
console.log(sorted.join(""), " ", list.join(""), " ", edited.join(""));
list = list.reverse();
console.log(list.join(""));
for (const pair of list.chunk(2)) { console.log(pair.join("")); }"#;

#[test]
fn methods_work_together_and_leave_the_first_list_alone() {
    main_prints(
        SHOP,
        USE,
        &[
            "Milk Cake Tea",
            "Tea: 1, Cake: 2, Milk: 3",
            "Tea+Cake Milk 3",
            "new",
            "at 1",
            "0",
            "missing",
            "none",
            "0",
            "Cake Tea",
            "ab bac bb",
            "cab",
            "ca",
            "b",
        ],
    );
}

#[test]
fn methods_build_without_warnings() {
    no_warnings(&format!("{SHOP}\nfunction main(): void {{\n{USE}\n}}"));
    no_warnings(&program(TEXT));
    no_warnings(&program(LISTS));
}

#[test]
fn a_helper_can_keep_the_name_of_a_newer_method() {
    prints(
        r#"function names.with(): string { return "saved"; }
function names.lastIndexOf(): string { return "ok"; }
function names.sort(first: string): string { return first + "!"; }
function main(): void {
    const names = ["b", "a"];
    console.log(names.sort("c"), " ", names.reverse()[0], " ", names.lastIndexOf(), " ", names.with());
}"#,
        &[],
        &["c! a ok saved"],
    );
}

#[test]
fn method_mistakes_are_explained() {
    for (body, code, problem) in [
        (
            "console.log(\"tea\".indexOf(\"t\"));",
            "parse",
            "handle a missing .indexOf() match",
        ),
        (
            "console.log([1].indexOf(1));",
            "parse",
            "handle a missing .indexOf() match",
        ),
        (
            "console.log(\"tea\".lastIndexOf(\"t\"));",
            "parse",
            "handle a missing .lastIndexOf() match",
        ),
        (
            "const items = [1];\nitems.lastIndexOf(1);",
            "parse",
            "handle a missing .lastIndexOf() match",
        ),
        (
            "const names = [\"b\"];\nnames.sort();",
            "parse",
            "does not change `names`",
        ),
        (
            "const names = [1];\nnames.with(0, 2);",
            "parse",
            "does not change `names`",
        ),
        (
            "console.log([1].with(0).length);",
            "parse",
            "a position and a replacement",
        ),
        (
            "console.log([1].with(0, 2, 3).length);",
            "parse",
            "a position and a replacement",
        ),
        (
            "console.log([true].with(0, 2).length);",
            "compile",
            "mismatched types",
        ),
        (
            "console.log([1, 2].chunk().length);",
            "parse",
            "give chunk a size",
        ),
        (
            "console.log([1, 2].zip().length);",
            "parse",
            "give zip another array",
        ),
        (
            "console.log([1, 2].sort((a, b) => a - b).length);",
            "parse",
            "use `.sort()` without",
        ),
        (
            "console.log([1, 2].zip([\"a\"]).length);",
            "compile",
            "mismatched types",
        ),
        (
            "console.log([{ name: \"Tea\", price: 3 }].sort().length);",
            "compile",
            ".sortBy(item",
        ),
    ] {
        let line = 6 + body.lines().count() as u64;
        main_rejected(SHOP, body, line, code, problem);
    }
}

#[test]
fn with_reserves_one_visit_per_item_for_each_copy() {
    for (edits, visits) in [(".with(-1, 4)", 3), (".with(0, 5).with(-1, 4)", 6)] {
        let work = Work::new(&format!(
            "function main(): void {{ console.log([1, 2, 3]{edits}[2]); }}"
        ));
        let run =
            |limit: u32| work.command(&["run", "main.blasto", "--loop-limit", &limit.to_string()]);
        let short = run(visits - 1);
        assert!(!short.status.success());
        assert!(text(short.stderr).contains("loop limit exceeded"));
        let exact = run(visits);
        assert!(exact.status.success(), "{}", text(exact.stderr));
        assert_eq!(text(exact.stdout), "4\n");
    }
}

#[test]
fn a_size_out_of_range_stops_the_program() {
    for (body, problem) in [
        (
            "console.log([1].with(-2, 3).length);",
            "list index out of bounds",
        ),
        (
            "console.log([1].with(1, 3).length);",
            "list index out of bounds",
        ),
        (
            "console.log([1].with(-9223372036854775808, 3).length);",
            "list index out of bounds",
        ),
        (
            r#"console.log(["é".repeat(524288), ""].with(1, "X").length);"#,
            "list text limit exceeded (1 MiB)",
        ),
        (
            "console.log([1, 2].chunk(0).length);",
            "chunk needs a positive size",
        ),
        (
            "console.log(\"tea\".padStart(-1));",
            "padding needs a nonnegative length",
        ),
        (
            "console.log(\"tea\".padEnd(-1, \"x\"));",
            "padding needs a nonnegative length",
        ),
        ("console.log(\"tea\".padEnd(2000000).length);", "1 MiB"),
    ] {
        let work = Work::new(&format!("function main(): void {{\n{body}\n}}\n"));
        let output = work.command(&["run", "main.blasto"]);
        assert!(!output.status.success(), "{body}");
        let stderr = text(output.stderr);
        assert!(stderr.contains(problem), "{body}: {stderr}");
        assert!(stderr.contains("line 2"), "{body}: {stderr}");
    }
}
