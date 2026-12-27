//! `blasto:memcached`: small text values over the Memcached protocol.
use super::{Function, Input, Module, OptionField, OptionKind};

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
            kind: OptionKind::CountFor(&["set", "add", "replace", "cas", "touch", "getAndTouch"]),
        },
        OptionField {
            name: "amount",
            rust: "amount",
            kind: OptionKind::CountFor(&["incr", "decr"]),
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
    // The protocol is small, so no package is needed.
    crates: "",
    // Its connection is not encrypted, so keep it off the public internet.
    worker: None,
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("words.rs.template");
    include!("memcached.rs.template");

    // Show what the server would receive.
    fn blasto_memcached_transport(request: BlastoMemcachedRequest) -> Result<String, String> {
        let BlastoMemcachedRequest {
            action,
            keys,
            value,
            version,
            amount,
            ttl_seconds,
            url_env,
        } = request;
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
            "memcache+tls://cache.test",
            "memcache://cache.test?udp=true",
            "memcache://cache.test?timeout=-1",
            "memcache://cache.test#main",
            "memcache://sam:%4@cache.test",
            "memcache://sam:%zz@cache.test",
        ] {
            assert!(blasto_memcached_place(url).is_none(), "{url}");
        }
    }
}
