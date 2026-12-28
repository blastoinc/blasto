//! `blasto:cloudkit`: CloudKit through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "cloudkit",
    uses_http: true,
    functions: &[
        Function {
            name: "queryRecords",
            rust: "blasto_cloudkit_query_records",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "lookupRecords",
            rust: "blasto_cloudkit_lookup_records",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "modifyRecords",
            rust: "blasto_cloudkit_modify_records",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "request",
            rust: "blasto_cloudkit_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_cloudkit_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_cloudkit_request_full",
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
            name: "privateKeyEnv",
            rust: "private_key_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "keyIdEnv",
            rust: "key_id_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "baseUrlEnv",
            rust: "base_url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "webAuthTokenEnv",
            rust: "web_auth_token_env",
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
    options_type: "BlastoCloudkitOptions",
    renamed: &[],
    runtime: include_str!("cloudkit.rs.template"),
    offline: include_str!("cloudkit_offline.rs.template"),
    native: include_str!("cloudkit_native.rs.template"),
    // This signs with the private key file from Apple.
    crates: include_str!("apple.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("cloudkit_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("apple.rs.template");
    include!("cloudkit.rs.template");
    include!("cloudkit_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoCloudkitOptions::default;
        assert_eq!(
            blasto_cloudkit_query_records("abc123".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err(),
            "the network is off in tests"
        );
        assert!(
            blasto_cloudkit_query_records("bad id".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err()
                .contains("use an id")
        );
        assert!(
            blasto_cloudkit_query_records("abc123".into(), "not-json".into(), none())
                .unwrap_err()
                .contains("JSON")
        );
        assert_eq!(
            blasto_cloudkit_lookup_records("abc123".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err(),
            "the network is off in tests"
        );
        assert!(
            blasto_cloudkit_lookup_records("bad id".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err()
                .contains("use an id")
        );
        assert!(
            blasto_cloudkit_lookup_records("abc123".into(), "not-json".into(), none())
                .unwrap_err()
                .contains("JSON")
        );
        assert_eq!(
            blasto_cloudkit_modify_records("abc123".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err(),
            "the network is off in tests"
        );
        assert!(
            blasto_cloudkit_modify_records("bad id".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err()
                .contains("use an id")
        );
        assert!(
            blasto_cloudkit_modify_records("abc123".into(), "not-json".into(), none())
                .unwrap_err()
                .contains("JSON")
        );
        let _ = none;
    }
}
