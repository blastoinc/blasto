//! `blasto:fastmail`: Read the café inbox, save a draft and send a reply from Fastmail.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "fastmail",
    uses_http: false,
    functions: &[
        Function {
            name: "listMessages",
            rust: "blasto_fastmail_list_messages",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "listThreads",
            rust: "blasto_fastmail_list_threads",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "getMessage",
            rust: "blasto_fastmail_get_message",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "getAttachment",
            rust: "blasto_fastmail_get_attachment",
            inputs: &[Input::Text("id"), Input::Text("attachmentId")],
        },
        Function {
            name: "listDrafts",
            rust: "blasto_fastmail_list_drafts",
            inputs: &[],
        },
        Function {
            name: "createDraft",
            rust: "blasto_fastmail_create_draft",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "updateDraft",
            rust: "blasto_fastmail_update_draft",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "deleteDraft",
            rust: "blasto_fastmail_delete_draft",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "send",
            rust: "blasto_fastmail_send",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "sendDraft",
            rust: "blasto_fastmail_send_draft",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "listLabels",
            rust: "blasto_fastmail_list_labels",
            inputs: &[],
        },
        Function {
            name: "createLabel",
            rust: "blasto_fastmail_create_label",
            inputs: &[Input::Text("name")],
        },
        Function {
            name: "deleteLabel",
            rust: "blasto_fastmail_delete_label",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "addLabel",
            rust: "blasto_fastmail_add_label",
            inputs: &[Input::Text("id"), Input::Text("labelId")],
        },
        Function {
            name: "removeLabel",
            rust: "blasto_fastmail_remove_label",
            inputs: &[Input::Text("id"), Input::Text("labelId")],
        },
        Function {
            name: "markRead",
            rust: "blasto_fastmail_mark_read",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "markUnread",
            rust: "blasto_fastmail_mark_unread",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "archive",
            rust: "blasto_fastmail_archive",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "trash",
            rust: "blasto_fastmail_trash",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "deleteMessage",
            rust: "blasto_fastmail_delete_message",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "run",
            rust: "blasto_fastmail_run",
            inputs: &[Input::Text("method"), Input::Text("json")],
        },
        Function {
            name: "request",
            rust: "blasto_fastmail_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_fastmail_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_fastmail_request_full",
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
            name: "urlEnv",
            rust: "url_env",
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
    options_type: "BlastoFastmailOptions",
    renamed: &[("list", "listMessages"), ("read", "getMessage")],
    runtime: include_str!("fastmail.rs.template"),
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
    include!("mail.rs.template");
    include!("fastmail.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_token_goes_only_to_a_safe_address() {
        let end = std::time::Instant::now() + std::time::Duration::from_secs(9);
        let send = |at: &str| {
            blasto_fastmail_send_one(
                &Default::default(),
                end,
                ("send", "POST", at),
                ("application/json", "{}".into()),
            )
        };
        for at in [
            "http://files.cafe.test/up/",
            "https://me@files.cafe.test/up/",
            "https://files.cafe.test",
            "https://files.cafe.test/../up",
            "files.cafe.test/up",
            "",
        ] {
            assert!(send(at).is_err(), "{at}");
        }
        let request: serde_json::Value =
            serde_json::from_str(&send("https://files.cafe.test/up/").unwrap()).unwrap();
        assert_eq!(request["tokenEnv"], "FASTMAIL_ACCESS_TOKEN");
        assert!(request.get("secret").is_none());
    }

    #[test]
    fn a_failed_method_is_an_error() {
        let refused = blasto_rest_parse(
            r#"{"notUpdated":{"m1":{"type":"notFound","description":"private-detail"}}}"#,
        )
        .unwrap();
        let reason = blasto_fastmail_changed(&refused).unwrap_err();
        assert_eq!(reason, "Fastmail has nothing with this ID");
        let odd = blasto_rest_parse(r#"{"type":"private detail"}"#).unwrap();
        assert_eq!(
            blasto_fastmail_refused(&odd),
            "Fastmail refused this (no reason)"
        );
        let fine = blasto_rest_parse(r#"{"updated":{"m1":null},"notUpdated":null}"#).unwrap();
        assert!(blasto_fastmail_changed(&fine).is_ok());
    }

    #[test]
    fn a_sender_fits_its_own_address_or_a_whole_domain() {
        let people = blasto_rest_parse(
            r#"{"list":[{"id":"a","email":"sam@cafe.test"},{"id":"b","email":"*@shop.test"}]}"#,
        )
        .unwrap();
        let id = |from| blasto_fastmail_identity(&people, from).map(|(id, _)| id);
        assert_eq!(id(None), Some("a"));
        assert_eq!(id(Some("Sam@Cafe.Test")), Some("a"));
        assert_eq!(id(Some("tea@shop.test")), Some("b"));
        assert_eq!(id(Some("tea@notshop.test")), None);
    }

    #[test]
    fn bad_input_stops_before_anything_is_sent() {
        for method in [
            "",
            "Email",
            "Email/",
            "Email/get/x",
            "Email/g t",
            "Email/\"get",
        ] {
            let reason = blasto_fastmail_run(method.into(), "{}".into(), Default::default());
            assert_eq!(reason.unwrap_err(), "name one method, such as Email/query");
        }
        assert!(blasto_fastmail_run("Email/get".into(), "[]".into(), Default::default()).is_err());
        assert!(
            blasto_fastmail_add_label("m1".into(), "a/b".into(), Default::default())
                .unwrap_err()
                .contains("one folder")
        );
        assert!(blasto_fastmail_create_label("a\nb".into(), Default::default()).is_err());
    }
}
