//! `blasto:memcached`: small text values over the Memcached protocol.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const KEY: &[Input] = &[Input::Text("key")];
const SAVE: &[Input] = &[Input::Text("key"), Input::Text("value")];

pub(super) static MODULE: Module = Module {
    name: "memcached",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_memcached_get",
            inputs: KEY,
        },
        Function {
            name: "set",
            rust: "blasto_memcached_set",
            inputs: SAVE,
        },
        Function {
            name: "add",
            rust: "blasto_memcached_add",
            inputs: SAVE,
        },
        Function {
            name: "replace",
            rust: "blasto_memcached_replace",
            inputs: SAVE,
        },
        Function {
            name: "append",
            rust: "blasto_memcached_append",
            inputs: SAVE,
        },
        Function {
            name: "prepend",
            rust: "blasto_memcached_prepend",
            inputs: SAVE,
        },
        Function {
            name: "del",
            rust: "blasto_memcached_del",
            inputs: KEY,
        },
        Function {
            name: "incr",
            rust: "blasto_memcached_incr",
            inputs: KEY,
        },
        Function {
            name: "decr",
            rust: "blasto_memcached_decr",
            inputs: KEY,
        },
        Function {
            name: "touch",
            rust: "blasto_memcached_touch",
            inputs: KEY,
        },
        Function {
            name: "getAndTouch",
            rust: "blasto_memcached_get_and_touch",
            inputs: KEY,
        },
        Function {
            name: "getMany",
            rust: "blasto_memcached_get_many",
            inputs: &[Input::Values("keys")],
        },
        Function {
            name: "gets",
            rust: "blasto_memcached_gets",
            inputs: KEY,
        },
        Function {
            name: "cas",
            rust: "blasto_memcached_cas",
            inputs: &[
                Input::Text("key"),
                Input::Text("value"),
                Input::Text("version"),
            ],
        },
        Function {
            name: "flush",
            rust: "blasto_memcached_flush",
            inputs: &[],
        },
        Function {
            name: "stats",
            rust: "blasto_memcached_stats",
            inputs: &[Input::Optional("group", "")],
        },
        Function {
            name: "version",
            rust: "blasto_memcached_version",
            inputs: &[],
        },
        Function {
            name: "getBytes",
            rust: "blasto_memcached_get_bytes",
            inputs: KEY,
        },
        Function {
            name: "setBytes",
            rust: "blasto_memcached_set_bytes",
            inputs: &[Input::Text("key"), Input::Text("valueBase64")],
        },
        Function {
            name: "command",
            rust: "blasto_memcached_command",
            inputs: &[
                Input::Text("name"),
                Input::Values("words"),
                Input::Optional("value", ""),
            ],
        },
    ],
    options: &[
        OptionField {
            name: "urlEnv",
            rust: "url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "ttlSeconds",
            rust: "ttl_seconds",
            kind: OptionKind::CountFor(&[
                "set",
                "setBytes",
                "add",
                "replace",
                "cas",
                "touch",
                "getAndTouch",
            ]),
        },
        OptionField {
            name: "amount",
            rust: "amount",
            kind: OptionKind::CountFor(&["incr", "decr"]),
        },
        OptionField {
            name: "base64",
            rust: "base64",
            kind: OptionKind::FlagFor(&["command"]),
        },
    ],
    options_type: "BlastoMemcachedOptions",
    renamed: &[
        ("delete", "del"),
        ("increment", "incr"),
        ("decrement", "decr"),
        ("put", "set"),
        ("getMulti", "getMany"),
        ("mget", "getMany"),
        ("gat", "getAndTouch"),
        ("flushAll", "flush"),
    ],
    runtime: include_str!("memcached.rs.template"),
    offline: include_str!("memcached_offline.rs.template"),
    native: include_str!("memcached_native.rs.template"),
    // Blasto speaks to the server itself. These only encrypt the connection.
    crates: include_str!("memcached.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("memcached_worker.rs.template"),
        javascript: include_str!("memcached_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("words.rs.template");
    include!("wire.rs.template");
    include!("memcached.rs.template");

    // Show what the server would receive.
    fn blasto_memcached_transport(request: BlastoMemcachedRequest) -> Result<String, String> {
        let BlastoMemcachedRequest {
            action,
            keys,
            value,
            line,
            version,
            amount,
            ttl_seconds,
            url_env,
        } = request;
        let value = line + &String::from_utf8_lossy(&value);
        Ok(format!(
            "{action} {keys:?} [{value}] {version} {amount} {ttl_seconds} {url_env}"
        ))
    }

    #[test]
    fn each_call_sends_its_own_parts() {
        let none = BlastoMemcachedOptions::default;
        let key = || "menu".to_owned();
        for (result, action) in [
            (blasto_memcached_get(key(), none()), "get"),
            (blasto_memcached_gets(key(), none()), "gets"),
            (blasto_memcached_del(key(), none()), "del"),
            (blasto_memcached_incr(key(), none()), "incr"),
            (blasto_memcached_decr(key(), none()), "decr"),
            (blasto_memcached_touch(key(), none()), "touch"),
            (blasto_memcached_get_and_touch(key(), none()), "getAndTouch"),
        ] {
            let expected = format!("{action} [\"menu\"] [] 0 1 0 MEMCACHED_URL");
            assert_eq!(result.unwrap(), expected);
        }
        for (save, action) in [
            (blasto_memcached_set as fn(_, _, _) -> _, "set"),
            (blasto_memcached_add, "add"),
            (blasto_memcached_replace, "replace"),
            (blasto_memcached_append, "append"),
            (blasto_memcached_prepend, "prepend"),
        ] {
            let options = BlastoMemcachedOptions {
                url_env: Some("CAFE_CACHE"),
                ttl_seconds: Some(60),
                amount: Some(5),
                base64: None,
            };
            let saved: Result<String, String> = save(key(), "Hot tea".into(), options);
            let expected = format!("{action} [\"menu\"] [Hot tea] 0 5 60 CAFE_CACHE");
            assert_eq!(saved.unwrap(), expected);
        }
        let largest = u64::MAX.to_string();
        let sent = blasto_memcached_cas(key(), "Tea".into(), largest.clone(), none()).unwrap();
        assert_eq!(
            sent,
            format!("cas [\"menu\"] [Tea] {largest} 1 0 MEMCACHED_URL")
        );
        assert!(blasto_memcached_cas(key(), "Tea".into(), "1 noreply".into(), none()).is_err());
        let sent = blasto_memcached_get_many(r#"["tea", "cake"]"#.into(), none()).unwrap();
        assert!(sent.starts_with(r#"getMany ["tea", "cake"] "#));
        for keys in ["", "[]", "tea", r#"["a b"]"#, r#"["a"] x"#] {
            assert!(
                blasto_memcached_get_many(keys.into(), none()).is_err(),
                "{keys}"
            );
        }
        assert!(blasto_memcached_stats("items".into(), none()).is_ok());
        assert!(blasto_memcached_stats("items\r\nflush_all".into(), none()).is_err());
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let none = BlastoMemcachedOptions::default;
        assert!(blasto_memcached_get("x".repeat(250), none()).is_ok());
        let long = "x".repeat(251);
        for key in ["", "a b", "a\r\nflush_all", "a\0b", &long] {
            let reason = blasto_memcached_get(key.into(), none()).unwrap_err();
            assert!(reason.contains("without spaces"), "{key:?}");
        }
        for (seconds, valid) in [(0, false), (2_592_000, true), (2_592_001, false)] {
            let options = BlastoMemcachedOptions {
                ttl_seconds: Some(seconds),
                ..Default::default()
            };
            let saved = blasto_memcached_set("menu".into(), "Tea".into(), options);
            assert_eq!(saved.is_ok(), valid, "{seconds}");
        }
        let large = "x".repeat(BLASTO_MEMCACHED_LIMIT);
        assert!(blasto_memcached_set("menu".into(), large.clone(), none()).is_ok());
        assert!(blasto_memcached_text(large.clone().into_bytes()).is_ok());
        let large = large + "x";
        assert!(blasto_memcached_set("menu".into(), large.clone(), none()).is_err());
        assert!(blasto_memcached_text(large.into_bytes()).is_err());
        assert!(blasto_memcached_text(vec![0xff]).is_err());
    }

    #[test]
    fn an_address_gets_a_port_and_a_form() {
        let plain = |server: &str| BlastoMemcachedPlace {
            server: server.into(),
            secure: None,
            user: None,
            binary: false,
        };
        for (url, server) in [
            ("memcache://cache.test", "cache.test:11211"),
            ("memcache://127.0.0.1:9000/", "127.0.0.1:9000"),
            ("memcache://cache.test?protocol=ascii", "cache.test:11211"),
            ("memcache://[::1]", "[::1]:11211"),
            ("memcache://[::1]:9000", "[::1]:9000"),
        ] {
            assert_eq!(blasto_memcached_place(url), Some(plain(server)), "{url}");
        }
        for (url, name) in [
            ("memcache+tls://cache.test", "cache.test"),
            ("memcache+tls://cache.test:9000/", "cache.test"),
            ("memcache+tls://[::1]:9000", "::1"),
            ("memcache+tls://[::1]", "::1"),
        ] {
            let place = blasto_memcached_place(url).unwrap();
            assert_eq!(place.secure.as_deref(), Some(name), "{url}");
        }
        for (url, binary) in [
            ("memcache://sam:p%40%3aw@cache.test", true),
            ("memcache://sam:p%40%3aw@cache.test?protocol=ascii", false),
        ] {
            let place = blasto_memcached_place(url).unwrap();
            assert_eq!(place.server, "cache.test:11211");
            assert_eq!(place.user, Some(("sam".into(), "p@:w".into())));
            assert_eq!(place.binary, binary);
        }
        for url in [
            "",
            "cache.test:11211",
            "redis://cache.test",
            "memcache://",
            "memcache://:11211",
            "memcache:///tmp/cache.sock",
            "memcache+ssl://cache.test",
            "memcache://cache.test?udp=true",
            "memcache://cache.test?timeout=-1",
            "memcache://cache.test#main",
            "memcache://sam:%4@cache.test",
            "memcache://sam:%zz@cache.test",
        ] {
            assert!(blasto_memcached_place(url).is_none(), "{url}");
        }
    }

    /// Plays the replies of a server back in small pieces.
    struct Tape(Vec<u8>, Vec<u8>);

    impl BlastoMemcachedWire for Tape {
        fn binary(&self) -> bool {
            false
        }

        fn step(&mut self, out: &[u8], least: usize) -> Result<Vec<u8>, String> {
            self.0.extend(out);
            let size = (least + 4).min(self.1.len());
            Ok(self.1.drain(..size).collect())
        }
    }

    fn ask(line: &str, reply: &[u8]) -> Result<String, String> {
        let request = BlastoMemcachedRequest {
            action: "command",
            line: line.into(),
            value: b"Tea".to_vec(),
            ..Default::default()
        };
        let reply = blasto_memcached_run(&request, &mut Tape(vec![], reply.to_vec()))?;
        blasto_memcached_answer(&request, reply)
    }

    #[test]
    fn any_command_gets_its_size_and_nothing_else_can_join_it() {
        let line = |name: &str, words: &[&str], size| {
            let words = words.iter().map(|word| (*word).to_owned()).collect();
            blasto_memcached_line(name, words, size)
        };
        for (name, words, size, sent) in [
            ("mg", &["tea", "v"][..], 0, "mg tea v"),
            ("ms", &["tea"], 0, "ms tea 0"),
            ("MS", &["tea", "T60"], 3, "ms tea 3 T60"),
            ("set", &["tea", "0", "60"], 3, "set tea 0 60 3"),
            ("cas", &["tea", "0", "0", "7"], 3, "cas tea 0 0 3 7"),
            (
                "lru_crawler metadump",
                &["all"],
                0,
                "lru_crawler metadump all",
            ),
        ] {
            assert_eq!(line(name, words, size).unwrap(), sent);
        }
        for (name, words, size) in [
            ("", &[][..], 0),
            ("mg\r\nflush_all", &[], 0),
            ("mg", &["tea\r\nflush_all"], 0),
            ("mg", &["tea v"], 0),
            ("mg", &[""], 0),
            ("mg", &["tea"], 3),
            ("mg", &[], 0),
            ("md", &[], 0),
            ("ma", &[], 0),
            ("me", &[], 0),
            ("ms", &[], 3),
            ("set", &["tea", "0"], 3),
            ("watch", &[], 0),
            ("quit", &[], 0),
            ("delete", &["tea", "noreply"], 0),
        ] {
            assert!(line(name, words, size).is_err(), "{name} {words:?}");
        }
        for words in ["tea", r#"["tea"] x"#, "{}"] {
            let sent = blasto_memcached_command(
                "mg".into(),
                words.into(),
                String::new(),
                Default::default(),
            );
            assert!(sent.is_err(), "{words}");
        }
    }

    #[test]
    fn every_kind_of_reply_becomes_json() {
        for (line, reply, json) in [
            ("ms tea 3", "HD\r\n", r#"{"reply":"HD","words":[]}"#),
            ("md tea", "HD \r\n", r#"{"reply":"HD","words":[]}"#),
            (
                "mg tea v t",
                "VA 3 t60\r\nTea\r\n",
                r#"{"reply":"VA","words":["t60"],"value":"Tea"}"#,
            ),
            (
                "mg tea v",
                "VA 2\r\n\0!\r\n",
                r#"{"reply":"VA","words":[],"valueBase64":"ACE="}"#,
            ),
            ("mg tea v q", "MN\r\n", r#"{"reply":"","words":[]}"#),
            ("mg tea v q", "EN\r\nMN\r\n", r#"{"reply":"EN","words":[]}"#),
            (
                "me tea",
                "ME tea exp=-1 la=0\r\n",
                r#"{"reply":"ME","words":["tea","exp=-1","la=0"]}"#,
            ),
            (
                "gets tea",
                "VALUE tea 5 3 7\r\nTea\r\nEND\r\n",
                r#"{"reply":"END","words":[],"values":[{"key":"tea","flags":5,"value":"Tea","version":"7"}]}"#,
            ),
            (
                "stats",
                "STAT pid 1\r\nEND\r\n",
                r#"{"reply":"END","words":[],"lines":["STAT pid 1"]}"#,
            ),
            (
                "lru_crawler mgdump all",
                "mg tea\r\nEN\r\n",
                r#"{"reply":"EN","words":[],"lines":["mg tea"]}"#,
            ),
            ("shutdown", "", r#"{"reply":"OK","words":[]}"#),
        ] {
            assert_eq!(ask(line, reply.as_bytes()).unwrap(), json, "{line}");
        }
        for (reply, reason) in [
            ("ERROR\r\n", "does not know this command"),
            (
                "CLIENT_ERROR tea is private\r\n",
                "does not understand a word",
            ),
            ("SERVER_ERROR object too large for cache\r\n", "too large"),
            ("HD\r\nHD\r\n", "like a Memcached server"),
            ("VA 1048577\r\n", "exceeds 1 MiB"),
            ("VA x\r\n", "like a Memcached server"),
            ("VALUE tea\r\n", "like a Memcached server"),
            ("HD", "closed the connection"),
        ] {
            let problem = ask("mg tea", reply.as_bytes()).unwrap_err();
            assert!(problem.contains(reason), "{reply}: {problem}");
        }
    }
}
