//! `blasto:usps`: USPS through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "usps",
    uses_http: true,
    functions: &[
        Function {
            name: "track",
            rust: "blasto_usps_track",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "rate",
            rust: "blasto_usps_rate",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "createLabel",
            rust: "blasto_usps_create_label",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "request",
            rust: "blasto_usps_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_usps_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_usps_request_full",
            inputs: super::REST_REQUEST,
        },
    ],
    options: &[
        OptionField {
            name: "tokenEnv",
            rust: "token_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "baseUrlEnv",
            rust: "base_url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "paymentTokenEnv",
            rust: "payment_token_env",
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
    options_type: "BlastoUspsOptions",
    renamed: &[],
    runtime: include_str!("usps.rs.template"),
    offline: include_str!("usps_offline.rs.template"),
    native: include_str!("usps_native.rs.template"),
    crates: "",
    worker: Some(WorkerHost {
        rust: include_str!("usps_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("usps.rs.template");
    include!("usps_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoUspsOptions::default;
        assert_eq!(
            blasto_usps_track("abc123".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_usps_track("bad id".into(), none())
            .unwrap_err()
            .contains("use an id"));
        assert_eq!(
            blasto_usps_rate(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_usps_rate("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        assert_eq!(
            blasto_usps_create_label(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_usps_create_label("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        let _ = none;
    }
}
