//! The two built-in choices use the same checked patterns and tagged JSON
//! as source enums. Resolve them after discovery so existing declarations win.
use super::enums::{Enum, Variant};
use super::{Parser, Translation};
use std::sync::LazyLock;

fn choice(name: &str, params: &'static [&'static str], cases: &[(&str, &str, &str)]) -> Enum {
    Enum {
        name: name.into(),
        line: 1,
        exported: false,
        record_union: false,
        params,
        variants: cases
            .iter()
            .map(|&(name, field, ty)| Variant {
                name: name.into(),
                fields: if field.is_empty() {
                    Vec::new()
                } else {
                    vec![(field.into(), ty.into())]
                },
            })
            .collect(),
    }
}

static OPTION: LazyLock<Enum> = LazyLock::new(|| {
    choice(
        "Option",
        &["T"],
        &[("Some", "value", "T"), ("None", "", "")],
    )
});
static RESULT: LazyLock<Enum> = LazyLock::new(|| {
    choice(
        "Result",
        &["T", "E"],
        &[("Ok", "value", "T"), ("Err", "error", "E")],
    )
});

impl Parser<'_> {
    pub(super) fn outcome(&self, name: &str) -> Option<&'static Enum> {
        if !self.owned
            || !matches!(name, "Option" | "Result")
            || self.record_types.iter().any(|r| r.name == name)
            || self.enum_types.iter().any(|e| e.name == name)
        {
            return None;
        }
        Some(if name == "Option" { &OPTION } else { &RESULT })
    }

    pub(super) fn emit_outcomes(&self, output: &mut Translation) {
        for (used, choice) in [(self.uses.option, &*OPTION), (self.uses.result, &*RESULT)] {
            if !used {
                continue;
            }
            let start = output.lines.len();
            choice.emit_outcome(output);
            if self.encodes_json {
                choice.emit_json(output);
            }
            if self.decodes_json {
                choice.emit_decoder(output);
            }
            output.keep_from(start);
        }
    }
}

impl Enum {
    pub(super) fn implementation(&self, interface: &str) -> String {
        if self.params.is_empty() {
            return format!("impl {interface} for Record_{} {{", self.name);
        }
        let bounds = self
            .params
            .iter()
            .map(|p| format!("{p}: {interface}"))
            .collect::<Vec<_>>();
        format!(
            "impl<{}> {interface} for Record_{}<{}> {{",
            bounds.join(", "),
            self.name,
            self.params.join(", ")
        )
    }

    fn emit_outcome(&self, output: &mut Translation) {
        output.emit(1, "#[allow(non_camel_case_types)]");
        output.emit(1, "#[derive(Clone, Debug, PartialEq)]");
        output.emit(
            1,
            &format!("enum Record_{}<{}> {{", self.name, self.params.join(", ")),
        );
        for variant in &self.variants {
            let name = &variant.name;
            if let Some((_, ty)) = variant.fields.first() {
                output.emit(1, &format!("    {name}({ty}),"));
            } else {
                output.emit(1, &format!("    {name},"));
            }
        }
        output.emit(1, "}");
        self.emit_size(output);
    }
}
