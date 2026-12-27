//! `blasto:pagerduty`: alerts through the PagerDuty Events API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "pagerduty",
    uses_http: false,
    functions: &[
        Function {
            name: "trigger",
            rust: "blasto_pagerduty_trigger",
            inputs: &[Input::Text("summary")],
        },
        Function {
            name: "resolve",
            rust: "blasto_pagerduty_resolve",
            inputs: &[Input::Text("dedupKey")],
        },
        Function {
            name: "acknowledge",
            rust: "blasto_pagerduty_acknowledge",
            inputs: &[Input::Text("dedupKey")],
        },
        Function {
            name: "request",
            rust: "blasto_pagerduty_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_pagerduty_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_pagerduty_request_full",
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
    options_type: "BlastoPagerdutyOptions",
    renamed: &[("alert", "trigger")],
    runtime: include_str!("pagerduty.rs.template"),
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
    include!("pagerduty.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_pagerduty_request(
            "GET",
            "/incidents".into(),
            String::new(),
            Default::default(),
        )
        .unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "PAGERDUTY_API_URL");
        assert_eq!(data["tokenEnv"], "PAGERDUTY_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_pagerduty_trigger("".into(), Default::default()).is_err());
        assert!(blasto_pagerduty_resolve("a\nb".into(), Default::default()).is_err());
    }
}
