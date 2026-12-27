//! `blasto:trello`: List boards and add a card.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "trello",
    uses_http: false,
    functions: &[
        Function {
            name: "listBoards",
            rust: "blasto_trello_list_boards",
            inputs: &[],
        },
        Function {
            name: "listCards",
            rust: "blasto_trello_list_cards",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "getCard",
            rust: "blasto_trello_get_card",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createCard",
            rust: "blasto_trello_create_card",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "updateCard",
            rust: "blasto_trello_update_card",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "deleteCard",
            rust: "blasto_trello_delete_card",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "request",
            rust: "blasto_trello_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_trello_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_trello_request_full",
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
            name: "keyEnv",
            rust: "key_env",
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
    options_type: "BlastoTrelloOptions",
    renamed: &[],
    runtime: include_str!("trello.rs.template"),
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
    include!("trello.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let result = blasto_trello_list_boards(Default::default());
        assert!(result.is_ok(), "{result:?}");
        let data = message(result);
        assert_eq!(data["module"], "rest");
        assert_eq!(data["tokenEnv"], "TRELLO_ACCESS_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn bad_ids_and_text_are_rejected() {
        let result = blasto_trello_list_cards("a/b".into(), Default::default());
        let reason = result.unwrap_err();
        assert!(
            reason.contains("ID") || reason.contains("name") || reason.contains("use "),
            "{reason}"
        );
    }
}
