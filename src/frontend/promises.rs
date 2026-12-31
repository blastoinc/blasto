//! A promise is a lazy, single-use Rust future. Keep it local to one async
//! function. The normal Rust borrow and move checks also apply across await.
use super::enums::{after_parentheses, after_space};
use super::{ident_start, Parsed, Parser};

pub(super) struct SavedPromise<'a> {
    pub binding: &'a str,
    pub returns_collection: bool,
}

impl<'a> Parser<'a> {
    pub(super) fn async_helper(&self, name: &str) -> bool {
        self.signatures
            .and_then(|all| all.get(name))
            .is_some_and(|sig| sig.asynchronous)
    }

    pub(super) fn require_await(&mut self, name: &str, offset: usize) -> Parsed<()> {
        if self.async_helper(name) && self.promise_at != Some(offset) {
            self.rest = &self.source[offset..];
            return self.error(format!(
                "use `await {name}(...)` or save the promise with const in an async function"
            ));
        }
        Ok(())
    }

    pub(super) fn pending_binding(&self, name: &str) -> bool {
        self.saved_promise(name).is_some()
    }

    fn saved_promise(&self, name: &str) -> Option<&SavedPromise<'a>> {
        if self.promises.is_empty() {
            return None;
        }
        let binding = self.bindings.iter().rev().find(|&&bound| bound == name)?;
        self.promises
            .iter()
            .rev()
            .find(|p| std::ptr::eq(p.binding, *binding))
    }

    // Only a whole initializer receives the helper's collection ownership.
    // A following property or operator may produce an entirely different type.
    pub(super) fn awaits_collection(&self) -> bool {
        if !self.starts_await() {
            return false;
        }
        let mut operand = self.look_ahead();
        operand.take("await");
        if let Some((name, arguments)) = operand.helper_call_start() {
            let collection = if let Some(sig) = self.signatures.and_then(|all| all.get(name)) {
                sig.asynchronous && sig.returns_collection
            } else {
                name == "Promise.all" && !self.bindings.contains(&"Promise")
            };
            return collection
                && after_parentheses(arguments).is_some_and(|tail| tail.starts_with(';'));
        }
        operand.name().is_ok_and(|name| {
            operand.rest.starts_with(';')
                && self
                    .saved_promise(name)
                    .is_some_and(|p| p.returns_collection)
        })
    }

    pub(super) fn starts_promise(&self) -> bool {
        if !self.in_async || self.signatures.is_none() {
            return false;
        }
        let Some((name, arguments)) = self.helper_call_start() else {
            return false;
        };
        self.async_helper(name)
            && self.local_function(name).is_none()
            && after_parentheses(arguments).is_some_and(|rest| rest.starts_with(';'))
    }

    // Mark only this exact call. An async call inside an argument needs
    // its own await, even when the surrounding call is awaited.
    pub(super) fn promise_call(&mut self, depth: usize) -> Parsed<String> {
        let outer = self.promise_at.replace(self.offset());
        let value = self.primary(depth)?;
        self.promise_at = outer;
        Ok(value)
    }

    // Preserve await, await(x) and await.field as ordinary names.
    pub(super) fn starts_await(&self) -> bool {
        self.at_word("await") && after_space(&self.rest[5..]).starts_with(ident_start)
    }

    pub(super) fn awaited(&mut self, depth: usize) -> Parsed<String> {
        if !self.in_async && !self.in_test {
            return self.error("use await in an async function or a test");
        }
        self.needs_text = true;
        self.expect("await")?;
        // A user helper named Promise.all still wins. Read the ordinary
        // call on the first pass so forward declarations also work.
        let pair = self.at_word("Promise.all") && !self.bindings.contains(&"Promise");
        if pair {
            self.nest();
        }
        let value = if pair && self.signatures.is_some() && !self.helper_exists("Promise.all") {
            self.awaited_pair(depth)?
        } else {
            self.promise_operand(depth)?
        };
        Ok(if self.in_test {
            format!("blasto_wait({value})")
        } else {
            format!("({value}).await")
        })
    }

    fn awaited_pair(&mut self, depth: usize) -> Parsed<String> {
        let usage =
            "give Promise.all two promises in a list, as in await Promise.all([left, right])";
        self.expect("Promise.all")?;
        self.expect("(")?;
        if !self.take("[") || self.rest.starts_with(']') {
            return self.error(usage);
        }
        let left = self.promise_operand(depth + 1)?;
        if !self.take(",") || self.rest.starts_with(']') {
            return self.error(usage);
        }
        let right = self.promise_operand(depth + 1)?;
        self.take(",");
        if !self.take("]") {
            return self.error(usage);
        }
        self.take(",");
        self.expect(")")?;
        Ok(format!("blasto_join({left}, {right})"))
    }

    fn promise_operand(&mut self, depth: usize) -> Parsed<String> {
        if let Some((name, _)) = self.helper_call_start() {
            if self.signatures.is_some()
                && (!self.async_helper(name) || self.local_function(name).is_some())
            {
                return self.error("await an async helper call or a saved promise");
            }
            self.promise_call(depth)
        } else {
            let start = self.rest;
            let name = self.name()?;
            if self.signatures.is_some() && !self.pending_binding(name) {
                self.rest = start;
                return self.error("await an async helper call or a saved promise");
            }
            self.bindings.reference(name);
            Ok(format!("v_{name}"))
        }
    }

    pub(super) fn cancel_promise(&mut self) -> Parsed<Option<String>> {
        if !self.in_async {
            return Ok(None);
        }
        let mut probe = self.look_ahead();
        let Ok(name) = probe.name() else {
            return Ok(None);
        };
        if !probe.take(".") || !probe.take("cancel") || !probe.take("(") || !probe.take(")") {
            return Ok(None);
        }
        // The first pass does not yet know which calls create promises.
        // On the second pass, leave ordinary qualified helpers untouched.
        if !self.bindings.contains(&name)
            || self.signatures.is_some() && !self.pending_binding(name)
        {
            return Ok(None);
        }
        self.name()?;
        self.expect(".")?;
        self.expect("cancel")?;
        self.expect("(")?;
        self.expect(")")?;
        self.expect(";")?;
        self.bindings.reference(name);
        Ok(Some(format!("std::mem::drop(v_{name});")))
    }
}
