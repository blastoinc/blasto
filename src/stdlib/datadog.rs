//! `blasto:datadog`: metrics, logs and events through the Datadog API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "datadog",
    uses_http: false,
    functions: &[
        Function {
            name: "metric",
            rust: "blasto_datadog_metric",
            inputs: &[Input::Text("name"), Input::Text("value")],
        },
        Function {
            name: "log",
            rust: "blasto_datadog_log",
            inputs: &[Input::Text("message")],
        },
        Function {
            name: "event",
            rust: "blasto_datadog_event",
            inputs: &[Input::Text("title"), Input::Text("text")],
        },
        Function {
            name: "request",
            rust: "blasto_datadog_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_datadog_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_datadog_request_full",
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
    options_type: "BlastoDatadogOptions",
    renamed: &[("sendMetric", "metric"), ("sendLog", "log")],
    runtime: include_str!("datadog.rs.template"),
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
    include!("datadog.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_datadog_log("Tea".into(), Default::default()).unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "DATADOG_URL");
        assert_eq!(data["tokenEnv"], "DATADOG_API_KEY");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_datadog_metric("cups".into(), "NaN".into(), Default::default()).is_err());
        assert!(blasto_datadog_metric("".into(), "3".into(), Default::default()).is_err());
        assert!(blasto_datadog_event("".into(), "Tea".into(), Default::default()).is_err());
    }
}
