//! `blasto:digitalocean`: Spaces with signed requests and the DigitalOcean API.
//! Both use the shared transports, so they run on every target.
use super::{Function, Input, Module, OptionField, OptionKind};

const OBJECT: &[Input] = &[Input::Text("bucket"), Input::Text("key")];
const SPACES: &[&str] = &[
    "spacesGet",
    "spacesGetBytes",
    "spacesPut",
    "spacesDelete",
    "spacesRequest",
    "spacesRequestBytes",
    "spacesRequestFull",
];
const GENERAL: &[&str] = &[
    "request",
    "requestBytes",
    "requestFull",
    "spacesRequest",
    "spacesRequestBytes",
    "spacesRequestFull",
];
const API: &[&str] = &[
    "apiGet",
    "apiPost",
    "apiDelete",
    "request",
    "requestBytes",
    "requestFull",
];

// The calls that take headers.
const SAVES: &[&str] = &[
    "spacesPut",
    "request",
    "requestBytes",
    "requestFull",
    "spacesRequest",
    "spacesRequestBytes",
    "spacesRequestFull",
];

pub(super) static MODULE: Module = Module {
    name: "digitalocean",
    uses_http: false,
    functions: &[
        Function {
            name: "spacesGet",
            rust: "blasto_digitalocean_spaces_get",
            inputs: OBJECT,
        },
        Function {
            name: "spacesGetBytes",
            rust: "blasto_digitalocean_spaces_get_bytes",
            inputs: OBJECT,
        },
        Function {
            name: "spacesPut",
            rust: "blasto_digitalocean_spaces_put",
            inputs: &[
                Input::Text("bucket"),
                Input::Text("key"),
                Input::Text("body"),
            ],
        },
        Function {
            name: "spacesDelete",
            rust: "blasto_digitalocean_spaces_delete",
            inputs: OBJECT,
        },
        Function {
            name: "spacesRequest",
            rust: "blasto_digitalocean_spaces_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "spacesRequestBytes",
            rust: "blasto_digitalocean_spaces_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "spacesRequestFull",
            rust: "blasto_digitalocean_spaces_request_full",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "apiGet",
            rust: "blasto_digitalocean_api_get",
            inputs: &[Input::Text("path")],
        },
        Function {
            name: "apiPost",
            rust: "blasto_digitalocean_api_post",
            inputs: &[Input::Text("path"), Input::Text("bodyJson")],
        },
        Function {
            name: "apiDelete",
            rust: "blasto_digitalocean_api_delete",
            inputs: &[Input::Text("path")],
        },
        Function {
            name: "request",
            rust: "blasto_digitalocean_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_digitalocean_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_digitalocean_request_full",
            inputs: super::REST_REQUEST,
        },
    ],
    // No option holds a key. The Spaces key has fixed variable names.
    options: &[
        OptionField {
            name: "tokenEnv",
            rust: "token_env",
            kind: OptionKind::EnvFor(API),
        },
        OptionField {
            name: "regionEnv",
            rust: "region_env",
            kind: OptionKind::EnvFor(SPACES),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::HeadersFor(SAVES),
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::CountFor(GENERAL),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(GENERAL),
        },
    ],
    options_type: "BlastoDigitaloceanOptions",
    renamed: &[
        ("getObject", "spacesGet"),
        ("putObject", "spacesPut"),
        ("deleteObject", "spacesDelete"),
        ("s3Get", "spacesGet"),
        ("s3Put", "spacesPut"),
        ("s3Delete", "spacesDelete"),
    ],
    runtime: include_str!("digitalocean.rs.template"),
    offline: include_str!("digitalocean_offline.rs.template"),
    native: include_str!("digitalocean_native.rs.template"),
    crates: include_str!("digitalocean.crates.template"),
    worker: Some(super::REST_SHARED_WORKER),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("sign.rs.template");
    include!("digitalocean.rs.template");
    include!("rest_worker.rs.template");
    include!("sign_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn each_call_names_its_own_place_and_keys() {
        let none = BlastoDigitaloceanOptions::default;
        let sent = message(blasto_digitalocean_spaces_get(
            "cafe-menu".into(),
            "a b/today.txt".into(),
            none(),
        ));
        assert_eq!(sent["module"], "sign");
        assert_eq!(sent["service"], "s3");
        assert_eq!(sent["regionEnv"], "DO_SPACES_REGION");
        assert_eq!(sent["idEnv"], "DO_SPACES_KEY");
        assert_eq!(sent["secretEnv"], "DO_SPACES_SECRET");
        let request = &sent["request"];
        assert_eq!(request["path"], "/cafe-menu/a%20b/today.txt");
        assert_eq!(
            request["defaultBase"],
            "https://REGION.digitaloceanspaces.com"
        );
        let sent = message(blasto_digitalocean_spaces_request(
            "POST",
            "/cafe-menu?delete".into(),
            "<Delete/>".into(),
            BlastoDigitaloceanOptions {
                region_env: Some("CAFE_REGION"),
                ..none()
            },
        ));
        assert_eq!(sent["regionEnv"], "CAFE_REGION");
        assert_eq!(sent["request"]["contentType"], "application/xml");
        assert_eq!(sent["request"]["retries"], 0);
        let sent = message(blasto_digitalocean_api_post(
            "/v2/tags".into(),
            "{}".into(),
            BlastoDigitaloceanOptions {
                token_env: Some("CAFE_TOKEN"),
                ..none()
            },
        ));
        assert_eq!(sent["module"], "rest");
        assert_eq!(sent["tokenEnv"], "CAFE_TOKEN");
        assert_eq!(sent["defaultBase"], "https://api.digitalocean.com");
        assert_eq!(sent["retries"], 0);
    }

    #[test]
    fn a_wrong_name_or_path_gives_a_reason() {
        let get = |bucket: &str, key: &str| {
            blasto_digitalocean_spaces_get(bucket.into(), key.into(), Default::default())
        };
        assert!(get(&"x".repeat(63), &"x".repeat(1024)).is_ok());
        let long = "x".repeat(64);
        for bucket in ["", "ab", "Cafe", "a/b", "a.b", "-menu", "menu-", &long] {
            let reason = get(bucket, "today.txt").unwrap_err();
            assert!(reason.contains("bucket name"), "{bucket}");
        }
        let long = "x".repeat(1025);
        for key in ["", "a\0b", &long] {
            assert!(get("cafe-menu", key).unwrap_err().contains("1024 bytes"));
        }
        for path in [
            "",
            "/v2/",
            "/droplets",
            "v2/droplets",
            "https://example.test/v2/droplets",
            "/v2/../oauth",
            "/v2/%2E%2e/oauth",
            "/v2/a\\b",
            "/v2/droplets#5",
            "/v2/a\r\nX: y",
        ] {
            let reply = blasto_digitalocean_api_get(path.into(), Default::default());
            assert!(reply.is_err(), "{path:?}");
        }
        for body in ["", "name=menu"] {
            let reply = blasto_digitalocean_api_post(
                "/v2/droplets".into(),
                body.into(),
                Default::default(),
            );
            assert!(reply.unwrap_err().contains("as JSON"));
        }
    }
}
