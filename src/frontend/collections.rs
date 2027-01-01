//! Calls on maps, sets, floats and bytes. A program may already use these
//! names for its own helpers, so a declared helper always comes first.
use super::enums::after_parentheses;
use super::expressions::Guard;
use super::types::{is_collection, rust_type};
use super::{Hint, Parsed, Parser, Translation};

const NEW_HELP: &str =
    "`new` makes a Map or a Set, as in `new Map<string, u32>()` or `new Set<string>()`";
const MISSING_VALUE: &str =
    "handle a missing .get() value with `??` or `if (const value = map.get(key))`";

pub(super) fn set_combination(name: &str) -> Option<&'static str> {
    match name {
        "difference" => Some("difference"),
        "intersection" => Some("intersection"),
        "symmetricDifference" => Some("symmetric_difference"),
        "union" => Some("union"),
        _ => None,
    }
}

pub(super) fn binary_set_method(name: &str) -> Option<&'static str> {
    match name {
        "isSubsetOf" => Some("is_subset"),
        "isSupersetOf" => Some("is_superset"),
        "isDisjointFrom" => Some("is_disjoint"),
        _ => set_combination(name),
    }
}

pub(super) fn is_collection_method(name: &str) -> bool {
    matches!(
        name,
        "get" | "getOrInsert" | "has" | "keys" | "values" | "delete" | "set" | "add" | "clear"
    ) || binary_set_method(name).is_some()
}

impl<'a> Parser<'a> {
    /// Only the second pass knows every helper in the program.
    pub(super) fn helper_exists(&self, name: &str) -> bool {
        self.signatures.is_some_and(|all| all.contains_key(name))
    }

    /// Digits with a fraction, an exponent or both. Leave integers alone.
    pub(super) fn float_literal(&mut self) -> Parsed<Option<String>> {
        let digits = |text: &'a str| {
            let rest = text.trim_start_matches(|c: char| c.is_ascii_digit());
            (rest.len() < text.len()).then_some(rest)
        };
        let Some(whole) = digits(self.rest) else {
            return Ok(None);
        };
        let mut rest = whole;
        if let Some(after) = rest.strip_prefix('.').and_then(digits) {
            rest = after;
        }
        if let Some(after) = rest
            .strip_prefix(['e', 'E'])
            .map(|s| s.strip_prefix(['-', '+']).unwrap_or(s))
            .and_then(digits)
        {
            rest = after;
        }
        if rest.len() == whole.len() {
            return Ok(None);
        }
        let text = &self.rest[..self.rest.len() - rest.len()];
        if !text.parse::<f64>().is_ok_and(f64::is_finite) {
            return self.error("this number is too large for a float");
        }
        self.rest = rest;
        self.skip();
        self.uses.float = true;
        self.needs_text = true;
        Ok(Some(format!("{text}f64")))
    }

    pub(super) fn at_float_conversion(&self, name: &str) -> bool {
        self.rest.starts_with('(') && self.at_float_name(name)
    }

    fn at_float_name(&self, name: &str) -> bool {
        matches!(name, "float" | "f64")
            && !self.bindings.contains(&name)
            && !self.helper_exists(name)
            && self.rust_function(name).is_none()
    }

    pub(super) fn starts_float_conversion(&self) -> bool {
        let mut probe = self.look_ahead();
        let name = probe.ident();
        name.is_ok_and(|name| probe.rest.starts_with('(') && self.at_float_name(name))
    }

    /// Read the items of an array or the numbers in bytes the same way.
    pub(super) fn item_view(&self, value: String) -> String {
        if (self.uses.bytes || self.uses.nested) && self.owned {
            format!("({value}).blasto_view()")
        } else {
            value
        }
    }

    /// `float(value)` after the name. The result is an Option in Rust.
    pub(super) fn float_conversion(&mut self, depth: usize) -> Parsed<String> {
        self.uses.float = true;
        self.needs_text = true;
        self.expect("(")?;
        // A helper with this name can take other inputs. The next pass knows.
        if self.signatures.is_none() {
            self.call_arguments(depth)?;
            return Ok("blasto_float(0)".into());
        }
        let mut value = self.expression(depth)?;
        self.expect(")")?;
        if let Some(end) = Self::decimal_literal_end(&value) {
            value.insert_str(end, "i128");
        }
        Ok(format!("blasto_float({value})"))
    }

    pub(super) fn require_float(&self, offset: usize, converted: &str) -> String {
        let call = format!("Option::<f64>::expect({converted}, \"invalid or inexact float\")");
        self.mark_operator(offset, call)
    }

    pub(super) fn at_new_collection(&self) -> bool {
        let mut probe = self.look_ahead();
        probe.take("new") && probe.rest.starts_with(super::ident_start)
    }

    /// `new Map<K, V>()`, or `new Map()` where the binding gives the type.
    pub(super) fn new_collection(&mut self, depth: usize) -> Parsed<String> {
        self.expect("new")?;
        let start = self.rest;
        let name = self.ident()?;
        if !matches!(name, "Map" | "Set") {
            self.rest = start;
            return self.error(NEW_HELP);
        }
        self.uses.collections = true;
        self.needs_text = true;
        let ty = if self.rest.starts_with('<') {
            let ty = self.collection_type(name)?;
            let ty = rust_type(&ty, true).into_owned();
            ty.replacen('<', "::<", 1)
        } else {
            format!("Blasto{name}")
        };
        if !self.take("(") {
            return self.error(NEW_HELP);
        }
        if self.take(")") {
            return Ok(format!("{ty}::new()"));
        }
        if name == "Map" {
            return self
                .error("start with an empty Map and add each entry with `.set(key, value)`");
        }
        let items = self.expression(depth + 1)?;
        self.take(",");
        self.expect(")")?;
        let items = self.nested_view(items);
        Ok(format!("{ty}::from_items({items})"))
    }

    /// Does this binding start with a collection that it alone will own?
    pub(super) fn owns_collection(&self, ty: Option<&str>) -> bool {
        match ty {
            Some(ty) => is_collection(ty),
            None => self.at_collection_call() || self.awaits_collection(),
        }
    }

    /// `tally(words);`, where the helper returns a list, Map or Set.
    fn at_collection_call(&self) -> bool {
        let Some((name, arguments)) = self.helper_call_start() else {
            return false;
        };
        let collection = if let Some(function) = self.local_function(name) {
            is_collection(&function.result) || function.result.ends_with("[]")
        } else {
            self.signatures
                .and_then(|all| all.get(name))
                .is_some_and(|sig| sig.returns_collection)
        };
        collection && after_parentheses(arguments).is_some_and(|rest| rest.starts_with(';'))
    }

    /// A helper returns its own copy, never a view of a local collection.
    pub(super) fn return_expression(&mut self, result: &str) -> Parsed<String> {
        if !self.numeric_only {
            if result.starts_with('(') {
                return self.returned_arrow();
            }
            if result.ends_with("[]") {
                // Use the same ownership and literal hints as a list stored in a record.
                return self.item(0, Some(result));
            }
            if self.take("{") {
                return self.object_literal(0, Some(result));
            }
        }
        let value = self.expression(0)?;
        if is_collection(result) && self.owned {
            Ok(format!(
                "blasto_owned::<{}, _>({value})",
                rust_type(result, true)
            ))
        } else {
            Ok(value)
        }
    }

    /// A method on a map or a set, after `name(`. Returns the value, or the
    /// whole expression when a guard or a fallback used it up.
    pub(super) fn collection_method(
        &mut self,
        receiver: String,
        method: &str,
        start: &'a str,
        depth: usize,
        fallback: Option<bool>,
        guard: Option<Guard>,
    ) -> Parsed<Result<String, String>> {
        let first = self.offset();
        self.needs_text = true;
        if method == "getOrInsert" {
            return self.map_get_or_insert(&receiver, start, depth).map(Ok);
        }
        let known = self.signatures.is_some();
        // During signature discovery this might still be a dotted helper
        // that accepts a local callback. Only the second pass can tell.
        let possible_helper = (!known && binary_set_method(method).is_some()).then_some(method);
        let args = self.arguments_for(depth, possible_helper)?;
        if known && method == "clear" {
            self.rest = start;
            return self.error("write `.clear()` as its own statement on a named Map or Set");
        }
        if known && matches!(method, "set" | "add") {
            self.rest = start;
            return self.error(format!(
                "write `.{method}(...)` as its own statement. It changes the collection and gives no value"
            ));
        }
        let wanted = usize::from(!matches!(method, "keys" | "values"));
        if known && args.len() != wanted {
            self.rest = start;
            return self.error(match method {
                "keys" | "values" => format!("use `.{method}()` without arguments"),
                _ if binary_set_method(method).is_some() => {
                    format!("`.{method}()` needs one Set of the same type")
                }
                _ => format!("`.{method}()` needs one key or value"),
            });
        }
        let args: Vec<_> = args.into_iter().map(|(arg, _)| arg).collect();
        let args = args.join(", ");
        if let Some(operation) = binary_set_method(method) {
            // A union or symmetric difference may exceed the Set limits.
            let marker = if matches!(method, "union" | "symmetricDifference") {
                self.operator_marker(self.source.len() - start.len())
                    .unwrap_or_default()
            } else {
                String::new()
            };
            return Ok(Ok(format!(
                "({receiver}).{marker}blasto_{operation}(&({args}))"
            )));
        }
        match method {
            "get" => {
                let read = format!("({receiver}).blasto_get({args})");
                if guard == Some(Guard::Lookup) && self.rest.starts_with(')') {
                    return Ok(Err(read));
                }
                if self.rest.starts_with("??") {
                    return self.fallback(read, depth, fallback).map(Err);
                }
                if known {
                    self.rest = start;
                    return self.error_with_hint(MISSING_VALUE, Hint::MissingValue);
                }
                Ok(Ok(read))
            }
            "delete" => {
                // Only the binding itself can change a collection.
                let named = receiver.strip_suffix(".blasto_read()");
                let Some(owner) = named.or((!self.owned).then_some(receiver.as_str())) else {
                    self.rest = start;
                    return self.error("call `.delete()` directly on a named Map or Set");
                };
                self.mutates = true;
                Ok(Ok(format!("{owner}.blasto_delete({args})")))
            }
            "has" => Ok(Ok(format!("({receiver}).blasto_has({args})"))),
            _ => {
                let value = format!("({receiver}).blasto_{method}()");
                self.temporary_list = Some((
                    first..self.token_end,
                    format!("BlastoSelection::Copied({value})"),
                ));
                Ok(Ok(format!("&({value})[..]")))
            }
        }
    }

    // Both a statement and a value expression use the same argument and owner checks.
    fn map_get_or_insert(
        &mut self,
        receiver: &str,
        start: &'a str,
        depth: usize,
    ) -> Parsed<String> {
        if self.signatures.is_none() {
            // A later declaration can still make this a dotted helper.
            self.arguments_for(depth, Some("Map.getOrInsert"))?;
            return Ok("()".into());
        }
        let owner = receiver.strip_suffix(".blasto_read()").unwrap_or(receiver);
        if !owner
            .strip_prefix("v_")
            .is_some_and(|name| self.bindings.contains(&name))
        {
            self.rest = start;
            return self.error("call `.getOrInsert()` directly on a named Map");
        }
        let usage = "use `.getOrInsert(key, value)` with a key and a default value";
        if self.rest.starts_with([',', ')']) {
            return self.error(usage);
        }
        let key = self.expression(depth + 1)?;
        if !self.take(",") || self.rest.starts_with([',', ')']) {
            return self.error(usage);
        }
        let value = self.item(depth + 1, None)?;
        self.take(",");
        if !self.take(")") {
            return self.error(usage);
        }
        self.mutates = true;
        let marker = self
            .operator_marker(self.source.len() - start.len())
            .unwrap_or_default();
        // Evaluate both arguments before borrowing the map, even for a saved key.
        Ok(format!("{{ let blasto_key = {key}; let blasto_default = {value}; {owner}.{marker}blasto_get_or_insert(blasto_key, blasto_default) }}"))
    }

    /// Standalone map and set calls. Lists already own `set`.
    pub(super) fn collection_update(
        &mut self,
        output: &mut Translation,
        indent: &str,
        name: &str,
        method: &str,
    ) -> Parsed<bool> {
        if self.helper_exists(&format!("{name}.{method}")) {
            return Ok(false);
        }
        let line = self.line();
        self.bindings.reference(name);
        let marker = self
            .operator_marker(self.offset() + name.len() + 1)
            .unwrap_or_default();
        self.needs_text = true;
        self.ident()?;
        self.expect(".")?;
        let start = self.rest;
        self.ident()?;
        self.expect("(")?;
        if method == "getOrInsert" {
            let call = self.map_get_or_insert(&format!("v_{name}"), start, 0)?;
            self.expect(";")?;
            output.has_mutation = true;
            output.emit(line, &format!("{indent}let _ = {call};"));
            return Ok(true);
        }
        let args = self.call_arguments(0)?;
        let wanted = usize::from(method != "clear");
        if self.signatures.is_some() && args.len() != wanted {
            self.rest = start;
            return self.error(if method == "clear" {
                format!("use `{name}.clear();` without arguments")
            } else {
                format!("use `{name}.{method}(value);` with one key or value")
            });
        }
        self.expect(";")?;
        output.has_mutation = true;
        let value = args
            .into_iter()
            .next()
            .map_or(String::new(), |(arg, _)| arg);
        output.emit(
            line,
            &format!("{indent}v_{name}.{marker}blasto_{method}({value});"),
        );
        Ok(true)
    }

    /// A key and value or an index and item in a for...of loop.
    pub(super) fn entry_names(&mut self) -> Parsed<Vec<&'a str>> {
        let usage = "name the key and the value, as in `for (const [name, count] of counts)`";
        let mut names = Vec::new();
        self.expect("[")?;
        for close in [",", "]"] {
            let start = self.rest;
            let name = self.name()?;
            if name != "_" && names.contains(&name) {
                self.rest = start;
                return self.error("give the key and the value different names");
            }
            names.push(name);
            if !self.take(close) {
                return self.error(usage);
            }
        }
        Ok(names)
    }

    /// A `Bytes` function that can fail, such as `Bytes.fromHex(text)`. It has
    /// the same guard, reason and fallback as a standard library call.
    pub(super) fn at_bytes_call(&self) -> bool {
        let mut probe = self.look_ahead();
        probe.take("Bytes")
            && probe.take(".")
            && probe.ident().is_ok_and(is_fallible)
            && probe.rest.starts_with('(')
    }

    pub(super) fn bytes_call(&mut self, member: &str, call: String, offset: usize) -> String {
        self.uses.bytes = true;
        self.needs_text = true;
        if is_fallible(member) {
            let required = format!("blasto_bytes_require({call})");
            self.std_result = Some(call);
            return self.mark_operator(offset, required);
        }
        if member.starts_with("to") {
            return self.mark_operator(offset, call);
        }
        call
    }
}

fn is_fallible(member: &str) -> bool {
    matches!(
        member,
        "toString" | "fromHex" | "fromBase64" | "fromBase64Url"
    )
}
