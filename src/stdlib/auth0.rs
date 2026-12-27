//! `blasto:auth0`: users through the Auth0 Management API.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "auth0",
    uses_http: false,
    functions: &[
        Function {
            name: "getUser",
            rust: "blasto_auth0_get_user",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createUser",
            rust: "blasto_auth0_create_user",
            inputs: &[Input::Text("body")],
        },
        Function {
            name: "listUsers",
            rust: "blasto_auth0_list_users",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "updateUser",
            rust: "blasto_auth0_update_user",
            inputs: &[Input::Text("id"), Input::Text("body")],
        },
        Function {
            name: "deleteUser",
            rust: "blasto_auth0_delete_user",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "request",
            rust: "blasto_auth0_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_auth0_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_auth0_request_full",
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
    options_type: "BlastoAuth0Options",
    renamed: &[("user", "getUser")],
    runtime: include_str!("auth0.rs.template"),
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
    include!("auth0.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let reply = blasto_auth0_get_user("auth0|1".into(), Default::default()).unwrap();
        let data: serde_json::Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(data["module"], "rest");
        assert_eq!(data["baseEnv"], "AUTH0_DOMAIN");
        assert_eq!(data["tokenEnv"], "AUTH0_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        assert!(blasto_auth0_delete_user("".into(), Default::default()).is_err());
        assert!(blasto_auth0_delete_user("..".into(), Default::default()).is_err());
    }
}
