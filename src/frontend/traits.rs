//! A private trait is a compile-time contract, never a stored value.
//! Methods use ordinary checked helpers so coverage and loop limits still apply.
use super::{
    public_type, rust_helper, rust_type, scalar_or_list, Mode, Parsed, Parser, Place, Translation,
};

#[derive(Debug)]
pub(crate) struct Trait {
    pub name: String,
    pub name_offset: usize,
    pub line: usize,
    // Source maps keep written extends and implements names separate from calls.
    pub uses: Vec<usize>,
    pub implementations: Vec<std::ops::Range<usize>>,
    pub methods: Vec<Method>,
}

#[derive(Debug)]
pub(crate) struct Method {
    pub name: String,
    pub name_offset: usize,
    pub calls: Vec<usize>,
    inputs: Vec<(String, String)>,
    result: String,
}

// Use the same argument conventions as the implementing helper.
enum Passing {
    Value,
    List,
    Borrow,
}

fn passing(ty: &str) -> Passing {
    if ty.ends_with("[]") {
        Passing::List
    } else if super::types::is_borrowed(ty) {
        Passing::Borrow
    } else {
        Passing::Value
    }
}

impl Method {
    fn parameters(&self) -> Vec<String> {
        self.inputs
            .iter()
            .map(|(name, ty)| format!("{name}: {}", public_type(ty)))
            .collect()
    }

    fn implementation(&self, record: &str) -> String {
        let mut receiver = "item".to_owned();
        while self.inputs.iter().any(|(name, _)| name == &receiver) {
            receiver.push('_');
        }
        let mut params = vec![format!("{receiver}: {record}")];
        params.extend(self.parameters());
        format!(
            "function {record}.{}({}): {}",
            self.name,
            params.join(", "),
            public_type(&self.result)
        )
    }

    fn rust_signature(&self) -> String {
        let mut params = vec!["&self".to_owned()];
        params.extend(self.inputs.iter().map(|(name, ty)| match passing(ty) {
            Passing::List => format!(
                "v_{name}: &[{}]",
                rust_type(ty.trim_end_matches("[]"), true)
            ),
            Passing::Borrow => format!("v_{name}: &{}", rust_type(ty, true)),
            Passing::Value => format!("v_{name}: {}", rust_type(ty, true)),
        }));
        format!(
            "fn method_{}({}) -> {}",
            self.name,
            params.join(", "),
            rust_type(&self.result, true)
        )
    }
}

impl Trait {
    pub fn signatures(&self) -> Vec<String> {
        self.methods
            .iter()
            .map(|m| {
                format!(
                    "{}({}): {}",
                    m.name,
                    m.parameters().join(", "),
                    public_type(&m.result)
                )
            })
            .collect()
    }
}

impl<'a> Parser<'a> {
    pub(super) fn has_trait(&self, name: &str) -> bool {
        self.traits.iter().any(|contract| contract.name == name)
    }

    pub(super) fn trait_value(&self, ty: &str) -> bool {
        if scalar_or_list(ty) {
            return true;
        }
        // Discovery records forward implementations. Only the second pass
        // knows if a declaration shadows one of the built-in choices.
        let Some((name, _)) = ty.strip_suffix('>').and_then(|s| s.split_once('<')) else {
            return false;
        };
        matches!(name, "Option" | "Result") && (!self.owned || self.outcome(name).is_some())
    }

    pub(super) fn trait_declaration(
        &mut self,
        output: &mut Translation,
        doc_tests: bool,
    ) -> Parsed<()> {
        if self.in_library() || self.traits.len() == 16 {
            return self.error("declare up to 16 private traits in the entry file");
        }
        let line = self.line();
        if doc_tests
            && self
                .doc_lines(self.offset(), line)
                .into_iter()
                .any(|comment| super::doc_directive(comment).is_some())
        {
            return self.error("put `/// test` directly above a helper function");
        }
        self.expect("trait")?;
        let name_offset = self.offset();
        let name = self.name()?;
        if !name.as_bytes()[0].is_ascii_uppercase()
            || matches!(name, "Map" | "Set" | "Option" | "Result")
        {
            return self.error("choose a new uppercase trait name, as in Shipping");
        }
        if self.has_trait(name)
            || self.record_types.iter().any(|r| r.name == name)
            || self.enum_types.iter().any(|e| e.name == name)
        {
            return self.error(format!("duplicate type name `{name}`"));
        }
        self.needs_text = true;
        self.type_params.clear();
        self.expect("{")?;
        let mut methods = Vec::<Method>::new();
        output.emit(line, "#[allow(non_camel_case_types)]");
        output.emit(line, &format!(r#"#[diagnostic::on_unimplemented(message = "expected an interface that implements {name}")]"#));
        output.emit(line, &format!("trait BlastoTrait_{name} {{"));
        loop {
            if methods.len() == 8 || self.rest.starts_with('}') {
                return self.error("declare one to eight methods in a trait");
            }
            let name_offset = self.offset();
            let method = self.name()?;
            // Bound calls resolve first. Keep existing traits that used these
            // names before the collection methods were added.
            if crate::builtins::is_method(method)
                || (!matches!(method, "clear" | "getOrInsert")
                    && super::collections::binary_set_method(method).is_none()
                    && super::collections::is_collection_method(method))
            {
                return self.error(format!(
                    "choose a method name other than the built-in `{method}`"
                ));
            }
            if methods.iter().any(|m| m.name == method) {
                return self.error(format!("duplicate method `{method}` in `{name}`"));
            }
            let (names, types) = self.named_parameters("trait method")?;
            if !types.iter().all(|ty| self.trait_value(ty)) {
                return self.error("a trait method takes scalar values, lists of scalar values, Option<T> or Result<T, E>");
            }
            self.expect(":")?;
            let ty = self.ty(Place::Item)?;
            if !self.trait_value(&ty) {
                return self.error("a trait method must return a scalar value, a list of scalar values, Option<T> or Result<T, E>");
            }
            self.expect(";")?;
            let method = Method {
                name: method.to_owned(),
                name_offset,
                calls: Vec::new(),
                inputs: names.into_iter().map(str::to_owned).zip(types).collect(),
                result: ty.into_owned(),
            };
            output.emit(line, &format!("    {};", method.rust_signature()));
            methods.push(method);
            if self.take("}") {
                break;
            }
        }
        output.emit(line, "}");
        self.traits.push(Trait {
            name: name.to_owned(),
            name_offset,
            line,
            uses: Vec::new(),
            implementations: Vec::new(),
            methods,
        });
        Ok(())
    }

    pub(super) fn implement_trait(
        &mut self,
        output: &mut Translation,
        record: &str,
        line: usize,
        exported: bool,
    ) -> Parsed<Option<String>> {
        if !self.at_word("implements") {
            return Ok(None);
        }
        if exported || self.in_library() || !self.type_params.is_empty() {
            return self.error("implement a trait on a private interface without type parameters in the entry file");
        }
        self.expect("implements")?;
        let at = self.offset();
        let name = self.name()?;
        let Some(contract) = self.traits.iter_mut().find(|t| t.name == name) else {
            return self.error(format!("declare trait `{name}` before implementing it"));
        };
        output.emit(
            line,
            &format!("impl BlastoTrait_{name} for Record_{record} {{"),
        );
        if self.bindings.tracking() {
            contract.uses.push(at);
            if let Some(start) = super::bindings::offset(self.source, record) {
                contract.implementations.push(start..start + record.len());
            }
        }
        for method in &contract.methods {
            let helper = format!("{record}.{}", method.name);
            if let Some(all) = self.signatures {
                let signature = all.get(&helper).and_then(|s| s.method.as_ref());
                let expected = std::iter::once(record.into())
                    .chain(method.inputs.iter().map(|(_, ty)| public_type(ty)));
                if !signature.is_some_and(|(params, result)| {
                    result == &method.result && expected.eq(params.iter().map(String::as_str))
                }) {
                    let signature = method.implementation(record);
                    return self.error(format!("to implement {name}, define {signature}"));
                }
            }
            let mut args = vec!["self".to_owned()];
            args.extend(method.inputs.iter().map(|(name, _)| format!("v_{name}")));
            output.emit(
                line,
                &format!(
                    "    {} {{ {}({}) }}",
                    method.rust_signature(),
                    rust_helper(&helper),
                    args.join(", ")
                ),
            );
        }
        output.emit(line, "}");
        Ok(Some(name.to_owned()))
    }

    // Only a parameter with a written trait bound has instance methods.
    // A dotted namespace elsewhere keeps its ordinary meaning.
    pub(super) fn trait_receiver(&self, receiver: &str) -> Option<&'a str> {
        if self.receivers.is_empty() {
            return None;
        }
        // Each binding is its declaration's source slice. A local, loop
        // variable or arrow parameter can hide a receiver of the same name.
        let binding = self
            .bindings
            .iter()
            .rev()
            .find(|&&bound| bound == receiver)?;
        self.receivers
            .iter()
            .find(|(param, _)| std::ptr::eq(*param, *binding))
            .map(|&(_, name)| name)
    }

    pub(super) fn trait_call(
        &mut self,
        receiver: &str,
        receiver_start: usize,
        method: &str,
        depth: usize,
    ) -> Parsed<Option<String>> {
        let Some(name) = self.trait_receiver(receiver) else {
            return Ok(None);
        };
        let Some(signature) = self
            .traits
            .iter_mut()
            .find(|t| t.name == name)
            .and_then(|t| t.methods.iter_mut().find(|m| m.name == method))
        else {
            return Ok(None);
        };
        // Keep the exact member token, including after whitespace or comments.
        if self.bindings.tracking() {
            if let Some(at) = super::bindings::offset(self.source, method) {
                signature.calls.push(at);
            }
        }
        let returns_list = signature.result.ends_with("[]");
        let modes: Vec<_> = signature.inputs.iter().map(|(_, ty)| passing(ty)).collect();
        self.expect(".")?;
        let start = self.rest;
        self.name()?;
        self.expect("(")?;
        let inputs = self.call_arguments(depth)?;
        let arity = modes.len();
        if inputs.len() != arity {
            self.rest = start;
            let noun = if arity == 1 { "argument" } else { "arguments" };
            return self.error(format!("{name}.{method} expects {arity} {noun}"));
        }
        if returns_list {
            // Only the whole call owns a list. A later .length or index reads a value.
            self.fresh_collection = Some(receiver_start..self.token_end);
        }
        self.bindings.reference(receiver);
        if self.mode == Mode::Documentation {
            // The static graph includes every possible target. Test coverage
            // still counts only the helper actually selected at each call.
            for record in self.record_types {
                if record.implements.as_deref() == Some(name) {
                    self.calls.push(format!("{}.{method}", record.name));
                }
            }
        }
        let mut args = vec![format!("&v_{receiver}")];
        args.extend(
            inputs
                .into_iter()
                .zip(modes)
                .map(|((value, source), mode)| match mode {
                    Passing::List => self.list_argument(value),
                    Passing::Borrow => Self::record_argument(value, source),
                    Passing::Value => value,
                }),
        );
        Ok(Some(format!(
            "BlastoTrait_{name}::method_{method}({})",
            args.join(", ")
        )))
    }
}
