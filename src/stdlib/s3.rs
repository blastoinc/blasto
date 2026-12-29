//! `blasto:s3`: objects in Amazon S3 with signed requests on every target.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "s3",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_s3_get",
            inputs: &[Input::Text("bucket"), Input::Text("key")],
        },
        Function {
            name: "getBytes",
            rust: "blasto_s3_get_bytes",
            inputs: &[Input::Text("bucket"), Input::Text("key")],
        },
        Function {
            name: "put",
            rust: "blasto_s3_put",
            inputs: &[
                Input::Text("bucket"),
                Input::Text("key"),
                Input::Text("body"),
            ],
        },
        Function {
            name: "delete",
            rust: "blasto_s3_delete",
            inputs: &[Input::Text("bucket"), Input::Text("key")],
        },
        Function {
            name: "link",
            rust: "blasto_s3_link",
            inputs: &[
                Input::Choice("method", &["GET", "PUT"]),
                Input::Text("bucket"),
                Input::Text("key"),
            ],
        },
        Function {
            name: "request",
            rust: "blasto_s3_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_s3_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_s3_request_full",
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
        OptionField {
            name: "allowHttp",
            rust: "allow_http",
            kind: OptionKind::Flag,
        },
        OptionField {
            name: "seconds",
            rust: "seconds",
            kind: OptionKind::CountFor(&["link"]),
        },
    ],
    options_type: "BlastoS3Options",
    renamed: &[
        ("getObject", "get"),
        ("putObject", "put"),
        ("deleteObject", "delete"),
    ],
    runtime: include_str!("s3.rs.template"),
    offline: include_str!("s3_offline.rs.template"),
    native: include_str!("s3_native.rs.template"),
    crates: include_str!("s3.crates.template"),
    worker: Some(super::REST_SHARED_WORKER),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("sign.rs.template");
    include!("s3.rs.template");
    include!("rest_worker.rs.template");
    include!("sign_worker.rs.template");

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
    fn a_call_names_the_file_and_the_keys() {
        let none = BlastoS3Options::default;
        let sent = message(blasto_s3_get(
            "cafe-menu".into(),
            "a b/today.txt".into(),
            none(),
        ));
        assert_eq!(sent["module"], "sign");
        assert_eq!(sent["service"], "s3");
        assert_eq!(sent["regionEnv"], "AWS_REGION");
        assert_eq!(sent["secretEnv"], "AWS_SECRET_ACCESS_KEY");
        let request = &sent["request"];
        assert_eq!(request["path"], "/cafe-menu/a%20b/today.txt");
        assert_eq!(request["defaultBase"], "https://s3.REGION.amazonaws.com");
        assert_eq!(request["baseEnv"], "S3_ENDPOINT_URL");
        assert_eq!(request["retries"], 2);
        assert_eq!(
            blasto_s3_put("cafe".into(), "a".into(), "Tea".into(), none()).unwrap(),
            "OK"
        );
        assert_eq!(
            blasto_s3_delete("cafe".into(), "a".into(), none()).unwrap(),
            "OK"
        );
    }

    #[test]
    fn a_general_call_sends_xml_with_a_check() {
        let send = |method, body: &str, headers| {
            let options = BlastoS3Options {
                headers,
                ..Default::default()
            };
            blasto_s3_request(method, "/cafe?delete".into(), body.into(), options)
        };
        let sent = message(send("POST", "<Delete/>", vec![]));
        let request = &sent["request"];
        assert_eq!(request["path"], "/cafe?delete=");
        assert_eq!(request["contentType"], "application/xml");
        assert_eq!(request["extra"][0][0], "Content-MD5");
        assert_eq!(request["retries"], 0);
        let sent = message(send(
            "PUT",
            "Tea",
            vec![("Content-Type", "text/csv".into())],
        ));
        assert_eq!(sent["request"]["contentType"], "");
        assert!(send("GET", "Tea", vec![]).unwrap_err().contains("no body"));
        for name in ["Host", "authorization", "X-Amz-Date"] {
            let refused = send("GET", "", vec![(name, "a".into())]);
            assert!(refused.unwrap_err().contains("leave the"), "{name}");
        }
    }

    #[test]
    fn only_allow_http_reaches_a_private_server() {
        let private = "http://storage:9000";
        assert!(!blasto_rest_base_ok(private));
        assert!(blasto_rest_base_fits(private, true));
        for wrong in [
            "http://",
            "http:///cafe",
            "http://key@storage",
            "ftp://storage",
        ] {
            assert!(!blasto_rest_base_fits(wrong, true), "{wrong}");
        }
        let auth = |allow_http| {
            let options = BlastoS3Options {
                allow_http,
                ..Default::default()
            };
            message(blasto_s3_get("cafe".into(), "a".into(), options))["request"]["auth"].clone()
        };
        assert_eq!(auth(Some(true)), "signed-open");
        assert_eq!(auth(Some(false)), "signed");
        assert_eq!(auth(None), "signed");
    }

    #[test]
    fn a_wrong_name_gives_a_reason() {
        let get = |bucket: &str, key: &str| {
            blasto_s3_get(bucket.into(), key.into(), Default::default()).unwrap_err()
        };
        assert!(get("", "today.txt").contains("bucket name"));
        assert!(get("cafe/menu", "today.txt").contains("bucket name"));
        assert!(get("cafe", "").contains("1024 bytes"));
        assert!(get("cafe", "a/../b").contains("only dots"));
        assert_eq!(
            get("missing", "today.txt"),
            "no object is saved under this key"
        );
    }

    #[test]
    fn a_link_is_signed_for_one_file_and_a_short_time() {
        let link = |seconds, headers| {
            let options = BlastoS3Options {
                seconds,
                headers,
                ..Default::default()
            };
            blasto_s3_link("PUT", "cafe".into(), "a b".into(), options)
        };
        let request = message(link(None, vec![]))["request"].clone();
        assert_eq!(request["action"], "link");
        assert_eq!(request["method"], "PUT");
        assert_eq!(request["path"], "/cafe/a%20b?X-Amz-Expires=300");
        for seconds in [1, 604_800] {
            assert!(link(Some(seconds), vec![]).is_ok(), "{seconds}");
        }
        for seconds in [0, 604_801] {
            let reason = link(Some(seconds), vec![]).unwrap_err();
            assert_eq!(reason, "use 1 to 604800 for seconds");
        }
        let reason = link(None, vec![("Cache-Control", "no-store".into())]).unwrap_err();
        assert_eq!(reason, "a link cannot hold headers");
    }

    #[test]
    fn a_refusal_shows_only_its_code() {
        for (reason, expected) in [
            (
                "HTTP 403 AccessDenied",
                "these Amazon S3 keys may not do that",
            ),
            (
                "HTTP 403 SignatureDoesNotMatch",
                "Amazon S3 refused the keys",
            ),
            (
                "HTTP 301 PermanentRedirect",
                "the bucket is in another region",
            ),
            (
                "HTTP 400 MalformedXML",
                "Amazon S3 rejected the request with code MalformedXML",
            ),
            ("HTTP 418 ", "Amazon S3 rejected the request with HTTP 418"),
            ("the service call failed", "the service call failed"),
        ] {
            assert_eq!(blasto_sign_reason("Amazon S3", reason.into()), expected);
        }
    }
}
