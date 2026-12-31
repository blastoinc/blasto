//! Each task owns one argument. A local handle can only be read by joining it.
use super::{rust_helper, Parsed, Parser};

impl<'a> Parser<'a> {
    pub(super) fn starts_task(&self) -> bool {
        self.at_word("Task.spawn")
            && self.signatures.is_some()
            && !self.bindings.contains(&"Task")
            && !self.helper_exists("Task.spawn")
    }

    pub(super) fn task_binding(&self, name: &str) -> bool {
        !self.tasks.is_empty()
            && self
                .bindings
                .iter()
                .rev()
                .find(|&&n| n == name)
                .is_some_and(|binding| self.tasks.iter().any(|&job| std::ptr::eq(job, *binding)))
    }

    pub(super) fn spawn_task(&mut self, binding: &'a str) -> Parsed<String> {
        let offset = self.offset();
        self.task_start.get_or_insert(offset);
        self.expect("Task.spawn")?;
        self.expect("(")?;
        let start = self.rest;
        let helper_offset = self.offset();
        let name = self.name()?;
        if self.bindings.contains(&name)
            || !self
                .signatures
                .and_then(|all| all.get(name))
                .is_some_and(|sig| sig.task_compatible)
        {
            self.rest = start;
            return self.error("Task.spawn needs a named synchronous helper with one scalar input and a scalar result");
        }
        self.note_helper(name, helper_offset);
        self.expect(",")?;
        let input = self.expression(0)?;
        self.take(",");
        self.expect(")")?;
        self.tasks.push(binding);
        Ok(format!(
            "let v_{binding} = blasto_spawn({}, {input});",
            rust_helper(name)
        ))
    }

    pub(super) fn join_task(&mut self) -> Parsed<String> {
        let start = self.rest;
        let name = self.name()?;
        if !self.task_binding(name) {
            self.rest = start;
            return self.error("Task.join needs a local task from Task.spawn");
        }
        self.take(",");
        self.expect(")")?;
        self.bindings.reference(name);
        Ok(format!("v_{name}.join()"))
    }
}
