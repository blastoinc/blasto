//! `blasto:rabbitmq`: Send and read messages, manage queues and exchanges, and
//! reach every other part of RabbitMQ.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

/// The calls that speak to the server itself, not to its management API.
const QUEUES: &[&str] = &[
    "publish",
    "publishTo",
    "publishMany",
    "get",
    "getMessages",
    "readMessages",
    "take",
    "ack",
    "reject",
    "requeue",
    "ask",
    "createQueue",
    "describeQueue",
    "emptyQueue",
    "deleteQueue",
    "createExchange",
    "deleteExchange",
    "bindQueue",
    "unbindQueue",
    "command",
    "commands",
];

pub(super) static MODULE: Module = Module {
    name: "rabbitmq",
    uses_http: false,
    functions: &[
        Function {
            name: "publish",
            rust: "blasto_rabbitmq_publish",
            inputs: &[Input::Text("queue"), Input::Text("message")],
        },
        Function {
            name: "publishTo",
            rust: "blasto_rabbitmq_publish_to",
            inputs: &[
                Input::Text("exchange"),
                Input::Text("key"),
                Input::Text("message"),
            ],
        },
        Function {
            name: "publishMany",
            rust: "blasto_rabbitmq_publish_many",
            inputs: &[Input::Text("queue"), Input::Values("messages")],
        },
        Function {
            name: "get",
            rust: "blasto_rabbitmq_get",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "getMessages",
            rust: "blasto_rabbitmq_get_messages",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "readMessages",
            rust: "blasto_rabbitmq_read_messages",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "take",
            rust: "blasto_rabbitmq_take",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "ack",
            rust: "blasto_rabbitmq_ack_message",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "reject",
            rust: "blasto_rabbitmq_reject",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "requeue",
            rust: "blasto_rabbitmq_requeue",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "ask",
            rust: "blasto_rabbitmq_ask",
            inputs: &[Input::Text("queue"), Input::Text("message")],
        },
        Function {
            name: "createQueue",
            rust: "blasto_rabbitmq_create_queue",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "describeQueue",
            rust: "blasto_rabbitmq_describe_queue",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "emptyQueue",
            rust: "blasto_rabbitmq_empty_queue",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "deleteQueue",
            rust: "blasto_rabbitmq_delete_queue",
            inputs: &[Input::Text("queue")],
        },
        Function {
            name: "createExchange",
            rust: "blasto_rabbitmq_create_exchange",
            inputs: &[Input::Text("exchange"), Input::Text("kind")],
        },
        Function {
            name: "deleteExchange",
            rust: "blasto_rabbitmq_delete_exchange",
            inputs: &[Input::Text("exchange")],
        },
        Function {
            name: "bindQueue",
            rust: "blasto_rabbitmq_bind_queue",
            inputs: &[
                Input::Text("queue"),
                Input::Text("exchange"),
                Input::Text("key"),
            ],
        },
        Function {
            name: "unbindQueue",
            rust: "blasto_rabbitmq_unbind_queue",
            inputs: &[
                Input::Text("queue"),
                Input::Text("exchange"),
                Input::Text("key"),
            ],
        },
        Function {
            name: "command",
            rust: "blasto_rabbitmq_command",
            inputs: &[Input::Text("name"), Input::Text("fields")],
        },
        Function {
            name: "commands",
            rust: "blasto_rabbitmq_commands",
            inputs: &[Input::Values("steps")],
        },
        Function {
            name: "listQueues",
            rust: "blasto_rabbitmq_list_queues",
            inputs: &[],
        },
        Function {
            name: "request",
            rust: "blasto_rabbitmq_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_rabbitmq_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_rabbitmq_request_full",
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
            kind: OptionKind::EnvFor(&["publish", "get"]),
        },
        OptionField {
            name: "apiEnv",
            rust: "api_env",
            kind: OptionKind::EnvFor(&["request", "requestBytes", "requestFull", "listQueues"]),
        },
        OptionField {
            name: "certificateEnv",
            rust: "certificate_env",
            kind: OptionKind::EnvFor(QUEUES),
        },
        OptionField {
            name: "certificateKeyEnv",
            rust: "certificate_key_env",
            kind: OptionKind::EnvFor(QUEUES),
        },
        OptionField {
            name: "properties",
            rust: "properties",
            kind: OptionKind::TextFor(&["publish", "publishTo", "ask"]),
        },
        OptionField {
            name: "settings",
            rust: "settings",
            kind: OptionKind::TextFor(&[
                "createQueue",
                "createExchange",
                "bindQueue",
                "unbindQueue",
            ]),
        },
        OptionField {
            name: "offset",
            rust: "offset",
            kind: OptionKind::TextFor(&["getMessages", "readMessages"]),
        },
        OptionField {
            name: "limit",
            rust: "limit",
            kind: OptionKind::CountFor(&["getMessages", "readMessages"]),
        },
        OptionField {
            name: "waitMs",
            rust: "wait_ms",
            kind: OptionKind::CountFor(&[
                "get",
                "getMessages",
                "readMessages",
                "take",
                "ask",
                "commands",
            ]),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::HeadersFor(super::GENERAL),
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
    options_type: "BlastoRabbitmqOptions",
    renamed: &[
        ("send", "publish"),
        ("sendToQueue", "publish"),
        ("receive", "get"),
        ("consume", "getMessages"),
        ("nack", "requeue"),
        ("call", "ask"),
        ("purge", "emptyQueue"),
        ("assertQueue", "createQueue"),
        ("assertExchange", "createExchange"),
    ],
    runtime: include_str!("rabbitmq.rs.template"),
    offline: include_str!("rabbitmq_offline.rs.template"),
    native: include_str!("rabbitmq_native.rs.template"),
    crates: include_str!("rabbitmq.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("rabbitmq_worker.rs.template"),
        javascript: include_str!("rabbitmq_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("words.rs.template");
    include!("wire.rs.template");
    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("rabbitmq.rs.template");
    include!("rabbitmq_worker.rs.template");

    // Stand in for the Worker so a request can be inspected here.
    fn blasto_std_host(request: &str) -> Result<String, String> {
        Err(request.to_owned())
    }

    fn blasto_rest_transport(request: BlastoRestRequest) -> Result<String, String> {
        Err(format!(
            "{} {} {} {} {}",
            request.method, request.base_env, request.path, request.auth, request.token_env
        ))
    }

    fn json(text: &str) -> BlastoWireJson {
        BlastoWireJson::parse(text).unwrap()
    }

    fn none() -> BlastoRabbitmqOptions {
        BlastoRabbitmqOptions::default()
    }

    /// Write a command and read it back, as the server would.
    fn round(name: &str, fields: &str, message: Option<(&str, &[u8])>) -> String {
        let kind = blasto_rabbitmq_kind(|kind| kind.name == name).unwrap();
        let properties = message.map(|(properties, body)| (json(properties), body));
        let message = properties
            .as_ref()
            .map(|(properties, body)| (properties, *body));
        let mut bytes = Vec::new();
        blasto_rabbitmq_write(&kind, &json(fields), message, &mut bytes).unwrap();
        let mut line = line();
        // Frames can arrive in pieces of any size.
        for piece in bytes.chunks(7) {
            line.held.extend(piece);
            line.read().unwrap();
        }
        assert!(line.held.is_empty());
        let part = line.parts.pop_front().unwrap();
        assert_eq!(part.missing, Some(0));
        part.json().show().unwrap()
    }

    fn line() -> BlastoRabbitmqLine {
        BlastoRabbitmqLine {
            call: BlastoRabbitmqCall::new(&none()),
            wire: BlastoRabbitmqWire(1),
            out: Vec::new(),
            held: Vec::new(),
            parts: Default::default(),
            code: 0,
            ended: None,
        }
    }

    #[test]
    fn every_command_survives_a_round_trip() {
        for text in BLASTO_RABBITMQ_COMMANDS.lines() {
            let name = text.split(' ').nth(1).unwrap();
            let kind = blasto_rabbitmq_kind(|kind| kind.name == name).unwrap();
            assert!(
                matches!(kind.answer, "-" | "<")
                    || blasto_rabbitmq_kind(|other| other.name == kind.answer).is_some(),
                "{name}"
            );
            if name == "channel.close" {
                continue;
            }
            let fields = blasto_rabbitmq_fields(kind.fields).filter(|field| !field.0.is_empty());
            let fields: Vec<_> = fields
                .map(|(name, what)| {
                    let value = match what {
                        b's' => r#""tea é""#,
                        b'b' => "true",
                        b't' => r#"{"a":[1,-2,"x",null,{"b":false}],"c":1.5}"#,
                        _ => "7",
                    };
                    format!("\"{name}\":{value}")
                })
                .collect();
            let fields = fields.join(",");
            let body = "Tea".repeat(3000);
            let message = kind
                .message
                .then_some((r#"{"headers":{"shop":1},"priority":3}"#, body.as_bytes()));
            let mut wanted = format!("{{\"command\":\"{name}\"");
            if !fields.is_empty() {
                wanted += &format!(",{fields}");
            }
            if kind.message {
                wanted += &format!(
                    r#","body":"{body}","properties":{{"headers":{{"shop":1}},"priority":3}}"#
                );
            }
            assert_eq!(
                round(name, &format!("{{{fields}}}"), message),
                wanted + "}",
                "{name}"
            );
        }
    }

    #[test]
    fn answers_for_messages_can_come_in_any_order() {
        let count = |answers: &[(&str, u32, bool)], before| {
            let mut line = line();
            for (name, tag, multiple) in answers {
                let kind = blasto_rabbitmq_kind(|kind| kind.name == *name).unwrap();
                let fields = json(&format!(
                    "{{\"deliveryTag\":{tag},\"multiple\":{multiple}}}"
                ));
                blasto_rabbitmq_write(&kind, &fields, None, &mut line.held).unwrap();
            }
            line.read().unwrap();
            blasto_rabbitmq_confirm(&mut line, before, 4).unwrap()
        };
        let (yes, no) = ("basic.ack", "basic.nack");
        assert_eq!(count(&[(yes, 4, true)], 0), (4, 0, 0));
        assert_eq!(count(&[(yes, 0, true)], 0), (4, 0, 0));
        // The third message counts once, although two answers name it.
        let mixed = [(yes, 3, false), (yes, 2, true), (yes, 4, true)];
        assert_eq!(count(&mixed, 0), (4, 0, 0));
        let later = [(no, 8, false), (yes, 6, false), (yes, 7, true)];
        assert_eq!(count(&later, 4), (3, 0, 1));
    }

    #[test]
    fn a_wrong_field_stops_a_command() {
        let kind = blasto_rabbitmq_kind(|kind| kind.name == "basic.qos").unwrap();
        let write =
            |fields: &str| blasto_rabbitmq_write(&kind, &json(fields), None, &mut Vec::new());
        assert!(write(r#"{"prefetchCount":65535}"#).is_some());
        for wrong in [
            r#"{"tea":1}"#,
            r#"{"":1}"#,
            r#"{"prefetchCount":65536}"#,
            r#"{"prefetchCount":-1}"#,
            r#"{"prefetchCount":"1"}"#,
            r#"{"global":1}"#,
            "[]",
        ] {
            assert!(write(wrong).is_none(), "{wrong}");
        }
    }

    #[test]
    fn broken_frames_give_a_reason() {
        let kind = blasto_rabbitmq_kind(|kind| kind.name == "basic.deliver").unwrap();
        let mut bytes = Vec::new();
        let properties = json(r#"{"headers":{"a":[1,"b"]}}"#);
        blasto_rabbitmq_write(&kind, &json("{}"), Some((&properties, b"Tea")), &mut bytes).unwrap();
        // A wrong byte can give a reason or another value, but never stops the program.
        for at in 0..bytes.len() {
            for value in [0, 1, 127, 255] {
                let mut line = line();
                line.held = bytes.clone();
                line.held[at] = value;
                let _ = line.read();
            }
        }
        let mut line = line();
        line.held = vec![3, 0, 1, 0, 0, 0, 1, 65, 0xCE];
        assert_eq!(line.read().unwrap_err(), BLASTO_RABBITMQ_STRANGE);
    }

    #[test]
    fn a_call_names_variables_and_never_their_values() {
        let sent = blasto_rabbitmq_publish("orders".into(), "Tea".into(), none()).unwrap_err();
        let sent: serde_json::Value = serde_json::from_str(&sent).unwrap();
        assert_eq!(sent["shape"], "open");
        assert_eq!(sent["url"], "RABBITMQ_URL");
        let sent = blasto_rabbitmq_list_queues(none()).unwrap_err();
        assert!(
            sent.starts_with("GET RABBITMQ_API_URL /api/queues?"),
            "{sent}"
        );
        assert!(sent.ends_with(" amqp RABBITMQ_URL"), "{sent}");
    }

    #[test]
    fn wrong_values_stop_before_a_connection_opens() {
        let text = |text: &str| text.to_owned();
        for result in [
            blasto_rabbitmq_publish(text(""), text("Tea"), none()),
            blasto_rabbitmq_publish(text("a\nb"), text("Tea"), none()),
            blasto_rabbitmq_publish(text("orders"), "x".repeat(BLASTO_WIRE_LIMIT + 1), none()),
            blasto_rabbitmq_publish_many(text("orders"), text("[]"), none()),
            blasto_rabbitmq_publish_many(text("orders"), text("[1]"), none()),
            blasto_rabbitmq_publish_many(text("orders"), text(r#"[{"text":"Tea"}]"#), none()),
            blasto_rabbitmq_command(text("connection.close"), text("{}"), none()),
            blasto_rabbitmq_command(text("channel.close"), text("{}"), none()),
            blasto_rabbitmq_command(text("basic.deliver"), text("{}"), none()),
            blasto_rabbitmq_command(text("basic.publish"), text("{}"), none()),
            blasto_rabbitmq_command(text("queue.declare"), text(r#"{"tea":1}"#), none()),
            blasto_rabbitmq_commands(text(r#"[["tx.select"]]"#), none()),
            blasto_rabbitmq_ack_message(text("1"), none()),
            blasto_rabbitmq_request("GET", text("api"), text(""), none()),
        ] {
            let reason = result.unwrap_err();
            assert!(
                !reason.contains("rabbitmq\"") && !reason.starts_with("GET"),
                "{reason}"
            );
        }
    }
}
