//! `blasto:gcalendar`: List today's bookings and add a new one.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "gcalendar",
    uses_http: false,
    functions: &[
        Function {
            name: "listEvents",
            rust: "blasto_gcalendar_list_events",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "getEvent",
            rust: "blasto_gcalendar_get_event",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createEvent",
            rust: "blasto_gcalendar_create_event",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "updateEvent",
            rust: "blasto_gcalendar_update_event",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "deleteEvent",
            rust: "blasto_gcalendar_delete_event",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "request",
            rust: "blasto_gcalendar_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_gcalendar_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_gcalendar_request_full",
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
    options_type: "BlastoGcalendarOptions",
    renamed: &[],
    runtime: include_str!("gcalendar.rs.template"),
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
    include!("gcalendar.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let result = blasto_gcalendar_list_events("tea".into(), Default::default());
        assert!(result.is_ok(), "{result:?}");
        let data = message(result);
        assert_eq!(data["module"], "rest");
        assert_eq!(data["tokenEnv"], "GOOGLE_CALENDAR_ACCESS_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn bad_ids_and_text_are_rejected() {
        let result = blasto_gcalendar_get_event("a/b".into(), Default::default());
        let reason = result.unwrap_err();
        assert!(
            reason.contains("ID") || reason.contains("name") || reason.contains("use "),
            "{reason}"
        );
    }
}
