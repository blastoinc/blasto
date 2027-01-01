//! Dot completion while the member name or its enclosing call is unfinished.
use super::{declarations, identifier, local_file, range, tokens, Declaration, Token};
use crate::frontend;
use serde_json::{json, Value};
use std::collections::HashMap;

pub(super) fn after_dot<'a>(
    source: &'a str,
    words: &[Token<'a>],
    at: usize,
) -> Option<(usize, &'a str, Value)> {
    // At the start of an existing name the dot is the preceding token.
    let before = words.partition_point(|t| t.start < at);
    let last = before.checked_sub(1)?;
    let dot = if words[last].text == "." {
        last
    } else {
        last.checked_sub(1)?
    };
    let receiver = words[dot.checked_sub(1)?];
    if words[dot].text != "."
        || receiver.end() != words[dot].start
        || !receiver
            .text
            .starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
    {
        return None;
    }
    let start = words[dot].end();
    let end = words
        .get(dot + 1)
        .filter(|t| t.start == start && t.text.starts_with(identifier))
        .map_or(start, |t| t.end());
    if !(start..=end).contains(&at) {
        return None;
    }
    // Keep the full path so a middle field cannot be mistaken for a local.
    // Bound the number of declarations a request can follow across files.
    const MAX_FIELDS: usize = 8;
    let mut root = dot - 1;
    while root > 0 && words[root - 1].text == "." && words[root - 1].end() == words[root].start {
        let parent = root.checked_sub(2)?;
        if dot - 1 - parent > 2 * MAX_FIELDS
            || words[parent].end() != words[root - 1].start
            || !words[parent]
                .text
                .starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        {
            return None;
        }
        root = parent;
    }
    let path = &source[words[root].start..receiver.end()];
    Some((root, path, range(source, start, end)))
}

fn variants(decl: &Declaration<'_>, items: &mut Vec<Value>) {
    let name = decl.name.text;
    let parts = tokens(decl.signature);
    // Keep commas in payloads inside the variant's signature.
    let mut depth = 0usize;
    let mut start = 3; // enum Name { ... } or type Name = ... ;
    for (i, token) in parts.iter().enumerate().skip(start) {
        match token.text {
            "(" => depth += 1,
            ")" => depth = depth.saturating_sub(1),
            "," | "}" | "|" | ";" if depth == 0 => {
                if i > start
                    && parts[start]
                        .text
                        .starts_with(|c: char| c.is_ascii_uppercase())
                {
                    let label = format!("{name}.{}", parts[start].text);
                    let member = &decl.signature[parts[start].start..parts[i - 1].end()];
                    items
                        .push(json!({"label":label,"kind":20,"detail":format!("{name}.{member}")}));
                }
                start = i + 1;
            }
            _ => {}
        }
    }
}

pub(super) fn complete(
    name: &str,
    span: &Value,
    uri: &str,
    documents: &HashMap<String, String>,
    decls: &[Declaration<'_>],
    imports: &[frontend::Import],
    items: &mut Vec<Value>,
) {
    let choices = |d: &&Declaration<'_>| d.name.text == name && matches!(d.kind, 13 | 25);
    if let Some(decl) = decls.iter().find(choices) {
        variants(decl, items);
    } else if let Some(import) = imports.iter().find(|i| {
        i.rust.is_none() && !i.path.starts_with("blasto:") && i.names.iter().any(|n| n == name)
    }) {
        if let Some((_, other)) = local_file(uri, &import.path, documents, true) {
            if let Some(decl) = declarations(&other, &tokens(&other))
                .iter()
                .filter(|d| d.exported)
                .find(choices)
            {
                variants(decl, items);
            }
        }
    } else if !decls.iter().any(|d| d.kind == 8 && d.name.text == name) {
        let outcomes: &[&str] = match name {
            "Result" => &["Ok", "Err"],
            "Option" => &["Some", "None"],
            _ => &[],
        };
        for member in outcomes {
            let label = format!("{name}.{member}");
            if !items.iter().any(|item| item["label"] == label) {
                items.push(json!({"label":label,"kind":20}));
            }
        }
    }

    let prefix = format!("{name}.");
    items.retain_mut(|item| {
        let Some(member) = item["label"]
            .as_str()
            .and_then(|label| label.strip_prefix(&prefix))
        else {
            return false;
        };
        // Filter and replace only the member, including any suffix after the cursor.
        let text = json!(member);
        item["textEdit"] = json!({"range":span, "newText":text});
        item["filterText"] = text;
        true
    });
}

// Present the catalog as calls on this value. The first catalog input is
// the receiver. Only local collections can be changed by this function.
pub(super) fn collection_members(
    binding: &super::fields::Collection<'_>,
    span: &Value,
) -> Vec<Value> {
    let mut items = Vec::new();
    visit_collection(binding, |name, detail, doc, kind| {
        items.push(
            json!({"label":name,"filterText":name,"kind":kind,"detail":detail,
            "documentation":doc,"textEdit":{"range":span,"newText":name}}),
        );
    });
    items
}

pub(super) fn method_label(binding: &super::fields::Collection<'_>, name: &str) -> Option<String> {
    let mut label = None;
    visit_collection(binding, |member, detail, _, kind| {
        if kind == 2 && member == name && member != "entries" {
            label = Some(detail);
        }
    });
    label
}

fn visit_collection(
    binding: &super::fields::Collection<'_>,
    mut add: impl FnMut(&str, String, &str, u8),
) {
    use super::fields::Kind;
    let prefix = match binding.kind {
        Kind::Map(_) => "Map.",
        Kind::Set => "Set.",
        Kind::Text => "string.",
        Kind::List => "array.",
    };
    // List callbacks can mention T inside an argument. Substitute only
    // catalog placeholders, never letters inside a supplied record name.
    let concrete = |ty: &str| match (binding.kind, ty) {
        (Kind::List, _) => ty.replace('T', binding.item),
        (Kind::Map(key), "K") => key.to_owned(),
        (Kind::Map(key), "K[]") => format!("{key}[]"),
        (_, "V" | "T") => binding.item.to_owned(),
        (_, "V[]" | "T[]") => format!("{}[]", binding.item),
        (_, "Set<T>") => format!("Set<{}>", binding.item),
        _ => ty.to_owned(),
    };
    for entry in super::builtins() {
        let Some(name) = super::field(entry, "name").strip_prefix(prefix) else {
            continue;
        };
        if (binding.parameter && matches!(name, "add" | "set" | "delete" | "getOrInsert"))
            || (name == "join" && binding.item != "string")
        {
            continue;
        }
        let doc = super::field(entry, "description");
        if matches!(name, "size" | "length") {
            if name == "size" {
                add("size", "size: u32".into(), doc, 10);
            }
            add("length", "length: u32".into(), doc, 10);
            continue;
        }
        let args = entry["inputs"]
            .as_array()
            .unwrap()
            .iter()
            .skip(1)
            .filter_map(Value::as_str)
            .map(concrete)
            .collect::<Vec<_>>()
            .join(", ");
        let result = concrete(super::field(entry, "result"));
        add(name, format!("{name}({args}): {result}"), doc, 2);
    }
    if binding.kind == Kind::List {
        add(
            "entries",
            format!("entries() for pairs of u32 and {}", binding.item),
            "Use for (const [index, item] of items.entries()) to visit each item with its position, counting from zero. Use your list name in place of items.",
            2,
        );
        return;
    }
    if let Kind::Map(key) = binding.kind {
        add(
            "entries",
            format!("entries() for pairs of {key} and {}", binding.item),
            "Use for (const [key, value] of orders.entries()) to visit pairs in sorted key order. Use your map name in place of orders.",
            2,
        );
    }
    if binding.kind == Kind::Set {
        add(
            "entries",
            format!("entries() for pairs of {0} and {0}", binding.item),
            "Use for (let [code, label] of seats.entries()) to visit each distinct value in sorted order. Both names start with that value. Changing the label leaves the code unchanged.",
            2,
        );
    }
    if binding.kind != Kind::Text && !binding.parameter {
        add(
            "clear",
            "clear(): void".into(),
            "Remove all values. Write this call on its own line.",
            2,
        );
    }
}
