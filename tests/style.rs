use std::{fs, process::Command};

#[test]
fn layout_checks_never_overwrite_the_input() {
    let root = std::env::temp_dir().join(format!("blasto layout {}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let file = root.join("main.blasto");
    let original = "function main(): void {\nconsole.log(\"🎉\");  \n}\n";
    fs::write(&file, original).unwrap();
    let run = |args: &[&str]| {
        Command::new(env!("CARGO_BIN_EXE_blasto"))
            .args(args)
            .current_dir(&root)
            .output()
            .unwrap()
    };
    let result = run(&["fmt", "main.blasto"]);
    assert!(result.status.success());
    assert_eq!(
        String::from_utf8_lossy(&result.stdout),
        "function main(): void {\n    console.log(\"🎉\");\n}\n"
    );
    for args in [
        &["lint", "main.blasto"][..],
        &["fmt", "main.blasto", "--check"],
    ] {
        let check = run(args);
        assert_eq!(check.status.code(), Some(1));
        assert!(check.stdout.is_empty());
        assert!(String::from_utf8_lossy(&check.stderr).contains("main.blasto:2:"));
    }
    assert_eq!(fs::read_to_string(&file).unwrap(), original);
    fs::write(&file, result.stdout).unwrap();
    assert!(run(&["fmt", "main.blasto", "--check"]).status.success());
    assert!(run(&["lint", "main.blasto"]).status.success());
    assert!(run(&["check", "main.blasto"]).status.success());
    fs::write(&file, "function main(): void {}\n   ").unwrap();
    for args in [
        &["lint", "main.blasto"][..],
        &["fmt", "main.blasto", "--check"],
    ] {
        let check = run(args);
        assert_eq!(check.status.code(), Some(1));
        assert!(String::from_utf8_lossy(&check.stderr)
            .contains("main.blasto:2: remove trailing whitespace"));
    }
    fs::remove_dir_all(root).unwrap();
}

fn lint_unused(source: &str, expected: &[&str]) {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let root = std::env::temp_dir().join(format!(
        "blasto lint {} {}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir(&root).unwrap();
    let file = root.join("main.blasto");
    fs::write(&file, source).unwrap();
    let lint = |args: &[&str]| {
        Command::new(env!("CARGO_BIN_EXE_blasto"))
            .args(["lint", "main.blasto"])
            .args(args)
            .current_dir(&root)
            .env("PATH", "")
            .output()
            .unwrap()
    };
    let plain = lint(&[]);
    assert!(plain.status.success(), "{plain:?}");
    let result = lint(&["--unused"]);
    assert_eq!(fs::read_to_string(&file).unwrap(), source);
    assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
    fs::remove_dir_all(root).unwrap();
    assert_eq!(
        result.status.code(),
        Some(i32::from(!expected.is_empty())),
        "{result:?}"
    );
    assert!(result.stdout.is_empty());
    assert_eq!(
        String::from_utf8(result.stderr)
            .unwrap()
            .lines()
            .collect::<Vec<_>>(),
        expected,
        "{source}"
    );
}

#[test]
fn unused_names_follow_each_binding_and_leave_layout_checks_alone() {
    let price = include_str!("../examples/discount-price.blasto");
    lint_unused(price, &[]);
    lint_unused(
        &price.replace("cents - discount", "cents"),
        &["main.blasto:2:28: unused name `discount`"],
    );
    lint_unused(
        r#"interface Item { cents: u32; }

function main(): void {
    const cents: u32 = 100;
    const ignored = 500;
    const item: Item = { cents };
    if (item.cents === 100) {
        const cents = 200;
        console.log(item.cents);
    }
    const marks = new Set<u32>();
    marks.clear();
    console.log("ignored"); // ignored
}
"#,
        &[
            "main.blasto:5:11: unused name `ignored`",
            "main.blasto:8:15: unused name `cents`",
        ],
    );
}

#[test]
fn unused_names_include_callbacks_in_source_order_and_count_unicode_columns() {
    lint_unused(
        &r#"function main(): void {
    const fee = (cost: u32): u32 => 2;
    console.log("🍵"); const trial = 1;
}
"#
        .replace('\n', "\r\n"),
        &[
            "main.blasto:2:11: unused name `fee`",
            "main.blasto:2:18: unused name `cost`",
            "main.blasto:3:29: unused name `trial`",
        ],
    );
    lint_unused(include_str!("../examples/numbered-items.blasto"), &[]);
    lint_unused(include_str!("../examples/match-guards.blasto"), &[]);
}

#[test]
fn unused_names_distinguish_template_inputs_from_loop_items() {
    lint_unused(
        r#"function main(): void {
    const name = "Jo";
    const names = ["Sam"];
    const show = true;
    const title = "Guests";
    console.log(html.template(`{% if show %}<p>{{ title }}</p>{% for name in names %}<p>{{ name }}</p>{% endfor %}{% endif %}`));
}
"#,
        &["main.blasto:2:11: unused name `name`"],
    );
    lint_unused(
        r#"function main(): void {
    const name = "Jo";
    const names = ["Sam"];
    console.log(html.template(`{% for name in names %}<p>{{ name }}</p>{% endfor %}<p>{{ name }}</p>`));
}
"#,
        &[],
    );
}

#[test]
fn unused_names_skip_public_inputs_and_never_load_neighboring_files() {
    lint_unused("export function flat(fee: u32): u32 { return 5; }\n", &[]);
    lint_unused("function main(count: u8): void {}\n", &[]);
    lint_unused(
        "import { price } from \"./shop.blasto\";\nfunction main(): void {}\n",
        &["blasto: main.blasto: --unused checks one file without local imports"],
    );
}

#[test]
fn project_lint_reports_a_shared_import_once_at_its_own_location() {
    let root = std::env::temp_dir().join(format!("blasto project lint {}", std::process::id()));
    fs::create_dir(&root).unwrap();
    fs::create_dir(root.join("shop")).unwrap();
    let entry = r#"import { total } from "./shop/bill.blasto";
import { price } from "./shop/item.blasto";
function main(): void {
    const cents = price();
    console.log(total(cents));
}"#;
    let bill = r#"import { price } from "./item.blasto";
export function total(cents: u32): u32 {
    const fee = 5;
    return cents + price();
}"#;
    let item = "export function price(): u32 {\r\nconst note = \"🍐\"; const spare = note;\r\n    return 10;\r\n}";
    fs::write(root.join("main.blasto"), entry).unwrap();
    fs::write(root.join("shop/bill.blasto"), bill).unwrap();
    fs::write(root.join("shop/item.blasto"), item).unwrap();
    fs::write(root.join("unrelated.blasto"), "not a program").unwrap();
    let run = || {
        let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
            .args(["lint", "main.blasto", "--project"])
            .current_dir(&root)
            .env("PATH", "")
            .output()
            .unwrap();
        assert!(output.stdout.is_empty());
        (
            output.status.code(),
            String::from_utf8(output.stderr).unwrap().replace('\\', "/"),
        )
    };
    let (status, messages) = run();
    assert_eq!(status, Some(1));
    assert_eq!(
        messages.lines().collect::<Vec<_>>(),
        [
            "shop/item.blasto:2: use four spaces per indentation level",
            "shop/bill.blasto:3:11: unused name `fee`",
            "shop/item.blasto:2:25: unused name `spare`",
        ]
    );
    assert_eq!(
        fs::read_to_string(root.join("shop/item.blasto")).unwrap(),
        item
    );

    fs::write(
        root.join("shop/item.blasto"),
        "export function price(): u32 {\n    const bad = ;\n}",
    )
    .unwrap();
    assert!(run()
        .1
        .contains("shop/item.blasto:2:17: expected an expression"));
    fs::write(
        root.join("shop/item.blasto"),
        "export function price(): u32 { return 10; }",
    )
    .unwrap();
    fs::write(
        root.join("shop/bill.blasto"),
        bill.replace("cents + price()", "cents + price() + fee"),
    )
    .unwrap();
    assert_eq!(run(), (Some(0), String::new()));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn unused_names_keep_layout_diagnostics_and_require_a_complete_program() {
    let root = std::env::temp_dir().join(format!("blasto lint checks {}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let file = root.join("main.blasto");
    let run = |command: &str, text: &str| {
        fs::write(&file, text).unwrap();
        let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
            .args([command, "main.blasto", "--unused"])
            .current_dir(&root)
            .env("PATH", "")
            .output()
            .unwrap();
        assert_eq!(output.status.code(), Some(1));
        assert!(output.stdout.is_empty());
        assert_eq!(fs::read_to_string(&file).unwrap(), text);
        String::from_utf8(output.stderr).unwrap()
    };
    let mixed = run("lint", "function main(): void {\nconst fee = 2;\n}\n");
    assert!(mixed.contains("main.blasto:2: use four spaces"));
    assert!(mixed.contains("main.blasto:2:7: unused name `fee`"));
    assert!(run("lint", "function main(): void { const price = ; }\n")
        .contains("expected an expression"));
    assert!(run(
        "lint",
        "import { price } from \"pkg:acme/shop@v1\";\nfunction main(): void {}\n"
    )
    .contains("package imports need a project folder"));
    assert!(run("fmt", "function main(): void {}\n").contains("use blasto fmt"));
    fs::remove_dir_all(root).unwrap();
}
