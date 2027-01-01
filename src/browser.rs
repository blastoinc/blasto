//! A browser bundle exposes checked Blasto helpers through a generated JS module.
pub(crate) mod npm;
use crate::backend::{self, quoted, Failure, Scratch};
use crate::frontend::Translation;
use crate::Options;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

const ADAPTER: &str = include_str!("browser.mjs.template");
const SECTION: &str = "blasto.browser.v1";
pub const MAX_FUNCTIONS: usize = 64;

// --public-get can opt in self-contained handlers. Once a file
// declares exports, the flag must respect the author's visibility choices.
fn public_get(code: &mut Translation, names: &[&str]) -> Result<(), Failure> {
    // Sharing the first handler adds an export, so look at the source only once.
    let explicit = code.has_exports();
    for name in names {
        public_handler(code, name, explicit)?;
    }
    Ok(())
}

fn public_handler(code: &mut Translation, name: &str, explicit: bool) -> Result<(), Failure> {
    let index = code
        .declarations
        .iter()
        .position(|item| {
            item.name == name
                && item
                    .route
                    .as_ref()
                    .is_some_and(|r| r.method == "GET" && !r.websocket)
        })
        .ok_or_else(|| Failure::new("browser", "--public-get requires an @GET function"))?;
    if explicit {
        return Ok(()); // dispatch checks the explicit export below
    }
    if !code.records.is_empty() || !code.enums.is_empty() {
        return Err(Failure::new(
            "browser",
            "use explicit exports to share code in a file with interfaces or enums",
        ));
    }
    if let Some((callee, line, column)) = &code.declarations[index].first_call {
        return Err(Failure::new("browser", format!("a standalone public GET calculation cannot call `{callee}`. Use explicit exports for shared helpers."))
            .at_line(*line).at_column(*column));
    }
    code.export_standalone(index);
    Ok(())
}

struct Entry {
    callbacks: bool,
    line: usize,
    metadata: String,
    declaration: String,
    body: Vec<String>,
}

mod structure;
use structure::{scalar, ts_type, Schema};

// Use a canonical signature on the wire. Callback argument labels stay private.
const CALLBACK: &str = "(u32) => u32";

fn callback(ty: &str) -> bool {
    ty.strip_prefix('(')
        .and_then(|s| s.strip_suffix(": u32) => u32"))
        .is_some_and(|label| !label.contains(','))
}

/// Generate the host and guest signatures from the same checked helper.
fn entry<'a>(code: &'a Translation, name: &str, schema: &mut Schema<'a>) -> Result<Entry, Failure> {
    if name.contains('.') {
        return Err(Failure::new(
            "browser",
            "export a plain helper that calls the namespaced function",
        ));
    }
    // An async loader would treat a callable named 'then' as a Promise.
    if name == "then" {
        return Err(Failure::new(
            "browser",
            "JavaScript reserves then for promises. Choose a different helper name.",
        ));
    }
    let helper = code
        .declarations
        .iter()
        .find(|item| item.name == name && item.pure)
        .ok_or_else(|| Failure::new("browser", "select a pure helper with --function"))?;
    if !code.in_entry(helper.line) {
        return Err(Failure::new(
            "browser",
            "select an exported function declared in the entry file",
        ));
    }
    if (!code.routes.is_empty() || code.has_exports()) && !helper.exported {
        return Err(Failure::new(
            "browser",
            format!("`{name}` is private. Select an exported function with --function. Review the code before making it public."),
        ).at_line(helper.line));
    }
    if helper.asynchronous {
        return Err(
            Failure::new("browser", "select a synchronous helper for a browser entry")
                .at_line(helper.line),
        );
    }
    if helper
        .result_type
        .as_deref()
        .is_some_and(|ty| ty.starts_with('('))
    {
        return Err(Failure::new("browser", "a browser entry cannot return a function. Call it inside a Blasto helper and return the result").at_line(helper.line));
    }
    if helper
        .parameter_types
        .iter()
        .any(|ty| ty.starts_with('(') && !callback(ty))
    {
        return Err(Failure::new(
            "browser",
            "a browser entry cannot take a callback of this type. Use (value: u32) => u32 or supply the callback inside Blasto",
        ).at_line(helper.line));
    }
    schema.include(code, helper)?;
    let line = helper.line;
    let params = &helper.parameter_types;
    if params.len() > 32 {
        return Err(Failure::new(
            "browser",
            "browser helpers accept at most 32 arguments",
        ));
    }
    // Generate both sides from the parsed declaration. Never paste CLI text into code.
    // Order by argument position so rearranging the annotation changes
    // neither the signature nor the checks. Keep names out of both artifacts.
    let bounds: Vec<_> = helper
        .route
        .iter()
        .flat_map(|route| {
            route
                .params
                .iter()
                .enumerate()
                .filter(|(_, param)| route.bounds.contains_key(&param.name))
        })
        .collect();
    let limits: Vec<_> = bounds
        .iter()
        .map(|(index, param)| format!(r#"{{"index":{index},{}}}"#, param.limits_json()))
        .collect();
    // Keep the original signature for zero or one limit.
    let extra = match limits.as_slice() {
        [] => String::new(),
        [one] => format!(r#","bound":{one}"#),
        _ => format!(r#","bounds":[{}]"#, limits.join(",")),
    };
    let result = helper.result_type.as_deref().expect("pure helper");
    // Use positional labels. Parameter names stay private, including on routes.
    let declaration = format!(
        "  readonly {}: ({}) => {};\n",
        quoted(&helper.name),
        params
            .iter()
            .enumerate()
            .map(|(i, ty)| format!("arg{i}: {}", ts_type(ty)))
            .collect::<Vec<_>>()
            .join(", "),
        ts_type(result),
    );
    let metadata = format!(
        r#"{{"name":{},"params":[{}],"result":{}{extra}}}"#,
        quoted(&helper.name),
        params
            .iter()
            .map(|ty| quoted(if callback(ty) { CALLBACK } else { ty }))
            .collect::<Vec<_>>()
            .join(","),
        quoted(result),
    );
    let mut body = Vec::new();
    let mut args = Vec::new();
    for (i, ty) in params.iter().enumerate() {
        if callback(ty) {
            // The JS host keeps the function for this call. It never enters argv.
            args.push(format!("&|value| blasto_callback::call_u32({i}, value)"));
            continue;
        }
        if !scalar(ty) {
            let (decoder, item, arg) = match ty.strip_suffix("[]") {
                Some(item) => ("blasto_json_decode", item, format!("p{i}.blasto_read()")),
                None => ("blasto_json_record", ty.as_str(), format!("&p{i}")),
            };
            let rust = crate::frontend::browser_owned_type(item);
            body.push(format!(
                r#"let p{i} = {decoder}::<{rust}>(args.next().expect("missing argument"));"#
            ));
            args.push(arg);
            continue;
        }
        let parse = if ty == "string" {
            String::new()
        } else {
            let ty = match ty.as_str() {
                "boolean" => "bool",
                "float" => "f64",
                other => other,
            };
            format!(".parse::<{ty}>().expect(\"invalid argument\")")
        };
        body.push(format!(
            r#"let p{i} = args.next().expect("missing argument"){parse};"#
        ));
        args.push(if ty == "string" && !code.owned_text {
            format!("p{i}.as_str()")
        } else {
            format!("p{i}")
        });
    }
    body.push("assert!(args.next().is_none());".into());
    for (index, param) in bounds {
        if param.kind == crate::web::QueryKind::Text {
            body.push(format!(
                "assert!(p{index}.len() <= {} && !p{index}.chars().any(char::is_control));",
                param.max
            ));
        } else {
            body.push(format!(
                "assert!(({}..={}).contains(&p{index}));",
                param.min, param.max
            ));
        }
    }
    let mut call = format!("f_{}({})", helper.name, args.join(", "));
    if !scalar(result) {
        call = format!("blasto_json_encode({call})");
    }
    body.push(format!(r#"println!("{{}}", {call});"#));
    Ok(Entry {
        callbacks: params.iter().any(|ty| callback(ty)),
        line,
        metadata,
        declaration,
        body,
    })
}

// One helper keeps the original signature and arguments. With several, the first
// argument is the position of the helper.
fn dispatch(
    code: &mut Translation,
    names: &[&str],
    persistent: bool,
) -> Result<(String, String), Failure> {
    let mut schema = Schema::default();
    let entries = names
        .iter()
        .map(|name| entry(code, name, &mut schema))
        .collect::<Result<Vec<_>, _>>()?;
    let mut types = schema.declarations();
    types.push_str("export interface BlastoExports {\n");
    for item in &entries {
        types.push_str(&item.declaration);
    }
    types.push_str(
        "}

export declare const Blasto: {
  readonly load: (source?: string | URL | WebAssembly.Module, options?: { signal?: AbortSignal }) => Promise<BlastoExports>;
};
",
    );
    let metadata = if let [item] = entries.as_slice() {
        item.metadata.clone()
    } else {
        let signatures: Vec<_> = entries.iter().map(|item| item.metadata.as_str()).collect();
        format!(r#"{{"functions":[{}]}}"#, signatures.join(","))
    };
    let mut metadata = schema.metadata(metadata);
    code.browser_callbacks = entries.iter().any(|item| item.callbacks);
    let first = entries[0].line;
    if persistent {
        metadata.insert_str(1, r#""persistent":true,"#);
        code.emit(first, "pub fn blasto_dispatch() {");
        if code.uses_loop_budget {
            code.emit(first, "BLASTO_REMAINING.set(BLASTO_LIMIT);");
        }
    } else {
        code.emit(first, "fn main() {");
    }
    code.emit(first, "let mut args = std::env::args().skip(1);");
    if let [item] = entries.as_slice() {
        for statement in &item.body {
            code.emit(item.line, statement);
        }
        code.emit(item.line, "}");
        return Ok((metadata, types));
    }
    code.emit(first, "match args.next().as_deref() {");
    for (index, Entry { line, body, .. }) in entries.iter().enumerate() {
        code.emit(*line, &format!(r#"Some("{index}") => {{"#));
        for statement in body {
            code.emit(*line, statement);
        }
        code.emit(*line, "}");
    }
    code.emit(first, r#"_ => panic!("unknown function"),"#);
    code.emit(first, "}");
    code.emit(first, "}");
    Ok((metadata, types))
}

// WebAssembly uses unsigned LEB128 for section and string lengths.
fn length(bytes: &mut Vec<u8>, mut value: usize) {
    while value >= 128 {
        bytes.push((value as u8 & 0x7f) | 0x80);
        value >>= 7;
    }
    bytes.push(value as u8);
}

fn signature_section(metadata: &str) -> Vec<u8> {
    let mut payload = Vec::new();
    length(&mut payload, SECTION.len());
    payload.extend_from_slice(SECTION.as_bytes());
    payload.extend_from_slice(metadata.as_bytes());
    let mut section = vec![0]; // Custom section
    length(&mut section, payload.len());
    section.extend(payload);
    section
}

pub fn compile(
    scratch: &Scratch,
    mut code: Translation,
    opt: &Options,
) -> Result<PathBuf, Failure> {
    let names: Vec<&str> = opt
        .function
        .iter()
        .chain(&opt.more_functions)
        .map(String::as_str)
        .collect();
    assert!(!names.is_empty(), "browser build requires --function");
    if opt.public_get {
        public_get(&mut code, &names)?;
    }
    let dispatch_start = code.lines.len();
    let (metadata, types) = dispatch(&mut code, &names, opt.persistent)?;
    if code.browser_callbacks {
        backend::compile_browser_callback(scratch)?;
    }
    if code.has_exports() {
        backend::compile(scratch, &code, opt, true)?;
        code.select_exports(&names, dispatch_start);
    }
    let program = backend::compile(scratch, &code, opt, false)?;
    fs::OpenOptions::new()
        .append(true)
        .open(&program)?
        .write_all(&signature_section(&metadata))?;
    let directory = scratch.0.join("browser");
    fs::create_dir(&directory)?;
    fs::rename(program, directory.join("program.wasm"))?;
    fs::write(
        directory.join("blasto.mjs"),
        ADAPTER
            .replace("__BLASTO_WASI__", include_str!("wasi.mjs.template"))
            .replace(
                "__BLASTO_VALUES__",
                include_str!("browser/values.mjs.template"),
            )
            .replace("__BLASTO_EXPORT__", &metadata),
    )?;
    fs::write(directory.join("blasto.d.mts"), types)?;
    if let Some(name) = &opt.npm_package {
        npm::write(&directory, name)?;
    }
    Ok(directory)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn public_get_omits_private_code_before_linking() {
        let source = r#"function privateValue(): string { return "private-marker"; }
            @GET("/staff") function staff(): string { return privateValue(); }
            @GET("/count", "left", guests <= 5)
            function seats(guests: u32): u32 { return 5 - guests; }
            test(privateValue() === "test-marker");
            function main(): void { console.log("main-marker"); }"#;
        let mut code = crate::frontend::translate_browser(source).unwrap();
        assert!(public_get(&mut code, &["privateValue"]).is_err());
        let error = public_get(&mut code, &["staff"]).unwrap_err();
        let message = error.display(std::path::Path::new("shop"));
        assert!(message.contains("shop:2:"));
        assert!(message.contains("cannot call `privateValue`"));
        public_get(&mut code, &["seats"]).unwrap();
        let start = code.lines.len();
        dispatch(&mut code, &["seats"], false).unwrap();
        code.select_exports(&["seats"], start);
        assert!(code.rust.contains("fn f_seats("));
        assert!(code.rust.contains("assert!((0..=5).contains(&p0));"));
        assert!(!code.rust.contains("-marker"));
        assert!(!code.rust.contains("f_privateValue"));
        assert!(!code.rust.contains("f_staff"));
        assert_eq!(code.rust.lines().count(), code.lines.len());
    }

    #[test]
    fn dispatch_exposes_only_the_requested_helper() {
        let mut code = crate::frontend::translate_browser(
            r#"function main(): void { console.log("ignored"); }
            function seating(n: u8): string { return n <= 4 ? "One row" : "Two rows"; }
            function other(): boolean { return true; }"#,
        )
        .unwrap();
        assert_eq!(
            dispatch(&mut code, &["seating"], false).unwrap().0,
            r#"{"name":"seating","params":["u8"],"result":"string"}"#
        );
        assert_eq!(code.rust.matches("fn main()").count(), 1);
        let entry = code.rust.split_once("fn main()").unwrap().1;
        assert!(entry.contains("f_seating(p0)"));
        assert!(!entry.contains("ignored") && !entry.contains("f_other"));
        assert_eq!(code.rust.lines().count(), code.lines.len());
    }

    #[test]
    fn several_helpers_share_one_entry_and_leave_the_rest_out() {
        let mut code = crate::frontend::translate_browser(
            r#"export function half(n: float): float { return n / 2.0; }
            export function label(n: u8): string { return `Box ${n}`; }
            export function unused(): string { return "unused-marker"; }
            function main(): void {}"#,
        )
        .unwrap();
        let start = code.lines.len();
        assert_eq!(
            dispatch(&mut code, &["half", "label"], false).unwrap().0,
            r#"{"functions":[{"name":"half","params":["float"],"result":"float"},{"name":"label","params":["u8"],"result":"string"}]}"#
        );
        code.select_exports(&["half", "label"], start);
        assert!(code.rust.contains("fn f_half(") && code.rust.contains("fn f_label("));
        assert!(!code.rust.contains("unused-marker"));
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(dispatch(&mut code, &["half", "missing"], false).is_err());
    }
}
