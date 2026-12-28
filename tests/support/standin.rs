//! Compile a generated program with stand-ins for the packages it calls, so
//! `cargo test --offline` can run it unchanged.
use std::path::{Path, PathBuf};
use std::process::Command;

fn rustc(dir: &Path, args: &[&str]) {
    let rustc = std::env::var_os("RUSTC").unwrap_or_else(|| "rustc".into());
    let mut command = Command::new(rustc);
    command.current_dir(dir).arg("--edition=2021").args(args);
    let output = command.output().unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{command:?}\n{stderr}");
}

/// Turn `main.rs` in this folder into a program.
pub fn compile(dir: &Path) -> PathBuf {
    let support = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/support");
    for name in ["reqwest", "tokio", "ring"] {
        let source = support.join(format!("{name}.rs"));
        let name = format!("--crate-name={name}");
        let source = source.to_str().unwrap();
        rustc(
            dir,
            &["--crate-type=rlib", "--cap-lints=allow", &name, source],
        );
    }
    let program = format!("main{}", std::env::consts::EXE_SUFFIX);
    let packages = [
        "--extern",
        "reqwest=libreqwest.rlib",
        "--extern",
        "tokio=libtokio.rlib",
        "--extern",
        "ring=libring.rlib",
    ];
    rustc(dir, &[&["main.rs", "-o", &program], &packages[..]].concat());
    dir.join(program)
}
