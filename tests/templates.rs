use std::fs;
use std::process::Command;

#[test]
fn embedded_projects_work_outside_the_checkout() {
    let root = std::env::temp_dir().join(format!("blasto starters {}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let run = |dir: &str, args: &[&str]| {
        let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
            .current_dir(root.join(dir))
            .args(args)
            .output()
            .unwrap();
        assert!(output.status.success(), "{dir} {args:?}: {output:?}");
        String::from_utf8(output.stdout).unwrap()
    };
    let names = [
        "api", "worker", "cli", "cgi", "chat", "cron", "browser", "react",
    ];
    let list = run(".", &["new", "--list-templates"]);
    assert_eq!(list.lines().collect::<Vec<_>>(), names);
    assert_eq!(list, run(".", &["create", "--list-templates"]));
    run(".", &["create", "--template", "browser", "my app"]);
    let browser = root.join("my app");
    let page = browser.join("public/index.html");
    assert_eq!(
        fs::read_to_string(&page).unwrap(),
        include_str!("../templates/browser/public/index.html")
    );
    assert!(fs::read_to_string(browser.join(".gitignore"))
        .unwrap()
        .contains("/public/kit/"));
    assert_eq!(run("my app", &["run"]), "Two rows\n");
    fs::write(&page, "Keep my page").unwrap();
    let repeated = Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&root)
        .args(["create", "my app", "--template", "browser"])
        .output()
        .unwrap();
    assert!(!repeated.status.success());
    assert_eq!(fs::read_to_string(page).unwrap(), "Keep my page");
    let created = run(".", &["create", "React app", "--template", "react"]);
    assert!(created.contains("npm ci --ignore-scripts"));
    let react = root.join("React app");
    for file in [
        "package.json",
        "package-lock.json",
        "tsconfig.json",
        "index.html",
        "src/App.tsx",
        "src/style.css",
        "vite.config.mjs",
        "blasto/index.mjs",
        "blasto/declarations.mjs",
        "blasto/strip.mjs",
        "blasto/react.mjs",
        "blasto/package.json",
        "blasto/LICENSE",
        "README.md",
    ] {
        assert!(react.join(file).is_file(), "{file}");
    }
    for fresh in ["node_modules", "dist", "src/main.d.blasto.ts"] {
        assert!(!react.join(fresh).exists(), "{fresh}");
        assert!(fs::read_to_string(react.join(".gitignore"))
            .unwrap()
            .contains(fresh));
    }
    assert_eq!(run("React app", &["run"]), "Two rows\n");
    let app = react.join("src/App.tsx");
    fs::write(&app, "Keep my component").unwrap();
    assert!(!Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&root)
        .args(["new", "--template", "react", "React app"])
        .output()
        .unwrap()
        .status
        .success());
    assert_eq!(fs::read_to_string(app).unwrap(), "Keep my component");
    let bad = Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&root)
        .args(["new", "bad", "--template", "missing"])
        .output()
        .unwrap();
    assert!(!bad.status.success());
    assert!(!root.join("bad").exists());
    let message = String::from_utf8(bad.stderr).unwrap();
    assert!(message.contains("unknown template 'missing'"));
    for name in names {
        assert!(message.contains(name));
        run(".", &["new", name, "--template", name]);
        let project = root.join(name);
        assert!(project.join("src/main.blasto").is_file());
        assert_eq!(project.join("wrangler.toml").is_file(), name == "worker");
        run(name, &["check"]);
        let report = run(name, &["test"]);
        assert!(
            report.contains("passed, 0 failed") && !report.starts_with("0 "),
            "{report}"
        );
    }
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn playground() {
    assert!(Command::new("node")
        .arg("tests/playground.mjs")
        .env("BLASTO_BIN", env!("CARGO_BIN_EXE_blasto"))
        .status()
        .unwrap()
        .success());
}
