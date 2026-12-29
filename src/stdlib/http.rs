//! `blasto:http`: checked requests through reqwest or Workers fetch.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const URL: Input = Input::Text("url");
const REPLY: Input = Input::Open("reply");
const BODY: Input = Input::Text("body");
const BYTES: Input = Input::Text("bodyBase64");
const METHOD: Input = Input::Choice("method", METHODS);
const METHODS: &[&str] = &["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

pub(super) static MODULE: Module = Module {
    name: "http",
    uses_http: false,
    functions: &[
        Function {
            name: "get",
            rust: "blasto_http_get",
            inputs: &[URL],
        },
        Function {
            name: "post",
            rust: "blasto_http_post",
            inputs: &[URL, BODY],
        },
        Function {
            name: "put",
            rust: "blasto_http_put",
            inputs: &[URL, BODY],
        },
        Function {
            name: "patch",
            rust: "blasto_http_patch",
            inputs: &[URL, BODY],
        },
        Function {
            name: "del",
            rust: "blasto_http_del",
            inputs: &[URL],
        },
        Function {
            name: "request",
            rust: "blasto_http_request",
            inputs: &[METHOD, URL, BODY],
        },
        Function {
            name: "getFull",
            rust: "blasto_http_get_full",
            inputs: &[URL],
        },
        Function {
            name: "postFull",
            rust: "blasto_http_post_full",
            inputs: &[URL, BODY],
        },
        Function {
            name: "requestFull",
            rust: "blasto_http_request_full",
            inputs: &[METHOD, URL, BODY],
        },
        Function {
            name: "getBytes",
            rust: "blasto_http_get_bytes",
            inputs: &[URL],
        },
        Function {
            name: "postBytes",
            rust: "blasto_http_post_bytes",
            inputs: &[URL, BYTES],
        },
        Function {
            name: "requestBytes",
            rust: "blasto_http_request_bytes",
            inputs: &[METHOD, URL, BYTES],
        },
        Function {
            name: "postJson",
            rust: "blasto_http_post_json",
            inputs: &[URL, Input::Text("json")],
        },
        Function {
            name: "requestJson",
            rust: "blasto_http_request_json",
            inputs: &[METHOD, URL, Input::Text("json")],
        },
        Function {
            name: "postForm",
            rust: "blasto_http_post_form",
            inputs: &[URL, Input::Text("fields")],
        },
        Function {
            name: "postMultipart",
            rust: "blasto_http_post_multipart",
            inputs: &[URL, Input::Text("parts")],
        },
        Function {
            name: "getStream",
            rust: "blasto_http_get_stream",
            inputs: &[URL],
        },
        Function {
            name: "postStream",
            rust: "blasto_http_post_stream",
            inputs: &[URL, BODY],
        },
        Function {
            name: "requestStream",
            rust: "blasto_http_request_stream",
            inputs: &[METHOD, URL, BODY],
        },
        Function {
            name: "next",
            rust: "blasto_http_next",
            inputs: &[REPLY],
        },
        Function {
            name: "nextEvent",
            rust: "blasto_http_next_event",
            inputs: &[REPLY],
        },
        Function {
            name: "close",
            rust: "blasto_http_close",
            inputs: &[REPLY],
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
            name: "headersEnv",
            rust: "headers_env",
            kind: OptionKind::HeadersEnv,
        },
        OptionField {
            name: "bodyEnv",
            rust: "json_env",
            kind: OptionKind::FieldsEnv,
        },
        OptionField {
            name: "serviceBinding",
            rust: "service_binding",
            kind: OptionKind::Name { dash: false },
        },
        OptionField {
            name: "idempotencyKey",
            rust: "idempotency_key",
            kind: OptionKind::Header("Idempotency-Key"),
        },
        OptionField {
            name: "followRedirects",
            rust: "follow_redirects",
            kind: OptionKind::Flag,
        },
        OptionField {
            name: "maxRedirects",
            rust: "max_redirects",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "retryDelayMs",
            rust: "retry_delay_ms",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "maxBytes",
            rust: "max_bytes",
            kind: OptionKind::Count,
        },
    ],
    options_type: "BlastoHttpOptions",
    // JavaScript reserves `delete`, so it cannot be an imported name.
    renamed: &[("delete", "del"), ("fetch", "request")],
    runtime: include_str!("http.rs.template"),
    offline: include_str!("http_offline.rs.template"),
    native: include_str!("http_native.rs.template"),
    crates: include_str!("http.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("http_worker.rs.template"),
        javascript: include_str!("http_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("http.rs.template");
    include!("http_worker.rs.template");

    // Stand in for the Worker so a message can be inspected here.
    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn send(url: &str, options: BlastoHttpOptions) -> Result<String, String> {
        blasto_http_post(url.into(), "{}".into(), options)
    }

    #[test]
    fn a_secret_travels_by_name_and_defaults_yield_to_headers() {
        let options = BlastoHttpOptions {
            headers: vec![("content-type", "text/plain".into())],
            headers_env: vec![("X-Api-Key", "MENU_KEY")],
            bearer_env: Some("MENU_TOKEN"),
            ..Default::default()
        };
        let message = send("https://example.com/tea?size=2", options).unwrap();
        let data: serde_json::Value = serde_json::from_str(&message).unwrap();
        assert_eq!(data["module"], "http");
        assert_eq!(data["method"], "POST");
        assert_eq!(data["url"], "https://example.com/tea?size=2");
        assert_eq!(data["body"], "{}");
        let headers = r#"[["content-type","text/plain"],["User-Agent","blasto"]]"#;
        assert_eq!(data["headers"].to_string(), headers);
        let secrets = r#"[["X-Api-Key","","MENU_KEY"],["Authorization","Bearer ","MENU_TOKEN"]]"#;
        assert_eq!(data["secrets"].to_string(), secrets);

        let plain = send("https://example.com", BlastoHttpOptions::default()).unwrap();
        assert!(plain.contains(r#"["Content-Type","application/json"]"#));
        assert!(plain.contains(r#""serviceBinding":null"#));
        let bound = BlastoHttpOptions {
            service_binding: Some("KITCHEN"),
            ..Default::default()
        };
        let bound = send("https://kitchen.example", bound).unwrap();
        assert!(bound.contains(r#""serviceBinding":"KITCHEN""#));
        let get = blasto_http_get("https://example.com".into(), BlastoHttpOptions::default());
        assert!(!get.unwrap().contains("Content-Type"));
    }

    #[test]
    fn a_secret_field_travels_by_name_and_needs_a_body_that_can_hold_it() {
        let options = || BlastoHttpOptions {
            json_env: vec![("license", "CAFE_KEY")],
            ..Default::default()
        };
        let url = || "https://example.com".to_owned();
        let read = |sent: Result<String, String>| -> serde_json::Value {
            serde_json::from_str(&sent.unwrap()).unwrap()
        };
        let sent = read(blasto_http_post(url(), " {\"cups\": 2} ".into(), options()));
        assert_eq!(sent["jsonEnv"].to_string(), r#"[["license","CAFE_KEY"]]"#);
        assert_eq!(sent["body"], "{\"cups\": 2}");
        assert_eq!(sent["form"], false);
        for empty in ["", "{ }"] {
            let sent = blasto_http_post_full(url(), empty.into(), options());
            assert!(sent.as_ref().unwrap().contains("application/json"));
            assert_eq!(read(sent)["body"], "{}");
        }
        let sent = read(blasto_http_post_form(url(), "{}".into(), options()));
        assert_eq!((&sent["form"], &sent["body"]), (&true.into(), &"".into()));
        let kind = r#"["Content-Type","application/x-www-form-urlencoded"]"#;
        assert!(sent["headers"].to_string().contains(kind));
        let form = || BlastoHttpOptions {
            headers: vec![("content-type", "application/x-www-form-urlencoded".into())],
            ..options()
        };
        let sent = read(blasto_http_post_full(url(), "a=1&licens=2".into(), form()));
        assert_eq!(
            (&sent["form"], &sent["body"]),
            (&true.into(), &"a=1&licens=2".into())
        );
        for taken in ["license=mine", "a=1&%6cicen%73e=mine", "a=1&license"] {
            let error = blasto_http_post_full(url(), taken.into(), form()).unwrap_err();
            assert_eq!(error, "the body already has a field named license");
        }
        for odd in ["%", "a%6", "%zz=1", "%c3%28=1", "&=&"] {
            assert!(
                blasto_http_post_full(url(), odd.into(), form()).is_ok(),
                "{odd}"
            );
        }
        let mine = "{\"license\":\"mine\"}".to_owned();
        assert!(blasto_http_post_form(url(), mine, options()).is_err());

        for body in ["[1]", "tea", "{\"cups\":2", "\"tea\""] {
            let error = blasto_http_post(url(), body.into(), options()).unwrap_err();
            assert!(error.contains("as a JSON object"), "{body}");
        }
        let error = blasto_http_post(url(), "{\"license\":\"mine\"}".into(), options());
        assert_eq!(
            error.unwrap_err(),
            "the body already has a field named license"
        );
        assert!(blasto_http_post_bytes(url(), "/wAQ".into(), options()).is_err());
        assert!(blasto_http_get(url(), options())
            .unwrap_err()
            .contains("cannot have a body"));
        assert!(send("http://example.com", options())
            .unwrap_err()
            .contains("https://"));
        let moved = BlastoHttpOptions {
            follow_redirects: Some(true),
            ..options()
        };
        assert!(send(&url(), moved)
            .unwrap_err()
            .contains("cannot follow redirects"));
    }

    #[test]
    fn addresses_have_one_reading_and_secrets_need_https() {
        for url in [
            "https://example.com",
            "https://example.com:8443/a?b=c#d",
            "http://example.com/a@b",
            "http://[::1]:3000/",
        ] {
            assert_eq!(blasto_http_check_url(url, false), Ok(()), "{url}");
        }
        for url in [
            "",
            "example.com",
            "ftp://example.com",
            "file:///etc/hosts",
            "HTTPS://example.com",
            "https://",
            "https:///path",
            "https://sam:pass@example.com",
            "https://example.com\\@other.test",
            "https://example.com/two words",
            "https://example.com/\r\nX: y",
            "https://example.com/caf\u{e9}",
        ] {
            assert!(blasto_http_check_url(url, false).is_err(), "{url:?}");
        }
        for (url, allowed) in [
            ("https://example.com", true),
            ("http://localhost:3000/", true),
            ("http://127.0.0.1", true),
            ("http://[::1]:3000/", true),
            ("http://example.com", false),
            ("http://localhost.example.com", false),
        ] {
            assert_eq!(blasto_http_check_url(url, true).is_ok(), allowed, "{url}");
        }
    }

    #[test]
    fn requests_and_replies_have_limits() {
        let none = BlastoHttpOptions::default;
        let url = || "https://example.com".to_owned();
        for method in ["GET", "HEAD"] {
            assert!(blasto_http_request(method, url(), "x".into(), none()).is_err());
            assert!(blasto_http_request(method, url(), String::new(), none()).is_ok());
        }
        let large = "x".repeat(BLASTO_HTTP_LIMIT);
        assert!(blasto_http_put(url(), large.clone(), none()).is_ok());
        assert!(blasto_http_put(url(), large.clone() + "x", none()).is_err());
        let split = BlastoHttpOptions {
            headers: vec![("X-Team", "a\r\nX-Other: b".into())],
            ..none()
        };
        assert!(send(&url(), split).is_err());

        assert_eq!(blasto_http_text("Tea".into()).unwrap(), "Tea");
        assert!(blasto_http_text(large.clone().into()).is_ok());
        assert!(blasto_http_text((large + "x").into()).is_err());
        assert!(blasto_http_text(vec![0xff]).is_err());
        assert!(blasto_http_text(b"a\0b".to_vec()).is_err());
    }

    fn open() -> BlastoHttpStream {
        BlastoHttpStream {
            source: BlastoHttpSource(1),
            text: String::new(),
            scanned: 0,
            data: String::new(),
            skip: false,
            started: false,
        }
    }

    #[test]
    fn messages_have_the_same_text_however_they_arrive() {
        let text = "\u{feff}: hi\ndata: Mint\n\ndata:tea\r\nid: 1\r\n\r\ndata: a\rdata:  b\r\rdata:\n\ndata\ndata: c\n\ndata: cut";
        let read = |size: usize| {
            let mut stream = open();
            let letters: Vec<char> = text.chars().collect();
            let mut found = Vec::new();
            for part in letters.chunks(size) {
                stream.text.extend(part);
                while let Some(message) = stream.event().unwrap() {
                    found.push(message);
                }
            }
            found
        };
        for size in [1, 2, 3, 7, 1000] {
            assert_eq!(read(size), ["Mint", "tea", "a\n b", "\nc"], "{size}");
        }
    }

    #[test]
    fn the_size_of_a_message_does_not_depend_on_its_parts() {
        for (size, fits) in [(BLASTO_HTTP_LIMIT, true), (BLASTO_HTTP_LIMIT + 1, false)] {
            let text = format!("data: a\ndata: {}\n\n", "x".repeat(size - 2));
            for split in [0, 8, 14, 20, text.len() - 2, text.len() - 1, text.len()] {
                let mut stream = open();
                stream.text = text[..split].into();
                let mut found = stream.event();
                if found == Ok(None) {
                    stream.text.push_str(&text[split..]);
                    found = stream.event();
                }
                let found = found.map(|message| message.unwrap().len());
                let expected = if fits {
                    Ok(size)
                } else {
                    Err("a message exceeds 1 MiB".into())
                };
                assert_eq!(found, expected, "{split}");
            }
        }
        // A line with only `data` adds an empty line to the message.
        for (size, fits) in [(BLASTO_HTTP_LIMIT - 1, true), (BLASTO_HTTP_LIMIT, false)] {
            let mut stream = open();
            stream.text = format!("data: {}\ndata\n\n", "x".repeat(size));
            assert_eq!(stream.event().is_ok(), fits, "{size}");
        }
    }

    #[test]
    fn a_stream_starts_once_and_reads_by_number() {
        let none = BlastoHttpOptions::default;
        let first = blasto_http_get_stream(URL.into(), none()).unwrap();
        // The stand-in answers each read with the request itself.
        let read = |reply: &str| blasto_http_next(reply.into());
        assert_eq!(
            read(&first).unwrap(),
            format!(r#"{{"module":"http","shape":"next","stream":{first}}}"#)
        );
        for _ in 1..BLASTO_HTTP_OPEN {
            blasto_http_post_stream(URL.into(), "{}".into(), none()).unwrap();
        }
        assert!(blasto_http_get_stream(URL.into(), none()).is_err());
        assert_eq!(blasto_http_close(first.clone()).unwrap(), "OK");
        assert_eq!(read(&first).unwrap(), "");
        let last = blasto_http_get_stream(URL.into(), none()).unwrap();
        for wrong in ["", "0", "-1", "99", "Tea"] {
            assert!(read(wrong).is_err(), "{wrong}");
        }
        // A reply from another thread is never mistaken for one of these.
        let other = std::thread::spawn(move || blasto_http_get_stream(URL.into(), none()));
        assert!(read(&other.join().unwrap().unwrap()).is_err());
        drop(BlastoHttpVisit);
        assert!(read(&last).is_err());
        assert!(blasto_http_get_stream("example.com".into(), none()).is_err());
    }

    fn data(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    fn header<'a>(data: &'a serde_json::Value, name: &str) -> Option<&'a str> {
        let mut headers = data["headers"].as_array().unwrap().iter();
        headers.find(|pair| pair[0] == name)?[1].as_str()
    }

    const URL: &str = "https://example.com/orders";

    #[test]
    fn larger_calls_say_what_they_return() {
        let none = BlastoHttpOptions::default;
        let url = || URL.to_owned();
        let large = BLASTO_HTTP_WORKER_LARGE;
        for (result, shape, limit) in [
            (blasto_http_get(url(), none()), "text", BLASTO_HTTP_LIMIT),
            (blasto_http_get_full(url(), none()), "full", large),
            (blasto_http_get_bytes(url(), none()), "base64", large),
            (
                blasto_http_request_bytes("PUT", url(), "/w==".into(), none()),
                "fullBase64",
                large,
            ),
        ] {
            let data = data(result);
            assert_eq!(data["shape"], shape);
            assert_eq!(data["maxBytes"], limit);
            assert_eq!(data["redirects"], 0);
            assert_eq!(data["retries"], 0);
            assert_eq!(data["timeoutMs"], 30_000);
        }
        let at_most = |bytes| BlastoHttpOptions {
            max_bytes: Some(bytes),
            ..none()
        };
        for (bytes, limit) in [(5, 5), (2 << 20, BLASTO_HTTP_LIMIT)] {
            let sent = data(blasto_http_get(url(), at_most(bytes)));
            assert_eq!(sent["maxBytes"], limit);
        }
        for bytes in [0, (16 << 20) + 1] {
            let error = blasto_http_get(url(), at_most(bytes)).unwrap_err();
            assert_eq!(error, "use 1 to 16777216 for maxBytes");
        }
        let sent = data(blasto_http_post_bytes(url(), "/w==".into(), none()));
        assert_eq!(sent["bodyBase64"], "/w==");
        assert_eq!(sent["body"], "");
        let kind = header(&sent, "Content-Type");
        assert_eq!(kind, Some("application/octet-stream"));
        let error = blasto_http_post_bytes(url(), "Tea!".into(), none());
        assert_eq!(error.unwrap_err(), "write the body as base64 text");

        // The larger limit is 16 MiB, and 4 MiB in a Worker.
        let body = "x".repeat(large);
        assert!(blasto_http_post_full(url(), body.clone(), none()).is_ok());
        let error = blasto_http_post_full(url(), body + "x", none());
        assert_eq!(error.unwrap_err(), "the request exceeds 4 MiB");
        let body = BlastoHttpBody::text("x".repeat(BLASTO_HTTP_LARGE + 1), BLASTO_HTTP_LARGE);
        let request = blasto_http_prepare("POST", url(), body, BlastoHttpShape::Full, none());
        assert_eq!(request.err().unwrap(), "the request exceeds 16 MiB");
    }

    #[test]
    fn options_control_redirects_retries_and_time() {
        let redirects = |follow_redirects, max_redirects| {
            let options = BlastoHttpOptions {
                follow_redirects,
                max_redirects,
                ..Default::default()
            };
            data(blasto_http_get(URL.into(), options))["redirects"].clone()
        };
        assert_eq!(redirects(None, None), 0);
        assert_eq!(redirects(Some(true), None), 10);
        assert_eq!(redirects(Some(true), Some(2)), 2);
        assert_eq!(redirects(None, Some(3)), 3);
        assert_eq!(redirects(Some(false), Some(3)), 0);

        let options = BlastoHttpOptions {
            idempotency_key: Some("order-7".into()),
            max_retries: Some(3),
            retry_delay_ms: Some(20),
            timeout_ms: Some(9000),
            ..Default::default()
        };
        let sent = data(send(URL, options));
        assert_eq!(header(&sent, "Idempotency-Key"), Some("order-7"));
        assert_eq!(sent["retries"], 3);
        assert_eq!(sent["retryDelayMs"], 20);
        assert_eq!(sent["timeoutMs"], 9000);

        let none = BlastoHttpOptions::default;
        for options in [
            BlastoHttpOptions {
                idempotency_key: Some(" ".into()),
                ..none()
            },
            BlastoHttpOptions {
                idempotency_key: Some("a\nb".into()),
                ..none()
            },
            BlastoHttpOptions {
                max_retries: Some(11),
                ..none()
            },
            BlastoHttpOptions {
                max_redirects: Some(21),
                ..none()
            },
            BlastoHttpOptions {
                retry_delay_ms: Some(30_001),
                ..none()
            },
            BlastoHttpOptions {
                timeout_ms: Some(0),
                ..none()
            },
            BlastoHttpOptions {
                timeout_ms: Some(300_001),
                ..none()
            },
        ] {
            assert!(send(URL, options).is_err());
        }
    }

    #[test]
    fn waits_double_and_the_service_can_choose() {
        let waits = [0, 1, 2, 9, 40].map(|attempt| blasto_http_backoff(500, attempt));
        assert_eq!(waits, [500, 1000, 2000, 30_000, 30_000]);
        for (status, again) in [(200, false), (404, false), (429, true), (503, true)] {
            assert_eq!(blasto_http_transient(status), again);
        }
        // 1445412480 is 21 October 2015 at 07:28:00 UTC.
        let date = "Wed, 21 Oct 2015 07:28:00 GMT";
        assert_eq!(blasto_http_retry_after(date, 1_445_412_475), Some(5000));
        assert_eq!(blasto_http_retry_after(date, 1_445_412_490), Some(0));
        let leap = "Thu, 29 Feb 2024 00:00:00 GMT";
        assert_eq!(blasto_http_retry_after(leap, 1_709_164_799), Some(1000));
        assert_eq!(blasto_http_retry_after(" 2 ", 0), Some(2000));
        assert_eq!(blasto_http_retry_after(&"9".repeat(30), 0), Some(u64::MAX));
        for text in ["", "-1", "soon", "Wed, 21 Oct 2015 07:28 GMT", "a, b GMT"] {
            assert_eq!(blasto_http_retry_after(text, 0), None, "{text:?}");
        }
    }

    #[test]
    fn base64_matches_the_standard_examples() {
        for (bytes, text) in [
            ("", ""),
            ("f", "Zg=="),
            ("fo", "Zm8="),
            ("foo", "Zm9v"),
            ("foob", "Zm9vYg=="),
        ] {
            assert_eq!(blasto_http_encode(bytes.as_bytes()), text);
            assert_eq!(blasto_http_decode(text).unwrap(), bytes.as_bytes());
        }
        let all: Vec<u8> = (0..=255).collect();
        assert_eq!(blasto_http_decode(&blasto_http_encode(&all)), Some(all));
        for text in [
            "Zg", "Zg=", "Zh==", "Z===", "====", "Zg==Zg==", "Zm9-", "Zm 8",
        ] {
            assert_eq!(blasto_http_decode(text), None, "{text:?}");
        }
    }

    #[test]
    fn forms_encode_every_field_in_order() {
        let post = |fields: &str| blasto_http_post_form(URL.into(), fields.into(), none());
        fn none() -> BlastoHttpOptions {
            BlastoHttpOptions::default()
        }
        let sent = data(post(
            r#"{"item":"Mint tea & milk","count":2,"to go":true,"sign":"=","and":"&","caf\u00e9":""}"#,
        ));
        let body = "item=Mint+tea+%26+milk&count=2&to+go=true&sign=%3D&and=%26&caf%C3%A9=";
        assert_eq!(sent["body"], body);
        let kind = "application/x-www-form-urlencoded";
        assert_eq!(header(&sent, "Content-Type"), Some(kind));
        for fields in ["", "[]", r#"{"a":null}"#, r#"{"a":[1]}"#, r#"{"a":1"#] {
            assert_eq!(post(fields).unwrap_err(), BLASTO_HTTP_FIELDS);
        }
    }

    #[test]
    fn multipart_forms_keep_names_and_files_apart() {
        let parts = r#"[{"name":"note","value":"blasto-0"},
            {"name":"photo","filename":"tea \"1\"\r\n.png","contentType":"image/png","base64":"/wA="}]"#;
        let (kind, body) = blasto_http_multipart(parts).unwrap();
        assert_eq!(kind, "multipart/form-data; boundary=blasto-1");
        let expected = b"--blasto-1\r\nContent-Disposition: form-data; name=\"note\"\r\n\r\n\
            blasto-0\r\n--blasto-1\r\nContent-Disposition: form-data; name=\"photo\"; \
            filename=\"tea %221%22%0D%0A.png\"\r\nContent-Type: image/png\r\n\r\n\
            \xff\x00\r\n--blasto-1--\r\n";
        assert_eq!(body, expected);
        for parts in [
            "[]",
            "{}",
            r#"[{"name":"a"}]"#,
            r#"[{"value":"a"}]"#,
            r#"[{"name":"","value":"a"}]"#,
            r#"[{"name":"a","value":"b","base64":"Zg=="}]"#,
            r#"[{"name":"a","text":"b"}]"#,
            r#"[{"name":"a","base64":"?"}]"#,
            r#"[{"name":"a","value":"b","contentType":"x\r\ny: z"}]"#,
        ] {
            assert!(blasto_http_multipart(parts).is_err(), "{parts}");
        }
        let options = BlastoHttpOptions {
            headers: vec![("content-type", "text/plain".into())],
            ..Default::default()
        };
        assert!(blasto_http_post_multipart(URL.into(), parts.into(), options).is_err());
    }

    #[test]
    fn the_kind_of_body_marks_a_file() {
        for kind in ["image/png;base64", " image/png ; BASE64 "] {
            let file = blasto_http_upload(kind, "/wA=").unwrap();
            assert_eq!(file, Some(("image/png".to_owned(), vec![0xff, 0])));
        }
        let form = blasto_http_upload("multipart/form-data", r#"[{"name":"a","value":"b"}]"#);
        let (kind, _) = form.unwrap().unwrap();
        assert_eq!(kind, "multipart/form-data; boundary=blasto-0");
        // A program that writes its own form, or any other text, is left alone.
        for kind in [
            "text/csv; charset=utf-8",
            "multipart/form-data; boundary=tea",
            "base64",
            "",
        ] {
            assert_eq!(blasto_http_upload(kind, "x"), Ok(None), "{kind}");
        }
        for (kind, body) in [
            ("image/png;base64", "/w="),
            (";base64", "/wA="),
            ("multipart/form-data", "x"),
        ] {
            assert!(blasto_http_upload(kind, body).is_err(), "{kind}");
        }
        let large = "AAAA".repeat(BLASTO_HTTP_LARGE / 3 + 1);
        let error = blasto_http_upload("video/mp4;base64", &large).unwrap_err();
        assert!(error.starts_with("the file exceeds"), "{error}");
    }

    #[test]
    fn json_is_checked_the_way_serde_reads_it() {
        for text in [
            "null",
            " [1, -0.5e+3, true, {\"a\": [] , \"b\": {}}] ",
            r#""\ud83c\udf75 \"tea\"""#,
            "",
            "01",
            "1.",
            "-",
            "1e",
            "+1",
            "[1,]",
            "{a:1}",
            "{\"a\" 1}",
            "\"\n\"",
            r#""\ud83c""#,
            r#""\x""#,
            "true false",
            "nulls",
            "\"open",
        ] {
            let valid = serde_json::from_str::<serde_json::Value>(text).is_ok();
            assert_eq!(blasto_http_json(text).is_some(), valid, "{text:?}");
        }
        assert!(blasto_http_json(&"[".repeat(100_000)).is_none());
        let none = BlastoHttpOptions::default;
        let sent = blasto_http_request_json("GET", URL.into(), String::new(), none());
        assert_eq!(header(&data(sent), "Accept"), Some("application/json"));
        let error = blasto_http_post_json(URL.into(), "Tea".into(), none());
        assert_eq!(error.unwrap_err(), "write the body as JSON text");
    }

    #[test]
    fn a_full_reply_keeps_the_status_the_headers_and_the_bytes() {
        let reply = |status, body: &[u8]| BlastoHttpReply {
            status,
            headers: vec![
                ("x-tea".into(), "a".into()),
                ("x-note".into(), "\"\\".into()),
                ("x-tea".into(), "b".into()),
            ],
            body: body.to_vec(),
            url: URL.into(),
        };
        let full = |status, body| {
            data(blasto_http_finish(
                BlastoHttpShape::Full,
                reply(status, body),
            ))
        };
        let text = full(404, b"no\ntea");
        assert_eq!(text["status"], 404);
        assert_eq!(text["headers"]["x-tea"], "a, b");
        assert_eq!(text["headers"]["x-note"], "\"\\");
        assert_eq!(text["body"], "no\ntea");
        assert_eq!(text["bodyBase64"], "");
        assert_eq!(text["url"], URL);
        for bytes in [&[0xff][..], b"a\0"] {
            let binary = full(200, bytes);
            assert_eq!(binary["body"], "");
            assert_eq!(binary["bodyBase64"], blasto_http_encode(bytes));
        }
        let always = blasto_http_finish(BlastoHttpShape::FullBase64, reply(200, b"foo"));
        assert_eq!(data(always)["bodyBase64"], "Zm9v");
        let text = blasto_http_finish(BlastoHttpShape::Text, reply(404, b"no"));
        assert_eq!(text.unwrap_err(), "HTTP 404");
        let bytes = blasto_http_finish(BlastoHttpShape::Base64, reply(200, b"foo"));
        assert_eq!(bytes.unwrap(), "Zm9v");
    }
}
