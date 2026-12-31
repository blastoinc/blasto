//! Typed local arrows and callback parameters share the same call rules.
//! A helper only borrows the callback for the duration of the call.
use super::enums::after_parentheses;
use super::{rust_type, Parsed, Parser, Place};

#[derive(Clone)]
pub(super) struct LocalFunction<'a> {
    pub(super) name: &'a str,
    pub params: Vec<String>,
    pub result: String,
}

impl LocalFunction<'_> {
    fn rust_callable(&self) -> String {
        let inputs = self
            .params
            .iter()
            .map(|ty| rust_type(ty, true))
            .collect::<Vec<_>>()
            .join(", ");
        let result = rust_type(&self.result, true);
        format!("dyn Fn({inputs}) -> {result} + Sync")
    }

    pub(super) fn rust_parameter(&self) -> String {
        format!("v_{}: &({})", self.name, self.rust_callable())
    }

    pub(super) fn rust_result(&self) -> String {
        // No references to the factory's inputs or locals may escape.
        format!("Box<{} + 'static>", self.rust_callable())
    }
}

impl<'a> Parser<'a> {
    pub(super) fn at_local_function(&self) -> bool {
        after_parentheses(self.rest)
            .is_some_and(|tail| tail.starts_with(':') || tail.starts_with("=>"))
    }

    pub(super) fn local_function(&self, name: &str) -> Option<&LocalFunction<'a>> {
        if self.closures.is_empty() {
            return None;
        }
        // Each binding is its own source slice. Check the innermost binding
        // so a loop variable or an arrow argument can hide an outer closure.
        let binding = self.bindings.iter().rev().find(|&&bound| bound == name)?;
        self.closures
            .iter()
            .rev()
            .find(|f| std::ptr::eq(f.name, *binding))
    }

    pub(super) fn named_parameters(&mut self, kind: &str) -> Parsed<(Vec<&'a str>, Vec<String>)> {
        self.needs_text = true;
        self.expect("(")?;
        let mut names = Vec::new();
        let mut seen = std::collections::HashSet::new();
        let mut params = Vec::new();
        while !self.take(")") {
            let param = self.name()?;
            if !seen.insert(param) {
                return self.error(format!("give each {kind} parameter a different name"));
            }
            names.push(param);
            self.expect(":")?;
            params.push(self.ty(Place::Item)?.into_owned());
            if self.take(")") {
                break;
            }
            self.expect(",")?;
        }
        Ok((names, params))
    }

    pub(super) fn callback_parameter(
        &mut self,
        name: &'a str,
    ) -> Parsed<(String, LocalFunction<'a>)> {
        let (names, params) = self.named_parameters("callback")?;
        self.expect("=>")?;
        if self.at_word("void") {
            return self.error("a callback must return a value");
        }
        let result = self.ty(Place::Item)?.into_owned();
        let inputs = names
            .iter()
            .zip(&params)
            .map(|(input, ty)| format!("{input}: {ty}"))
            .collect::<Vec<_>>()
            .join(", ");
        Ok((
            format!("({inputs}) => {result}"),
            LocalFunction {
                name,
                params,
                result,
            },
        ))
    }

    pub(super) fn local_arrow(&mut self, name: &'a str) -> Parsed<String> {
        let (arrow, function) = self.typed_arrow(name)?;
        self.closures.push(function);
        Ok(format!("let v_{name} = &{arrow};"))
    }

    pub(super) fn returned_arrow(&mut self) -> Parsed<String> {
        if !self.at_local_function() {
            return self.error("return a typed arrow, as in `return (n: u32): u32 => n + fee;`");
        }
        let (arrow, _) = self.typed_arrow("")?;
        Ok(format!("Box::new(move {arrow})"))
    }

    fn typed_arrow(&mut self, name: &'a str) -> Parsed<(String, LocalFunction<'a>)> {
        let (names, params) = self.named_parameters("callback")?;
        if !self.take(":") {
            return self
                .error("give the arrow a result type, as in `(price: u32): u32 => price + fee`");
        }
        let result = self.ty(Place::Item)?.into_owned();
        self.expect("=>")?;

        let outer = self.bindings.len();
        self.bindings.extend_variables(names.iter().copied());
        let braced = self.take("{");
        if braced {
            self.expect("return")?;
        }
        let mutated = std::mem::take(&mut self.mutates);
        let body = self.return_expression(&result)?;
        if self.mutates {
            return self.error("a local arrow cannot change a captured collection");
        }
        self.mutates = mutated;
        if braced {
            self.take(";");
            self.expect("}")?;
        }
        self.bindings.truncate(outer);

        let inputs = names
            .iter()
            .zip(&params)
            .map(|(param, ty)| format!("v_{param}: {}", rust_type(ty, true)))
            .collect::<Vec<_>>()
            .join(", ");
        let output = rust_type(&result, true);
        let code = format!("|{inputs}| -> {output} {{ {body} }}");
        Ok((
            code,
            LocalFunction {
                name,
                params,
                result,
            },
        ))
    }

    pub(super) fn call_local(
        &mut self,
        name: &str,
        start: &'a str,
        depth: usize,
        params: &[String],
    ) -> Parsed<String> {
        self.expect("(")?;
        let count = params.len();
        let mut args = Vec::new();
        while !self.take(")") {
            let hint = params.get(args.len()).map(String::as_str);
            args.push(self.item(depth + 1, hint)?);
            if self.take(")") {
                break;
            }
            self.expect(",")?;
        }
        if count != args.len() {
            self.rest = start;
            let unit = if count == 1 { "argument" } else { "arguments" };
            return self.error(format!("`{name}` expects {count} {unit}"));
        }
        self.bindings.reference(name);
        Ok(format!("v_{name}({})", args.join(", ")))
    }
}

#[cfg(test)]
mod tests {
    use crate::frontend::translate_docs;

    #[test]
    fn calls_in_a_local_arrow_preserve_helper_dependencies_and_scopes() {
        let code = translate_docs(
            r#"
function scale(n: u32): u32 { return n * 2; }
function main(): void {
    const prices = [2, 3];
    if (true) {
        const scale = (x: u32): u32 => add(x);
        console.log(prices.map(scale).length, scale(4));
        const original = prices.map(scale => scale);
    }
    console.log(prices.map(scale).length, scale(4));
}
function add(x: u32): u32 { return x + 1; }
"#,
        )
        .unwrap();
        assert_eq!(code.declarations[1].calls, ["add", "scale", "scale"]);
        assert!(code.rust.contains("v_scale(4)"));
        assert!(code.rust.contains("f_scale(4)"));
        assert_eq!(code.rust.lines().count(), code.lines.len());
    }

    #[test]
    fn local_arrow_errors_stay_at_the_bad_argument_or_binding() {
        for (statement, message) in [
            ("const f = (x: u32, x: u32): u32 => x;", "different name"),
            ("const f = (x: u32) => x;", "result type"),
            ("const g = f;", "callback"),
            ("console.log(f());", "expects 1 argument"),
            ("const a = [2].map(f(3));", "callback"),
            ("const a = [2].map(f => [1].map(f));", "local value"),
        ] {
            let initial = if statement.starts_with("const f") {
                ""
            } else {
                "const f = (x: u32): u32 => x;"
            };
            let source = format!("function main(): void {{\n{initial}\n{statement}\n}}");
            let error = translate_docs(&source).unwrap_err();
            assert_eq!(error.line, 3, "{statement}");
            assert!(error.message.contains(message), "{statement}: {error:?}");
        }
    }
}
