//! `blasto:firebase`: documents through the Firebase REST API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "firebase",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_firebase_get",
            inputs: &[Input::Text("path")],
        },
        Function {
            name: "set",
            rust: "blasto_firebase_set",
            inputs: &[Input::Text("path"), Input::Text("document")],
        },
        Function {
            name: "remove",
            rust: "blasto_firebase_remove",
            inputs: &[Input::Text("path")],
        },
        Function {
            name: "update",
            rust: "blasto_firebase_update",
            inputs: &[Input::Text("path"), Input::Text("fields")],
        },
        Function {
            name: "push",
            rust: "blasto_firebase_push",
            inputs: &[Input::Text("path"), Input::Text("value")],
        },
        Function {
            name: "request",
            rust: "blasto_firebase_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_firebase_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_firebase_request_full",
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
    options_type: "BlastoFirebaseOptions",
    renamed: &[("delete", "remove"), ("read", "get")],
    runtime: include_str!("firebase.rs.template"),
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
    include!("firebase.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_firebase_get("menus/today".into(), Default::default()).unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "FIREBASE_URL");
        assert_eq!(data["tokenEnv"], "FIREBASE_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_general_call_takes_any_json_value() {
        let send = |method, body: &str| {
            let path = "/counter.json".to_owned();
            blasto_firebase_request(method, path, body.into(), Default::default())
        };
        for body in ["3", "\"Tea\"", "true", "null", " {\"a\":1}", "[1]"] {
            let sent: serde_json::Value =
                serde_json::from_str(&send("PUT", body).unwrap()).unwrap();
            assert_eq!(sent["body"], body);
            assert_eq!(sent["contentType"], "application/json");
        }
        assert!(send("PUT", "Tea").unwrap_err().contains("JSON"));
        assert!(send("GET", "3").unwrap_err().contains("no body"));
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_firebase_remove("/".into(), Default::default()).is_err());
        assert!(blasto_firebase_get("a//b".into(), Default::default()).is_err());
        assert!(blasto_firebase_get("a/../b".into(), Default::default()).is_err());
        assert!(blasto_firebase_set("a".into(), "Tea".into(), Default::default()).is_err());
    }
}
