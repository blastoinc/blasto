//! Look up a named interface without requiring a complete helper body.
use super::{declarations, hover, local_file, range, tokens, Declaration, Token};
use crate::frontend;
use serde_json::{json, Value};
use std::{borrow::Cow, collections::HashMap};

// Follow explicit types on bindings and helper results. A local in a
// closed block cannot supply a type in its parent or the next function.
pub(super) fn annotation<'a>(
    words: &[Token<'a>],
    receiver: usize,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
) -> Option<Binding<'a>> {
    lookup(
        &words[..receiver],
        words[receiver].text,
        Source::Record,
        decls,
        imports,
    )
}

#[derive(Clone, Copy, PartialEq)]
enum Source {
    Record,
    List,
    Map,
    MapKey,
    Set,
    Entries,
    Outcome {
        arm: Arm,
        inner: Option<Arm>,
        list: bool,
    },
}

#[derive(Clone, Copy, PartialEq)]
enum Arm {
    Some,
    Ok,
    Err,
}

// Keep the argument positions for one Option or Result. Read both sides
// even when only one is selected, so the other side can be nested too.
struct Outcome {
    first: usize,
    second: Option<usize>,
    end: usize,
}

impl Outcome {
    fn read(words: &[Token<'_>], start: usize, allow_inner: bool) -> Option<Self> {
        let at = |i: usize| words.get(i).map_or("", |w| w.text);
        let after = |i: usize| {
            if !at(i).starts_with(super::identifier) {
                return None;
            }
            match at(i + 1) {
                "<" if allow_inner => Some(Self::read(words, i, false)?.end),
                "[" if at(i + 2) == "]" => Some(i + 3),
                _ => Some(i + 1),
            }
        };
        if at(start + 1) != "<" {
            return None;
        }
        let first = start + 2;
        let next = after(first)?;
        let (second, close) = match at(start) {
            "Option" => (None, next),
            "Result" if at(next) == "," => (Some(next + 1), after(next + 1)?),
            _ => return None,
        };
        (at(close) == ">").then_some(Self {
            first,
            second,
            end: close + 1,
        })
    }

    fn select(&self, arm: Arm) -> Option<usize> {
        match (self.second, arm) {
            (None, Arm::Some) | (Some(_), Arm::Ok) => Some(self.first),
            (Some(i), Arm::Err) => Some(i),
            _ => None,
        }
    }
}

// Return the record name and the end of its type. Callers check the
// terminator to avoid reading a nested collection as a single record.
fn record_type<'a>(words: &[Token<'a>], start: usize, source: Source) -> Option<(&'a str, usize)> {
    let at = |n: usize| words.get(start + n).map_or("", |w| w.text);
    let ty = at(0);
    match source {
        Source::Record => Some((ty, start + 1)),
        Source::Set
            if ty == "Set"
                && at(1) == "<"
                && at(2).starts_with(super::identifier)
                && at(3) == ">" =>
        {
            Some((at(2), start + 4))
        }
        Source::Outcome { arm, inner, list } => {
            let outer = Outcome::read(words, start, true)?;
            let mut i = outer.select(arm)?;
            if let Some(nested) = inner {
                i = Outcome::read(words, i, false)?.select(nested)?;
            }
            // A binding for the whole inner choice is not a record.
            let next = words.get(i + 1)?.text;
            (next != "<" && (next == "[") == list).then_some((words[i].text, outer.end))
        }
        Source::List | Source::Entries if at(1) == "[" && at(2) == "]" => Some((ty, start + 3)),
        Source::Map | Source::MapKey | Source::Entries
            if ty == "Map"
                && at(1) == "<"
                && at(2).starts_with(super::identifier)
                && at(3) == ","
                && at(4).starts_with(super::identifier)
                && at(5) == ">" =>
        {
            let index = if source == Source::MapKey { 2 } else { 4 };
            Some((at(index), start + 6))
        }
        _ => None,
    }
}

// Only the outer inputs bind names. Labels inside callback types stay local to the type.
pub(super) fn parameter_names(header: &[Token<'_>]) -> Option<Vec<usize>> {
    let mut names = Vec::new();
    let mut depth = 0usize;
    for (i, token) in header.iter().enumerate() {
        match token.text {
            "(" => depth += 1,
            ")" => {
                depth = depth.checked_sub(1)?;
                if depth == 0 {
                    break;
                }
            }
            _ if depth == 1 && header.get(i + 1).is_some_and(|w| w.text == ":") => names.push(i),
            _ => {}
        }
    }
    Some(names)
}

pub(super) fn helper_hidden(prior: &[Token<'_>], body: usize, name: &str) -> bool {
    let hidden = |i: usize| {
        if prior[i].text != name {
            return false;
        }
        if !matches!(prior[i - 1].text, "let" | "const") {
            return possible_binding(prior, i);
        }
        if prior[i - 2].text == "(" {
            return inside_body(&prior[i + 1..]);
        }
        boundary(&prior[i..], &[]).is_none()
    };
    (body + 1..prior.len()).any(hidden)
}

// A call can supply a type even if the user is still writing the body.
// Only use a unique, non-generic helper declared in this file.
fn helper_result<'a>(
    decls: &[Declaration<'a>],
    name: &str,
    source: Source,
    prior: &[Token<'_>],
    inputs: &[&str],
) -> Option<&'a str> {
    // Check the scope at the call, before a saved result or match arm
    // can bind a new name. A callback input or local can hide the helper.
    let body = prior.iter().position(|w| w.text == "{")?;
    if inputs.contains(&name) || helper_hidden(prior, body, name) {
        return None;
    }
    let mut matches = decls.iter().filter(|d| d.name.text == name);
    let decl = matches.next()?;
    if matches.next().is_some() || !decl.signature.starts_with("function") {
        return None;
    }
    let signature = tokens(decl.signature);
    if signature.get(2)?.text != "(" {
        return None;
    }
    let close = 3 + boundary(&signature[3..], &[])?;
    let [end, colon, ..] = &signature[close..] else {
        return None;
    };
    if end.text != ")" || colon.text != ":" {
        return None;
    }
    let (ty, end) = record_type(&signature, close + 2, source)?;
    (end == signature.len()).then_some(ty)
}

// Follow a named collection to its record value, including a saved list
// from map.values(). Looking up the map itself never follows another list.
fn binding<'a>(
    prior: &[Token<'a>],
    name: &str,
    source: Source,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
) -> Option<&'a str> {
    lookup(prior, name, source, decls, imports).map(|binding| binding.ty)
}

#[derive(Clone, Copy)]
pub(super) struct Binding<'a> {
    ty: &'a str,
    bound: Option<&'a str>,
    parameter: bool,
}

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Kind<'a> {
    Text,
    Set,
    Map(&'a str),
    List,
}

pub(super) struct Collection<'a> {
    pub(super) kind: Kind<'a>,
    pub(super) item: &'a str,
    pub(super) parameter: bool,
}

pub(super) fn trait_methods<'a>(
    binding: Binding<'a>,
    position: usize,
    decls: &[Declaration<'a>],
) -> Vec<Declaration<'a>> {
    // Only the parameter itself can dispatch a trait method.
    let Some(bound) = binding.bound.filter(|_| binding.parameter) else {
        return Vec::new();
    };
    let mut matches = decls.iter().filter(|d| {
        d.name.text == bound
            && !d.exported
            && d.start < position
            && d.signature.starts_with("trait")
    });
    let Some(contract) = matches.next() else {
        return Vec::new();
    };
    if matches.next().is_some() {
        return Vec::new();
    }

    // Split on semicolons so commas inside a method stay with its inputs.
    let parts = tokens(contract.signature);
    let mut methods = Vec::new();
    let mut start = 3; // trait Name {
    for (i, part) in parts.iter().enumerate().skip(start) {
        if part.text != ";" {
            continue;
        }
        let method = &parts[start..i];
        // A result can span many tokens, as in Result<Option<u32>, string>.
        if let [name, open, rest @ ..] = method {
            if open.text == "("
                && rest
                    .windows(3)
                    .any(|w| w[0].text == ")" && w[1].text == ":")
            {
                let position = contract.start + name.start;
                methods.push(Declaration {
                    name: Token {
                        text: name.text,
                        start: position,
                    },
                    start: position,
                    kind: 2,
                    signature: &contract.signature[name.start..parts[i - 1].end()],
                    exported: false,
                });
            }
        }
        start = i + 1;
    }
    methods
}

pub(super) fn collection<'a>(
    words: &[Token<'a>],
    receiver: usize,
    annotation: Option<Binding<'a>>,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
) -> Option<Collection<'a>> {
    let find = |source| {
        lookup(
            &words[..receiver],
            words[receiver].text,
            source,
            decls,
            imports,
        )
    };
    let (kind, binding) = if let Some(text) = annotation.filter(|b| b.ty == "string") {
        (Kind::Text, text)
    } else if let Some(set) = find(Source::Set) {
        (Kind::Set, set)
    } else if let Some(key) = find(Source::MapKey) {
        (Kind::Map(key.ty), find(Source::Map)?)
    } else {
        // Only offer the full list catalog for types that support both
        // equality and ordering. Records need a key for sorting.
        let list = find(Source::List)?;
        if !matches!(list.ty, "string" | "boolean") && !frontend::INTEGERS.contains(&list.ty) {
            return None;
        }
        (Kind::List, list)
    };
    Some(Collection {
        kind,
        item: binding.ty,
        parameter: binding.parameter,
    })
}

fn lookup<'a>(
    prior: &[Token<'a>],
    name: &str,
    source: Source,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
) -> Option<Binding<'a>> {
    let start = prior.iter().rposition(|w| w.text == "function")?;
    let function = &prior[start..];
    let body = function.iter().position(|w| w.text == "{")?;
    let open = function.iter().position(|w| w.text == "(")?;
    let mut ty = None;
    let at = |i: usize| function.get(i).map_or("", |t| t.text);
    let dotted = |name, method| {
        decls
            .iter()
            .any(|d| d.name.text.split_once('.') == Some((name, method)))
    };
    // Match the whole call in either a loop header or a list initializer.
    let map_values = |receiver: usize, end: &str| {
        let tail = std::array::from_fn(|n| at(receiver + 1 + n));
        tail == [".", "values", "(", ")", end] && !dotted(at(receiver), "values")
    };
    let annotated = |i: usize, ends: &[&str]| {
        let (ty, end) = record_type(function, i + 2, source)?;
        (at(i + 1) == ":" && ends.contains(&at(end))).then_some(ty)
    };
    let mut inputs = Vec::new();
    for i in parameter_names(&function[..body])? {
        inputs.push(at(i));
        if at(i) == name {
            ty = annotated(i, &[",", ")"]);
        }
    }
    let local = |i: usize, end: &str| {
        if end == ";" && at(i + 1) == "=" && at(i + 3) == "(" {
            let helper = at(i + 2);
            let close = i + 4 + boundary(&function[i + 4..], &[])?;
            if at(close) != ")" || at(close + 1) != ";" {
                return None;
            }
            return helper_result(decls, helper, source, &function[..i], &inputs);
        }
        if source == Source::Set
            && end == ";"
            && at(i + 1) == "="
            && at(i + 2) == "new"
            && at(i + 3) == "Set"
        {
            // A constructor without a type argument gets its item type
            // from a list. Keep T in the help until that type is known.
            let (item, open) = if at(i + 4) == "(" {
                ("T", i + 4)
            } else {
                record_type(function, i + 3, source)?
            };
            if at(open) != "(" || (open == i + 4 && at(open + 1) == ")") {
                return None;
            }
            let close = open + 1 + boundary(&function[open + 1..], &[])?;
            return (at(close) == ")" && at(close + 1) == ";").then_some(item);
        }
        if matches!(source, Source::Map | Source::MapKey | Source::Entries)
            && end == ";"
            && at(i + 1) == "="
            && at(i + 2) == "new"
        {
            if at(i + 3) != "Map" {
                return None;
            }
            let (value, close) = record_type(function, i + 3, source)?;
            return (at(close) == "(" && at(close + 1) == ")" && at(close + 2) == ";")
                .then_some(value);
        }
        if matches!(source, Source::List | Source::Entries)
            && end == ";"
            && at(i + 1) == "="
            && map_values(i + 2, end)
        {
            return binding(&function[..i - 1], at(i + 2), Source::Map, decls, imports);
        }
        // A single quoted value is a string. A comparison or chained
        // expression starting with that same literal can have another type.
        if source == Source::Record
            && end == ";"
            && at(i + 1) == "="
            && at(i + 2).starts_with(['"', '\'', '`'])
            && at(i + 3) == ";"
        {
            return Some("string");
        }
        if source != Source::Record || at(i + 1) == ":" {
            return annotated(i, &["="]);
        }
        // Require the entire initializer so a fallback or a chained call
        // cannot acquire the type of the first list in the expression.
        let rhs = std::array::from_fn(|n| at(i + 1 + n));
        let (rows, kind) = match rhs {
            ["=", rows, "[", index, "]", terminator]
                if terminator == end && index.starts_with(super::identifier) =>
            {
                (rows, Source::List)
            }
            ["=", rows, ".", "shift" | "pop", "(", ")"] if end == ")" && at(i + 7) == end => {
                (rows, Source::List)
            }
            ["=", rows, ".", method @ ("at" | "find" | "findLast" | "get"), "(", _]
                if end == ")" =>
            {
                // A dotted helper takes precedence over a map read.
                if method == "get" && dotted(rows, method) {
                    return None;
                }
                // A single key, position or predicate may itself contain
                // a call with several arguments.
                let args = i + 6;
                let stop = args + boundary(&function[args..], &[","])?;
                // One argument may have a trailing comma. A second
                // argument cannot supply an item for this binding.
                let close = stop + usize::from(at(stop) == ",");
                if stop == args || at(close) != ")" || at(close + 1) != end {
                    return None;
                }
                (
                    rows,
                    if method == "get" {
                        Source::Map
                    } else {
                        Source::List
                    },
                )
            }
            _ => return None,
        };
        binding(&function[..i - 1], rows, kind, decls, imports)
    };
    let mut parameter = ty.is_some();
    let mut scopes = Vec::new();
    for i in body..function.len() {
        match at(i) {
            "{" => scopes.push((i, ty, parameter)),
            "}" => {
                (_, ty, parameter) = scopes.pop()?;
                if scopes.is_empty() {
                    return None;
                }
            }
            word if word == name && matches!(at(i - 1), "let" | "const") => {
                if i >= 2 && at(i - 2) == "(" {
                    if inside_body(&function[i + 1..]) {
                        // A guard introduces its name only in the success branch.
                        // Resolve the initializer and the fallback in the outer scope.
                        if i >= 3 && at(i - 3) == "if" {
                            parameter = false;
                            ty = local(i, ")");
                            continue;
                        }
                        if source != Source::Record {
                            return None;
                        }
                        let start = i.checked_sub(3)?;
                        let header = std::array::from_fn(|n| at(start + n));
                        let ["for", "(", _, _, "of", rows] = header else {
                            return None;
                        };
                        let kind = if at(start + 6) == ")" {
                            Source::List
                        } else if map_values(start + 5, ")") {
                            Source::Map
                        } else {
                            return None;
                        };
                        parameter = false;
                        ty = binding(&function[..start], rows, kind, decls, imports);
                    }
                    continue;
                }
                if i < 2 || !matches!(at(i - 2), ";" | "{" | "}") {
                    return None;
                }
                // The initializer can still read the previous binding.
                if boundary(&function[i + 1..], &[";"]).is_some() {
                    parameter = false;
                    ty = local(i, ";");
                }
            }
            word if word == name && possible_binding(function, i) => {
                parameter = false;
                if at(i - 1) == "(" {
                    let list = match source {
                        Source::Record => false,
                        Source::List | Source::Entries => true,
                        _ => return None,
                    };
                    ty = outcome_item(function, i, scopes.last()?.0, list, decls, imports, &inputs);
                    if !list && ty.is_none() {
                        ty = callback_item(function, i, decls, imports);
                    }
                    continue;
                }
                if source != Source::Record {
                    return None;
                }
                // Only the second binding can be a record. A plain pair
                // loop takes a map. An entries() loop also accepts lists.
                let start = i.checked_sub(6)?;
                let header = std::array::from_fn(|n| at(start + n));
                let ["for", "(", "const" | "let", "[", _, ",", _, "]", "of", rows] = header else {
                    return None;
                };
                let tail: [_; 5] = std::array::from_fn(|n| at(start + 10 + n));
                let kind = match tail {
                    [")", ..] => Source::Map,
                    [".", "entries", "(", ")", ")"] => {
                        if dotted(rows, "entries") {
                            return None;
                        }
                        Source::Entries
                    }
                    _ => return None,
                };
                ty = binding(&function[..start], rows, kind, decls, imports);
            }
            _ => {}
        }
    }
    let ty = ty?;
    // Keep T as the item type when following a list into a loop or an
    // arrow. Only an access on the item itself should show the bound.
    let header = &function[..open];
    let generic = header
        .windows(2)
        .position(|pair| matches!(pair[0].text, "<" | ",") && pair[1].text == ty);
    let bound = match generic {
        None => None,
        Some(_) if source == Source::Set => None,
        Some(i) if matches!(source, Source::Record | Source::List | Source::Entries) => {
            let [extends, name, end, ..] = &header[i + 2..] else {
                return None;
            };
            if extends.text != "extends" || !matches!(end.text, "," | ">") {
                return None;
            }
            Some(name.text)
        }
        Some(_) => return None,
    };
    Some(Binding {
        ty,
        parameter,
        bound,
    })
}

// Find the opening parenthesis paired with the one just before the brace.
// The arguments can contain calls and even another match.
pub(super) fn match_start(words: &[Token<'_>], brace: usize) -> Option<usize> {
    let close = brace.checked_sub(1)?;
    if words[close].text != ")" {
        return None;
    }
    let mut depth = 0;
    for i in (1..close).rev() {
        match words[i].text {
            ")" => depth += 1,
            "(" if depth == 0 => return (words[i - 1].text == "match").then_some(i - 1),
            "(" => depth -= 1,
            _ => {}
        }
    }
    None
}

// Resolve the input at the match header, before any arm can shadow it.
fn outcome_item<'a>(
    words: &[Token<'a>],
    i: usize,
    brace: usize,
    list: bool,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
    inputs: &[&str],
) -> Option<&'a str> {
    let kind = outcome_source(words, i, list, decls, imports)?;
    let start = match_start(words, brace)?;
    let prior = &words[..start];
    match &words[start + 2..brace - 1] {
        [input] => binding(prior, input.text, kind, decls, imports),
        [helper, open, args @ .., close]
            if open.text == "(" && close.text == ")" && boundary(args, &[]).is_none() =>
        {
            helper_result(decls, helper.text, kind, prior, inputs)
        }
        _ => None,
    }
}

fn outcome_source(
    words: &[Token<'_>],
    i: usize,
    list: bool,
    decls: &[Declaration<'_>],
    imports: &[frontend::Import],
) -> Option<Source> {
    let at = |n: usize| words.get(n).map_or("", |t| t.text);
    let read_arm = |start: usize| {
        let wrapper = at(start);
        if decls.iter().any(|d| d.name.text == wrapper)
            || imports
                .iter()
                .any(|import| import.names.iter().any(|n| n == wrapper))
        {
            return None;
        }
        match (wrapper, at(start + 1), at(start + 2), at(start + 3)) {
            ("Option", ".", "Some", "(") => Some(Arm::Some),
            ("Result", ".", "Ok", "(") => Some(Arm::Ok),
            ("Result", ".", "Err", "(") => Some(Arm::Err),
            _ => None,
        }
    };
    let close = |index: usize| {
        let end = index + usize::from(at(index) == ",");
        (at(end) == ")").then_some(end)
    };
    if at(i) == "_" {
        return None;
    }
    let mut before = i.checked_sub(5)?;
    let mut arm = read_arm(before + 1)?;
    let mut inner = None;
    let end = close(i + 1)?;
    if at(before) == "(" {
        // The inner pattern is the sole payload of the outer arm.
        before = before.checked_sub(4)?;
        inner = Some(arm);
        arm = read_arm(before + 1)?;
        close(end + 1)?;
    }
    if !matches!(at(before), "{" | "," | "}") {
        return None;
    }
    Some(Source::Outcome { arm, inner, list })
}

// A diagnostic needs a known declaration. Use the compiler's binding for
// each read, even when a callback or another match arm reuses that name.
pub(in crate::lsp) fn field_spelling(
    source: &str,
    code: &frontend::Translation,
    imports: &[frontend::Import],
) -> Option<(Value, String)> {
    if code.records.is_empty() || code.interop.block_at.is_some() {
        return None;
    }
    let words = super::tokenize(source, true);
    let decls = declarations(source, &words);
    let sites: HashMap<_, _> = code
        .local_sites
        .iter()
        .map(|s| (s.at, s.declaration))
        .collect();
    let mut annotations = HashMap::new();
    let mut types = HashMap::new();
    let mut scopes = Vec::new();
    let at = |i: usize| words.get(i).map_or("", |w| w.text);
    for (i, word) in words.iter().enumerate() {
        match word.text {
            "{" => {
                // Only follow match (name) when the input has a written type.
                let input =
                    if i >= 4 && at(i - 4) == "match" && at(i - 3) == "(" && at(i - 1) == ")" {
                        sites
                            .get(&words[i - 2].start)
                            .and_then(|d| annotations.get(d))
                            .copied()
                    } else {
                        None
                    };
                scopes.push(input);
            }
            "}" => {
                scopes.pop();
            }
            _ => {}
        }
        let Some(&declaration) = sites.get(&word.start) else {
            continue;
        };
        if declaration == word.start {
            if at(i + 1) == ":" {
                annotations.insert(declaration, i + 2);
                if matches!(at(i + 3), "," | ")" | "=") {
                    types.insert(declaration, at(i + 2));
                }
            } else if let Some(&Some(input)) = scopes.last() {
                if let Some((ty, _)) = outcome_source(&words, i, false, &decls, imports)
                    .and_then(|kind| record_type(&words, input, kind))
                {
                    types.insert(declaration, ty);
                }
            }
            continue;
        }
        if at(i + 1) != "."
            || !at(i + 2).starts_with(super::identifier)
            || call_parenthesis(&words[i + 3..]).is_some()
        {
            continue;
        }
        let Some(&ty) = types.get(&declaration) else {
            continue;
        };
        let mut records = code.records.iter().filter(|r| r.name == ty);
        let Some(record) = records.next() else {
            continue;
        };
        let field = words[i + 2];
        if records.next().is_some()
            || !record.params.is_empty()
            || record.fields.iter().any(|(name, _)| name == field.text)
        {
            continue;
        }
        if let Some(key) = record.suggested_field(field.text, &[]) {
            let diagnostic = json!({
                "range":range(source,field.start,field.end()), "severity":1, "source":"Blasto",
                "message":format!("unknown field `{}` in `{ty}`. Did you mean `{key}`?",field.text)
            });
            return Some((diagnostic, key.to_owned()));
        }
    }
    None
}

// A single callback parameter gets its type from the named list in
// rows.map(row => ...). Parentheses and a matching annotation are optional.
// Look back only as far as the method receiver. Never follow a call chain.
fn callback_item<'a>(
    words: &[Token<'a>],
    i: usize,
    decls: &[Declaration<'a>],
    imports: &[frontend::Import],
) -> Option<&'a str> {
    let at = |n: usize| words.get(n).map_or("", |t| t.text);
    let (call, annotation) = match at(i + 1) {
        "=" if at(i + 2) == ">" => (i - 1, None),
        ")" if at(i + 2) == "=" && at(i + 3) == ">" => (i.checked_sub(2)?, None),
        ":" if at(i + 3) == ")" && at(i + 4) == "=" && at(i + 5) == ">" => {
            (i.checked_sub(2)?, Some(at(i + 2)))
        }
        _ => return None,
    };
    let start = call.checked_sub(3)?;
    let method = at(start + 2);
    if at(call) != "("
        || at(start + 1) != "."
        || (start > 0 && at(start - 1) == ".")
        || method == "reduce"
        || !crate::builtins::is_array_callback(method)
    {
        return None;
    }
    let item = binding(&words[..start], at(start), Source::List, decls, imports)?;
    annotation.is_none_or(|ty| ty == item).then_some(item)
}

// Match the frontend's call syntax: a plain opening parenthesis or
// balanced type arguments followed by one. A comparison has no such list.
pub(super) fn call_parenthesis(words: &[Token<'_>]) -> Option<usize> {
    match words.first()?.text {
        "(" => return Some(0),
        "<" => {}
        _ => return None,
    }
    let mut depth = 0usize;
    for (i, word) in words.iter().enumerate() {
        match word.text {
            "<" => depth += 1,
            ">" => {
                depth -= 1;
                if depth == 0 {
                    return (words.get(i + 1)?.text == "(").then_some(i + 1);
                }
            }
            "," | "[" | "]" => {}
            name if name.starts_with(super::identifier) => {}
            _ => return None,
        }
    }
    None
}

// These slices stop at the receiver. A closing delimiter at depth zero
// ends the containing group. Only a top-level comma or semicolon ends
// an expression, so tax(1, order.units) stays inside its callback.
pub(super) fn boundary(words: &[Token<'_>], separators: &[&str]) -> Option<usize> {
    let mut depth = 0usize;
    let mut skip_to = 0;
    for (i, token) in words.iter().enumerate() {
        if i < skip_to {
            continue;
        }
        match token.text {
            "<" if depth == 0 && separators.contains(&",") => {
                if let Some(paren) = call_parenthesis(&words[i..]) {
                    skip_to = i + paren;
                }
            }
            "(" | "[" | "{" => depth += 1,
            ")" | "]" | "}" if depth == 0 => return Some(i),
            ")" | "]" | "}" => depth -= 1,
            word if depth == 0 && separators.contains(&word) => return Some(i),
            _ => {}
        }
    }
    None
}

// Return the index after a complete statement, or None when the cursor
// is inside it. An unbraced loop can itself contain an if/else or a loop.
fn statement_end(words: &[Token<'_>], depth: usize) -> Option<usize> {
    if depth > 64 {
        return None;
    }
    match words.first()?.text {
        "{" => Some(boundary(&words[1..], &[])? + 2),
        control @ ("if" | "while" | "for" | "match") => {
            if words.get(1)?.text != "(" {
                return None;
            }
            let body = boundary(&words[2..], &[])? + 3;
            let end = body + statement_end(&words[body..], depth + 1)?;
            if control == "if" && words.get(end).is_some_and(|t| t.text == "else") {
                let mut next = end + 1;
                if words.get(next)?.text == "(" {
                    next += boundary(&words[next + 1..], &[])? + 2;
                }
                return Some(next + statement_end(&words[next..], depth + 1)?);
            }
            Some(end)
        }
        _ => Some(boundary(words, &[";"])? + 1),
    }
}

fn inside_body(words: &[Token<'_>]) -> bool {
    match boundary(words, &[]) {
        Some(close) => words[close].text == ")" && statement_end(&words[close + 1..], 0).is_none(),
        // A counted loop introduces its counter after the initializer.
        None => boundary(words, &[";"]).is_some(),
    }
}

fn possible_binding(words: &[Token<'_>], i: usize) -> bool {
    let at = |i: usize| words.get(i).map_or("", |t| t.text);
    let active = |start| boundary(&words[start..], &[",", ";"]).is_none();
    if at(i + 1) == "=" && at(i + 2) == ">" {
        return active(i + 3);
    }
    if !matches!(at(i - 1), "(" | "," | "[") || !matches!(at(i + 1), ":" | "," | ")" | "]") {
        return false;
    }
    // Callback arguments may mix typed and untyped names. Scan to the
    // closing delimiter, including a final comma in a match payload.
    let Some(close) = boundary(&words[i + 1..], &[]) else {
        return false;
    };
    let mut end = i + 1 + close;
    // In Result.Ok(Option.Some(item)), the arm follows the outer
    // parenthesis. A nested binding still shadows an earlier record.
    let outer = end + 1 + usize::from(at(end + 1) == ",");
    if at(end) == ")" && at(outer) == ")" {
        end = outer;
    }
    // Statement arms may omit the comma between two blocks. A binding
    // ends at its own closing brace even when the next arm has no comma.
    let arrow = if at(end + 1) == "if" && at(end + 2) == "(" {
        let Some(close) = boundary(&words[end + 3..], &[]) else {
            return true;
        };
        end + 4 + close
    } else {
        end + 1
    };
    if at(arrow) == "=" && at(arrow + 1) == ">" && at(arrow + 2) == "{" {
        return boundary(&words[arrow + 3..], &[]).is_none();
    }
    match at(end) {
        "]" if at(end + 1) == "of" => inside_body(&words[end + 2..]),
        ")" if at(end + 1) == "if" => active(end + 2),
        ")" if at(end + 1) == "=" && at(end + 2) == ">" => active(end + 3),
        ")" if at(i + 1) == ":" && at(end + 1) == ":" => {
            // The result type can have its own commas, as in Map<string, u32>.
            // Only check expression boundaries after the actual arrow.
            let mut arrow = end + 2;
            while at(arrow).starts_with(super::identifier)
                || matches!(at(arrow), "<" | ">" | "," | "[" | "]")
            {
                arrow += 1;
            }
            at(arrow) == "=" && at(arrow + 1) == ">" && active(arrow + 2)
        }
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
        binding: Binding<'_>,
        source: &'a str,
        uri: &str,
        documents: &HashMap<String, String>,
        decls: &[Declaration<'_>],
        imports: &[frontend::Import],
    ) -> Option<Self> {
        let ty = binding.bound.unwrap_or(binding.ty);
        let constrained = binding.bound.is_some();
        let matches =
            |d: &&Declaration<'_>| d.name.text == ty && d.signature.starts_with("interface");
        if let Some(decl) = decls.iter().find(matches) {
            return Some(Self {
                uri: uri.to_owned(),
                source: source.into(),
                fields: Self::read(decl, constrained)?,
            });
        }
        let import = imports.iter().find(|i| {
            i.rust.is_none() && !i.path.starts_with("blasto:") && i.names.iter().any(|n| n == ty)
        })?;
        let (target, other) = local_file(uri, &import.path, documents, true)?;
        let decls = declarations(&other, &tokens(&other));
        let decl = decls.iter().filter(|d| d.exported).find(matches)?;
        let fields = Self::read(decl, constrained)?;
        Some(Self {
            uri: target,
            source: other.into(),
            fields,
        })
    }

    // Resolve a field in the file that declared it. A caller may have
    // a different interface with the same name as an imported field type.
    pub(super) fn child(self, name: &str, documents: &HashMap<String, String>) -> Option<Self> {
        let field = self.fields.iter().find(|field| field.name == name)?;
        let parts = tokens(&field.detail);
        // Only a required, named interface can be followed directly.
        let [_, colon, ty] = parts.as_slice() else {
            return None;
        };
        if colon.text != ":" {
            return None;
        }
        let decls = declarations(&self.source, &tokens(&self.source));
        let imports = frontend::imports(&self.source).unwrap_or_default();
        let Record {
            uri,
            source,
            fields,
        } = Record::lookup(
            Binding {
                ty: ty.text,
                parameter: false,
                bound: None,
            },
            &self.source,
            &self.uri,
            documents,
            &decls,
            &imports,
        )?;
        let source = match source {
            Cow::Borrowed(_) => self.source,
            Cow::Owned(imported) => Cow::Owned(imported),
        };
        Some(Self {
            uri,
            source,
            fields,
        })
    }

    fn read(decl: &Declaration<'_>, constrained: bool) -> Option<Vec<Field>> {
        let parts = tokens(decl.signature);
        if constrained && parts.get(2)?.text == "<" {
            return None;
        }
        let base = decl.name.start - parts.get(1)?.start;
        let mut start = parts.iter().position(|w| w.text == "{")? + 1;
        let mut fields = Vec::new();
        let mut depth = 0usize;
        for (i, word) in parts.iter().enumerate().skip(start) {
            match word.text {
                "<" => depth += 1,
                ">" => depth = depth.checked_sub(1)?,
                "," | ";" | "}" if depth == 0 => {
                    // The compiler accepts required scalars and one-dimensional lists.
                    if constrained && i > start {
                        let [name, colon, ty, suffix @ ..] = &parts[start..i] else {
                            return None;
                        };
                        if !suffix.is_empty()
                            && !matches!(suffix, [open, close] if open.text == "[" && close.text == "]")
                        {
                            return None;
                        }
                        if colon.text != ":"
                            || matches!(name.text, "length" | "size")
                            || !(matches!(ty.text, "string" | "boolean" | "float" | "f64")
                                || frontend::INTEGERS.contains(&ty.text))
                        {
                            return None;
                        }
                    }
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
