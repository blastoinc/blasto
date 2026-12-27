//! `blasto:sqs`: Amazon SQS with signed requests on every target.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "sqs",
    uses_http: false,
    functions: &[
        Function {
            name: "send",
            rust: "blasto_sqs_send_message",
            inputs: &[Input::Text("queueUrl"), Input::Text("message")],
        },
        Function {
            name: "receive",
            rust: "blasto_sqs_receive",
            inputs: &[Input::Text("queueUrl")],
        },
        Function {
            name: "delete",
            rust: "blasto_sqs_delete",
            inputs: &[Input::Text("queueUrl"), Input::Text("receipt")],
        },
        Function {
            name: "run",
            rust: "blasto_sqs_run",
            inputs: &[Input::Text("action"), Input::Text("input")],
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
    options_type: "BlastoSqsOptions",
    renamed: &[
        ("sendMessage", "send"),
        ("receiveMessage", "receive"),
        ("deleteMessage", "delete"),
    ],
    runtime: include_str!("sqs.rs.template"),
    offline: include_str!("sqs_offline.rs.template"),
    native: include_str!("sqs_native.rs.template"),
    crates: include_str!("sqs.crates.template"),
    worker: Some(super::REST_SHARED_WORKER),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("sign.rs.template");
    include!("sqs.rs.template");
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

    const QUEUE: &str = "https://sqs.eu-west-1.amazonaws.com/1/orders";

    #[test]
    fn a_general_call_names_the_action_and_the_region_of_the_queue() {
        let run = |action: &str, input: &str| {
            blasto_sqs_run(action.into(), input.into(), Default::default())
        };
        let sent = message(run("PurgeQueue", &format!("{{\"QueueUrl\":\"{QUEUE}\"}}")));
        assert_eq!(sent["service"], "sqs");
        assert_eq!(sent["region"], "eu-west-1");
        let request = &sent["request"];
        assert_eq!(request["extra"][0][1], "AmazonSQS.PurgeQueue");
        assert_eq!(request["contentType"], "application/x-amz-json-1.0");
        let sent = message(run("ListQueues", ""));
        assert_eq!(sent["region"], "");
        assert_eq!(sent["request"]["body"], "{}");
        assert!(run("List Queues", "").unwrap_err().contains("CreateQueue"));
        for input in ["[]", "Tea", "{"] {
            assert!(
                run("ListQueues", input).unwrap_err().contains("JSON"),
                "{input}"
            );
        }
    }

    #[test]
    fn a_wrong_input_gives_a_reason() {
        let none = BlastoSqsOptions::default;
        for queue in ["", "orders", "https://sqs.test/a b"] {
            let refused = blasto_sqs_receive(queue.into(), none());
            assert!(refused.unwrap_err().contains("full address"));
        }
        let empty = blasto_sqs_send_message(QUEUE.into(), "".into(), none());
        assert!(empty.unwrap_err().contains("empty"));
        assert!(blasto_sqs_delete(QUEUE.into(), "".into(), none()).is_err());
        // A queue without a message sends an empty object.
        assert_eq!(
            blasto_sqs_receive(QUEUE.into(), none()).unwrap_err(),
            "no message is waiting"
        );
    }
}
