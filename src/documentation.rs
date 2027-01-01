//! Render the declarations from a successfully type-checked program.
use crate::backend::{quoted, Failure};
use crate::frontend::{Declaration, Translation};
use crate::web::QueryKind;
use std::collections::{HashMap, HashSet};
use std::fmt::Write;

pub fn print(code: &Translation, json: bool) {
    if json {
        println!("{}", as_json(code));
    } else {
        print!("{}", markdown(code));
    }
}

// Mirror main's Rust FromStr conversions. Normalize numbers so signs and
// leading zeros do not become ambiguous in a reading prompt.
fn reading_value(ty: &str, value: &str) -> Option<String> {
    macro_rules! scalar {
        ($($t:ty),*) => {
            match ty {
                "string" => Some(quoted(value)),
                "float" => {
                    let number: f64 = value.parse().ok().filter(|n: &f64| n.is_finite())?;
                    value
                        .ends_with(|c: char| c.is_ascii_digit())
                        .then(|| format!("{:?}", number + 0.0))
                }
                "boolean" => value.parse::<bool>().ok().map(|n| n.to_string()),
                $(stringify!($t) => value.parse::<$t>().ok().map(|n| n.to_string()),)*
                _ => None,
            }
        };
    }
    scalar!(u8, u16, u32, u64, i8, i16, i32, i64)
}

pub fn read_prompt(code: &Translation, source: &str, args: &[String]) -> Result<(), Failure> {
    if code.reads_stdin {
        return Err(Failure::new(
            "inputs",
            "reading prompts require command-line inputs only",
        ));
    }
    if args.len() != code.main_inputs.len() {
        return Err(Failure::new(
            "inputs",
            format!("expected {} arguments after --", code.main_inputs.len()),
        ));
    }
    let mut question = source.trim_end().to_owned();
    for ((name, ty), value) in code.main_inputs.iter().zip(args) {
        let literal = reading_value(ty, value)
            .ok_or_else(|| Failure::new("inputs", format!("expected argument {name}: {ty}")))?;
        write!(question, "\n{name} = {literal}").unwrap();
    }
    question.push_str("\nOutput:");
    let prompt = serde_json::json!({
        "ok": true,
        "schema": "blasto.read-prompt.v1",
        "messages": [
            {"role": "system", "content": crate::READING_GUIDE},
            {"role": "user", "content": question}
        ]
    });
    println!("{prompt}");
    Ok(())
}

// Keep single-file v1 output unchanged. In a project, every line in the
// report belongs to the named source file, including tests and callers.
fn json_location(code: &Translation, line: usize) -> String {
    let (file, line) = code.source_location(line);
    match file {
        Some(path) => format!(
            r#""file":{},"line":{line}"#,
            quoted(&path.to_string_lossy())
        ),
        None => format!(r#""line":{line}"#),
    }
}

fn line_label(code: &Translation, line: usize) -> String {
    let (file, line) = code.source_location(line);
    let mut label = line.to_string();
    if let Some(path) = file {
        // The entry path is supplied on the command line. Keep it on one
        // line and inside the Markdown code span even on Unix.
        label.push_str(" in `");
        for ch in path.to_string_lossy().chars() {
            if ch.is_control() || ch == '`' {
                label.extend(ch.escape_unicode());
            } else {
                label.push(ch);
            }
        }
        label.push('`');
    }
    label
}

pub fn affected(code: &Translation, name: &str, json: bool) -> Result<(), Failure> {
    let target = code
        .declarations
        .iter()
        .find(|f| f.name == name)
        .ok_or_else(|| Failure::new("function", format!("unknown function {name:?}")))?;

    // Walk backwards from the selected function. Visit each name once even
    // when mutually recursive functions call each other.
    let mut callers: HashMap<&str, Vec<&str>> = HashMap::new();
    for f in &code.declarations {
        for call in &f.calls {
            callers.entry(call).or_default().push(&f.name);
        }
    }
    let mut affected = HashSet::from([name]);
    let mut pending = vec![name];
    while let Some(callee) = pending.pop() {
        if let Some(parents) = callers.get(callee) {
            for &caller in parents {
                if affected.insert(caller) {
                    pending.push(caller);
                }
            }
        }
    }

    // Report locations in file order without disclosing test inputs or answers.
    let functions = code
        .declarations
        .iter()
        .filter(|f| f.name != name && affected.contains(f.name.as_str()));
    let direct = |f: &Declaration| f.calls.iter().any(|call| call == name);
    // A handler can itself be the selected function, even with no callers.
    let routes = code
        .routes
        .iter()
        .filter(|r| affected.contains(r.helper.as_str()));
    let tests = code
        .tests
        .iter()
        .enumerate()
        .filter(|(_, t)| t.calls.iter().any(|call| affected.contains(call.as_str())));
    if json {
        // Preserve the v1 caller records for existing clients.
        let direct_callers = functions
            .clone()
            .filter(|f| direct(f))
            .map(|f| quoted(&f.name))
            .collect::<Vec<_>>()
            .join(",");
        let functions = functions
            .map(|f| {
                format!(
                    r#"{{"name":{},{}}}"#,
                    quoted(&f.name),
                    json_location(code, f.line)
                )
            })
            .collect::<Vec<_>>()
            .join(",");
        let tests = tests
            .map(|(i, t)| format!(r#"{{"number":{},{}}}"#, i + 1, json_location(code, t.line)))
            .collect::<Vec<_>>()
            .join(",");
        let routes = routes
            .map(|r| {
                format!(
                    r#"{{"method":"{}","path":{},{}"handler":{},{}}}"#,
                    r.method,
                    quoted(&r.path),
                    if r.websocket {
                        r#""websocket":true,"#
                    } else {
                        ""
                    },
                    quoted(&r.helper),
                    json_location(code, r.line)
                )
            })
            .collect::<Vec<_>>()
            .join(",");
        println!(
            r#"{{"ok":true,"schema":"blasto.affected.v1","function":{},{},"callers":[{functions}],"tests":[{tests}],"direct_callers":[{direct_callers}],"routes":[{routes}]}}"#,
            quoted(name),
            json_location(code, target.line)
        );
    } else {
        println!(
            "Possible effects of changing {name} (line {})",
            line_label(code, target.line)
        );
        if functions.clone().next().is_none()
            && routes.clone().next().is_none()
            && tests.clone().next().is_none()
        {
            let scope = if code.source_location(target.line).0.is_some() {
                "this program"
            } else {
                "this file"
            };
            println!("No callers, routes or related tests found in {scope}.");
        }
        for f in functions {
            let how = if direct(f) {
                "directly"
            } else {
                "through another function"
            };
            println!(
                "- Function {} (line {}) calls {name} {how}",
                f.name,
                line_label(code, f.line)
            );
        }
        for r in routes {
            println!(
                "- {} {} uses {} (line {})",
                r.label(),
                r.path,
                r.helper,
                line_label(code, r.line)
            );
        }
        for (i, t) in tests {
            println!("- Test {} (line {})", i + 1, line_label(code, t.line));
        }
        println!("No tests ran. Use blasto test to run the full suite.");
    }
    Ok(())
}

fn as_json(code: &Translation) -> String {
    let mut out = String::from(r#"{"ok":true,"schema":"blasto.doc.v1","functions":["#);
    for (i, f) in code.declarations.iter().enumerate() {
        if i != 0 {
            out.push(',');
        }
        write!(
            out,
            r#"{{"name":{},"signature":{},{},"description":{},"pure":{}"#,
            quoted(&f.name),
            quoted(&f.signature),
            json_location(code, f.line),
            quoted(&f.description),
            f.pure
        )
        .unwrap();
        if f.exported {
            out.push_str(r#","exported":true"#);
        }
        if let Some(route) = &f.route {
            out.push_str(",\"route\":");
            out.push_str(&route.json());
        }
        out.push('}');
    }
    out.push(']');
    // Keep existing reports byte-for-byte identical for files without records.
    if !code.traits.is_empty() {
        out.push_str(r#","traits":["#);
        for (i, contract) in code.traits.iter().enumerate() {
            if i != 0 {
                out.push(',');
            }
            let methods = contract
                .signatures()
                .iter()
                .map(|s| quoted(s))
                .collect::<Vec<_>>()
                .join(",");
            write!(
                out,
                r#"{{"name":{},{},"methods":[{methods}]}}"#,
                quoted(&contract.name),
                json_location(code, contract.line)
            )
            .unwrap();
        }
        out.push(']');
    }
    if !code.records.is_empty() {
        out.push_str(r#","records":["#);
        for (i, record) in code.records.iter().enumerate() {
            if i != 0 {
                out.push(',');
            }
            let fields = record
                .fields
                .iter()
                .map(|(name, ty)| {
                    let marker = if record.optional.contains(name) {
                        r#","optional":true"#
                    } else if record.nullable.contains(name) {
                        r#","nullable":true"#
                    } else {
                        ""
                    };
                    format!(
                        r#"{{"name":{},"type":{}{marker}}}"#,
                        quoted(name),
                        quoted(ty)
                    )
                })
                .collect::<Vec<_>>()
                .join(",");
            write!(
                out,
                r#"{{"name":{},{},"fields":[{fields}]"#,
                quoted(&record.name),
                json_location(code, record.line)
            )
            .unwrap();
            if let Some(name) = &record.implements {
                write!(out, r#","implements":{}"#, quoted(name)).unwrap();
            }
            if !record.params.is_empty() {
                let params: Vec<_> = record.params.iter().map(|name| quoted(name)).collect();
                write!(out, r#","type_parameters":[{}]"#, params.join(",")).unwrap();
            }
            if record.exported {
                out.push_str(r#","exported":true"#);
            }
            out.push('}');
        }
        out.push(']');
    }
    if !code.enums.is_empty() {
        out.push_str(r#","enums":["#);
        for (i, choice) in code.enums.iter().enumerate() {
            if i != 0 {
                out.push(',');
            }
            let variants: Vec<_> = choice.labels().iter().map(|label| quoted(label)).collect();
            write!(
                out,
                r#"{{"name":{},{},"variants":[{}]"#,
                quoted(&choice.name),
                json_location(code, choice.line),
                variants.join(",")
            )
            .unwrap();
            if choice.record_union {
                out.push_str(r#","union":true"#);
            }
            if choice.exported {
                out.push_str(r#","exported":true"#);
            }
            out.push('}');
        }
        out.push(']');
    }
    out.push('}');
    out
}

fn integer(min: u32, max: u32) -> String {
    format!(r#"{{"type":"integer","minimum":{min},"maximum":{max}}}"#)
}

// Every response is a JSON object with exactly one named field.
fn response(description: &str, field: &str, schema: &str) -> String {
    let field = quoted(field);
    let mut out = format!(
        r#"{{"description":{},"content":{{"application/json":{{"schema":{{"#,
        quoted(description)
    );
    write!(
        out,
        r#""type":"object","additionalProperties":false,"required":[{field}],"properties":{{{field}:{schema}}}"#
    ).unwrap();
    out.push_str("}}}}");
    out
}

pub fn openapi(functions: &[Declaration]) -> String {
    // 404 and 405 describe requests outside the documented HTTP operations.
    let mut out = String::from(concat!(
        r#"{"openapi":"3.1.0","info":{"title":"Blasto API","version":"unversioned","#,
        r#""description":"These HTTP routes are public. Blasto does not check who calls them. "#
    ));
    let routes = || functions.iter().filter_map(|f| f.route.as_ref());
    let text = routes().any(|r| r.has_text_query());
    let boolean = routes().any(|r| r.params.iter().any(|p| p.kind == QueryKind::Boolean));
    if text || boolean {
        out.push_str("Send each listed query field once with no extra fields. Use raw decimal digits for integers. ");
        if boolean {
            out.push_str("Use raw true or false for booleans. ");
        }
        if text {
            out.push_str(
                "For strings use form encoding and respect x-maxBytes after UTF-8 decoding. ",
            );
        }
    } else {
        out.push_str(
            "Send each listed query field once as decimal digits with no extra fields or escapes. ",
        );
    }
    out.push_str(concat!(
        r#"Send a body only where declared, as application/json up to 1 MiB. "#,
        r#"Unknown paths return 404. Other methods return 405."#
    ));
    let websocket = |f: &Declaration| f.route.as_ref().is_some_and(|route| route.websocket);
    if functions.iter().any(websocket) {
        out.push_str(" This description leaves out the public @WEBSOCKET routes, because OpenAPI cannot express them.");
    }
    out.push_str(r#""},"paths":{"#);
    let invalid = response(
        "Invalid request",
        "error",
        r#"{"type":"string","const":"invalid_request"}"#,
    );
    let failed = response(
        "Calculation failed",
        "error",
        r#"{"type":"string","const":"calculation_failed"}"#,
    );
    let mut paths = std::collections::BTreeMap::new();
    for f in functions {
        if let Some(route) = f.route.as_ref().filter(|r| !r.websocket) {
            paths
                .entry(&route.path)
                .or_insert_with(Vec::new)
                .push((route, &f.description));
        }
    }
    for (i, (path, operations)) in paths.into_iter().enumerate() {
        if i != 0 {
            out.push(',');
        }
        write!(out, r#"{}:{{"#, quoted(path)).unwrap();
        for (j, (route, description)) in operations.into_iter().enumerate() {
            if j != 0 {
                out.push(',');
            }
            write!(
                out,
                r#""{}":{{"security":[],"operationId":{}"#,
                route.method.to_ascii_lowercase(),
                quoted(&route.helper)
            )
            .unwrap();
            if !description.is_empty() {
                write!(out, r#","description":{}"#, quoted(&literal(description))).unwrap();
            }
            if let Some(body) = &route.body {
                write!(out, r#","requestBody":{{"required":true,"content":{{"application/json":{{"schema":{}}}}}}}"#, body.schema).unwrap();
            }
            out.push_str(r#","parameters":["#);
            for (j, param) in route.params.iter().enumerate() {
                if j != 0 {
                    out.push(',');
                }
                write!(
                    out,
                    r#"{{"name":{},"in":"query","required":true,"schema":{}}}"#,
                    quoted(&param.name),
                    if param.kind == QueryKind::Boolean {
                        r#"{"type":"boolean"}"#.to_owned()
                    } else if param.kind == QueryKind::Text {
                        format!(r#"{{"type":"string","x-maxBytes":{},"description":"UTF-8 text without control characters, up to {} bytes"}}"#, param.max, param.max)
                    } else {
                        integer(param.min, param.max)
                    }
                )
                .unwrap();
            }
            if route.method == "HEAD" {
                out.push_str(r#"],"responses":{"200":{"description":"Success"},"400":{"description":"Invalid request"},"500":{"description":"Calculation failed"}}}"#);
                continue;
            }
            let result = route.result_schema.clone().unwrap_or_else(|| {
                route
                    .result_max()
                    .map(|max| integer(0, max))
                    .unwrap_or_else(|| r#"{"type":"string"}"#.into())
            });
            let ok = response("Success", &route.field, &result);
            write!(
                out,
                r#"],"responses":{{"200":{ok},"400":{invalid},"500":{failed}"#
            )
            .unwrap();
            if route.body.is_some() {
                let large = response(
                    "Content too large",
                    "error",
                    r#"{"type":"string","const":"body_too_large"}"#,
                );
                let media = response(
                    "Unsupported media type",
                    "error",
                    r#"{"type":"string","const":"unsupported_media_type"}"#,
                );
                write!(out, r#","413":{large},"415":{media}"#).unwrap();
            }
            out.push_str("}}");
        }
        out.push('}');
    }
    out.push_str("}}");
    out
}

// Both Markdown and OpenAPI descriptions use CommonMark. Indented code
// keeps links, HTML and fences in source comments literal.
fn literal(description: &str) -> String {
    let mut out = String::new();
    for line in description.split('\n') {
        out.push_str("    ");
        for ch in line.chars() {
            if ch.is_control() {
                out.extend(ch.escape_default());
            } else {
                out.push(ch);
            }
        }
        out.push('\n');
    }
    out
}

fn markdown(code: &Translation) -> String {
    let mut out = String::from("# Blasto API\n");
    for contract in &code.traits {
        writeln!(
            out,
            "\n## Trait `{0}`\n\n`trait {0} {{ {1}; }}`\n\nLine {2}",
            contract.name,
            contract.signatures().join("; "),
            line_label(code, contract.line)
        )
        .unwrap();
    }
    for record in &code.records {
        let implementation = record
            .implements
            .as_ref()
            .map(|name| format!(" implements {name}"))
            .unwrap_or_default();
        let prefix = if record.exported { "export " } else { "" };
        let fields = record.field_signature();
        writeln!(
            out,
            "\n## Interface `{0}`\n\n`{prefix}interface {0}{implementation} {{ {fields}; }}`\n\nLine {1}",
            record.title(),
            line_label(code, record.line)
        )
        .unwrap();
    }
    for choice in &code.enums {
        writeln!(
            out,
            "\n## {} `{}`\n\n`{}`\n\nLine {}",
            if choice.record_union { "Union" } else { "Enum" },
            choice.name,
            choice.source(),
            line_label(code, choice.line)
        )
        .unwrap();
    }
    for f in &code.declarations {
        let prefix = if f.exported { "export " } else { "" };
        writeln!(
            out,
            "\n## `{}`\n\n`{prefix}{}`\n\nLine {}",
            f.name,
            f.signature,
            line_label(code, f.line)
        )
        .unwrap();
        if let Some(route) = &f.route {
            if route.method == "HEAD" {
                writeln!(out, "\n`HEAD {}` returns no response body.", route.path).unwrap();
            } else if route.websocket {
                writeln!(out, "\n`WebSocket {}`", route.path).unwrap();
            } else {
                writeln!(
                    out,
                    "\n`{} {}` returns JSON field `{}`.",
                    route.method, route.path, route.field
                )
                .unwrap();
            }
            if let Some(body) = &route.body {
                writeln!(
                    out,
                    "\nSend a `{}` object as `application/json` (up to 1 MiB).",
                    body.ty
                )
                .unwrap();
            }
            for param in &route.params {
                if param.kind == QueryKind::Boolean {
                    writeln!(out, "\n- `{}` accepts `true` or `false`.", param.name).unwrap();
                    continue;
                }
                if param.kind == QueryKind::Text {
                    writeln!(
                        out,
                        "\n- `{}` accepts UTF-8 text without control characters, up to {} bytes.",
                        param.name, param.max
                    )
                    .unwrap();
                    continue;
                }
                writeln!(
                    out,
                    "\n- `{}` accepts {} through {}.",
                    param.name, param.min, param.max
                )
                .unwrap();
            }
        }
        if !f.description.is_empty() {
            out.push('\n');
            out.push_str(&literal(&f.description));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::frontend::translate_docs;

    #[test]
    fn trait_docs_include_possible_targets() {
        let docs = translate_docs(include_str!("../examples/shipping.blasto")).unwrap();
        let report: serde_json::Value = serde_json::from_str(&as_json(&docs)).unwrap();
        assert_eq!(report["traits"][0]["methods"][0], "quote(): u32");
        assert_eq!(report["records"][0]["implements"], "Shipping");
        let text = markdown(&docs);
        assert!(text.contains("trait Shipping { quote(): u32; }"));
        assert!(text.contains("interface Pickup implements Shipping"));
        assert_eq!(
            docs.declarations[2].calls,
            ["Pickup.quote", "Delivery.quote"]
        );
    }

    #[test]
    fn trait_docs_keep_method_inputs_and_targets() {
        let docs = translate_docs(include_str!("../examples/box-rates.blasto")).unwrap();
        let report: serde_json::Value = serde_json::from_str(&as_json(&docs)).unwrap();
        assert_eq!(report["traits"][0]["methods"][0], "quote(boxes: u32): u32");
        assert!(markdown(&docs).contains("trait Shipping { quote(boxes: u32): u32; }"));
        assert_eq!(
            docs.declarations[2].calls,
            ["Pickup.quote", "Delivery.quote"]
        );
    }

    #[test]
    fn exports_preserve_the_signature_description_and_route() {
        let docs = translate_docs(concat!(
            "export interface Room { seats: u32; }\n",
            "/// Count open seats.\n",
            "@GET(\"/seats\", \"left\", guests <= 5)\n",
            "export function remaining(guests: u32): u32 { return 5 - guests; }\n",
            "function main(): void {}",
        ))
        .unwrap();
        let report: serde_json::Value = serde_json::from_str(&as_json(&docs)).unwrap();
        let handler = &report["functions"][0];
        assert_eq!(handler["exported"], true);
        assert_eq!(handler["signature"], "function remaining(guests: u32): u32");
        assert_eq!(handler["description"], "Count open seats.");
        assert_eq!(handler["route"]["path"], "/seats");
        assert!(report["functions"][1].get("exported").is_none());
        assert_eq!(report["records"][0]["exported"], true);
        let text = markdown(&docs);
        assert!(text.contains("`export interface Room { seats: u32; }`"));
        assert!(text.contains("`export function remaining(guests: u32): u32`"));
    }

    #[test]
    fn contiguous_comments_and_normalized_signatures_in_source_order() {
        let source = concat!(
            "  /// Echo \"π\".\r\n",
            "  /// Second line.\r\n",
            "  function echo( // private\r\n",
            "   text:string,n:u8): string { return text; } /// trailing\r\n",
            "function main(): void { console.log(\"implementation\"); }\r\n",
            "function count():u8 { return 123; }",
        );
        let docs = translate_docs(source).unwrap();
        assert_eq!(
            as_json(&docs),
            concat!(
                r#"{"ok":true,"schema":"blasto.doc.v1","functions":["#,
                r#"{"name":"echo","signature":"function echo(text: string, n: u8): string","line":3,"description":"Echo \"π\".\nSecond line.","pure":true},"#,
                r#"{"name":"main","signature":"function main(): void","line":5,"description":"","pure":false},"#,
                r#"{"name":"count","signature":"function count(): u8","line":6,"description":"","pure":true}]}"#,
            )
        );
    }

    #[test]
    fn records_show_fields_in_order_without_constructor_values() {
        let docs = translate_docs(concat!(
            "interface Product { name: string; price: u32; }\n",
            "interface Gate { open: boolean; }\n",
            "function main(): void { const tea: Product = {name: \"private\", price: 4}; console.log(tea.price); }\n",
        ))
        .unwrap();
        assert_eq!(
            as_json(&docs),
            concat!(
                r#"{"ok":true,"schema":"blasto.doc.v1","functions":["#,
                r#"{"name":"main","signature":"function main(): void","line":3,"description":"","pure":false}],"records":["#,
                r#"{"name":"Product","line":1,"fields":[{"name":"name","type":"string"},{"name":"price","type":"u32"}]},"#,
                r#"{"name":"Gate","line":2,"fields":[{"name":"open","type":"boolean"}]}]}"#,
            )
        );
        assert_eq!(
            markdown(&docs),
            concat!(
                "# Blasto API\n\n## Interface `Product`\n\n`interface Product { name: string; price: u32; }`\n\nLine 1\n",
                "\n## Interface `Gate`\n\n`interface Gate { open: boolean; }`\n\nLine 2\n",
                "\n## `main`\n\n`function main(): void`\n\nLine 3\n",
            )
        );
    }

    #[test]
    fn optional_fields_keep_their_actual_names_in_json() {
        let docs =
            translate_docs("interface Seat { vip?: boolean; } function main(): void {}").unwrap();
        assert!(as_json(&docs).contains(r#"{"name":"vip","type":"boolean","optional":true}"#));
        assert!(markdown(&docs).contains("interface Seat { vip?: boolean; }"));
    }

    #[test]
    fn nullable_fields_show_both_allowed_values() {
        let docs =
            translate_docs("interface Seat { vip: boolean | null; } function main(): void {}")
                .unwrap();
        assert!(as_json(&docs).contains(r#"{"name":"vip","type":"boolean","nullable":true}"#));
        assert!(markdown(&docs).contains("interface Seat { vip: boolean | null; }"));
    }

    #[test]
    fn comments_cannot_cross_intervening_lines_or_declarations() {
        let docs = translate_docs(concat!(
            "/// old\n\nfunction a():u8 { return 0; }\n",
            "/// old\n// ordinary\nfunction b():u8 { return 0; }\n",
            "/// old\ntest(a() === b());\nfunction c():u8 { return 0; }\n",
            "/// old\n//// divider\nfunction d():u8 { return 0; }\n",
            "/// current\nfunction main(): void {} function last():u8 { return 0; }\n",
        ))
        .unwrap();
        let comments: Vec<_> = docs
            .declarations
            .iter()
            .map(|f| f.description.as_str())
            .collect();
        assert_eq!(comments, ["", "", "", "", "current", ""]);
    }

    #[test]
    fn markdown_keeps_comment_text_literal() {
        let docs = translate_docs(concat!(
            "/// ```\n/// # example\n/// <b>text</b>\n/// [link](path)\n",
            "/// control\r# heading\nfunction main(): void {}",
        ))
        .unwrap();
        let expected = concat!(
            "# Blasto API\n\n## `main`\n\n`function main(): void`\n\nLine 6\n\n",
            "    ```\n    # example\n    <b>text</b>\n    [link](path)\n    control\\r# heading\n",
        );
        assert_eq!(markdown(&docs), expected);
    }
}
