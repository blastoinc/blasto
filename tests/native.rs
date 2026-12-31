//! Exercise the generated public ABI through the same files a C project sees.

#[path = "support/program.rs"]
mod program;
use program::Work;

#[cfg(feature = "bundled-sdk")]
#[test]
fn bundled_sdk_rejects_native_bindings_before_invoking_rustc() {
    let work = Work::new("export function count(): u32 { return 1; } function main(): void {}");
    let base = [
        "build",
        "main.blasto",
        "--emit=native",
        "--function",
        "count",
    ];
    for extra in [&[][..], &["--target", "aarch64-linux-android"]] {
        let output = work.command(&[&base[..], extra].concat());
        assert!(!output.status.success());
        assert!(String::from_utf8_lossy(&output.stderr).contains("bundled SDK"));
    }
}

#[cfg(not(feature = "bundled-sdk"))]
#[test]
fn reject_invalid_build_options_and_unsafe_or_private_entries() {
    let good = "export function count(): u32 { return 1; } function main(): void {}";
    let base = [
        "build",
        "main.blasto",
        "--emit=native",
        "--function",
        "count",
    ];
    let work = Work::new(good);
    for (args, why) in [
        (&base[..3], "exactly one"),
        (
            &[&base[..], &["--function", "more"]].concat()[..],
            "exactly one",
        ),
        (
            &[&base[..], &["--target", "wasm32-wasip1"]].concat()[..],
            "unsupported native --target",
        ),
        (
            &[&base[..], &["--target", "aarch64-apple-darwin"]].concat()[..],
            "unsupported native --target",
        ),
        (
            &[
                &base[..],
                &[
                    "--target",
                    "aarch64-linux-android",
                    "--link-rust-dylib",
                    "never-load.so",
                ],
            ]
            .concat()[..],
            "native bindings",
        ),
        (
            &[&base[..], &["--persistent"]].concat()[..],
            "only with --emit=browser",
        ),
    ] {
        let result = work.command(args);
        assert!(!result.status.success());
        assert!(
            String::from_utf8_lossy(&result.stderr).contains(why),
            "{result:?}"
        );
    }
    for (declaration, why) in [
        ("function count(): u32 { return 1; }", "explicitly exported"),
        ("export function count(): u32 { return [1, 2].parallelMap(n => n, 2).length; }", "parallelMap"),
        ("export async function count(): Promise<u32> { return 1; }", "synchronous helper"),
        ("export function count(fn: (i: u32) => u32): u32 { return fn(1); }", "integer inputs"),
        ("export function count(text: string): u8 { return 1; }", "integer inputs"),
        ("export function count(): i64 { return 1; }", "integer result"),
        ("export function count(): u8 { return count(); }", "nonrecursive"),
        ("export function count(): u8 { return other(); } export function other(): u8 { return count(); }", "nonrecursive"),
        ("rust { fn host() {} } export function count(): u8 { return 1; }", "Rust"),
        ("export function count(): u8 { return rust(u8) { 1 }; }", "Rust"),
        ("import { slugify } from \"rust:slug@0.1\"; export function count(): u8 { return 1; }", "native bindings"),
        ("import { readText } from \"blasto:fs\"; export function count(): u8 { return 1; } function hidden(): string { return readText(\"menu.txt\") ?? \"Tea\"; }", "native bindings"),
    ] {
        let invalid = Work::new(&format!("{declaration}\nfunction main(): void {{}}"));
        for extra in [&[][..], &["--target", "aarch64-apple-ios"]] {
            let result = invalid.command(&[&base[..], extra].concat());
            assert!(!result.status.success(), "{declaration}");
            assert!(String::from_utf8_lossy(&result.stderr).contains(why), "{declaration}: {result:?}");
        }
    }
}

#[test]
fn native_help_and_reference_name_the_arm64_linux_target() {
    let work = Work::new("function main(): void {}");
    let target = "aarch64-unknown-linux-gnu";
    let help = work.command(&["--help"]);
    assert!(help.status.success());
    assert!(program::text(help.stdout).contains(target));

    let output = work.command(&["doc", "--reference", "--json"]);
    assert!(output.status.success());
    let docs: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
    let native = docs["commands"]
        .as_array()
        .unwrap()
        .iter()
        .find(|item| item["command"] == "blasto build [file] --emit=native --function name")
        .unwrap();
    assert!(native["flags"].as_array().unwrap().iter().any(|flag| {
        flag["name"] == "--target" && flag["description"].as_str().unwrap().contains(target)
    }));
}

// Try each real target. A toolchain without that target must report the
// missing Rust standard library, never silently fall back to the host.
#[cfg(not(feature = "bundled-sdk"))]
#[test]
fn cross_archives_require_the_requested_rust_target() {
    let work = Work::new(include_str!("../examples/native/price.blasto"));
    for target in [
        "aarch64-unknown-linux-gnu",
        "aarch64-linux-android",
        "x86_64-linux-android",
        "aarch64-apple-ios",
        "aarch64-apple-ios-sim",
        "x86_64-apple-ios",
    ] {
        let kit =
            std::env::temp_dir().join(format!("blasto cross {} {target}", std::process::id()));
        assert!(!kit.exists());
        let output = work.command(&[
            "build",
            "main.blasto",
            "--emit=native",
            "--function",
            "price",
            "--target",
            target,
            "-o",
            kit.to_str().unwrap(),
        ]);
        if output.status.success() {
            assert_eq!(std::fs::read_dir(&kit).unwrap().count(), 2);
            let header = std::fs::read_to_string(kit.join("blasto.h")).unwrap();
            assert!(header.contains("blasto_v1_u32_u8_to_u32_price"));
            let archive = std::fs::read(kit.join("libblasto.a")).unwrap();
            assert!(archive.starts_with(b"!<arch>\n"));
            std::fs::remove_dir_all(&kit).unwrap();
        } else {
            assert!(!kit.exists());
            let error = String::from_utf8_lossy(&output.stderr);
            assert!(
                error.contains(&format!("rustup target add {target}")),
                "{error}"
            );
        }
    }
}

#[cfg(all(
    not(feature = "bundled-sdk"),
    target_os = "linux",
    not(target_env = "musl")
))]
mod linux {
    use super::*;
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;

    struct Bundle(PathBuf);

    impl Drop for Bundle {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }

    impl Bundle {
        fn build(source: &str, name: &str, options: &[&str]) -> Self {
            let path =
                std::env::temp_dir().join(format!("blasto native {} {name}", std::process::id()));
            fs::create_dir(&path).unwrap();
            let bundle = Bundle(path);
            let dest = bundle.0.join("kit");
            let work = Work::new(source);
            let args = [
                &[
                    "build",
                    "main.blasto",
                    "--emit=native",
                    "--function",
                    name,
                    "-o",
                    dest.to_str().unwrap(),
                ][..],
                options,
            ]
            .concat();
            let result = work.command(&args);
            assert!(result.status.success(), "{result:?}");
            let again = work.command(&args);
            assert!(!again.status.success());
            assert!(String::from_utf8_lossy(&again.stderr).contains("new directory"));
            assert_eq!(fs::read_dir(&dest).unwrap().count(), 2);
            assert!(dest.join("blasto.h").is_file());
            let library = if options.contains(&"--target") {
                "libblasto.a"
            } else {
                "libblasto.so"
            };
            assert!(dest.join(library).is_file());
            bundle
        }

        fn run(&self, caller: &str) -> String {
            fs::write(self.0.join("caller.c"), caller).unwrap();
            let mut cc = Command::new("cc");
            cc.current_dir(&self.0).args([
                "-std=c11", "-Wall", "-Wextra", "-Werror", "-Ikit", "caller.c",
            ]);
            if self.0.join("kit/libblasto.a").is_file() {
                cc.args(["kit/libblasto.a", "-ldl", "-lpthread", "-lm"]);
            } else {
                cc.args(["-Lkit", "-lblasto", "-Wl,-rpath,$ORIGIN/kit"]);
            }
            let build = cc.args(["-o", "caller"]).output().unwrap();
            assert!(build.status.success(), "{build:?}");
            let result = Command::new(self.0.join("caller")).output().unwrap();
            assert!(result.status.success(), "{result:?}");
            String::from_utf8(result.stdout).unwrap()
        }
    }

    #[test]
    fn price_checks_version_and_route_bounds_before_narrowing() {
        check_price(&[]);
        #[cfg(all(target_arch = "x86_64", target_env = "gnu"))]
        check_price(&["--target", "x86_64-unknown-linux-gnu"]);
        #[cfg(all(target_arch = "aarch64", target_env = "gnu"))]
        check_price(&["--target", "aarch64-unknown-linux-gnu"]);
    }

    fn check_price(options: &[&str]) {
        let bundle = Bundle::build(
            include_str!("../examples/native/price.blasto"),
            "price",
            options,
        );
        assert_eq!(
            bundle.run(include_str!("../examples/native/price.c")),
            "400\n"
        );
        bundle.run(
            r#"
#include "blasto.h"
#include <assert.h>
#define price blasto_v1_u32_u8_to_u32_price
int main(void) {
    // Same 606 cases and independent rounding rule as examples/migration/compare.py.
    const int64_t prices[] = {0, 1, 99, 100, 101, UINT32_MAX};
    for (unsigned i = 0; i < sizeof prices / sizeof prices[0]; i++) {
        for (int64_t pct = 0; pct <= 100; pct++) {
            int64_t cents = prices[i];
            BlastoResult result = price(BLASTO_ABI_VERSION, cents, pct);
            assert(result.status == BLASTO_OK);
            assert(result.value == cents - (cents * pct + 99) / 100);
        }
    }
    assert(price(2, 500, 20).status == BLASTO_VERSION_ERROR);
    assert(price(1, -1, 0).status == BLASTO_RANGE_ERROR);
    assert(price(1, INT64_MAX, 0).status == BLASTO_RANGE_ERROR);
    assert(price(1, 500, 101).status == BLASTO_RANGE_ERROR);
    assert(price(1, 500, 256).status == BLASTO_RANGE_ERROR);
    assert(price(1, 500, -1).status == BLASTO_RANGE_ERROR);
    assert(price(1, UINT32_MAX, 0).value == UINT32_MAX);
    assert(price(1, 500, 100).status == BLASTO_OK);
    assert(price(1, 500, 100).value == 0);
}
"#,
        );
    }

    #[test]
    fn checked_release_recovers_after_arithmetic_and_loop_failures() {
        check_release(&[], "kit/libblasto.so");
        #[cfg(all(target_arch = "x86_64", target_env = "gnu"))]
        check_release(&["--target", "x86_64-unknown-linux-gnu"], "kit/libblasto.a");
        #[cfg(all(target_arch = "aarch64", target_env = "gnu"))]
        check_release(
            &["--target", "aarch64-unknown-linux-gnu"],
            "kit/libblasto.a",
        );
    }

    fn check_release(extra: &[&str], library: &str) {
        let bundle = Bundle::build(
            r#"
export function calculate(a: i32, b: i8, c: i16, d: u8, e: u16, n: u32): i32 {
    for (let i = 0; i < n; i++) {}
    return adjust(a, b) / i32(e);
}
export function adjust(a: i32, b: i8): i32 { return a + i32(b); }
export function unused(): string { return "unused-marker"; }
function hidden(): string { return "private-marker"; }
function main(): void { console.log("main-marker"); }
"#,
            "calculate",
            &[&["--release", "--loop-limit", "2"][..], extra].concat(),
        );
        for file in [library, "kit/blasto.h"] {
            let bytes = fs::read(bundle.0.join(file)).unwrap();
            for marker in ["unused-marker", "private-marker", "main-marker"] {
                assert!(!bytes.windows(marker.len()).any(|s| s == marker.as_bytes()));
            }
        }
        bundle.run(
            r#"
#include "blasto.h"
#include <assert.h>
#define calc blasto_v1_i32_i8_i16_u8_u16_u32_to_i32_calculate
int main(void) {
    assert(calc(1, -7, -1, -32768, 255, 1, 2).value == -8);
    assert(calc(1, INT32_MAX, 1, 0, 0, 1, 1).status == BLASTO_CALCULATION_ERROR);
    assert(calc(1, 3, 0, 0, 0, 0, 0).status == BLASTO_CALCULATION_ERROR);
    assert(calc(1, 3, 0, 0, 0, 1, 3).status == BLASTO_CALCULATION_ERROR);
    assert(calc(1, INT64_MIN, 0, 0, 0, 1, 0).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 1, -129, 0, 0, 1, 0).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 1, 0, 32768, 0, 1, 0).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 1, 0, 0, -1, 1, 0).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 1, 0, 0, 0, 65536, 0).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 1, 0, 0, 0, 1, -1).status == BLASTO_RANGE_ERROR);
    assert(calc(1, 3, 0, 0, 0, 1, 2).value == 3);
    assert(calc(1, 6, 0, 0, 0, 1, 2).value == 6);
}
"#,
        );
    }
}
