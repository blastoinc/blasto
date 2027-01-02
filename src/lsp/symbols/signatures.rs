//! Locate a call even when its closing parenthesis has not been typed yet.
use super::{declarations, fields, identifier, local_file, tokens, Declaration, Token};
use crate::{frontend, modules, stdlib};
use serde_json::{json, Value};
use std::collections::HashMap;

struct Call {
    name: usize,
    active: usize,
    argument_start: usize,
}

// Walk back from the caret. Delimiters before an unfinished call need not
// balance. A comma inside a closed pair belongs to that pair alone.
fn call(words: &[Token<'_>]) -> Option<Call> {
    let mut closing = Vec::new();
    let mut argument = 0;
    let mut argument_start = None;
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
                argument_start.get_or_insert(i + 1);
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
                argument_start = None;
            }
            continue;
        }
        let open = i;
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
            argument_start = None;
            continue;
        }
        if name > 0 && matches!(words[name - 1].text, "function" | "@") {
            return None;
        }
        return Some(Call {
            name,
            active: argument,
            argument_start: argument_start.unwrap_or(open + 1),
        });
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
    response(d.signature, parameters(d.signature)?, active)
}

fn response(label: &str, params: Vec<Value>, active: usize) -> Option<Value> {
    if active >= params.len() && !(active == 0 && params.is_empty()) {
        return None;
    }
    Some(json!({
        "signatures":[{"label":label,"parameters":params}],
        "activeSignature":0, "activeParameter":active
    }))
}

// Use the same positional inputs as doc --stdlib. An options object
// can take the place of the remaining optional arguments.
fn library_hint(
    import: &frontend::Import,
    name: &str,
    active: usize,
    options: bool,
) -> Option<Value> {
    let original = import.aliases.get(name).map_or(name, String::as_str);
    let module = super::module(&import.path)?;
    let entry = module["functions"]
        .as_array()?
        .iter()
        .find(|f| f["name"] == original)?;
    let mut inputs: Vec<_> = entry["inputs"]
        .as_array()?
        .iter()
        .filter_map(Value::as_str)
        .collect();
    if options {
        let module = stdlib::module(&import.path)?;
        let function = module.function(original)?;
        if function
            .inputs
            .get(active..)?
            .iter()
            .any(|input| input.default().is_none())
        {
            return None;
        }
        let accepts = module.options_for(function).iter().any(|option| {
            let only = option.kind.only();
            only.is_empty() || only.contains(&original)
        });
        if !accepts {
            return None;
        }
        inputs.truncate(active);
        inputs.push("{ options }");
    }
    let label = format!(
        "{name}({}): {}",
        inputs.join(", "),
        entry["result"].as_str()?
    );
    let params = inputs.iter().map(|input| json!({"label":input})).collect();
    response(&label, params, active)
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
    let Call {
        name: index,
        active,
        argument_start,
    } = call(&words[..end])?;
    let name = words[index].text;
    let prior = &words[..index];
    let decls = declarations(source, &words);
    let imports = frontend::imports(source).ok()?;
    if prior.last().is_some_and(|w| w.text == ".") {
        let (receiver, path, _) = super::members::after_dot(source, &words, words[index].start)?;
        if path.contains('.')
            || (receiver > 0 && words[receiver - 1].text == ".")
            || words.get(index + 1)?.text != "("
        {
            return None;
        }
        // The compiler tries a bound trait method before a dotted helper.
        let annotation = fields::annotation(&words, receiver, &decls, &imports);
        if let Some(binding) = annotation {
            let mut methods = fields::trait_methods(binding, words[receiver].start, &decls)
                .into_iter()
                .filter(|method| method.name.text == name);
            if let Some(method) = methods.next() {
                if methods.next().is_some() {
                    return None;
                }
                let label = method.signature;
                return response(label, parameters(label)?, active);
            }
        }
        // A named helper such as cart.get takes precedence over a collection method.
        let qualified = &source[words[receiver].start..words[index].end()];
        if decls.iter().any(|d| d.name.text == qualified)
            || imports
                .iter()
                .any(|i| i.names.iter().any(|n| n == qualified))
        {
            return None;
        }
        let binding = fields::collection(&words, receiver, annotation, &decls, &imports)?;
        let label = super::members::method_label(&binding, name)?;
        return response(&label, parameters(&label)?, active);
    }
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
    if let Some(import) = imports.iter().find(|i| i.names.iter().any(|n| n == name)) {
        if import.rust.is_some() || decls.iter().any(|d| d.name.text == name) {
            return None;
        }
        if import.path.starts_with(stdlib::PREFIX) {
            let options = words.get(argument_start).is_some_and(|w| w.text == "{");
            return library_hint(import, name, active, options);
        }
        let (_, other) = local_file(uri, &import.path, documents, true)?;
        if other.len() > modules::MAX_FILE as usize {
            return None;
        }
        return signature(&declarations(&other, &tokens(&other)), name, true, active);
    }
    signature(&decls, name, false, active)
}
