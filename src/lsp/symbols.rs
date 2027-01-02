//! Editor lookups also need to work with a half-written declaration or import.
mod fields;
mod members;
mod signatures;
pub(super) use fields::field_spelling;

use super::{file_path, file_uri, range};
use crate::{frontend, modules, packages};
use serde_json::{json, Value};
use std::{collections::HashMap, sync::OnceLock};

fn library() -> &'static [Value] {
    crate::stdlib::lsp_modules().as_array().unwrap()
}

fn builtins() -> &'static [Value] {
    static BUILTINS: OnceLock<Vec<Value>> = OnceLock::new();
    BUILTINS.get_or_init(|| serde_json::from_str(&crate::builtins::catalog_json()).unwrap())
}

fn field<'a>(item: &'a Value, key: &str) -> &'a str {
    item[key].as_str().unwrap_or_default()
}

fn module(path: &str) -> Option<&'static Value> {
    library().iter().find(|m| m["name"] == path)
}

fn signature(f: &Value) -> String {
    if let Some(sig) = f["signature"].as_str() {
        return sig.into();
    }
    let inputs = f["inputs"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(Value::as_str)
        .collect::<Vec<_>>()
        .join(", ");
    format!("{}({inputs}): {}", field(f, "name"), field(f, "result"))
}

fn completion(f: &Value, name: &str) -> Value {
    json!({"label":name,"kind":3,"detail":signature(f),"documentation":field(f,"description")})
}

fn hover(text: String, span: Value) -> Value {
    // Source comments must remain inert even in clients that support Markdown.
    json!({"contents":{"kind":"plaintext","value":text},"range":span})
}

fn identifier(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}

// Helpers can be named `cart.total`. Keep the two parts only when they sit
// next to the dot, matching the language rule for a namespaced name.
fn qualified_name<'a>(source: &'a str, words: &[Token<'a>], index: usize) -> Option<Token<'a>> {
    let first = *words.get(index)?;
    if !first.text.starts_with(identifier) {
        return None;
    }
    if let (Some(dot), Some(second)) = (words.get(index + 1), words.get(index + 2)) {
        if dot.text == "."
            && second.text.starts_with(identifier)
            && first.end() == dot.start
            && dot.end() == second.start
        {
            return Some(Token {
                text: &source[first.start..second.end()],
                start: first.start,
            });
        }
    }
    Some(first)
}

fn name_at<'a>(source: &'a str, words: &[Token<'a>], current: Token<'a>) -> Option<Token<'a>> {
    let index = words
        .iter()
        .position(|token| token.start == current.start)?;
    if index >= 2
        && words[index - 1].text == "."
        && words[index - 2].end() == words[index - 1].start
        && words[index - 1].end() == current.start
    {
        return qualified_name(source, words, index - 2);
    }
    qualified_name(source, words, index)
}

#[derive(Clone, Copy)]
struct Token<'a> {
    text: &'a str,
    start: usize,
}

impl Token<'_> {
    fn end(self) -> usize {
        self.start + self.text.len()
    }
}

// Keep byte spans for navigation, skipping comments and grouping literals so
// that names inside them cannot become declarations or references.
fn tokens(source: &str) -> Vec<Token<'_>> {
    tokenize(source, false)
}

// Immediately before an opening brace, only rust or rust(type) starts
// embedded code. An ordinary call to a helper named rust can end in )).
fn rust_header(words: &[Token<'_>]) -> bool {
    let Some((last, before)) = words.split_last() else {
        return false;
    };
    if last.text != ")" {
        return last.text == "rust";
    }
    let Some(open) = before
        .iter()
        .rposition(|w| matches!(w.text, "(" | ")" | "{" | "}"))
    else {
        return false;
    };
    open > 0 && before[open].text == "(" && before[open - 1].text == "rust"
}

// For a lookup, expose code between ${ and its matching brace. Keep
// literal spans opaque, even if they contain comment markers or dots.
// Diagnostics still need the entire string as one token.
fn tokenize(source: &str, lookup: bool) -> Vec<Token<'_>> {
    let mut braces = Vec::<usize>::new();
    let mut resume = false;
    let mut result = Vec::new();
    let mut rest = source;
    while !rest.is_empty() {
        if lookup && (resume || rest.starts_with('`')) {
            // Resume immediately after a closing brace. Only the start
            // of a new template has an opening backtick to skip.
            let mut chars = rest.char_indices().skip(usize::from(!resume));
            resume = false;
            let mut len = rest.len();
            let mut expression = false;
            while let Some((i, ch)) = chars.next() {
                match ch {
                    '\\' => {
                        chars.next();
                    }
                    '`' => {
                        len = i + 1;
                        break;
                    }
                    '$' if rest[i..].starts_with("${") => {
                        len = i + 1;
                        expression = true;
                        break;
                    }
                    _ => {}
                }
            }
            let start = source.len() - rest.len();
            result.push(Token {
                text: &rest[..len],
                start,
            });
            if expression {
                result.push(Token {
                    text: "{",
                    start: start + len,
                });
                braces.push(0);
                len += 1;
            }
            rest = &rest[len..];
            continue;
        }
        if rest.starts_with("//") {
            rest = rest.split_once('\n').map_or("", |(_, r)| r);
            continue;
        }
        if rest.starts_with("/*") {
            rest = rest[2..].split_once("*/").map_or("", |(_, r)| r);
            continue;
        }
        let first = rest.chars().next().unwrap();
        if let Some(depth) = braces.last_mut() {
            match first {
                '{' => *depth += 1,
                '}' if *depth == 0 => {
                    braces.pop();
                    resume = true;
                }
                '}' => *depth -= 1,
                _ => {}
            }
        }
        // Use the compiler's scanner before tokenizing a Rust lifetime
        // as a Blasto quote. Resume at the byte after the closing brace.
        let len = if !lookup && first == '{' && rust_header(&result) {
            frontend::rust_block_end(&rest[1..]).map_or(rest.len(), |end| end + 2)
        } else if matches!(first, '"' | '\'' | '`') {
            let mut chars = rest.char_indices().skip(1);
            let mut len = rest.len();
            while let Some((i, ch)) = chars.next() {
                if ch == first {
                    len = i + 1;
                    break;
                }
                if ch == '\\' {
                    chars.next();
                }
                if ch == '\n' && first != '`' {
                    len = i;
                    break;
                }
            }
            len
        } else if identifier(first) {
            rest.find(|c| !identifier(c)).unwrap_or(rest.len())
        } else {
            first.len_utf8()
        };
        if !first.is_whitespace() {
            result.push(Token {
                text: &rest[..len],
                start: source.len() - rest.len(),
            });
        }
        rest = &rest[len..];
    }
    result
}

pub(super) fn name_taken(source: &str, name: &str) -> bool {
    tokenize(source, true).iter().any(|word| word.text == name)
}

// Only inspect a complete literal followed by a semicolon. Even a signed
// fraction with an exponent (-1.2e-3) fits in six tokens.
fn literal_error(source: &str, words: &[Token<'_>], expected: &str) -> Option<Value> {
    let semi = words.iter().take(7).position(|w| w.text == ";")?;
    let value = &words[..semi];
    let start = value.first()?.start;
    let end = value.last()?.end();
    let expected = match expected {
        "boolean" | "string" | "float" => expected,
        "f64" => "float",
        ty if frontend::INTEGERS.contains(&ty) => ty,
        _ => return None,
    };
    // Whitespace or a comment may separate the sign from the digits.
    let signed;
    let text = if value[0].text == "-" {
        signed = format!("-{}", &source[value.get(1)?.start..end]);
        signed.as_str()
    } else {
        &source[start..end]
    };
    let digits = text.strip_prefix('-').unwrap_or(text);
    let found = match text {
        "true" | "false" => "boolean",
        _ if value.len() == 1 && text.starts_with(['"', '\'', '`']) => "string",
        _ if digits.bytes().all(|b| b.is_ascii_digit()) => "integer",
        _ if digits.as_bytes().first()?.is_ascii_digit() && text.parse::<f64>().is_ok() => "float",
        _ => return None,
    };
    if expected == found {
        return None;
    }
    let message = if found == "integer" && frontend::INTEGERS.contains(&expected) {
        if frontend::integer_fits(text, expected) {
            return None;
        }
        format!("literal out of range for `{expected}`")
    } else {
        format!("mismatched types: expected `{expected}`, found `{found}`")
    };
    Some(json!({"range":range(source,start,end),"severity":1,"source":"Blasto","message":message}))
}

// The compiler delegates general value checks to rustc. Catch unambiguous
// literal assignments and returns without building or executing a project.
pub(super) fn literal_mismatch(source: &str) -> Option<Value> {
    let words = tokens(source);
    let mut result_type = None;
    let mut groups = Vec::new();
    let mut skip_to = 0;
    for (i, token) in words.iter().enumerate() {
        if i < skip_to {
            continue;
        }
        let at = |n: usize| words.get(i + n).map(|t| t.text);
        let (expected, start) = match token.text {
            "function" => {
                result_type = None;
                continue;
            }
            ")" => {
                groups.pop();
                if at(1) == Some(":") {
                    if at(3) == Some("{") {
                        result_type = at(2);
                    } else if at(2) == Some("Promise")
                        && at(3) == Some("<")
                        && at(5) == Some(">")
                        && at(6) == Some("{")
                    {
                        result_type = at(4);
                    }
                }
                continue;
            }
            "(" => {
                groups.push(false);
                continue;
            }
            // A block arrow returns to its caller. A match arm also uses
            // => but its return still belongs to the enclosing helper.
            "{" => {
                let arrow = i >= 2 && words[i - 2].text == "=" && words[i - 1].text == ">";
                if arrow && at(1) == Some("return") && groups.last() != Some(&true) {
                    skip_to = i + 2;
                }
                groups.push(fields::match_start(&words, i).is_some());
                continue;
            }
            "}" => {
                groups.pop();
                continue;
            }
            "return" => (result_type, i + 1),
            "const" | "let" if at(2) == Some(":") && at(4) == Some("=") => (at(3), i + 5),
            _ => continue,
        };
        if let Some(error) = expected.and_then(|ty| literal_error(source, &words[start..], ty)) {
            return Some(error);
        }
    }
    None
}

struct Declaration<'a> {
    name: Token<'a>,
    kind: u8,
    start: usize,
    signature: &'a str,
    exported: bool,
}

fn declarations<'a>(source: &'a str, words: &[Token<'a>]) -> Vec<Declaration<'a>> {
    let mut result = Vec::new();
    let mut depth = 0usize;
    for (i, &token) in words.iter().enumerate() {
        let kind = match token.text {
            "{" => {
                depth += 1;
                continue;
            }
            "}" => {
                depth = depth.saturating_sub(1);
                continue;
            }
            "function" => 3,
            "interface" | "trait" => 8,
            "enum" => 13,
            "type" => 25,
            _ => continue,
        };
        if depth != 0 {
            continue;
        }
        if words.get(i + 1).is_none() {
            break;
        }
        let Some(name) = qualified_name(source, words, i + 1) else {
            continue;
        };
        // Keep async in the signature and include export in the declaration range.
        let first = i - usize::from(kind == 3 && i > 0 && words[i - 1].text == "async");
        let exported = first > 0 && words[first - 1].text == "export";
        let start = words[first - usize::from(exported)].start;
        let mut end = name.end();
        for part in &words[i + 2..] {
            if matches!(part.text, "function" | "interface" | "enum")
                || (kind == 3 && part.text == "{")
            {
                break;
            }
            end = part.end();
            if part.text == "}" || (kind == 25 && part.text == ";") {
                break;
            }
        }
        result.push(Declaration {
            name,
            kind,
            start,
            signature: source[words[first].start..end].trim(),
            exported,
        });
    }
    result
}

// Both protocol shapes use the same top-level names as completion. Walk
// the source in order so UTF-16 positions do not rescan the file per item.
pub(super) fn outline(uri: &str, source: &str, hierarchical: bool) -> Value {
    if source.len() > modules::MAX_FILE as usize {
        return json!([]);
    }
    let words = tokenize(source, true);
    let decls: Vec<_> = declarations(source, &words)
        .into_iter()
        .map(|decl| {
            let start = words.partition_point(|w| w.start < decl.start);
            (decl, start)
        })
        .collect();
    let mut position = super::forward_position(source);
    let mut items = Vec::new();
    for (i, (decl, start)) in decls.iter().enumerate() {
        // SymbolKind differs from CompletionItemKind. A union, like an
        // enum, represents a choice between named alternatives.
        let kind = match decl.kind {
            3 => 12,       // function
            8 => 11,       // interface or trait
            13 | 25 => 10, // enum or union
            _ => continue,
        };
        let limit = decls
            .get(i + 1)
            .map_or(source.len(), |(_, next)| words[*next].start);
        // A half-typed declaration may have the next keyword as its name.
        if decl.name.end() > limit {
            continue;
        }
        let begin = position(words[*start].start);
        let selection = json!({"start":position(decl.name.start),"end":position(decl.name.end())});
        let name = decl.name.text;
        if !hierarchical {
            items.push(json!({"name":name,"kind":kind,"location":{"uri":uri,"range":selection}}));
            continue;
        }
        // Include the complete body, stopping at the last available token
        // when an edit leaves the declaration unfinished.
        let mut depth = 0usize;
        let mut end = decl.name.end();
        for word in &words[*start..] {
            if word.start >= limit {
                break;
            }
            end = word.end();
            match word.text {
                "{" => depth += 1,
                "}" => depth = depth.saturating_sub(1),
                _ => {}
            }
            if depth == 0 && matches!(word.text, "}" | ";") {
                break;
            }
        }
        let span = json!({"start":begin,"end":position(end)});
        items.push(json!({"name":name,"kind":kind,"range":span,"selectionRange":selection}));
    }
    Value::Array(items)
}

fn declaration_result(
    method: &str,
    uri: &str,
    source: &str,
    d: &Declaration,
    span: Value,
) -> Value {
    if method == "textDocument/definition" {
        return json!({"uri":uri,"range":range(source,d.name.start,d.name.end())});
    }
    let mut docs = Vec::new();
    for line in source[..d.start]
        .trim_end()
        .lines()
        .rev()
        .skip_while(|line| {
            let line = line.trim_start();
            line.starts_with("@WEBSOCKET")
                || line.strip_prefix('@').is_some_and(|rest| {
                    crate::web::HTTP_METHODS
                        .iter()
                        .any(|method| rest.starts_with(method))
                })
        })
    {
        let Some(doc) = line.trim().strip_prefix("///") else {
            break;
        };
        docs.push(doc.trim())
    }
    docs.reverse();
    hover(
        format!("{}\n\n{}", d.signature, docs.join("\n"))
            .trim_end()
            .into(),
        span,
    )
}

fn local_file(
    uri: &str,
    path: &str,
    documents: &HashMap<String, String>,
    cached_only: bool,
) -> Option<(String, String)> {
    let owner = file_path(uri)?;
    if path.starts_with(packages::PREFIX) {
        let mut session = packages::Session::open(&owner).ok()?;
        if cached_only {
            session = session.cached_only();
        }
        let resolved = session.resolve(path).ok()?;
        let _ = session.finish();
        let uri = file_uri(&resolved.entry);
        let source = documents
            .get(&uri)
            .cloned()
            .or_else(|| packages::read_package_module(&resolved.root, &resolved.entry).ok())?;
        return Some((uri, source));
    }
    let root = owner.parent()?;
    let target = modules::resolve(&owner, path).ok()?;
    let uri = file_uri(&target);
    let source = documents.get(&uri).cloned().or_else(|| {
        modules::read_module(&root.canonicalize().ok()?, target.strip_prefix(root).ok()?).ok()
    })?;
    Some((uri, source))
}

pub(super) fn request(
    method: &str,
    uri: &str,
    source: &str,
    offset: usize,
    documents: &HashMap<String, String>,
) -> Value {
    if method == "textDocument/signatureHelp" {
        return signatures::help(uri, source, offset, documents).unwrap_or_default();
    }
    let words = tokenize(source, true);
    let completing = method == "textDocument/completion";
    let hovering = method == "textDocument/hover";
    let index = words.partition_point(|t| t.start <= offset);
    let current = words[..index].last().filter(|t| offset <= t.end());
    if index >= 2 && words[index - 2].text == "from" && words[index - 1].text.starts_with('"') {
        let token = words[index - 1];
        let start = token.start + 1;
        let end = token.end() - usize::from(token.text.len() > 1 && token.text.ends_with('"'));
        if (start..=end).contains(&offset) {
            let span = range(source, start, end);
            if completing {
                return Value::Array(library().iter().map(|m|json!({"label":m["name"],"kind":9,"detail":m["summary"],"textEdit":{"range":span,"newText":m["name"]}})).collect());
            }
            if hovering {
                if let Some(m) = module(&source[start..end]) {
                    let exports = m["functions"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|f| {
                            format!(
                                "{}\n{}\nExample: {}",
                                signature(f),
                                field(f, "description"),
                                field(f, "example")
                            )
                        })
                        .collect::<Vec<_>>()
                        .join("\n");
                    return hover(
                        format!("{}\n{}\n\n{exports}", field(m, "name"), field(m, "summary")),
                        span,
                    );
                }
            }
        }
    }
    if completing {
        // Do this before parsing imports. An empty or partial name isn't valid yet.
        for (i, pair) in words.windows(2).enumerate() {
            if pair[0].text != "import" || pair[1].text != "{" || offset < pair[1].end() {
                continue;
            }
            let Some(close) = words[i + 2..]
                .iter()
                .position(|t| t.text == "}")
                .map(|n| n + i + 2)
            else {
                continue;
            };
            if offset > words[close].start {
                continue;
            }
            let Some(path) = words.get(close + 2).map(|t| t.text.trim_matches('"')) else {
                continue;
            };
            if let Some(m) = module(path) {
                return Value::Array(
                    m["functions"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|f| completion(f, field(f, "name")))
                        .collect(),
                );
            }
            if let Some((_, other)) = local_file(uri, path, documents, true) {
                return Value::Array(
                    declarations(&other, &tokens(&other))
                        .iter()
                        .filter(|d| d.exported)
                        .map(|d| json!({"label":d.name.text,"kind":d.kind,"detail":d.signature}))
                        .collect(),
                );
            }
            return json!([]);
        }
    }
    let token_name = current.map_or("", |t| t.text);
    let selected = current.and_then(|token| name_at(source, &words, *token));
    let name = selected.map_or(token_name, |token| token.text);
    if !completing && !token_name.starts_with(identifier) {
        return Value::Null;
    }
    let token_span = current
        .map(|t| range(source, t.start, t.end()))
        .unwrap_or_default();
    let qualified_span = selected
        .or(current.copied())
        .map(|t| range(source, t.start, t.end()))
        .unwrap_or_default();
    // Prefer `cart.total` when that helper exists. Enum variants such as
    // `Light.Red` still resolve the enum name `Light`.
    let candidates = if name == token_name {
        [name, ""]
    } else {
        [name, token_name]
    };
    let mut items = Vec::new();
    let decls = declarations(source, &words);
    let imports = frontend::imports(source).unwrap_or_default();
    let dot = members::after_dot(source, &words, offset);
    let annotation = dot
        .as_ref()
        .and_then(|(receiver, _, _)| fields::annotation(&words, *receiver, &decls, &imports));
    let methods = match (&dot, annotation) {
        (Some((receiver, path, _)), Some(binding)) if !path.contains('.') => {
            fields::trait_methods(binding, words[*receiver].start, &decls)
        }
        _ => Vec::new(),
    };
    let collection = dot.as_ref().and_then(|(receiver, path, span)| {
        if path.contains('.') {
            return None;
        }
        let binding = fields::collection(&words, *receiver, annotation, &decls, &imports)?;
        Some(members::collection_members(&binding, span))
    });
    // Catalog labels such as Map.get describe instance methods. A Set
    // named Map must not inherit them. Keep real namespaces like Math.
    let show_catalog = collection.is_none()
        || dot
            .as_ref()
            .is_some_and(|(_, path, _)| crate::builtins::is_namespace(path));
    let record = dot.as_ref().and_then(|(_, path, _)| {
        let mut record =
            fields::Record::lookup(annotation?, source, uri, documents, &decls, &imports)?;
        for field in path.split('.').skip(1) {
            record = record.child(field, documents)?;
        }
        Some(record)
    });
    if completing {
        items.extend(
            decls
                .iter()
                .map(|d| json!({"label":d.name.text,"kind":d.kind,"detail":d.signature})),
        );
    } else {
        // The compiler tries the bound method before a namespaced helper.
        if let Some(d) = methods.iter().find(|d| d.name.text == token_name) {
            return declaration_result(method, uri, source, d, token_span);
        }
        // A dotted helper call can share its prefix and name with a field.
        if let Some(record) = &record {
            if fields::call_parenthesis(&words[index..]).is_none() {
                return record.resolve(token_name, token_span, hovering);
            }
        }
        // A qualified helper overrides a collection call. A plain helper called
        // has or size does not describe the member of a collection.
        if let Some(members) = &collection {
            let call = fields::call_parenthesis(&words[index..]).is_some();
            let helper = decls.iter().any(|d| d.name.text == name)
                || imports.iter().any(|i| i.names.iter().any(|n| n == name));
            if !helper || !call {
                if let Some(item) = members.iter().find(|item| item["label"] == token_name) {
                    if hovering {
                        return hover(
                            format!(
                                "{}\n\n{}",
                                field(item, "detail"),
                                field(item, "documentation")
                            ),
                            token_span,
                        );
                    }
                    return Value::Null;
                }
                if !helper && !show_catalog {
                    return Value::Null;
                }
            }
        }
        for candidate in candidates {
            if candidate.is_empty() {
                continue;
            }
            if let Some(d) = decls.iter().find(|d| d.name.text == candidate) {
                let span = if candidate == token_name {
                    token_span.clone()
                } else {
                    qualified_span.clone()
                };
                return declaration_result(method, uri, source, d, span);
            }
        }
    }
    for import in &imports {
        if let Some(m) = module(&import.path) {
            for alias in &import.names {
                let original = import.aliases.get(alias).unwrap_or(alias);
                let Some(f) = m["functions"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .find(|f| f["name"] == *original)
                else {
                    continue;
                };
                if completing {
                    items.push(completion(f, alias))
                } else if hovering
                    && (candidates.contains(&alias.as_str())
                        || (offset < import.end && candidates.contains(&original.as_str())))
                {
                    return hover(
                        format!(
                            "{}\n{}\n\n{}\n\nExample: {}",
                            signature(f),
                            import.path,
                            field(f, "description"),
                            field(f, "example")
                        ),
                        token_span.clone(),
                    );
                }
            }
        } else if import.rust.is_none() {
            if completing {
                items.extend(
                    import
                        .names
                        .iter()
                        .map(|n| json!({"label":n,"detail":import.path})),
                );
            } else {
                for candidate in candidates {
                    if candidate.is_empty() || !import.names.iter().any(|n| n == candidate) {
                        continue;
                    }
                    if let Some((target, other)) = local_file(uri, &import.path, documents, false) {
                        for d in declarations(&other, &tokens(&other)) {
                            if d.exported && d.name.text == candidate {
                                let span = if candidate == token_name {
                                    token_span.clone()
                                } else {
                                    qualified_span.clone()
                                };
                                return declaration_result(method, &target, &other, &d, span);
                            }
                        }
                    }
                }
            }
        }
    }
    if completing {
        if show_catalog {
            items.extend(builtins().iter().map(|f| completion(f, field(f, "name"))));
        }
        // These are statements in the grammar, outside the builtin catalog.
        items.push(json!({"label":"console.log","kind":3,"detail":"console.log(value): void"}));
        items.push(json!({"label":"process.stdout.write","kind":3,"detail":"process.stdout.write(text: string): void"}));
        if let Some((_, name, span)) = dot {
            members::complete(name, &span, uri, documents, &decls, &imports, &mut items);
            if !methods.is_empty() {
                items.retain(|item| !methods.iter().any(|d| item["filterText"] == d.name.text));
                for d in methods {
                    items.push(
                        json!({"label":d.name.text, "kind":d.kind, "detail":d.signature,
                        "textEdit":{"range":span, "newText":d.name.text}}),
                    );
                }
            }
            if let Some(members) = collection {
                for member in members {
                    if !items
                        .iter()
                        .any(|item| item["filterText"] == member["label"])
                    {
                        items.push(member);
                    }
                }
            }
            if let Some(record) = record {
                record.complete(&span, &mut items);
            }
            return Value::Array(items);
        }
        if source[..offset].ends_with('.') {
            // A decimal point or a dot in a comment or literal isn't a member lookup.
            return json!([]);
        }
        for word in [
            "function",
            "interface",
            "trait",
            "implements",
            "enum",
            "type",
            "export",
            "import",
            "from",
            "as",
            "const",
            "let",
            "return",
            "if",
            "else",
            "match",
            "for",
            "of",
            "while",
            "break",
            "continue",
            "true",
            "false",
            "test",
            "void",
            "string",
            "boolean",
            "i8",
            "i16",
            "i32",
            "i64",
            "u8",
            "u16",
            "u32",
            "u64",
            "float",
            "bytes",
            "Map",
            "Set",
            "new",
            "fail",
            "rust",
        ] {
            items.push(json!({"label":word,"kind":14}))
        }
        return Value::Array(items);
    }
    if hovering && show_catalog {
        for f in builtins() {
            let full = field(f, "name");
            if full == name
                || full == token_name
                || (index >= 3
                    && words[index - 2].text == "."
                    && full.split_once('.') == Some((words[index - 3].text, token_name)))
            {
                return hover(
                    format!(
                        "{}\n\n{}\n\nExample: {}",
                        signature(f),
                        field(f, "description"),
                        field(f, "example")
                    ),
                    qualified_span,
                );
            }
        }
    }
    Value::Null
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn hover_text(value: &Value) -> &str {
        value["contents"]["value"].as_str().unwrap_or("")
    }

    fn labels(value: &Value) -> Vec<&str> {
        value
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|item| item["label"].as_str())
            .collect()
    }

    #[test]
    fn trait_bound_resolves_to_method_contract() {
        let source = include_str!("../../examples/shipping.blasto");
        let offset = source.rfind("Shipping").unwrap();
        let hover = request(
            "textDocument/hover",
            "file:///shipping.blasto",
            source,
            offset,
            &HashMap::new(),
        );
        assert!(hover_text(&hover).contains("quote(): u32;"), "{hover}");
    }

    #[test]
    fn trait_hover_includes_method_inputs() {
        let source = include_str!("../../examples/box-rates.blasto");
        let hover = request(
            "textDocument/hover",
            "file:///box-rates.blasto",
            source,
            source.rfind("Shipping").unwrap(),
            &HashMap::new(),
        );
        assert!(
            hover_text(&hover).contains("quote(boxes: u32): u32;"),
            "{hover}"
        );
    }

    #[test]
    fn enum_name_in_a_variant_still_resolves() {
        let source = concat!(
            "/// Traffic light.\n",
            "enum Light { Red, Green }\n",
            "function main(): void { console.log(Light.Red); }\n",
        );
        let offset = source.rfind("Light.Red").unwrap();
        let docs = HashMap::new();
        let hover = request(
            "textDocument/hover",
            "file:///light.blasto",
            source,
            offset,
            &docs,
        );
        assert!(
            hover_text(&hover).contains("enum Light { Red, Green }"),
            "{hover}"
        );
        assert!(hover_text(&hover).contains("Traffic light."), "{hover}");
        let definition = request(
            "textDocument/definition",
            "file:///light.blasto",
            source,
            offset,
            &docs,
        );
        assert_eq!(definition["range"]["start"]["line"], 1, "{definition}");
    }

    #[test]
    fn namespaced_helper_wins_over_the_prefix() {
        let source = concat!(
            "function cart(): u32 { return 1; }\n",
            "function cart.total(n: u32): u32 { return n; }\n",
            "function main(): void { console.log(cart.total(2)); }\n",
        );
        let offset = source.rfind("cart.total").unwrap();
        let hover = request(
            "textDocument/hover",
            "file:///cart.blasto",
            source,
            offset,
            &HashMap::new(),
        );
        assert!(
            hover_text(&hover).contains("function cart.total(n: u32): u32"),
            "{hover}"
        );
        assert!(
            !hover_text(&hover).contains("function cart(): u32"),
            "{hover}"
        );
    }

    #[test]
    fn imported_enum_name_in_a_variant_still_resolves() {
        let root = std::env::temp_dir().join(format!(
            "blasto-lsp-enum-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&root).unwrap();
        let lights = root.join("lights.blasto");
        let main = root.join("main.blasto");
        let library = "/// Traffic light.\nexport enum Light { Red, Green }\n";
        let source = concat!(
            "import { Light } from \"./lights.blasto\";\n",
            "function main(): void { console.log(Light.Red); }\n",
        );
        fs::write(&lights, library).unwrap();
        fs::write(&main, source).unwrap();
        let uri = super::file_uri(&main);
        let library_uri = super::file_uri(&lights);
        let mut docs = HashMap::new();
        docs.insert(library_uri, library.into());
        let offset = source.rfind("Light.Red").unwrap();
        let hover = request("textDocument/hover", &uri, source, offset, &docs);
        assert!(
            hover_text(&hover).contains("enum Light { Red, Green }"),
            "{hover}"
        );
        let definition = request("textDocument/definition", &uri, source, offset, &docs);
        assert!(
            definition["uri"]
                .as_str()
                .unwrap_or("")
                .ends_with("/lights.blasto"),
            "{definition}"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn incomplete_declaration_keeps_later_names() {
        let source = concat!(
            "function (\n",
            "/// Price in cents.\n",
            "function price(): u32 { return 12; }\n",
            "function main(): void { console.log(price()); }\n",
        );
        let names: Vec<_> = declarations(source, &tokens(source))
            .into_iter()
            .map(|declaration| declaration.name.text)
            .collect();
        assert_eq!(names, ["price", "main"]);
        let docs = HashMap::new();
        let items = request(
            "textDocument/completion",
            "file:///shop.blasto",
            source,
            0,
            &docs,
        );
        let found = labels(&items);
        assert!(found.contains(&"price"), "{items}");
        assert!(found.contains(&"main"), "{items}");
        let offset = source.rfind("price()").unwrap();
        let hover = request(
            "textDocument/hover",
            "file:///shop.blasto",
            source,
            offset,
            &docs,
        );
        assert!(hover_text(&hover).contains("Price in cents."), "{hover}");
        let definition = request(
            "textDocument/definition",
            "file:///shop.blasto",
            source,
            offset,
            &docs,
        );
        assert_eq!(definition["range"]["start"]["line"], 2, "{definition}");
    }
}
