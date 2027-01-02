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
        "api", "worker", "cli", "cgi", "chat", "cron", "browser", "react", "vue", "svelte", "next",
        "solid", "astro", "nuxt", "angular",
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
    for (template, directory, component) in [
        ("react", "React app", "src/App.tsx"),
        ("solid", "Solid app", "src/App.tsx"),
        ("astro", "Astro app", "src/seating.ts"),
        ("nuxt", "Nuxt app", "app/app.vue"),
        ("angular", "Angular app", "src/main.ts"),
        ("vue", "Vue app", "src/App.vue"),
        ("svelte", "Svelte app", "src/App.svelte"),
    ] {
        let created = run(".", &["create", directory, "--template", template]);
        assert!(created.contains("npm ci --ignore-scripts"));
        let project = root.join(directory);
        for file in [
            "package.json",
            "package-lock.json",
            "tsconfig.json",
            component,
            "src/style.css",
            "blasto/index.mjs",
            "blasto/declarations.mjs",
            "blasto/strip.mjs",
            "blasto/package.json",
            "blasto/LICENSE",
            "README.md",
        ] {
            assert!(project.join(file).is_file(), "{file}");
        }
        let (config, page, generated): (_, _, &[&str]) = match template {
            "astro" => (
                "astro.config.mjs",
                Some("src/pages/index.astro"),
                &[".astro"],
            ),
            "nuxt" => ("nuxt.config.ts", None, &[".nuxt", ".output"]),
            "angular" => {
                for file in [
                    "angular.json",
                    "src/seating.ts",
                    "src/live.js",
                    "src/live-seating.js",
                    "blasto/build.mjs",
                ] {
                    assert!(project.join(file).is_file(), "{file}");
                }
                ("vite.config.mjs", Some("index.html"), &[".angular"])
            }
            _ => ("vite.config.mjs", Some("index.html"), &[]),
        };
        let setup = fs::read_to_string(project.join(config)).unwrap();
        assert!(setup.contains("loadTimeoutMs: 8000"));
        assert!(setup.contains("hotErrors: 'event'"));
        assert_eq!(
            project.join("src/live.ts").is_file(),
            matches!(template, "react" | "vue" | "svelte" | "solid")
        );
        if let Some(page) = page {
            assert!(project.join(page).is_file());
        }
        for fresh in ["node_modules", "dist", "src/main.d.blasto.ts"]
            .into_iter()
            .chain(generated.iter().copied())
        {
            assert!(!project.join(fresh).exists(), "{fresh}");
            assert!(fs::read_to_string(project.join(".gitignore"))
                .unwrap()
                .contains(fresh));
        }
        assert_eq!(
            project.join("blasto/react.mjs").exists(),
            template == "react"
        );
        assert_eq!(
            project.join("src/main.ts").exists(),
            matches!(template, "vue" | "svelte" | "angular")
        );
        assert_eq!(run(directory, &["run"]), "Two rows\n");
        let app = project.join(component);
        fs::write(&app, "Keep my component").unwrap();
        assert!(!Command::new(env!("CARGO_BIN_EXE_blasto"))
            .current_dir(&root)
            .args(["new", "--template", template, directory])
            .output()
            .unwrap()
            .status
            .success());
        assert_eq!(fs::read_to_string(app).unwrap(), "Keep my component");
    }
    let created = run(".", &["create", "Next app", "--template", "next"]);
    assert!(created.contains("npm ci --ignore-scripts"));
    let next = root.join("Next app");
    for file in [
        "README.md",
        "package.json",
        "package-lock.json",
        "next.config.mjs",
        "app/page.jsx",
        "app/form.css",
        "app/api/seating/route.js",
        "app/style.css",
        "blasto/LICENSE",
        "app/layout.jsx",
        "app/seating.js",
        "blasto/build.mjs",
        "blasto/loader.cjs",
    ] {
        assert!(next.join(file).is_file(), "{file}");
    }
    let ignored = fs::read_to_string(next.join(".gitignore")).unwrap();
    for fresh in ["node_modules", ".next", ".build-*"] {
        assert!(!next.join(fresh).exists());
        assert!(ignored.contains(fresh));
    }
    assert!(!next.join("vite.config.mjs").exists());
    assert_eq!(run("Next app", &["run"]), "Two rows\n");
    let route = next.join("app/api/seating/route.js");
    fs::write(&route, "Keep my route").unwrap();
    assert!(!Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&root)
        .args(["new", "--template", "next", "Next app"])
        .output()
        .unwrap()
        .status
        .success());
    assert_eq!(fs::read_to_string(route).unwrap(), "Keep my route");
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
