//! `blasto:ups`: UPS through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "ups",
    uses_http: true,
    functions: &[
        Function {
            name: "track",
            rust: "blasto_ups_track",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "rate",
            rust: "blasto_ups_rate",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "ship",
            rust: "blasto_ups_ship",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "request",
            rust: "blasto_ups_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_ups_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_ups_request_full",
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
    options_type: "BlastoUpsOptions",
    renamed: &[],
    runtime: include_str!("ups.rs.template"),
    offline: include_str!("ups_offline.rs.template"),
    native: include_str!("ups_native.rs.template"),
    crates: "",
    worker: Some(WorkerHost {
        rust: include_str!("ups_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("ups.rs.template");
    include!("ups_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoUpsOptions::default;
        assert_eq!(
            blasto_ups_track("abc123".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_ups_track("bad id".into(), none())
            .unwrap_err()
            .contains("use an id"));
        assert_eq!(
            blasto_ups_rate(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_ups_rate("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        assert_eq!(
            blasto_ups_ship(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_ups_ship("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        let _ = none;
    }
}
