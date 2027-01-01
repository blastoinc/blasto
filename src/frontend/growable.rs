//! Typed JSON reads and local lists. Only the owner has access to list updates.
use super::types::is_open;
use super::{rust_type, scalar_type, Parsed, Parser, Translation};

impl Parser<'_> {
    // A top-level object requires a declared interface. The same field
    // decoder checks objects inside arrays. Never infer a shape from input.
    pub(super) fn json_record(
        &mut self,
        item: &str,
        depth: usize,
        guarded: bool,
    ) -> Parsed<String> {
        if is_open(item) {
            return self.error("JSON.parse needs a type without type parameters");
        }
        if scalar_type(item) || item == "bytes" {
            return self
                .error("give JSON.parse an interface for one object or an array type for a list");
        }
        self.expect("JSON.parse")?;
        self.expect("(")?;
        let text = self.expression(depth)?;
        self.expect(")")?;
        self.needs_text = true;
        self.decodes_json = true;
        let decoder = if guarded {
            "blasto_try_record"
        } else {
            "blasto_json_record"
        };
        Ok(format!("{decoder}::<{}>({text})", rust_type(item, true)))
    }

    // The caller consumed the binding, the postfix array type and '='.
    // Every local owns its contents, including a copy from another array.
    pub(super) fn growable_list(&mut self, item: &str) -> Parsed<String> {
        self.needs_text = true;
        let ty = rust_type(item, true);
        if is_open(item) && self.at_word("JSON.parse") {
            return self.error("JSON.parse needs a type without type parameters");
        }
        if self.take("JSON.parse") {
            self.decodes_json = true;
            self.expect("(")?;
            let text = self.expression(0)?;
            self.expect(")")?;
            return Ok(format!("blasto_json_decode::<{ty}>({text})"));
        }
        let mut probe = self.look_ahead();
        if probe.take("[") && probe.take("]") {
            self.expect("[")?;
            self.expect("]")?;
            return Ok(format!("BlastoList::<{ty}>::new()"));
        }
        self.hint_type(&format!("{item}[]"));
        let value = self.expression(0)?;
        let value = self.nested_view(value);
        Ok(format!("BlastoList::<{ty}>::from_items({value})"))
    }

    // Only a direct JSON read can bind a failure reason. The program-wide
    // decodes_json flag also includes earlier reads and unrelated helpers.
    pub(super) fn guarded_list(&mut self, item: &str, depth: usize) -> Parsed<(String, bool)> {
        self.needs_text = true;
        if is_open(item) && self.at_word("JSON.parse") {
            return self.error("JSON.parse needs a type without type parameters");
        }
        if self.take("JSON.parse") {
            self.decodes_json = true;
            self.expect("(")?;
            let text = self.expression(depth)?;
            self.expect(")")?;
            return Ok((
                format!("blasto_try_decode::<{}>({text})", rust_type(item, true)),
                true,
            ));
        }
        if item != "str" {
            return self.error(
                "use JSON.parse(saved) to read a typed array, or give split the type string[]",
            );
        }
        Ok((
            self.guarded_read(depth, super::expressions::Guard::Split)?,
            false,
        ))
    }

    pub(super) fn list_update(&mut self, output: &mut Translation, indent: &str) -> Parsed<bool> {
        let mut probe = self.look_ahead();
        let Ok(name) = probe.name() else {
            return Ok(false);
        };
        // Without a local receiver, menu.push(...) can name a void helper,
        // including one declared later in the file.
        if !self.bindings.contains(&name) || !probe.rest.starts_with('.') {
            return Ok(false);
        }
        let Ok(path) = probe.qualified_helper(name) else {
            return Ok(false);
        };
        let method = &path[name.len() + 1..];
        if matches!(method, "add" | "delete" | "clear" | "getOrInsert")
            && probe.rest.starts_with('(')
        {
            return self.collection_update(output, indent, name, method);
        }
        if !matches!(method, "push" | "unshift" | "set" | "remove") || !probe.rest.starts_with('(')
        {
            return Ok(false);
        }
        // Existing dotted helpers keep their names and arities. Only the
        // second pass knows whether a later declaration owns this call.
        if method == "unshift" {
            if self.helper_exists(path) {
                return Ok(false);
            }
            if self.signatures.is_none() {
                self.needs_text = true;
                self.expect(path)?;
                self.expect("(")?;
                self.arguments_for(0, Some(path))?;
                self.expect(";")?;
                return Ok(true);
            }
        }
        let line = self.line();
        // #[track_caller] points at the generated method, just after the dot.
        let marker = self
            .operator_marker(self.offset() + name.len() + 1)
            .unwrap_or_default();
        self.bindings.reference(name);
        self.expect(path)?;
        let arguments = self.update_arguments(name, method)?;
        self.expect(";")?;
        output.has_mutation = true;
        output.emit(
            line,
            &format!("{indent}v_{name}.{marker}blasto_{method}({arguments});"),
        );
        Ok(true)
    }

    // Removing an item returns an owned value, and an empty list must
    // take the else branch. Only recognize the complete local call here.
    // A longer expression can start with a namespaced helper of the same name.
    pub(super) fn take_list_end(&mut self) -> Parsed<Option<String>> {
        let mut probe = self.look_ahead();
        let Ok(name) = probe.name() else {
            return Ok(None);
        };
        if !self.bindings.contains(&name) || !probe.take(".") {
            return Ok(None);
        }
        let Ok(method @ ("shift" | "pop")) = probe.ident() else {
            return Ok(None);
        };
        if !probe.take("(") || !probe.take(")") || !probe.rest.starts_with(')') {
            return Ok(None);
        }
        self.bindings.reference(name);
        self.expect(name)?;
        self.expect(".")?;
        self.expect(method)?;
        self.expect("(")?;
        self.expect(")")?;
        self.mutates = true;
        Ok(Some(format!("v_{name}.blasto_{method}()")))
    }

    pub(super) fn starts_guarded_update(&self) -> bool {
        let mut probe = self.look_ahead();
        let Ok(name) = probe.name() else {
            return false;
        };
        if !self.bindings.contains(&name) || !probe.take(".") {
            return false;
        }
        let guarded = match probe.ident() {
            Ok("tryPush" | "trySet" | "tryRemove") => true,
            Ok("tryUnshift") => {
                // A local named html or Math must take precedence over a
                // library lookup even on the first pass. Library namespaces
                // cannot contain user-defined helpers.
                (self.signatures.is_some() || crate::builtins::is_namespace(name))
                    && self.trait_receiver(name).is_none()
                    && !self.helper_exists(&format!("{name}.tryUnshift"))
            }
            _ => false,
        };
        guarded && probe.rest.starts_with('(')
    }

    pub(super) fn guarded_update(&mut self) -> Parsed<String> {
        let name = self.name()?;
        self.expect(".")?;
        let spelling = self.ident()?;
        let method = match spelling {
            "tryPush" => "push",
            "tryUnshift" => "unshift",
            "trySet" => "set",
            "tryRemove" => "remove",
            _ => return self.error("use tryPush, tryUnshift, trySet or tryRemove in a condition"),
        };
        self.bindings.reference(name);
        let arguments = self.update_arguments(name, spelling)?;
        self.handles_failure = true;
        Ok(format!("v_{name}.try_{method}({arguments}).is_ok()"))
    }

    fn update_arguments(&mut self, name: &str, method: &str) -> Parsed<String> {
        let usage = || match method {
            "push" | "tryPush" | "unshift" | "tryUnshift" => {
                format!("use `{name}.{method}(value)` to add one item")
            }
            "set" | "trySet" => format!("use `{name}.{method}(index, value)` to replace one item"),
            "remove" | "tryRemove" => format!("use `{name}.{method}(index)` to remove one item"),
            _ => unreachable!(),
        };
        self.expect("(")?;
        // Only diagnose argument boundaries here. Keep errors inside expressions intact.
        if self.rest.starts_with([',', ')']) {
            return self.error(usage());
        }
        let mut arguments = if matches!(method, "push" | "tryPush" | "unshift" | "tryUnshift") {
            self.item(0, None)?
        } else {
            self.expression(0)?
        };
        if matches!(method, "set" | "trySet") {
            if !self.take(",") || self.rest.starts_with([',', ')']) {
                return self.error(usage());
            }
            arguments.push_str(", ");
            arguments.push_str(&self.item(0, None)?);
        }
        if self.rest.starts_with(',') {
            return self.error(usage());
        }
        self.expect(")")?;
        Ok(arguments)
    }
}

#[cfg(test)]
#[allow(dead_code)]
mod reader_limits {
    // Direct calls avoid OS-specific command line limits on large arguments.
    include!("../lists.rs.template");
    include!("../decode.rs.template");

    #[test]
    fn split_reuses_list_limits_and_keeps_empty_parts() {
        let split = |s: &str| blasto_text_split(s.to_owned(), ",".into());
        assert_eq!(split(",Tea,,").unwrap().items, ["", "Tea", "", ""]);
        assert_eq!(split("").unwrap().items, [""]);
        assert_eq!(split(&",".repeat(1023)).unwrap().len(), 1024);
        assert!(split(&",".repeat(1024)).is_err());
        assert!(blasto_text_split("Tea".into(), String::new()).is_err());
        let exact = "茶".repeat(BLASTO_LIST_TEXT_LIMIT / 3) + "x";
        assert_eq!(split(&exact).unwrap().text_bytes, BLASTO_LIST_TEXT_LIMIT);
        assert!(split(&(exact + "x")).is_err());
    }

    #[test]
    fn rejected_updates_preserve_items_and_utf8_budget() {
        let mut list = BlastoList::new();
        list.try_push("é".repeat(BLASTO_LIST_TEXT_LIMIT / 2 - 1))
            .unwrap();
        list.try_push("ab".to_owned()).unwrap();
        assert_eq!(list.text_bytes, BLASTO_LIST_TEXT_LIMIT);

        assert!(list.try_set(1, "茶".to_owned()).is_err());
        assert!(list.try_set(2, String::new()).is_err());
        assert!(list.try_remove(u32::MAX).is_err());
        assert!(list.try_push("x".to_owned()).is_err());
        assert_eq!(list.len(), 2);
        assert_eq!(list[1], "ab");
        assert_eq!(list.text_bytes, BLASTO_LIST_TEXT_LIMIT);

        list.try_set(1, "x".to_owned()).unwrap();
        list.try_push("y".to_owned()).unwrap();
        list.try_remove(0).unwrap();
        assert_eq!(list.blasto_read(), ["x", "y"]);
        assert_eq!(list.text_bytes, 2);
    }

    #[test]
    fn adding_at_the_front_checks_limits_before_moving_items() {
        let mut list = BlastoList::new();
        list.blasto_push("a".repeat(BLASTO_LIST_TEXT_LIMIT - 3));
        list.blasto_unshift("茶".to_owned());
        assert!(list.try_unshift("é".to_owned()).is_err());
        assert_eq!(list.len(), 2);
        assert_eq!(list.text_bytes, BLASTO_LIST_TEXT_LIMIT);
        assert_eq!(list.blasto_shift().as_deref(), Some("茶"));
        list.try_unshift("é".to_owned()).unwrap();
        assert_eq!(list.text_bytes, BLASTO_LIST_TEXT_LIMIT - 1);
        assert_eq!(list[0], "é");

        let mut queue = BlastoList::new();
        for n in 0..1024 {
            queue.try_unshift(n).unwrap();
        }
        assert!(queue.try_unshift(1024).is_err());
        assert_eq!(queue.blasto_read(), (0..1024).rev().collect::<Vec<u32>>());
        assert_eq!(queue.blasto_pop(), Some(0));
        queue.try_unshift(1024).unwrap();
        assert_eq!(queue[0], 1024);
        assert_eq!(queue[1023], 1);
    }

    #[test]
    fn resetting_a_full_list_restores_both_budgets() {
        let mut list = BlastoList::new();
        for _ in 0..1024 {
            list.try_push("é".repeat(512)).unwrap();
        }
        assert_eq!(list.text_bytes, BLASTO_LIST_TEXT_LIMIT);
        assert!(list.try_push(String::new()).is_err());
        list.blasto_reset_list();
        assert_eq!(list.blasto_pop(), None);
        assert_eq!(list.text_bytes, 0);
        list.blasto_reset_list();
        list.try_push("a".repeat(BLASTO_LIST_TEXT_LIMIT)).unwrap();
        assert!(list.try_push("b".to_owned()).is_err());
        assert_eq!(list.len(), 1);
    }

    #[test]
    fn taking_either_end_releases_only_that_items_byte_budget() {
        let mut list = BlastoList::new();
        list.try_push("茶".to_owned()).unwrap();
        list.try_push("ab".to_owned()).unwrap();
        list.try_push("é".to_owned()).unwrap();
        assert_eq!(list.blasto_shift().as_deref(), Some("茶"));
        assert_eq!(list.text_bytes, 4);
        assert_eq!(list.blasto_pop().as_deref(), Some("é"));
        assert_eq!(list.text_bytes, 2);
        assert_eq!(list.blasto_pop().as_deref(), Some("ab"));
        assert_eq!(list.blasto_pop(), None);
        assert_eq!(list.blasto_shift(), None);
        assert_eq!(list.text_bytes, 0);
        list.try_push("a".repeat(BLASTO_LIST_TEXT_LIMIT)).unwrap();
    }

    #[test]
    fn removal_frees_one_item_at_capacity() {
        let mut list = BlastoList::new();
        for i in 0..1024 {
            list.try_push(i).unwrap();
        }
        assert!(list.try_push(1024).is_err());
        assert!(list.try_remove(1024).is_err());
        assert_eq!(list.len(), 1024);
        list.try_remove(0).unwrap();
        list.try_push(1024).unwrap();
        assert_eq!(list[0], 1);
        assert_eq!(list[1023], 1024);
    }

    #[test]
    fn input_limit_counts_all_utf8_bytes() {
        let value = "é".repeat((1024 * 1024 - 4) / 2);
        let input = format!(r#"["{value}"]"#);
        let list = blasto_json_decode::<String>(input.clone());
        assert_eq!(list[0], value);
        assert_eq!(
            blasto_try_decode::<String>(input.clone()).unwrap()[0],
            value
        );
        assert!(matches!(
            blasto_try_decode::<String>(input.clone() + " "),
            Err(BlastoJsonIssue { limit: true, .. })
        ));
        assert!(std::panic::catch_unwind(|| blasto_json_decode::<String>(input + " ")).is_err());
    }

    #[test]
    fn record_limit_counts_utf8_and_trailing_space_before_decoding() {
        struct Label(String);
        impl BlastoDecode for Label {
            fn decode(r: &mut BlastoReader<'_>) -> BlastoDecoded<Self> {
                let mut label = None;
                r.object(|_, r| {
                    label = Some(r.field("name")?);
                    Ok(())
                })?;
                Ok(Self(label.ok_or("missing name")?))
            }
        }
        let empty = r#"{"name":""}"#;
        let value = "é".repeat((BLASTO_LIST_TEXT_LIMIT - empty.len()) / 2);
        let exact = format!(r#"{{"name":"{value}"}} "#);
        assert_eq!(exact.len(), BLASTO_LIST_TEXT_LIMIT);
        assert_eq!(blasto_json_record::<Label>(exact.clone()).0, value);
        assert_eq!(blasto_try_record::<Label>(exact.clone()).unwrap().0, value);
        let over = exact + " ";
        assert!(matches!(
            blasto_try_record::<Label>(over.clone()),
            Err(BlastoJsonIssue { limit: true, .. })
        ));
        assert!(std::panic::catch_unwind(|| blasto_json_record::<Label>(over)).is_err());
    }

    #[test]
    fn nested_arrays_do_not_recurse() {
        let text = "[".repeat(100_000);
        assert!(matches!(
            blasto_try_decode::<u32>(text),
            Err(BlastoJsonIssue { limit: false, .. })
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::super::{translate, translate_docs};

    #[test]
    fn updates_track_the_arguments_but_are_not_calls_to_user_code() {
        let program = translate_docs(
            r#"function shop.add(n: u32): u32 { return n + 1; }
function shop.push(n: u32): u32 { return n; }
function basket(): u32 {
    let shop: u32[] = [];
    shop.push(shop.add(1));
    shop.set(0, shop[0]);
    shop.push(4);
    shop.remove(1);
    return shop.push(shop[0]);
}
function main(): void { console.log(basket()); }"#,
        )
        .unwrap();
        assert!(program.has_mutation);
        assert_eq!(program.declarations[2].calls, ["shop.add", "shop.push"]);
        assert_eq!(program.lines.len(), program.rust.lines().count());
    }

    #[test]
    fn record_reads_track_calls_and_forward_interfaces_once() {
        let code = translate_docs(
            r#"function read(): u32 {
    const ticket: Ticket = JSON.parse(load());
    if (let copy: Ticket = JSON.parse(save(ticket))) {
        return copy.seat;
    } else (const tooBig) { return tooBig ? 1 : 2; }
}
interface Ticket { seat: u32; }
function load(): string { return '{}'; }
function save(ticket: Ticket): string { return JSON.stringify(ticket); }
function main(): void { console.log(read()); }"#,
        )
        .unwrap();
        assert_eq!(code.declarations[0].calls, ["load", "save"]);
        assert_eq!(
            code.rust
                .matches("blasto_json_record::<Record_Ticket>")
                .count(),
            1
        );
        assert_eq!(
            code.rust
                .matches("blasto_try_record::<Record_Ticket>")
                .count(),
            1
        );
        assert_eq!(code.lines.len(), code.rust.lines().count());
        assert!(crate::replay::require_expression_scope(&code).is_err());
    }

    #[test]
    fn guarded_updates_track_arguments_and_leave_try_available_as_a_name() {
        let program = translate_docs(
            r#"function try(): boolean { return true; }
function shop.set(): u32 { return 0; }
function main(): void {
    let shop: u32[] = [];
    const try = true;
    if (try) { shop.push(1); }
    if (try()) {} else if (shop.trySet(shop.set(), shop[0])) {} else {}
}"#,
        )
        .unwrap();
        assert!(program.has_mutation && program.handles_failure);
        assert!(crate::replay::require_expression_scope(&program).is_err());
        assert_eq!(program.declarations[2].calls, ["try", "shop.set"]);
        assert_eq!(program.lines.len(), program.rust.lines().count());
        assert_eq!(program.rust.matches("v_shop.try_set(").count(), 1);
    }

    #[test]
    fn a_local_list_can_share_a_library_name_when_adding_at_the_front() {
        let program = translate_docs(
            r#"function main(): void {
    const html: string[] = [];
    html.unshift("B");
    if (html.tryUnshift("A")) {} else {}
}"#,
        )
        .unwrap();
        assert!(program.rust.contains("v_html.blasto_unshift("));
        assert!(program.rust.contains("v_html.try_unshift("));
    }

    #[test]
    fn putting_an_item_first_tracks_the_receiver_and_argument_calls() {
        let program = translate_docs(
            r#"function guest(): string { return "Jo"; }
function main(): void {
    const waiting: string[] = [];
    waiting.unshift(guest());
    if (waiting.tryUnshift("Mia")) {} else {}
}"#,
        )
        .unwrap();
        assert!(program.has_mutation && program.handles_failure);
        assert_eq!(program.declarations[1].calls, ["guest"]);
        assert_eq!(program.rust.matches("v_waiting.blasto_unshift(").count(), 1);
        assert_eq!(program.rust.matches("v_waiting.try_unshift(").count(), 1);
        assert_eq!(program.lines.len(), program.rust.lines().count());
    }

    #[test]
    fn guarded_updates_require_a_failure_branch_and_cannot_hide_in_values() {
        for statement in [
            "if (cart.trySet(0)) {} else {}",
            "if (cart.tryRemove(0)) {}",
            "if (false) {} else if (cart.tryPush(1)) {} else if (true) {}",
            "if (cart.tryPush(1);) {} else {}",
        ] {
            let source = format!("function main(): void {{ let cart: u8[] = []; {statement} }}");
            assert!(translate(&source).is_err(), "{statement}");
        }
        let error = translate(
            "function main(): void { const cart: u8[] = []; const result = cart.tryRemove(0) ? 1 : 0; }",
        )
        .unwrap_err();
        assert!(error.message.contains("condition"));
    }

    #[test]
    fn recovery_is_visible_to_agents_and_outside_repair_scope() {
        let program = translate_docs(
            r#"function load(): string { return "[]"; }
function count(): u32 {
    if (const items: string[] = JSON.parse(load())) { return items.length; } else { return 0; }
}
function main(): void { console.log(count()); }"#,
        )
        .unwrap();
        assert!(program.handles_failure);
        assert_eq!(
            program.declarations[1]
                .calls
                .iter()
                .filter(|call| *call == "load")
                .count(),
            1
        );
        assert_eq!(program.lines.len(), program.rust.lines().count());
        assert!(crate::replay::require_expression_scope(&program).is_err());

        let exit = translate(r#"function main(): void { fail("Check the list."); }"#).unwrap();
        assert!(crate::replay::require_expression_scope(&exit).is_err());
        let helper =
            translate("function fail(n: u32): u32 { return n; } function main(): void { console.log(fail(5)); }").unwrap();
        assert!(!helper.handles_failure);
    }

    #[test]
    fn guarded_reads_keep_the_expression_depth_limit() {
        let mut input = r#""[]""#.to_owned();
        for _ in 0..70 {
            input = format!("({input})");
        }
        for binding in ["", " (const big)"] {
            let error = crate::frontend::depth_error(format!(
                "function main(): void {{ if (const x: string[] = JSON.parse({input})) {{}} else{binding} {{}} }}"
            ));
            assert!(error.message.contains("expression too complex"));
        }
    }

    #[test]
    fn invalid_list_declarations_and_updates_are_rejected() {
        for body in [
            "const cart = [];",
            "let cart: string[][][][][][][][][][] = [];",
            "let cart: Missing[] = [];",
            "let cart: string[] = []; cart.push();",
            "let cart: string[] = []; cart.set(0);",
            "let cart: string[] = []; cart.remove(0, 1);",
            "let cart: string[] = []; cart.push(1)",
        ] {
            assert!(
                translate(&format!("function main(): void {{ {body} }}")).is_err(),
                "{body}"
            );
        }
    }
}
