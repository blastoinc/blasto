//! `blasto:sentry`: error reports through the Sentry API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "sentry",
    uses_http: false,
    functions: &[
        Function {
            name: "capture",
            rust: "blasto_sentry_capture",
            inputs: &[Input::Text("message")],
        },
        Function {
            name: "event",
            rust: "blasto_sentry_event",
            inputs: &[Input::Text("body")],
        },
        Function {
            name: "request",
            rust: "blasto_sentry_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_sentry_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_sentry_request_full",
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
    options_type: "BlastoSentryOptions",
    renamed: &[("captureMessage", "capture")],
    runtime: include_str!("sentry.rs.template"),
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
    include!("sentry.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_sentry_request(
            "GET",
            "/api/0/projects/".into(),
            String::new(),
            Default::default(),
        )
        .unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "SENTRY_URL");
        assert_eq!(data["tokenEnv"], "SENTRY_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_sentry_capture("".into(), Default::default()).is_err());
        assert!(blasto_sentry_event("[]".into(), Default::default()).is_err());
        assert!(blasto_sentry_event("{\"event_id\":\"x\"}".into(), Default::default()).is_err());
    }
}
