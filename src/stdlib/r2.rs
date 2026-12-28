//! `blasto:r2`: objects in Cloudflare R2 with signed requests, or a binding on Workers.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "r2",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_r2_get",
            inputs: &[Input::Text("key")],
        },
        Function {
            name: "getBytes",
            rust: "blasto_r2_get_bytes",
            inputs: &[Input::Text("key")],
        },
        Function {
            name: "put",
            rust: "blasto_r2_put",
            inputs: &[Input::Text("key"), Input::Text("body")],
        },
        Function {
            name: "delete",
            rust: "blasto_r2_delete",
            inputs: &[Input::Text("key")],
        },
        Function {
            name: "request",
            rust: "blasto_r2_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_r2_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_r2_request_full",
            inputs: super::REST_REQUEST,
        },
    ],
    options: &[
        OptionField {
            name: "urlEnv",
            rust: "url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "restEnv",
            rust: "rest_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::HeadersFor(&["put", "request", "requestBytes", "requestFull"]),
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::CountFor(super::GENERAL),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(super::GENERAL),
        },
    ],
    options_type: "BlastoR2Options",
    renamed: &[
        ("getObject", "get"),
        ("putObject", "put"),
        ("deleteObject", "delete"),
    ],
    runtime: include_str!("r2.rs.template"),
    offline: include_str!("r2_offline.rs.template"),
    native: include_str!("r2_native.rs.template"),
    crates: include_str!("r2.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("r2_worker.rs.template"),
        javascript: include_str!("r2_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("sign.rs.template");
    include!("r2.rs.template");
    include!("rest_worker.rs.template");
    include!("sign_worker.rs.template");
    include!("r2_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        if request.contains("missing") {
            return Err("HTTP 404 NoSuchKey".into());
        }
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_call_names_the_file_and_the_binding() {
        let sent = message(blasto_r2_get("a b.txt".into(), Default::default()));
        assert_eq!(sent["module"], "r2");
        assert_eq!(sent["action"], "get");
        assert_eq!(sent["key"], "a b.txt");
        assert_eq!(sent["binding"], "R2_BUCKET");
        let sign = &sent["sign"];
        assert_eq!(sign["region"], "auto");
        assert_eq!(sign["secretEnv"], "R2_SECRET_ACCESS_KEY");
        assert_eq!(sign["request"]["path"], "/BUCKET/a%20b.txt");
        let base = "https://ACCOUNT.r2.cloudflarestorage.com";
        assert_eq!(sign["request"]["defaultBase"], base);
    }

    #[test]
    fn a_general_call_always_goes_out_signed() {
        let path = "/BUCKET?list-type=2".to_owned();
        let sent = message(blasto_r2_request(
            "GET",
            path,
            "".into(),
            Default::default(),
        ));
        assert_eq!(sent["module"], "sign");
        assert_eq!(sent["bucketEnv"], "R2_BUCKET");
        assert_eq!(sent["request"]["path"], "/BUCKET?list-type=2");
    }

    #[test]
    fn a_wrong_name_gives_a_reason() {
        let get = |key: &str| blasto_r2_get(key.into(), Default::default()).unwrap_err();
        assert!(get("").contains("1024 bytes"));
        assert_eq!(get("missing"), "no object is saved under this key");
    }
}
