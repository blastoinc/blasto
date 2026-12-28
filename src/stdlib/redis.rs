//! `blasto:redis`: small text values through Redis or a Workers KV binding.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const KV: &[&str] = &[
    "get", "set", "del", "exists", "incr", "getBytes", "setBytes",
];
const SUBSCRIPTION: &[Input] = &[Input::Open("subscription")];
const KEY: &[Input] = &[Input::Text("key")];

pub(super) static MODULE: Module = Module {
    name: "redis",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_redis_get",
            inputs: KEY,
        },
        Function {
            name: "set",
            rust: "blasto_redis_set",
            inputs: &[Input::Text("key"), Input::Text("value")],
        },
        Function {
            name: "del",
            rust: "blasto_redis_del",
            inputs: KEY,
        },
        Function {
            name: "exists",
            rust: "blasto_redis_exists",
            inputs: KEY,
        },
        Function {
            name: "incr",
            rust: "blasto_redis_incr",
            inputs: KEY,
        },
        Function {
            name: "command",
            rust: "blasto_redis_command",
            inputs: &[Input::Text("name"), Input::Values("values")],
        },
        Function {
            name: "transaction",
            rust: "blasto_redis_transaction",
            inputs: &[Input::Text("commands")],
        },
        Function {
            name: "getBytes",
            rust: "blasto_redis_get_bytes",
            inputs: KEY,
        },
        Function {
            name: "setBytes",
            rust: "blasto_redis_set_bytes",
            inputs: &[Input::Text("key"), Input::Text("valueBase64")],
        },
        Function {
            name: "subscribe",
            rust: "blasto_redis_subscribe",
            inputs: &[Input::Values("channels")],
        },
        Function {
            name: "next",
            rust: "blasto_redis_next",
            inputs: SUBSCRIPTION,
        },
        Function {
            name: "nextFull",
            rust: "blasto_redis_next_full",
            inputs: SUBSCRIPTION,
        },
        Function {
            name: "close",
            rust: "blasto_redis_close",
            inputs: SUBSCRIPTION,
        },
    ],
    options: &[
        OptionField {
            name: "urlEnv",
            rust: "url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "binding",
            rust: "binding",
            kind: OptionKind::BindingFor(KV),
        },
        OptionField {
            name: "ttlSeconds",
            rust: "ttl_seconds",
            kind: OptionKind::CountFor(&["set", "setBytes"]),
        },
        OptionField {
            name: "base64",
            rust: "base64",
            kind: OptionKind::FlagFor(&["command", "transaction"]),
        },
        OptionField {
            name: "pattern",
            rust: "pattern",
            kind: OptionKind::FlagFor(&["subscribe"]),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(&["subscribe"]),
        },
        OptionField {
            name: "sharded",
            rust: "sharded",
            kind: OptionKind::FlagFor(&["subscribe"]),
        },
        OptionField {
            name: "reconnect",
            rust: "reconnect",
            kind: OptionKind::FlagFor(&["subscribe"]),
        },
    ],
    options_type: "BlastoRedisOptions",
    renamed: &[
        ("delete", "del"),
        ("increment", "incr"),
        ("put", "set"),
        ("setEx", "set"),
        ("call", "command"),
        ("sendCommand", "command"),
        ("multi", "transaction"),
        ("pipeline", "transaction"),
        ("getBuffer", "getBytes"),
        ("setBuffer", "setBytes"),
        ("psubscribe", "subscribe"),
        ("ssubscribe", "subscribe"),
        ("nextMessage", "next"),
        ("unsubscribe", "close"),
    ],
    runtime: include_str!("redis.rs.template"),
    offline: include_str!("redis_offline.rs.template"),
    native: include_str!("redis_native.rs.template"),
    crates: include_str!("redis.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("redis_worker.rs.template"),
        javascript: include_str!("redis_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("words.rs.template");
    include!("wire.rs.template");
    include!("redis.rs.template");
    include!("redis_worker.rs.template");

    // Stand in for the Worker so a message can be inspected here.
    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    fn lasting(seconds: u32) -> BlastoRedisOptions {
        BlastoRedisOptions {
            ttl_seconds: Some(seconds),
            ..Default::default()
        }
    }

    #[test]
    fn a_worker_gets_the_name_of_a_binding() {
        let none = BlastoRedisOptions::default;
        let key = || "menu \"today\"".to_owned();
        for (result, action) in [
            (blasto_redis_get(key(), none()), "get"),
            (blasto_redis_del(key(), none()), "del"),
            (blasto_redis_exists(key(), none()), "exists"),
        ] {
            let data = message(result);
            assert_eq!(data["module"], "redis");
            assert_eq!(data["action"], action);
            assert_eq!(data["key"], key());
            assert_eq!(data["value"], "");
            assert_eq!(data["ttl"], 0);
            assert_eq!(data["bytes"], false);
            assert_eq!(data["url"], "REDIS_URL");
            assert_eq!(data["binding"], "");
            assert_eq!(data["commands"], serde_json::json!([]));
        }
        let options = BlastoRedisOptions {
            binding: Some("MENU_KV"),
            ..lasting(60)
        };
        let data = message(blasto_redis_set(key(), "Tea".into(), options));
        assert_eq!(data["action"], "set");
        assert_eq!(data["value"], "Tea");
        assert_eq!(data["ttl"], 60);
        assert_eq!(data["binding"], "MENU_KV");
    }

    #[test]
    fn a_command_travels_as_separate_words() {
        let none = BlastoRedisOptions::default;
        let send =
            |name: &str, values: &str| blasto_redis_command(name.into(), values.into(), none());
        let words = |name: &str, values: &str| message(send(name, values))["commands"].clone();
        assert_eq!(words("ping", "[]"), serde_json::json!([["PING"]]));
        assert_eq!(
            words("config get", r#" ["maxmemory"] "#),
            serde_json::json!([["CONFIG", "GET", "maxmemory"]])
        );
        // Every number keeps its digits, and text keeps every letter.
        let list =
            r#"["a b\r\nDEL x", 9007199254740993, -1.50, "\ud83c\udf75\u00e9\"\\\/\b\f\t", ""]"#;
        assert_eq!(
            words("RPUSH", list),
            serde_json::json!([[
                "RPUSH",
                "a b\r\nDEL x",
                "9007199254740993",
                "-1.50",
                "\u{1f375}é\"\\/\u{8}\u{c}\t",
                ""
            ]])
        );
        for values in [
            "",
            "tea",
            "[",
            "[1",
            "[1,]",
            "[,1]",
            "[1 2]",
            "[true]",
            "[null]",
            "[[1]]",
            "[1]]",
            "[1] x",
            "[-]",
            "[1e999]",
            r#"["a]"#,
            r#"["\x"]"#,
            r#"["\ud83c"]"#,
            "[\"a\nb\"]",
        ] {
            assert_eq!(
                send("SET", values).unwrap_err(),
                BLASTO_REDIS_LIST,
                "{values}"
            );
        }
        let large = format!("[\"{}\"]", "x".repeat(BLASTO_REDIS_LIMIT));
        assert!(send("SET", &large).unwrap_err().contains("1 MiB"));
    }

    #[test]
    fn a_group_of_commands_travels_as_one_call() {
        let send = |list: &str| blasto_redis_transaction(list.into(), Default::default());
        let data = message(send(r#" [ ["incr", "visits"] , ["EXPIRE","visits",60] ] "#));
        assert_eq!(data["action"], "transaction");
        assert_eq!(
            data["commands"],
            serde_json::json!([["INCR", "visits"], ["EXPIRE", "visits", "60"]])
        );
        for list in [
            "",
            "[]",
            "[[]]",
            r#"["INCR"]"#,
            r#"[["INCR"]"#,
            r#"[["INCR"]] x"#,
        ] {
            assert_eq!(send(list).unwrap_err(), BLASTO_REDIS_GROUP, "{list}");
        }
        assert!(send(r#"[["GET","a"],["EXEC"]]"#).is_err());
    }

    #[test]
    fn a_command_cannot_change_the_connection() {
        let send = |name: &str| blasto_redis_command(name.into(), "[]".into(), Default::default());
        for (name, reason) in [
            ("subscribe", "use subscribe"),
            ("MONITOR", "only one reply"),
            ("multi", "use transaction"),
            ("WATCH", "use transaction"),
            ("SELECT", "in the address"),
            (" auth", "in the address"),
            ("CLIENT REPLY", "later calls"),
            ("", "name of one Redis command"),
            ("GET\r\nDEL", "name of one Redis command"),
        ] {
            assert!(send(name).unwrap_err().contains(reason), "{name}");
        }
        for name in ["JSON.SET", "FT.SEARCH", "FCALL_RO", "acl whoami"] {
            assert!(send(name).is_ok(), "{name}");
        }
    }

    #[test]
    fn files_travel_as_base64() {
        let file = || BlastoRedisOptions {
            base64: Some(true),
            ..Default::default()
        };
        // The name and the numbers of a command stay as they are written.
        let sent = |values: &str| blasto_redis_command("set range".into(), values.into(), file());
        let data = message(sent(r#"["/wA=", 12, ""]"#));
        assert_eq!(data["bytes"], true);
        assert_eq!(
            data["commands"],
            serde_json::json!([["U0VU", "UkFOR0U=", "/wA=", "MTI=", ""]])
        );
        assert_eq!(sent(r#"["Tea!"]"#).unwrap_err(), BLASTO_REDIS_FILES);
        assert_eq!(sent("[").unwrap_err(), BLASTO_REDIS_LIST);
        let data = message(blasto_redis_transaction(
            r#"[["get","/wA="]]"#.into(),
            file(),
        ));
        assert_eq!(data["commands"], serde_json::json!([["R0VU", "/wA="]]));
        assert_eq!(
            blasto_redis_transaction("[[3]]".into(), file()).unwrap_err(),
            BLASTO_REDIS_GROUP
        );
        let data = message(blasto_redis_set_bytes(
            "a".into(),
            "/wA=".into(),
            lasting(9),
        ));
        assert_eq!(
            (&data["action"], &data["value"]),
            (&"setBytes".into(), &"/wA=".into())
        );
        assert!(blasto_redis_set_bytes("a".into(), "tea".into(), lasting(9)).is_err());
        let large = blasto_wire_base64(&vec![0; BLASTO_REDIS_LIMIT + 1]);
        let failed = blasto_redis_set_bytes("a".into(), large, Default::default());
        assert!(failed.unwrap_err().contains("1 MiB"));
    }

    #[test]
    fn a_subscription_checks_its_channels_and_time() {
        let open = |channels: &str, timeout_ms| {
            let options = BlastoRedisOptions {
                timeout_ms,
                ..Default::default()
            };
            blasto_redis_subscribe(channels.into(), options)
        };
        for channels in ["", "orders", "[]", r#"[""]"#, r#"["a"] x"#] {
            assert_eq!(
                open(channels, None).unwrap_err(),
                BLASTO_REDIS_CHANNELS,
                "{channels}"
            );
        }
        assert!(open(r#"["a"]"#, Some(0)).is_err());
        assert!(open(r#"["a"]"#, Some(600_001)).is_err());
        let id = open(r#"["a", "b"]"#, None).unwrap();
        for other in ["", "tea", "0", "4000000000"] {
            assert!(blasto_redis_next(other.into())
                .unwrap_err()
                .contains("subscribe"));
        }
        assert_eq!(blasto_redis_close(id.clone()).unwrap(), "OK");
        assert_eq!(blasto_redis_close(id.clone()).unwrap(), "OK");
        assert_eq!(blasto_redis_next(id).unwrap_err(), BLASTO_REDIS_CLOSED);
    }

    #[test]
    fn the_address_comes_from_a_named_variable() {
        let prepare = |options| blasto_redis_prepare("get", "menu".into(), String::new(), options);
        let request = prepare(BlastoRedisOptions::default()).unwrap();
        assert_eq!(request.url_env, "REDIS_URL");
        let named = BlastoRedisOptions {
            url_env: Some("CAFE_REDIS_URL"),
            ..Default::default()
        };
        assert_eq!(prepare(named).unwrap().url_env, "CAFE_REDIS_URL");

        for (url, valid) in [
            ("redis://127.0.0.1:6379", true),
            ("rediss://cache.test/1", true),
            ("https://cache.test", false),
            ("unix:///tmp/redis.sock", false),
            ("127.0.0.1:6379", false),
        ] {
            assert_eq!(blasto_redis_address(url), valid, "{url}");
        }
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let check = |key: &str, value: &str, options| {
            blasto_redis_prepare("set", key.into(), value.into(), options).map(|_| ())
        };
        let none = BlastoRedisOptions::default;
        assert!(check(&"x".repeat(512), "", none()).is_ok());
        for key in ["", "a\0b", &"x".repeat(513)] {
            assert!(check(key, "", none()).unwrap_err().contains("key"));
        }
        assert!(check("menu", "Tea", lasting(1)).is_ok());
        assert!(check("menu", "Tea", lasting(0)).is_err());

        let large = "x".repeat(BLASTO_REDIS_LIMIT);
        assert!(check("menu", &large, none()).is_ok());
        assert!(check("menu", &format!("{large}x"), none()).is_err());
        assert!(blasto_redis_text(large.clone().into_bytes()).is_ok());
        assert!(blasto_redis_text((large + "x").into_bytes()).is_err());
        assert!(blasto_redis_text(vec![0xff]).is_err());
    }

    #[test]
    fn a_cluster_has_slots_and_several_addresses() {
        // The first two values come from the Redis Cluster specification.
        for (key, slot) in [
            ("123456789", 0x31c3),
            ("", 0),
            ("foo", 12182),
            ("{foo}.tea", 12182),
            ("a{foo}{bar}", 12182),
        ] {
            assert_eq!(blasto_redis_slot(key.as_bytes()), slot, "{key}");
        }
        assert_ne!(blasto_redis_slot(b"{}foo"), blasto_redis_slot(b"{}bar"));
        for (text, count) in [
            ("redis://a", 1),
            ("redis://:pa,ss@a:1", 1),
            ("redis://a:1, rediss://b:2,redis://c", 3),
        ] {
            let found = blasto_redis_addresses(text);
            assert_eq!(found.len(), count, "{text}");
            assert!(found.iter().all(|one| blasto_redis_address(one)));
        }
        let options = BlastoRedisOptions {
            sharded: Some(true),
            pattern: Some(true),
            ..Default::default()
        };
        let both = blasto_redis_subscribe(r#"["orders"]"#.into(), options);
        assert!(both.unwrap_err().contains("whole name"));
    }

    #[test]
    fn a_rejection_shows_only_a_short_code() {
        for (action, code, reason) in [
            ("incr", "ERR", "too large to count"),
            ("get", "ERR", "with code ERR"),
            ("get", "NOAUTH", "user name or password"),
            ("get", "WRONGPASS", "user name or password"),
            ("get", "WRONGTYPE", "another kind of value"),
            ("set", "OOM", "is full"),
            ("set", "READONLY", "with code READONLY"),
        ] {
            let text = blasto_redis_rejected(action, Some(code), "");
            assert!(text.ends_with(reason), "{text}");
        }
        for (detail, reason) in [
            (
                "unknown command 'TEA', with args",
                "does not know this command",
            ),
            (
                "wrong number of arguments for 'set'",
                "more or fewer values",
            ),
            ("syntax error", "in the wrong place"),
            (
                "value is not an integer or out of range",
                "too large to count",
            ),
            ("private-detail", "with code ERR"),
        ] {
            let text = blasto_redis_rejected("command", Some("ERR"), detail);
            assert!(text.ends_with(reason), "{text}");
        }
        for code in [None, Some("sam:pw@cache.test")] {
            let text = blasto_redis_rejected("get", code, "sam:pw");
            assert_eq!(text, "the cache rejected the request");
        }
    }
}
