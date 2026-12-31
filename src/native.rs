//! Shared host library or target archive for one fixed-width integer export.
use crate::backend::{self, Failure, Scratch};
use crate::frontend::Translation;
use crate::Options;
use std::env::consts::{DLL_PREFIX, DLL_SUFFIX};
use std::fs;
use std::path::PathBuf;

// Restrict native bindings to known targets with unwinding support. Explicit
// targets always produce an archive. The application does the final link.
pub(crate) const STATIC_TARGETS: &[&str] = &[
    "aarch64-unknown-linux-gnu",
    "aarch64-linux-android",
    "x86_64-linux-android",
    "aarch64-apple-ios",
    "aarch64-apple-ios-sim",
    "x86_64-apple-ios",
    #[cfg(all(target_os = "linux", target_arch = "x86_64", target_env = "gnu"))]
    "x86_64-unknown-linux-gnu",
];

struct Binding {
    signature: String,
    header: String,
}

fn dispatch(code: &mut Translation, name: &str) -> Result<Binding, Failure> {
    let helper = code
        .declarations
        .iter()
        .find(|item| item.name == name && item.pure && item.exported && code.in_entry(item.line))
        .ok_or_else(|| {
            Failure::new(
                "native",
                "select an explicitly exported pure helper in the entry file",
            )
        })?;
    let line = helper.line;
    let error = |message| Failure::new("native", message).at_line(line);
    if helper.asynchronous {
        return Err(error("native bindings require a synchronous helper"));
    }
    let params = &helper.parameter_types;
    let result = helper.result_type.as_deref().expect("pure helper");
    if !helper
        .name
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_')
    {
        return Err(error("select a plain helper name for native bindings"));
    }
    if params.len() > 32
        || !params
            .iter()
            .map(String::as_str)
            .chain([result])
            .all(|ty| matches!(ty, "u8" | "u16" | "u32" | "i8" | "i16" | "i32"))
    {
        return Err(error("native bindings require up to 32 integer inputs and one integer result (u8, u16, u32, i8, i16 or i32)"));
    }
    if !code.bounded_native_exports(name) {
        return Err(error(
            "native bindings require nonrecursive public dependencies at most 64 levels deep",
        ));
    }

    // Never interpolate CLI text or user parameter names into a foreign symbol.
    // A stale header for a different signature must fail at link time.
    let mut symbol = String::from("blasto_v1");
    let mut c_args = String::from("uint32_t version");
    let mut args = Vec::new();
    let mut body = Vec::new();
    for (i, ty) in params.iter().enumerate() {
        symbol.push_str(&format!("_{ty}"));
        c_args.push_str(&format!(", int64_t arg{i}"));
        args.push(format!("arg{i}"));
        if let Some(route) = &helper.route {
            let param = &route.params[i];
            body.push(format!(
                "if !({}..={}).contains(&args[{i}]) {{ return None; }}",
                param.min, param.max
            ));
        }
        body.push(format!("let arg{i} = {ty}::try_from(args[{i}]).ok()?;"));
    }
    symbol.push_str(&format!("_to_{result}_{}", helper.name));
    let call = format!("f_{}({})", helper.name, args.join(", "));
    let signature = format!(
        "bind!({symbol}{});",
        args.iter().map(|s| format!(", {s}")).collect::<String>()
    );
    let header = format!(
        r#"#ifndef BLASTO_NATIVE_H
#define BLASTO_NATIVE_H
#include <stdint.h>

#define BLASTO_ABI_VERSION 1u
#define BLASTO_OK 0
#define BLASTO_VERSION_ERROR 1
#define BLASTO_RANGE_ERROR 2
#define BLASTO_CALCULATION_ERROR 3

typedef struct {{ int64_t status; int64_t value; }} BlastoResult;

#ifdef __cplusplus
extern "C" {{
#endif
BlastoResult {symbol}({c_args});
#ifdef __cplusplus
}}
#endif
#endif
"#
    );
    code.emit(
        line,
        &format!(
            "pub fn blasto_dispatch(args: [i64; {}]) -> Option<i64> {{",
            params.len()
        ),
    );
    for statement in body {
        code.emit(line, &statement);
    }
    if code.uses_loop_budget {
        code.emit(line, "BLASTO_REMAINING.set(BLASTO_LIMIT);");
    }
    code.emit(line, &format!("Some(i64::from({call}))"));
    code.emit(line, "}");
    Ok(Binding { signature, header })
}

pub(crate) fn compile(
    scratch: &Scratch,
    mut code: Translation,
    opt: &Options,
) -> Result<PathBuf, Failure> {
    let name = opt.function.as_deref().expect("one native export");
    let start = code.lines.len();
    let binding = dispatch(&mut code, name)?;
    // Check the whole program, then link only the public dependency graph.
    backend::compile(scratch, &code, opt, true)?;
    code.select_exports(&[name], start);
    backend::compile(scratch, &code, opt, false)?;

    fs::write(
        scratch.0.join("bridge.rs"),
        include_str!("native/bridge.rs.template"),
    )?;
    fs::write(scratch.0.join("signature.rs"), binding.signature)?;
    let mut cmd = backend::rustc_command()?;
    // The guest rlib and the C bridge must use the same target. An archive
    // retains its symbols for the NDK, Xcode or host linker.
    let (kind, library) = if let Some(target) = &opt.target {
        cmd.env("RUSTUP_AUTO_INSTALL", "0")
            .args(["--target", target]);
        ("staticlib", String::from("libblasto.a"))
    } else {
        cmd.args(["-C", "strip=symbols"]);
        ("cdylib", format!("{DLL_PREFIX}blasto{DLL_SUFFIX}"))
    };
    cmd.current_dir(&scratch.0).args([
        "bridge.rs",
        "--edition=2021",
        "--crate-type",
        kind,
        "--extern",
        "blasto_main=libblasto_main.rlib",
        "-C",
        "overflow-checks=yes",
        "-C",
        "panic=unwind",
        "-o",
        &library,
    ]);
    if opt.release {
        cmd.arg("-O");
    }
    let output = cmd.output()?;
    if !output.status.success() {
        return Err(Failure::new(
            "toolchain",
            format!(
                "cannot link native binding: {}",
                String::from_utf8_lossy(&output.stderr)
            ),
        ));
    }
    let directory = scratch.0.join("native");
    fs::create_dir(&directory)?;
    fs::rename(scratch.0.join(&library), directory.join(library))?;
    fs::write(directory.join("blasto.h"), binding.header)?;
    Ok(directory)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::frontend::translate_browser;

    #[test]
    fn signature_uses_only_the_public_name_and_types() {
        let mut code = translate_browser(
            r#"export function answer(): u8 { return 42; }
            @GET("/staff", "privateField", privateParameter >= 1)
            export function quote(privateParameter: u16): u16 { return privateParameter; }
            function main(): void {}"#,
        )
        .unwrap();
        let binding = dispatch(&mut code, "quote").unwrap();
        assert_eq!(
            binding.signature,
            "bind!(blasto_v1_u16_to_u16_quote, arg0);"
        );
        assert!(binding
            .header
            .contains("blasto_v1_u16_to_u16_quote(uint32_t version, int64_t arg0)"));
        assert!(!binding.header.contains("private") && !binding.header.contains("staff"));
        let zero = dispatch(&mut code, "answer").unwrap();
        assert_eq!(zero.signature, "bind!(blasto_v1_to_u8_answer);");
        assert!(zero
            .header
            .contains("blasto_v1_to_u8_answer(uint32_t version);"));
    }

    #[test]
    fn a_shared_dependency_must_fit_every_path() {
        let mut source = String::from("export function f0(): u8 { return 1; }\n");
        for i in 1..=64 {
            source.push_str(&format!(
                "export function f{i}(): u8 {{ return f0() + f{}(); }}\n",
                i - 1
            ));
        }
        source.push_str("function main(): void {}");
        let code = translate_browser(&source).unwrap();
        assert!(code.bounded_native_exports("f63"));
        assert!(!code.bounded_native_exports("f64"));
    }
}
