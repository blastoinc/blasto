//! Look up a named interface without requiring a complete helper body.
use super::{declarations, hover, local_file, range, tokens, Declaration, Token};
use crate::frontend;
use serde_json::{json, Value};
use std::{borrow::Cow, collections::HashMap};

// Accept simple, explicit annotations only. Track braces so a local in a
// closed block cannot supply a type in its parent or the next function.
pub(super) fn annotation<'a>(words: &[Token<'a>], receiver: usize) -> Option<&'a str> {
    let name = words[receiver].text;
    let prior = &words[..receiver];
    let start = prior.iter().rposition(|w| w.text == "function")?;
    let function = &prior[start..];
    let body = function.iter().position(|w| w.text == "{")?;
    let open = function.iter().position(|w| w.text == "(")?;
    let mut parameters = 0usize;
    let mut ty = None;
    let at = |i: usize| function.get(i).map_or("", |t| t.text);
    for i in 0..body {
        match at(i) {
            "(" => parameters += 1,
            ")" => {
                parameters = parameters.checked_sub(1)?;
                if parameters == 0 {
                    break;
                }
            }
            word if word == name && parameters == 1 && at(i + 1) == ":" => {
                ty = matches!(at(i + 3), "," | ")").then(|| at(i + 2));
            }
            _ => {}
        }
    }
    let mut scopes = Vec::new();
    for i in body..function.len() {
        match at(i) {
            "{" => scopes.push(ty),
            "}" => {
                ty = scopes.pop()?;
                if scopes.is_empty() {
                    return None;
                }
            }
            word if word == name && matches!(at(i - 1), "let" | "const") => {
                if i >= 2 && at(i - 2) == "(" {
                    if inside_body(&function[i + 1..]) {
                        return None;
                    }
                    continue;
                }
                if i < 2 || !matches!(at(i - 2), ";" | "{" | "}") {
                    return None;
                }
                ty = (at(i + 1) == ":" && at(i + 3) == "=").then(|| at(i + 2));
            }
            word if word == name && possible_binding(function, i) => return None,
            _ => {}
        }
    }
    // In a partial declaration only names after < or , declare type
    // parameters. Pickup in Pickup.quote and Priced in T extends Priced
    // still refer to their interfaces.
    ty.filter(|t| {
        !function[..open]
            .windows(2)
            .any(|pair| matches!(pair[0].text, "<" | ",") && pair[1].text == *t)
    })
}

// These slices stop at the receiver. A closing delimiter at depth zero
// ends the containing group. Only a top-level comma or semicolon ends
// an expression, so tax(1, order.units) stays inside its callback.
fn boundary(words: &[Token<'_>], expression: bool) -> Option<usize> {
    let mut depth = 0usize;
    for (i, token) in words.iter().enumerate() {
        match token.text {
            "(" | "[" | "{" => depth += 1,
            ")" | "]" | "}" if depth == 0 => return Some(i),
            ")" | "]" | "}" => depth -= 1,
            "," | ";" if depth == 0 && expression => return Some(i),
            _ => {}
        }
    }
    None
}

// A loop or guard binding is visible only inside the following block.
fn inside_body(words: &[Token<'_>]) -> bool {
    let Some(close) = boundary(words, false) else {
        return false;
    };
    words[close].text == ")"
        && words.get(close + 1).is_some_and(|w| w.text == "{")
        && boundary(&words[close + 2..], false).is_none()
}

fn possible_binding(words: &[Token<'_>], i: usize) -> bool {
    let at = |i: usize| words.get(i).map_or("", |t| t.text);
    let active = |start| boundary(&words[start..], true).is_none();
    if at(i + 1) == "=" && at(i + 2) == ">" {
        return active(i + 3);
    }
    if !matches!(at(i - 1), "(" | "," | "[") {
        return false;
    }
    if at(i + 1) == ":" {
        // A typed local arrow declares its result after the parameter list.
        let Some(close) = boundary(&words[i + 2..], false) else {
            return false;
        };
        let end = i + 2 + close;
        return at(end) == ")" && at(end + 1) == ":" && active(end + 2);
    }
    let mut end = i + 1;
    while at(end) == "," && at(end + 1).starts_with(super::identifier) {
        end += 2;
    }
    // Match payloads can end with a trailing comma.
    if at(end) == "," {
        end += 1;
    }
    match at(end) {
        "]" if at(end + 1) == "of" => inside_body(&words[end + 2..]),
        ")" if at(end + 1) == "if" => active(end + 2),
        ")" if at(end + 1) == "=" && at(end + 2) == ">" => active(end + 3),
        _ => false,
    }
}

struct Field {
    name: String,
    detail: String,
    start: usize,
}

pub(super) struct Record<'a> {
    uri: String,
    source: Cow<'a, str>,
    fields: Vec<Field>,
}

impl<'a> Record<'a> {
    pub(super) fn lookup(
        ty: &str,
        source: &'a str,
        uri: &str,
        documents: &HashMap<String, String>,
        decls: &[Declaration<'_>],
        imports: &[frontend::Import],
    ) -> Option<Self> {
        let matches =
            |d: &&Declaration<'_>| d.name.text == ty && d.signature.starts_with("interface");
        if let Some(decl) = decls.iter().find(matches) {
            return Some(Self {
                uri: uri.to_owned(),
                source: source.into(),
                fields: Self::read(decl)?,
            });
        }
        let import = imports.iter().find(|i| {
            i.rust.is_none() && !i.path.starts_with("blasto:") && i.names.iter().any(|n| n == ty)
        })?;
        let (target, other) = local_file(uri, &import.path, documents, true)?;
        let decls = declarations(&other, &tokens(&other));
        let decl = decls.iter().filter(|d| d.exported).find(matches)?;
        let fields = Self::read(decl)?;
        Some(Self {
            uri: target,
            source: other.into(),
            fields,
        })
    }

    fn read(decl: &Declaration<'_>) -> Option<Vec<Field>> {
        let parts = tokens(decl.signature);
        let base = decl.name.start - parts.get(1)?.start;
        let mut start = parts.iter().position(|w| w.text == "{")? + 1;
        let mut fields = Vec::new();
        let mut depth = 0usize;
        for (i, word) in parts.iter().enumerate().skip(start) {
            match word.text {
                "<" => depth += 1,
                ">" => depth = depth.checked_sub(1)?,
                "," | ";" | "}" if depth == 0 => {
                    if i > start + 2
                        && parts[start]
                            .text
                            .starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
                        && (parts[start + 1].text == ":"
                            || (i > start + 3
                                && parts[start + 1].text == "?"
                                && parts[start + 2].text == ":"))
                    {
                        let name = parts[start];
                        fields.push(Field {
                            name: name.text.to_owned(),
                            detail: decl.signature[name.start..parts[i - 1].end()].to_owned(),
                            start: base + name.start,
                        });
                    }
                    start = i + 1;
                }
                _ => {}
            }
        }
        Some(fields)
    }

    pub(super) fn complete(&self, span: &Value, items: &mut Vec<Value>) {
        for field in &self.fields {
            items.push(json!({"label":field.name,"kind":5,"detail":field.detail,
                "textEdit":{"range":span,"newText":field.name}}));
        }
    }

    pub(super) fn resolve(&self, name: &str, span: Value, hovering: bool) -> Value {
        let Some(field) = self.fields.iter().find(|f| f.name == name) else {
            return Value::Null;
        };
        if hovering {
            return hover(field.detail.clone(), span);
        }
        json!({"uri":self.uri, "range":range(&self.source,field.start,field.start+field.name.len())})
    }
}
