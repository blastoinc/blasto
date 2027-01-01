//! Locate a call even when its closing parenthesis has not been typed yet.
use super::{declarations, fields, identifier, local_file, tokens, Declaration, Token};
use crate::{frontend, modules};
use serde_json::{json, Value};
use std::collections::HashMap;

// Walk back from the caret. Delimiters before an unfinished call need not
// balance. A comma inside a closed pair belongs to that pair alone.
fn call(words: &[Token<'_>]) -> Option<(usize, usize)> {
    let mut closing = Vec::new();
    let mut argument = 0;
    let mut i = words.len();
    while i > 0 {
        i -= 1;
        let expected = match words[i].text {
            ")" | "]" | "}" => {
                closing.push(words[i].text);
                continue;
            }
            "(" => ")",
            "[" => "]",
            "{" => "}",
            "," if closing.is_empty() => {
                argument += 1;
                continue;
            }
            ";" if closing.is_empty() => return None,
            _ => continue,
        };
        let closed = closing.pop();
        if closed.is_some_and(|actual| actual != expected) {
            return None;
        }
        if expected != ")" {
            if closed.is_none() {
                argument = 0;
            }
            continue;
        }
        // Skip the commas in explicit type arguments, even in a closed call.
        if i > 0 && words[i - 1].text == ">" {
            let mut depth = 1;
            let mut j = i - 1;
            while j > 0 && depth != 0 {
                j -= 1;
                match words[j].text {
                    ">" => depth += 1,
                    "<" => depth -= 1,
                    "," | "[" | "]" => {}
                    name if name.starts_with(identifier) => {}
                    _ => break,
                }
            }
            if depth == 0 {
                i = j;
            }
        }
        if closed.is_some() {
            continue;
        }
        let name = i.checked_sub(1)?;
        if !words[name].text.starts_with(identifier) {
            argument = 0;
            continue;
        }
        if name > 0 && matches!(words[name - 1].text, "." | "function" | "@") {
            return None;
        }
        return Some((name, argument));
    }
    None
}

// Parameter labels must occur verbatim in the displayed signature. Only split
// at the outer level, so a callback or Result<T, E> stays one parameter.
fn parameters(label: &str) -> Option<Vec<Value>> {
    let words = tokens(label);
    let first = words.iter().position(|w| w.text == "(")? + 1;
    let mut depth = 0usize;
    let mut params = Vec::new();
    let mut start = first;
    for i in first..words.len() {
        match words[i].text {
            "," | ")" if depth == 0 => {
                if i > start {
                    let text = &label[words[start].start..words[i - 1].end()];
                    params.push(json!({"label":text}));
                } else if words[i].text == "," {
                    return None;
                }
                if words[i].text == ")" {
                    return Some(params);
                }
                start = i + 1;
            }
            "(" | "[" | "<" => depth += 1,
            ">" if words[i - 1].text == "=" => {}
            ")" | "]" | ">" => depth = depth.checked_sub(1)?,
            _ => {}
        }
    }
    None
}

fn signature(
    decls: &[Declaration<'_>],
    name: &str,
    imported: bool,
    active: usize,
) -> Option<Value> {
    let mut matches = decls.iter().filter(|d| d.name.text == name);
    let d = matches.next()?;
    if matches.next().is_some() || d.kind != 3 || (imported && !d.exported) {
        return None;
    }
    let params = parameters(d.signature)?;
    if active >= params.len() && !(active == 0 && params.is_empty()) {
        return None;
    }
    Some(json!({
        "signatures":[{"label":d.signature,"parameters":params}],
        "activeSignature":0, "activeParameter":active
    }))
}

pub(super) fn help(
    uri: &str,
    source: &str,
    offset: usize,
    documents: &HashMap<String, String>,
) -> Option<Value> {
    if !uri.ends_with(".blasto") || source.len() > modules::MAX_FILE as usize {
        return None;
    }
    let words = super::tokenize(source, true);
    let end = words.partition_point(|w| w.end() <= offset);
    let (index, active) = call(&words[..end])?;
    let name = words[index].text;
    let prior = &words[..index];
    if let Some(start) = prior.iter().rposition(|w| w.text == "function") {
        let function = &prior[start..];
        if let Some(body) = function.iter().position(|w| w.text == "{") {
            // A top-level test after the closing brace has its own scope.
            if fields::boundary(&function[body + 1..], &[]).is_none()
                && (fields::parameter_names(&function[..body])?
                    .iter()
                    .any(|&i| function[i].text == name)
                    || fields::helper_hidden(function, body, name))
            {
                return None;
            }
        }
    }
    let decls = declarations(source, &words);
    let imports = frontend::imports(source).ok()?;
    if let Some(import) = imports.iter().find(|i| i.names.iter().any(|n| n == name)) {
        if import.rust.is_some()
            || super::module(&import.path).is_some()
            || decls.iter().any(|d| d.name.text == name)
        {
            return None;
        }
        let (_, other) = local_file(uri, &import.path, documents, true)?;
        if other.len() > modules::MAX_FILE as usize {
            return None;
        }
        return signature(&declarations(&other, &tokens(&other)), name, true, active);
    }
    signature(&decls, name, false, active)
}
