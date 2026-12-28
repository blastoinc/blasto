//! `blasto:websocket`: an open connection that both sides can write to.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const SOCKET: Input = Input::Open("socket");

pub(super) static MODULE: Module = Module {
    name: "websocket",
    uses_http: true,
    functions: &[
        Function {
            name: "connect",
            rust: "blasto_websocket_connect",
            inputs: &[Input::Text("url")],
        },
        Function {
            name: "send",
            rust: "blasto_websocket_send",
            inputs: &[SOCKET, Input::Text("text")],
        },
        Function {
            name: "sendBytes",
            rust: "blasto_websocket_send_bytes",
            inputs: &[SOCKET, Input::Text("base64")],
        },
        Function {
            name: "next",
            rust: "blasto_websocket_next",
            inputs: &[SOCKET],
        },
        Function {
            name: "nextFull",
            rust: "blasto_websocket_next_full",
            inputs: &[SOCKET],
        },
        Function {
            name: "close",
            rust: "blasto_websocket_close",
            inputs: &[SOCKET],
        },
        Function {
            name: "closeWith",
            rust: "blasto_websocket_close_with",
            inputs: &[SOCKET, Input::Count("code"), Input::Text("reason")],
        },
    ],
    options: &[
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::Headers,
        },
        OptionField {
            name: "bearerEnv",
            rust: "bearer_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "basicEnv",
            rust: "basic_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "headersEnv",
            rust: "headers_env",
            kind: OptionKind::HeadersEnv,
        },
        OptionField {
            name: "queryEnv",
            rust: "query_env",
            kind: OptionKind::HeadersEnv,
        },
        OptionField {
            name: "protocol",
            rust: "protocol",
            kind: OptionKind::Header("Sec-WebSocket-Protocol"),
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
            name: "reconnect",
            rust: "reconnect",
            kind: OptionKind::Flag,
        },
        OptionField {
            name: "compress",
            rust: "compress",
            kind: OptionKind::Flag,
        },
        OptionField {
            name: "startWith",
            rust: "start_with",
            kind: OptionKind::TextFor(&["connect"]),
        },
    ],
    options_type: "BlastoWebsocketOptions",
    renamed: &[
        ("open", "connect"),
        ("receive", "next"),
        ("nextMessage", "next"),
    ],
    runtime: include_str!("websocket.rs.template"),
    offline: include_str!("websocket_offline.rs.template"),
    native: include_str!("websocket_native.rs.template"),
    crates: include_str!("websocket.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("websocket_worker.rs.template"),
        javascript: include_str!("websocket_worker.mjs.template"),
    }),
};

// Compile the same checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("http.rs.template");
    include!("http_worker.rs.template");
    include!("websocket.rs.template");
    include!("websocket_worker.rs.template");

    std::thread_local! {
        static REPLIES: std::cell::RefCell<Vec<&'static str>> = const { std::cell::RefCell::new(Vec::new()) };
        static ASKED: std::cell::RefCell<Vec<String>> = const { std::cell::RefCell::new(Vec::new()) };
    }

    // Stand in for the Worker. Each call takes the next reply.
    fn blasto_std_host(request: &str) -> Result<String, String> {
        ASKED.with_borrow_mut(|asked| asked.push(request.to_owned()));
        let reply = REPLIES.with_borrow_mut(|replies| {
            if replies.is_empty() {
                ""
            } else {
                replies.remove(0)
            }
        });
        match reply.strip_prefix('!') {
            Some(reason) => Err(reason.into()),
            None => Ok(reply.into()),
        }
    }

    fn open(replies: &[&'static str]) -> String {
        REPLIES.with_borrow_mut(|all| {
            *all = [&[""], replies].concat();
        });
        blasto_websocket_connect("wss://cafe.example/orders".into(), Default::default()).unwrap()
    }

    #[test]
    fn a_connection_follows_the_rules_of_a_request() {
        let options = BlastoWebsocketOptions {
            bearer_env: Some("CAFE_TOKEN"),
            query_env: vec![("key", "CAFE_KEY")],
            protocol: Some("tea.v2, tea.v1".into()),
            compress: Some(true),
            timeout_ms: Some(500),
            ..Default::default()
        };
        blasto_websocket_connect("wss://cafe.example/orders?table=3".into(), options).unwrap();
        let asked = ASKED.with_borrow(|asked| asked[0].clone());
        let sent: serde_json::Value = serde_json::from_str(&asked).unwrap();
        assert_eq!(sent["shape"], "open");
        assert_eq!(sent["protocols"], "tea.v2,tea.v1");
        assert_eq!(sent["http"]["shape"], "socket");
        assert_eq!(sent["http"]["method"], "GET");
        assert_eq!(sent["http"]["url"], "https://cafe.example/orders?table=3");
        assert_eq!(sent["http"]["timeoutMs"], 500);
        assert_eq!(sent["http"]["queryEnv"][0][1], "CAFE_KEY");
        assert_eq!(
            sent["http"]["headers"].to_string(),
            r#"[["Sec-WebSocket-Protocol","tea.v2, tea.v1"],["Sec-WebSocket-Extensions","permessage-deflate"],["User-Agent","blasto"],["Upgrade","websocket"]]"#
        );
    }

    #[test]
    fn a_mistake_is_refused_before_anything_is_sent() {
        let reason = |url: &str, options| match blasto_websocket_prepare(url, options) {
            Ok(_) => panic!("{url} was accepted"),
            Err(reason) => reason,
        };
        let none = BlastoWebsocketOptions::default;
        let start = "start the web address with wss:// or ws://";
        for url in ["https://cafe.example", "cafe.example", ""] {
            assert_eq!(reason(url, none()), start);
        }
        assert!(reason("wss://cafe.example/#menu", none()).contains("starts with #"));
        assert!(reason("wss://me:pass@cafe.example", none()).contains("no user name"));
        assert!(reason("wss://cafe.example/two words", none()).contains("without spaces"));
        let secret = || BlastoWebsocketOptions {
            bearer_env: Some("CAFE_TOKEN"),
            ..none()
        };
        let plain = "use wss:// when a connection carries a secret";
        assert_eq!(reason("ws://cafe.example", secret()), plain);
        assert!(blasto_websocket_prepare("ws://localhost:8080", secret()).is_ok());
        for name in ["Upgrade", "connection", "Sec-WebSocket-Key", "Host"] {
            let options = BlastoWebsocketOptions {
                headers: vec![(name, "x".into())],
                ..none()
            };
            assert!(
                reason("wss://cafe.example", options).contains("leave the"),
                "{name}"
            );
        }
        for protocol in ["", "tea,", "two words", "tea\r\nX: 1"] {
            let options = BlastoWebsocketOptions {
                protocol: Some(protocol.into()),
                ..none()
            };
            assert!(reason("wss://cafe.example", options).contains("protocol"));
        }
    }

    #[test]
    fn messages_keep_their_kind_and_the_end_is_empty_text() {
        let socket = open(&["tTea", "t", "bAP8=", "w", "c1000 ZG9uZQ=="]);
        let next = || blasto_websocket_next(socket.clone());
        assert_eq!(next().unwrap(), "Tea");
        // Empty text would look like the end, so it is skipped. A file waits.
        for _ in 0..2 {
            assert!(next().unwrap_err().contains("nextFull"));
        }
        let full = || blasto_websocket_next_full(socket.clone());
        assert_eq!(full().unwrap(), r#"{"type":"bytes","base64":"AP8="}"#);
        assert_eq!(next().unwrap_err(), "no message came in time");
        assert_eq!(next().unwrap(), "");
        assert_eq!(next().unwrap(), "");
        assert_eq!(full().unwrap_err(), BLASTO_WEBSOCKET_CLOSED);
        let sent = blasto_websocket_send(socket.clone(), "Tea".into());
        assert_eq!(sent.unwrap_err(), BLASTO_WEBSOCKET_CLOSED);
        assert_eq!(blasto_websocket_close(socket).unwrap(), "OK");

        let socket = open(&["t", "c4001 dG9vICJzbG93Ig=="]);
        let full = || blasto_websocket_next_full(socket.clone()).unwrap();
        assert_eq!(full(), r#"{"type":"text","text":""}"#);
        assert_eq!(
            full(),
            r#"{"type":"close","code":4001,"reason":"too \"slow\""}"#
        );
    }

    #[test]
    fn a_broken_connection_is_a_failure_once() {
        let socket = open(&["!the connection broke off"]);
        let next = || blasto_websocket_next(socket.clone());
        assert_eq!(next().unwrap_err(), BLASTO_WEBSOCKET_BROKEN);
        assert_eq!(next().unwrap(), "");
        for other in ["", "tea", "0", "4000000000"] {
            assert!(blasto_websocket_next(other.into()).is_err(), "{other}");
        }
    }

    #[test]
    fn a_lost_connection_opens_again_if_the_program_wants_that() {
        let start = |replies: &[&'static str]| {
            REPLIES.with_borrow_mut(|all| *all = [&["", ""], replies].concat());
            ASKED.with_borrow_mut(Vec::clear);
            let options = BlastoWebsocketOptions {
                reconnect: Some(true),
                start_with: Some("hello".into()),
                ..Default::default()
            };
            blasto_websocket_connect("wss://cafe.example".into(), options).unwrap()
        };
        let asked = |part: &str| {
            ASKED.with_borrow(|all| all.iter().filter(|text| text.contains(part)).count())
        };
        let broken = "!the connection broke off";
        // The program gets the next text and does not notice the break.
        let socket = start(&["tTea", broken, "", "", "tPie", "c1012 ", "", "", "tJam"]);
        for text in ["Tea", "Pie", "Jam"] {
            assert_eq!(blasto_websocket_next(socket.clone()).unwrap(), text);
        }
        assert_eq!(asked(r#""shape":"open""#), 3);
        assert_eq!(asked(r#""text":"hello""#), 3);

        // While the service stays away, each call says so and tries again later.
        let socket = start(&[broken, "!HTTP 503", "!HTTP 503", "", "", "c1000 "]);
        let full = || blasto_websocket_next_full(socket.clone());
        assert_eq!(full().unwrap_err(), "HTTP 503");
        assert_eq!(full().unwrap_err(), "HTTP 503");
        assert_eq!(full().unwrap(), r#"{"type":"reconnected"}"#);
        assert!(full().unwrap().contains(r#""type":"close","code":1000"#));
        assert_eq!(full().unwrap_err(), BLASTO_WEBSOCKET_CLOSED);
        assert_eq!(asked(r#""pause":0"#), 2);
        assert_eq!(asked(r#""pause":500"#), 1);
        assert_eq!(asked(r#""pause":1000"#), 1);

        // Sending opens it too. What came in before the break is still there.
        let socket = start(&["!this connection is closed", "tLast", broken]);
        let sent = blasto_websocket_send(socket.clone(), "Tea".into());
        assert_eq!(sent.unwrap(), "OK");
        assert_eq!(asked(r#""text":"Tea""#), 2);
        REPLIES.with_borrow_mut(|all| *all = vec!["tNew"]);
        assert_eq!(blasto_websocket_next(socket.clone()).unwrap(), "Last");
        assert_eq!(blasto_websocket_next(socket).unwrap(), "New");

        // A service that drops everyone does not keep one call busy.
        let socket = start(&[broken, "", "", broken, "", "", "tTea"]);
        let next = || blasto_websocket_next(socket.clone());
        assert_eq!(next().unwrap_err(), BLASTO_WEBSOCKET_BROKEN);
        assert_eq!(asked(r#""shape":"open""#), 2);
        assert_eq!(next().unwrap(), "Tea");

        // The last words of a service count, even if it did not wait for ours.
        let closed = "!this connection is closed";
        let socket = start(&[broken, "", closed, "tSold out", "c1000 "]);
        for text in ["Sold out", "", ""] {
            assert_eq!(blasto_websocket_next(socket.clone()).unwrap(), text);
        }
        assert_eq!(asked(r#""shape":"open""#), 2);

        // A service that said goodbye is done.
        let socket = start(&["!this connection is closed", "c1000 "]);
        let sent = blasto_websocket_send(socket.clone(), "Tea".into());
        assert_eq!(sent.unwrap_err(), BLASTO_WEBSOCKET_CLOSED);
        assert_eq!(blasto_websocket_next(socket).unwrap(), "");
        assert_eq!(asked(r#""shape":"open""#), 1);
    }

    #[test]
    fn a_goodbye_has_a_code_that_a_program_may_send() {
        let socket = open(&[]);
        let close =
            |code, reason: &str| blasto_websocket_close_with(socket.clone(), code, reason.into());
        for code in [0, 999, 1001, 1005, 2999, 5000, 70_000] {
            assert!(close(code, "").is_err(), "{code}");
        }
        assert!(close(1000, &"x".repeat(124)).is_err());
        assert_eq!(close(4000, "bye").unwrap(), "OK");
        let last = ASKED.with_borrow(|asked| asked.last().cloned().unwrap());
        assert!(last.ends_with(r#""code":4000,"reason":"bye"}"#), "{last}");
    }

    #[test]
    fn only_a_few_connections_stay_open() {
        let all: Vec<_> = (0..BLASTO_WEBSOCKET_OPEN).map(|_| open(&[])).collect();
        let more = blasto_websocket_connect("wss://cafe.example".into(), Default::default());
        assert!(more.unwrap_err().starts_with("8 connections are open"));
        blasto_websocket_close(all[0].clone()).unwrap();
        assert!(open(&[]).parse::<u32>().is_ok());
        drop(BlastoWebsocketVisit);
        assert!(blasto_websocket_next(all[1].clone()).is_err());
    }
}
