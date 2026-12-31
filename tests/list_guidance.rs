//! Check list update diagnostics through the public JSON interface.
use serde_json::{json, Value};
use std::fs;
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};

fn check(source: &str, status: i32) -> Value {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let dir = std::env::temp_dir().join(format!(
        "blasto lists {} {}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir(&dir).unwrap();
    let file = dir.join("basket.blasto");
    fs::write(&file, source).unwrap();
    let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&dir)
        .args(["check", "basket.blasto", "--json"])
        .output()
        .unwrap();
    fs::remove_file(file).unwrap();
    fs::remove_dir(dir).unwrap();
    assert_eq!(output.status.code(), Some(status), "{source}: {output:?}");
    assert!(output.stderr.is_empty(), "{source}: {output:?}");
    serde_json::from_slice(&output.stdout).unwrap()
}

#[test]
fn only_a_standalone_zero_resets_a_growable_list() {
    for value in ["1", "-1", "00", "0x0", "(0)", "0 + 1", "zero", "false"] {
        let source = format!(
            "function main(): void {{\n    const zero = 0;\n    let q = [1];\n    q.length = {value};\n}}"
        );
        let error = check(&source, 1);
        assert_eq!(error["code"], "parse", "{error}");
        assert_eq!(error["line"], 4, "{error}");
        assert!(error["message"].as_str().unwrap().contains("q.length = 0;"));
    }
    for invalid in [
        "++q.length = 0;",
        "q.length += 0;",
        "const size = q.length = 0;",
        "for (let i = 0; i < 1; i.length = 0) {}",
    ] {
        check(
            &format!("function main(): void {{ let q = [1]; {invalid} }}"),
            1,
        );
    }
}

#[test]
fn list_reset_respects_ownership_and_live_reads() {
    for binding in [
        "const q = [1];",
        "const q = new Set<u32>();",
        "const q = new Map<string, u32>();",
        "const q = \"Tea\";",
        "const q: Box = { length: 1 };",
        "const items: u32[] = [1]; const q = items;",
    ] {
        let source = format!(
            "interface Box {{ length: u32; }}\nfunction main(): void {{\n    {binding}\n    q.length = 0;\n}}"
        );
        let error = check(&source, 1);
        assert_eq!(error["code"], "compile", "{error}");
        assert_eq!(error["line"], 4, "{error}");
        assert!(error["message"]
            .as_str()
            .unwrap()
            .contains("local growable list"));
    }
    for body in [
        "for (const n of q) { q.length = 0; }",
        "const view = q; q.length = 0; console.log(view.length);",
    ] {
        let source = format!("function main(): void {{\n    const q: u32[] = [1];\n    {body}\n}}");
        let error = check(&source, 1);
        assert_eq!(error["line"], 3, "{error}");
        assert!(
            error["message"]
                .as_str()
                .unwrap()
                .contains("still being read"),
            "{error}"
        );
    }
}

#[test]
fn wrong_arguments_show_the_list_operation_in_statements_and_guards() {
    // The caret marks the expected error column.
    for (call, usage) in [
        ("push(^)", "basket.push(value)"),
        ("push(1^, 2)", "basket.push(value)"),
        ("unshift(^)", "basket.unshift(value)"),
        ("unshift(1^, 2)", "basket.unshift(value)"),
        ("set(^)", "basket.set(index, value)"),
        ("set(^, 1)", "basket.set(index, value)"),
        ("set(0^)", "basket.set(index, value)"),
        ("set(0 ^1)", "basket.set(index, value)"),
        ("set(0, ^)", "basket.set(index, value)"),
        ("set(0, 1^, 2)", "basket.set(index, value)"),
        ("remove(^)", "basket.remove(index)"),
        ("remove(0^, 1)", "basket.remove(index)"),
    ] {
        let guard = format!("try{}{}", call[..1].to_ascii_uppercase(), &call[1..]);
        let guarded_usage = usage
            .replace("basket.push", "basket.tryPush")
            .replace("basket.unshift", "basket.tryUnshift")
            .replace("basket.set", "basket.trySet")
            .replace("basket.remove", "basket.tryRemove");
        for (statement, usage) in [
            (format!("    basket.{call};"), usage),
            (
                format!("    if (basket.{guard}) {{}} else {{}}"),
                guarded_usage.as_str(),
            ),
        ] {
            let column = statement.find('^').unwrap() + 1;
            let statement = statement.replace('^', "");
            let source =
                format!("function main(): void {{\n    let basket: u32[] = [];\n{statement}\n}}");
            let error = check(&source, 1);
            assert_eq!(error["ok"], false, "{statement}: {error}");
            assert_eq!(error["code"], "parse", "{statement}: {error}");
            assert_eq!(error["line"], 3, "{statement}: {error}");
            assert_eq!(error["column"], column, "{statement}: {error}");
            assert!(
                error["message"].as_str().unwrap().contains(usage),
                "{statement}: {error}"
            );
        }
    }
}

#[test]
fn errors_inside_an_argument_keep_their_own_guidance() {
    let error = check(
        "function main(): void { let basket: u32[] = []; basket.set(0, ?body); }",
        1,
    );
    assert_eq!(error["message"], "unresolved expression hole");
    assert!(error["docs"]
        .as_str()
        .unwrap()
        .ends_with("#missing-expression"));
}

#[test]
fn guarded_updates_and_namespaced_helpers_can_share_names() {
    let source = r#"function basket.push(): u32 { return 1; }
function basket.set(n: u32): u32 { return n; }
function basket.remove(a: u32, b: u32): u32 { return a + b; }
function total(): u32 {
    let basket: u32[] = [];
    if (basket.tryPush(basket.push())) {} else {}
    if (basket.trySet(0, basket.set(2))) {} else {}
    if (basket.tryRemove(0)) {} else {}
    return basket.remove(basket.push(), basket.set(2));
}
function main(): void { console.log(total()); }"#;
    assert_eq!(check(source, 0), json!({"ok": true}));
}

#[test]
fn only_growable_list_owners_can_take_items_in_a_checked_branch() {
    for source in [
        "function main(): void { const q = [1, 2]; if (const item = q.shift()) {} else {} }",
        "function edit(q: u32[]): void { if (const item = q.pop()) {} else {} }\nfunction main(): void {}",
        "function main(): void { const q: u32[] = [1]; if (const item = q.pop()) {} }",
        "function main(): void { const q: u32[] = []; if (const item = q.shift(1)) {} else {} }",
        "function main(): void { const q: u32[] = []; const first = q.shift(); }",
        "function main(): void { const q: u32[] = [1]; for (const n of q) { if (const item = q.pop()) {} else {} } }",
    ] {
        assert_eq!(check(source, 1)["ok"], false, "{source}");
    }
}

#[test]
fn only_an_owner_can_put_an_item_first_as_a_statement_or_guard() {
    for source in [
        "function main(): void { const q = [1, 2]; q.unshift(0); }",
        "function main(): void { const q: u32[] = []; q.unshift(false); }",
        "function edit(q: u32[]): void { q.unshift(0); } function main(): void {}",
        "function main(): void { let q = [1]; if (q.tryUnshift(0)) {} }",
        "function main(): void { let q = [1]; const ok = q.tryUnshift(0); }",
        "function main(): void { let q = [1]; const count = q.unshift(0); }",
        "function main(): void { let q = [1]; for (const n of q) { q.unshift(n); } }",
        "function main(): void { let q = [1]; for (const n of q) { if (q.tryUnshift(n)) {} else {} } }",
    ] {
        assert_eq!(check(source, 1)["ok"], false, "{source}");
    }
}

#[test]
fn ordinary_namespaced_calls_keep_their_meaning() {
    let source = r#"function queue.shift(): u32 { return 7; }
function queue.pop(): u32 { return 9; }
function main(): void {
    const queue: u32[] = [];
    queue.push(queue.shift());
    console.log(queue.pop());
    if (const first = queue.shift()) { console.log(first); } else {}
}"#;
    assert_eq!(check(source, 0), json!({"ok": true}));
}
