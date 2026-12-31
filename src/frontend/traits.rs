//! A private trait is a compile-time contract, never a stored value.
//! Methods use ordinary checked helpers so coverage and loop limits still apply.
use super::{
    public_type, rust_helper, rust_type, scalar_type, Mode, Parsed, Parser, Place, Translation,
};

#[derive(Debug)]
pub(crate) struct Trait {
    pub name: String,
    pub line: usize,
    methods: Vec<(String, String)>,
}

impl Trait {
    pub fn signatures(&self) -> Vec<String> {
        self.methods
            .iter()
            .map(|(method, result)| format!("{method}(): {}", public_type(result)))
            .collect()
    }
}

impl<'a> Parser<'a> {
    pub(super) fn has_trait(&self, name: &str) -> bool {
        self.traits.iter().any(|contract| contract.name == name)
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
        let mut methods = Vec::new();
        output.emit(line, "#[allow(non_camel_case_types)]");
        output.emit(line, &format!(r#"#[diagnostic::on_unimplemented(message = "expected an interface that implements {name}")]"#));
        output.emit(line, &format!("trait BlastoTrait_{name} {{"));
        loop {
            if methods.len() == 8 || self.rest.starts_with('}') {
                return self.error("declare one to eight methods in a trait");
            }
            let method = self.name()?;
            if crate::builtins::is_method(method)
                || super::collections::is_collection_method(method)
            {
                return self.error(format!(
                    "choose a method name other than the built-in `{method}`"
                ));
            }
            if methods.iter().any(|(m, _)| *m == method) {
                return self.error(format!("duplicate method `{method}` in `{name}`"));
            }
            self.expect("(")?;
            self.expect(")")?;
            self.expect(":")?;
            let ty = self.ty(Place::Input)?;
            if !scalar_type(&ty) {
                return self.error("a trait method must return a scalar value");
            }
            self.expect(";")?;
            output.emit(
                line,
                &format!("    fn method_{method}(&self) -> {};", rust_type(&ty, true)),
            );
            methods.push((method.to_owned(), ty.into_owned()));
            if self.take("}") {
                break;
            }
        }
        output.emit(line, "}");
        self.traits.push(Trait {
            name: name.to_owned(),
            line,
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
        let name = self.name()?;
        let Some(contract) = self.traits.iter().find(|t| t.name == name) else {
            return self.error(format!("declare trait `{name}` before implementing it"));
        };
        output.emit(
            line,
            &format!("impl BlastoTrait_{name} for Record_{record} {{"),
        );
        for (method, ty) in &contract.methods {
            let helper = format!("{record}.{method}");
            if let Some(all) = self.signatures {
                let signature = all.get(&helper).and_then(|s| s.method.as_ref());
                if !signature.is_some_and(|(param, result)| param == record && result == ty) {
                    return self.error(format!(
                        "to implement {name}, define function {helper}(item: {record}): {}",
                        public_type(ty)
                    ));
                }
            }
            output.emit(
                line,
                &format!(
                    "    fn method_{method}(&self) -> {} {{ {}(self) }}",
                    rust_type(ty, true),
                    rust_helper(&helper)
                ),
            );
        }
        output.emit(line, "}");
        Ok(Some(name.to_owned()))
    }

    // Only a parameter with a written trait bound has instance methods.
    // A dotted namespace elsewhere keeps its ordinary meaning.
    pub(super) fn trait_call(&mut self, receiver: &str, method: &str) -> Parsed<Option<String>> {
        if self.receivers.is_empty() {
            return Ok(None);
        }
        // Each binding is its declaration's source slice. A local, loop
        // variable or arrow parameter can hide a receiver of the same name.
        let Some(binding) = self.bindings.iter().rev().find(|&&bound| bound == receiver) else {
            return Ok(None);
        };
        let Some(&(_, name)) = self
            .receivers
            .iter()
            .find(|(param, _)| std::ptr::eq(*param, *binding))
        else {
            return Ok(None);
        };
        if !self
            .traits
            .iter()
            .any(|t| t.name == name && t.methods.iter().any(|(m, _)| *m == method))
        {
            return Ok(None);
        }
        self.expect(".")?;
        self.name()?;
        self.expect("(")?;
        self.expect(")")?;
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
        Ok(Some(format!(
            "BlastoTrait_{name}::method_{method}(&v_{receiver})"
        )))
    }
}
