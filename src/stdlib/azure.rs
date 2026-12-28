//! `blasto:azure`: Blob Storage, Queue Storage and Key Vault through the
//! official Azure SDK for Rust.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const BLOB: &[Input] = &[Input::Text("container"), Input::Text("blob")];
const STORAGE: &[&str] = &[
    "blobGet",
    "blobGetBytes",
    "blobPut",
    "blobDelete",
    "queueSend",
];

// The calls that take headers.
const SAVES: &[&str] = &["blobPut", "request", "requestBytes", "requestFull"];

pub(super) static MODULE: Module = Module {
    name: "azure",
    uses_http: false,
    functions: &[
        Function {
            name: "blobGet",
            rust: "blasto_azure_blob_get",
            inputs: BLOB,
        },
        Function {
            name: "blobGetBytes",
            rust: "blasto_azure_blob_get_bytes",
            inputs: BLOB,
        },
        Function {
            name: "blobPut",
            rust: "blasto_azure_blob_put",
            inputs: &[
                Input::Text("container"),
                Input::Text("blob"),
                Input::Text("body"),
            ],
        },
        Function {
            name: "blobDelete",
            rust: "blasto_azure_blob_delete",
            inputs: BLOB,
        },
        Function {
            name: "queueSend",
            rust: "blasto_azure_queue_send",
            inputs: &[Input::Text("queue"), Input::Text("message")],
        },
        Function {
            name: "getSecret",
            rust: "blasto_azure_get_secret",
            inputs: &[Input::Text("secretName")],
        },
        Function {
            name: "request",
            rust: "blasto_azure_request",
            inputs: super::CLOUD_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_azure_request_bytes",
            inputs: super::CLOUD_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_azure_request_full",
            inputs: super::CLOUD_REQUEST,
        },
    ],
    // No option holds a key. The sign-in comes from the standard variables.
    options: &[
        OptionField {
            name: "accountEnv",
            rust: "account_env",
            kind: OptionKind::EnvFor(STORAGE),
        },
        OptionField {
            name: "vaultUrlEnv",
            rust: "vault_url_env",
            kind: OptionKind::EnvFor(&["getSecret"]),
        },
        OptionField {
            name: "scope",
            rust: "scope",
            kind: OptionKind::ScopeFor(super::GENERAL),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::HeadersFor(SAVES),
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
    options_type: "BlastoAzureOptions",
    renamed: &[
        ("downloadBlob", "blobGet"),
        ("uploadBlob", "blobPut"),
        ("deleteBlob", "blobDelete"),
        ("sendMessage", "queueSend"),
        ("secretGet", "getSecret"),
    ],
    runtime: include_str!("azure.rs.template"),
    offline: include_str!("azure_offline.rs.template"),
    native: include_str!("azure_native.rs.template"),
    crates: include_str!("azure.crates.template"),
    // The SDK cannot run in a Worker, so the host calls the REST services.
    worker: Some(WorkerHost {
        rust: include_str!("azure_worker.rs.template"),
        javascript: include_str!("azure_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("azure.rs.template");

    // Show what the transport would receive.
    fn blasto_azure_call(call: BlastoAzureCall) -> Result<String, String> {
        let request = call.request;
        let extra: Vec<_> = request
            .extra
            .iter()
            .map(|(name, value)| format!("{name}={value}"))
            .collect();
        let place = format!("{}{}", request.default_base, request.path);
        let extra = extra.join(",");
        Ok(format!("{place} {} {} [{extra}]", call.scope, call.dated))
    }

    #[test]
    fn a_general_call_asks_for_the_right_token() {
        let get = |url: &str, options| blasto_azure_request("GET", url.into(), "".into(), options);
        let none = BlastoAzureOptions::default;
        for (url, expected) in [
            (
                "https://management.azure.com/subscriptions",
                "https://management.azure.com/.default false []",
            ),
            (
                "https://cafe.blob.core.windows.net/a",
                "https://storage.azure.com/.default true [x-ms-version=2021-12-02]",
            ),
            (
                "https://cafe.file.core.windows.net/a",
                "https://storage.azure.com/.default true \
                 [x-ms-version=2024-11-04,x-ms-file-request-intent=backup]",
            ),
            (
                "https://a-1.2.azuredatabricks.net/api",
                "2ff814a6-3304-4ab8-85cb-cd0e6f879c1d/.default false []",
            ),
        ] {
            assert_eq!(get(url, none()).unwrap(), format!("{url} {expected}"));
        }
        let options = BlastoAzureOptions {
            scope: Some("https://cafe.documents.azure.com/.default"),
            headers: vec![("X-MS-Version", "1".into()), ("x-ms-date", "now".into())],
            ..none()
        };
        let sent = get("https://cafe.documents.azure.com/dbs", options).unwrap();
        assert!(sent.ends_with("com/.default false [X-MS-Version=1,x-ms-date=now]"));
        let unknown = get("https://cafe.documents.azure.com/dbs", none());
        assert!(unknown.unwrap_err().contains("scope option"));
        assert_eq!(
            blasto_azure_bearer("a.b", true),
            "type%3Daad%26ver%3D1.0%26sig%3Da.b"
        );
        for url in [
            "http://management.azure.com/",
            "https://cafe.azurewebsites.net/",
            "https://xmanagement.azure.com/",
            "https://.vault.azure.net/",
            "https://vault.azure.net.cafe.example/",
            "https://a@management.azure.com/",
            "https://cafe.example?.vault.azure.net/",
        ] {
            assert!(
                get(url, none()).unwrap_err().contains("address of Azure"),
                "{url}"
            );
        }
    }

    // Show what the SDK would receive.
    fn blasto_azure_transport(request: BlastoAzureRequest) -> Result<String, String> {
        let BlastoAzureRequest {
            action,
            target,
            blob,
            body,
            place_env: place,
        } = request;
        Ok(format!("{action} {target} [{blob}] [{body}] {place}"))
    }

    #[test]
    fn each_call_sends_its_own_parts() {
        let none = BlastoAzureOptions::default;
        let container = || "cafe-menu".to_owned();
        let blob = || "today.txt".to_owned();
        for (result, expected) in [
            (
                blasto_azure_blob_get(container(), blob(), none()),
                "blobGet cafe-menu [today.txt] [] AZURE_STORAGE_ACCOUNT",
            ),
            (
                blasto_azure_blob_put(container(), blob(), "Tea".into(), none()),
                "blobPut cafe-menu [today.txt] [Tea] AZURE_STORAGE_ACCOUNT",
            ),
            (
                blasto_azure_blob_delete(container(), blob(), none()),
                "blobDelete cafe-menu [today.txt] [] AZURE_STORAGE_ACCOUNT",
            ),
            (
                blasto_azure_queue_send("orders".into(), "Tea".into(), none()),
                "queueSend orders [] [Tea] AZURE_STORAGE_ACCOUNT",
            ),
            (
                blasto_azure_get_secret("menu-key".into(), none()),
                "getSecret menu-key [] [] AZURE_KEYVAULT_URL",
            ),
        ] {
            assert_eq!(result.unwrap(), expected);
        }
        let options = || BlastoAzureOptions {
            account_env: Some("CAFE_ACCOUNT"),
            vault_url_env: Some("CAFE_VAULT"),
            ..none()
        };
        let saved = blasto_azure_blob_get(container(), blob(), options());
        assert!(saved.unwrap().ends_with("CAFE_ACCOUNT"));
        let secret = blasto_azure_get_secret("menu-key".into(), options());
        assert!(secret.unwrap().ends_with("CAFE_VAULT"));
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let none = BlastoAzureOptions::default;
        let put = |container: &str, blob: &str, body: &str| {
            blasto_azure_blob_put(container.into(), blob.into(), body.into(), none())
        };
        assert!(put(&"x".repeat(63), &"\u{e9}".repeat(1024), "").is_ok());
        assert!(put("cafe-menu", "2026/today.txt", "").is_ok());
        let long = "x".repeat(64);
        for container in ["", "ab", "Cafe", "a/b", "-menu", "menu-", "a--b", &long] {
            let reason = put(container, "today.txt", "").unwrap_err();
            assert!(reason.contains("container name"), "{container}");
        }
        let long = "x".repeat(1025);
        for blob in ["", ".", "..", "a\nb", &long] {
            let reason = put("cafe-menu", blob, "").unwrap_err();
            assert!(reason.contains("blob name"), "{blob}");
        }

        let send = |queue: &str, message: &str| {
            blasto_azure_queue_send(queue.into(), message.into(), none())
        };
        assert!(send("Orders", "Tea").unwrap_err().contains("queue name"));
        assert!(send("orders", "").unwrap_err().contains("empty"));
        assert!(send("orders", "<Tea>\r\n\t& cake").is_ok());
        for message in ["a\0b", "a\u{1b}b", "a\u{ffff}b"] {
            let reason = send("orders", message).unwrap_err();
            assert!(reason.contains("control character"));
        }
        let message = "x".repeat(BLASTO_AZURE_MESSAGE_LIMIT);
        assert!(send("orders", &message).is_ok());
        assert!(send("orders", &(message + "x")).is_err());

        let long = "x".repeat(128);
        for name in ["", "a/b", "menu_key", "../keys", &long] {
            assert!(blasto_azure_get_secret(name.into(), none()).is_err());
        }

        let large = "x".repeat(BLASTO_AZURE_LIMIT);
        assert!(put("cafe-menu", "today.txt", &large).is_ok());
        assert!(blasto_azure_text(large.clone().into_bytes()).is_ok());
        let large = large + "x";
        assert!(put("cafe-menu", "today.txt", &large).is_err());
        assert!(blasto_azure_text(large.into_bytes()).is_err());
        assert!(blasto_azure_text(vec![0xff]).is_err());
    }

    #[test]
    fn a_variable_cannot_send_the_token_somewhere_else() {
        for (account, valid) in [
            ("cafemenu", true),
            ("cafe2026", true),
            ("", false),
            ("Cafe", false),
            ("cafe-menu", false),
            ("cafe.example.test/", false),
        ] {
            assert_eq!(blasto_azure_account(account), valid);
        }
        for (url, valid) in [
            ("https://cafe.vault.azure.net", true),
            ("https://cafe-menu.vault.azure.net/", true),
            ("https://cafe.vault.usgovcloudapi.net", true),
            ("", false),
            ("cafe", false),
            ("http://cafe.vault.azure.net", false),
            ("http://127.0.0.1:9", true),
            ("http://localhost:9", true),
            ("http://example.test", false),
            ("https://.vault.azure.net", false),
            ("https://cafe.vault.azure.net/secrets", false),
            ("https://cafe.vault.azure.net.example.test", false),
            ("https://example.test/.vault.azure.net", false),
            ("https://sam@cafe.vault.azure.net", false),
        ] {
            assert_eq!(blasto_azure_vault(url), valid, "{url}");
        }
    }

    #[test]
    fn a_rejection_has_a_fixed_reason_or_a_short_code() {
        for (action, status, code, reason) in [
            ("blobGet", 404, "BlobNotFound", "in this container"),
            ("blobPut", 404, "ContainerNotFound", "in this account"),
            ("queueSend", 404, "QueueNotFound", "in this account"),
            ("getSecret", 404, "SecretNotFound", "in this vault"),
            ("getSecret", 404, "", "in this vault"),
            ("blobGet", 403, "AuthenticationFailed", "the credentials"),
            ("getSecret", 401, "Unauthorized", "the credentials"),
            ("getSecret", 403, "Forbidden", "may not do that"),
            ("blobGet", 503, "ServerBusy", "Try again later"),
            ("blobPut", 409, "BlobArchived", "with code BlobArchived"),
            ("blobPut", 409, "", "with HTTP 409"),
            ("blobPut", 409, "409", "with HTTP 409"),
            ("blobPut", 409, "sample name", "with HTTP 409"),
        ] {
            let text = blasto_azure_rejected(action, status, code);
            assert!(text.ends_with(reason), "{text}");
        }
    }
}
