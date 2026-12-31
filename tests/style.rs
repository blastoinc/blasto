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
