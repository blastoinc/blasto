//! `blasto:easypost`: EasyPost through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "easypost",
    uses_http: true,
    functions: &[
        Function {
            name: "createShipment",
            rust: "blasto_easypost_create_shipment",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "buyShipment",
            rust: "blasto_easypost_buy_shipment",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "getTracker",
            rust: "blasto_easypost_get_tracker",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createTracker",
            rust: "blasto_easypost_create_tracker",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "request",
            rust: "blasto_easypost_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_easypost_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_easypost_request_full",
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
    options_type: "BlastoEasypostOptions",
    renamed: &[],
    runtime: include_str!("easypost.rs.template"),
    offline: include_str!("easypost_offline.rs.template"),
    native: include_str!("easypost_native.rs.template"),
    crates: "",
    worker: Some(WorkerHost {
        rust: include_str!("easypost_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("easypost.rs.template");
    include!("easypost_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoEasypostOptions::default;
        assert_eq!(
            blasto_easypost_create_shipment(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_easypost_create_shipment("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        assert_eq!(
            blasto_easypost_buy_shipment("abc123".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err(),
            "the network is off in tests"
        );
        assert!(
            blasto_easypost_buy_shipment("bad id".into(), r#"{"ok":true}"#.into(), none())
                .unwrap_err()
                .contains("use an id")
        );
        assert!(
            blasto_easypost_buy_shipment("abc123".into(), "not-json".into(), none())
                .unwrap_err()
                .contains("JSON")
        );
        assert_eq!(
            blasto_easypost_get_tracker("abc123".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_easypost_get_tracker("bad id".into(), none())
            .unwrap_err()
            .contains("use an id"));
        assert_eq!(
            blasto_easypost_create_tracker(r#"{"ok":true}"#.into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert!(blasto_easypost_create_tracker("not-json".into(), none())
            .unwrap_err()
            .contains("JSON"));
        let _ = none;
    }
}
