//! A flat table keeps shared subtypes small. Include only records reachable
//! from the selected signatures, even if the file exports other interfaces.
use crate::backend::{quoted, Failure};
use crate::frontend::{Declaration, Record, Translation};
use std::collections::BTreeMap;

pub(super) fn scalar(ty: &str) -> bool {
    matches!(ty, "string" | "boolean" | "float") || crate::frontend::INTEGERS.contains(&ty)
}

pub(super) fn ts_type(ty: &str) -> String {
    if let Some(item) = ty.strip_suffix("[]") {
        return format!("ReadonlyArray<{}>", ts_type(item));
    }
    if super::callback(ty) {
        return "(value: number) => number".into();
    }
    match ty {
        "string" | "boolean" => ty.to_owned(),
        "i64" | "u64" => "bigint".into(),
        _ if scalar(ty) => "number".into(),
        _ => format!("BlastoRecord_{ty}"),
    }
}

#[derive(Default)]
pub(super) struct Schema<'a>(BTreeMap<&'a str, &'a Record>);

impl<'a> Schema<'a> {
    pub fn include(
        &mut self,
        code: &'a Translation,
        helper: &'a Declaration,
    ) -> Result<(), Failure> {
        let mut pending: Vec<_> = helper
            .parameter_types
            .iter()
            .chain(&helper.result_type)
            .filter(|ty| !scalar(ty) && !super::callback(ty))
            .map(String::as_str)
            .collect();
        while let Some(ty) = pending.pop() {
            let name = ty.trim_end_matches("[]");
            if matches!(name, "u64" | "i64") {
                return Err(Failure::new("browser", "pass a 64-bit integer separately as a BigInt. Inside a browser record or list, use text to preserve all digits"));
            }
            if scalar(name) || self.0.contains_key(name) {
                continue;
            }
            let record = code.records.iter().find(|r| r.name == name && r.params.is_empty())
                .ok_or_else(|| Failure::new("browser", format!("unsupported browser type `{ty}`. Use numbers, strings, booleans, plain records or lists")))?;
            self.0.insert(&record.name, record);
            pending.extend(record.fields.iter().map(|(_, ty)| ty.as_str()));
        }
        Ok(())
    }

    pub fn declarations(&self) -> String {
        let mut types = String::new();
        for record in self.0.values() {
            types.push_str(&format!("interface {} {{\n", ts_type(&record.name)));
            for (key, ty) in &record.fields {
                let marker = if record.optional.contains(key) {
                    "?"
                } else {
                    ""
                };
                let suffix = if record.nullable.contains(key) {
                    " | null"
                } else {
                    ""
                };
                types.push_str(&format!(
                    "  readonly {}{marker}: {}{suffix};\n",
                    quoted(key),
                    ts_type(ty)
                ));
            }
            types.push_str("}\n\n");
        }
        types
    }

    pub fn metadata(&self, mut signature: String) -> String {
        if !self.0.is_empty() {
            let records: BTreeMap<_, _> =
                self.0.iter().map(|(name, r)| (name, &r.fields)).collect();
            let json = serde_json::to_string(&records).expect("only record and field names");
            signature.pop();
            signature.push_str(&format!(r#","records":{json}"#));
            for key in ["optional", "nullable"] {
                let fields: BTreeMap<_, _> = self
                    .0
                    .iter()
                    .filter_map(|(name, r)| {
                        let names = if key == "optional" {
                            &r.optional
                        } else {
                            &r.nullable
                        };
                        (!names.is_empty()).then_some((name, names))
                    })
                    .collect();
                if !fields.is_empty() {
                    let json = serde_json::to_string(&fields).expect("only record and field names");
                    signature.push_str(&format!(r#","{key}":{json}"#));
                }
            }
            signature.push('}');
        }
        signature
    }
}
