//! `blasto:supabase`: tables through the Supabase REST API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "supabase",
    uses_http: false,
    functions: &[
        Function {
            name: "select",
            rust: "blasto_supabase_select",
            inputs: &[Input::Text("table"), Input::Text("query")],
        },
        Function {
            name: "insert",
            rust: "blasto_supabase_insert",
            inputs: &[Input::Text("table"), Input::Text("row")],
        },
        Function {
            name: "update",
            rust: "blasto_supabase_update",
            inputs: &[
                Input::Text("table"),
                Input::Text("query"),
                Input::Text("row"),
            ],
        },
        Function {
            name: "remove",
            rust: "blasto_supabase_remove",
            inputs: &[Input::Text("table"), Input::Text("query")],
        },
        Function {
            name: "request",
            rust: "blasto_supabase_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_supabase_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_supabase_request_full",
            inputs: super::REST_REQUEST,
        },
    ],
    options: &[
        OptionField {
            name: "endpointEnv",
            rust: "endpoint_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "tokenEnv",
            rust: "token_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "extraEnv",
            rust: "extra_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "userToken",
            rust: "user_token",
            kind: OptionKind::TextFor(&[]),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::Headers,
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::Count,
        },
    ],
    options_type: "BlastoSupabaseOptions",
    renamed: &[("from", "select"), ("delete", "remove")],
    runtime: include_str!("supabase.rs.template"),
    offline: super::REST_SHARED,
    native: super::REST_SHARED,
    crates: include_str!("rest.crates.template"),
    worker: Some(super::REST_SHARED_WORKER),
};

#[cfg(test)]
#[allow(dead_code, non_snake_case)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("supabase.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_supabase_select("menu".into(), "select=name".into(), Default::default())
            .unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "SUPABASE_URL");
        assert_eq!(data["tokenEnv"], "SUPABASE_KEY");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_supabase_select("".into(), "".into(), Default::default()).is_err());
        assert!(blasto_supabase_remove("menu".into(), " ".into(), Default::default()).is_err());
        assert!(blasto_supabase_select(
            "menu".into(),
            "name=eq.Green tea".into(),
            Default::default()
        )
        .is_err());
        for token in ["", "sb_secret_tea", "a..c", "a.b.c\r\nx: y", "a.b.c.d"] {
            let options = BlastoSupabaseOptions {
                user_token: Some(token.into()),
                ..Default::default()
            };
            assert_eq!(
                blasto_supabase_select("menu".into(), "".into(), options).unwrap_err(),
                "userToken is not the access token of a signed-in person"
            );
        }
    }
}
