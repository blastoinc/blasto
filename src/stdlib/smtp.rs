//! `blasto:smtp`: Send a message, a reply or a forward through an SMTP server.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "smtp",
    uses_http: false,
    functions: &[
        Function {
            name: "send",
            rust: "blasto_smtp_send",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "reply",
            rust: "blasto_smtp_reply",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "forward",
            rust: "blasto_smtp_forward",
            inputs: &[Input::Text("json")],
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
            name: "userEnv",
            rust: "user_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "accessTokenEnv",
            rust: "access_token_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "user",
            rust: "user",
            kind: OptionKind::TextFor(&[]),
        },
        OptionField {
            name: "relay",
            rust: "relay",
            kind: OptionKind::Flag,
        },
        OptionField {
            name: "startTls",
            rust: "start_tls",
            kind: OptionKind::Flag,
        },
    ],
    options_type: "BlastoSmtpOptions",
    renamed: &[],
    runtime: include_str!("smtp.rs.template"),
    offline: include_str!("smtp_offline.rs.template"),
    native: include_str!("smtp_native.rs.template"),
    crates: include_str!("smtp.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("smtp_worker.rs.template"),
        javascript: include_str!("smtp_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code, non_snake_case)]
mod runtime {
    include!("upload.rs.template");
    include!("mail.rs.template");
    include!("smtp.rs.template");

    fn blasto_smtp_transport(request: BlastoSmtpRequest) -> Result<String, String> {
        Ok(format!("{:?}\n{}", request.to, request.mail))
    }

    fn send(json: &str) -> Result<String, String> {
        blasto_smtp_send(json.into(), Default::default())
    }

    #[test]
    fn text_with_quotes_and_line_breaks_stays_whole() {
        let mail = send(r#"{"to":"sam@cafe.test","subject":"Say \"hi\"","body":"One \"tea\"\r\n.\r\nQUIT\u2615\ud83c\udf75"}"#).unwrap();
        let body = blasto_mail_base64("One \"tea\"\r\n.\r\nQUIT\u{2615}\u{1f375}".as_bytes());
        assert!(mail.contains("Subject: Say \"hi\"\r\n"), "{mail}");
        assert!(mail.ends_with(&format!("\r\n\r\n{body}\r\n")), "{mail}");
    }

    #[test]
    fn a_blind_copy_is_sent_but_never_shown() {
        let mail = send(r#"{"to":["a@b.c","Zoë <z@b.c>"],"cc":"a@b.c","bcc":"hidden@b.c","subject":"Hi","body":"Tea"}"#).unwrap();
        let (to, message) = mail.split_once('\n').unwrap();
        assert_eq!(to, r#"["a@b.c", "z@b.c", "hidden@b.c"]"#);
        assert!(!message.contains("hidden"), "{message}");
        assert!(
            message.contains("To: a@b.c,\r\n =?UTF-8?B?Wm/Dqw==?= <z@b.c>\r\n"),
            "{message}"
        );
    }

    #[test]
    fn values_cannot_add_a_header_or_a_command() {
        for json in [
            r#"{"to":"a@b.c\r\nBcc: x@y.z","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c> SIZE=1","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"A\nB <a@b.c>","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi\r\nBcc: x@y.z","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","inReplyTo":"1>\r\nX: y"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","attachments":[{"filename":"a\r\nb","contentBase64":"VGVh"}]}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","attachments":[{"filename":"a","mimeType":"a/b\r\nX: y","contentBase64":"VGVh"}]}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","attachments":[{"filename":"a","contentBase64":"VGVh\r\n.\r\n"}]}"#,
        ] {
            let reason = send(json).unwrap_err();
            assert!(
                !reason.contains("Bcc") && !reason.contains("x@y.z"),
                "{reason}"
            );
        }
    }

    #[test]
    fn a_relay_needs_a_sender_and_takes_no_sign_in() {
        let go = |json: &str, options| blasto_smtp_send(json.into(), options);
        let relay = || BlastoSmtpOptions {
            relay: Some(true),
            ..Default::default()
        };
        let mail = r#"{"from":"cafe@b.c","to":"a@b.c","subject":"Hi","body":"Tea"}"#;
        assert!(go(mail, relay()).is_ok());
        assert!(send(r#"{"to":"a@b.c","subject":"Hi","body":"Tea"}"#).is_ok());
        assert!(go(r#"{"to":"a@b.c","subject":"Hi","body":"Tea"}"#, relay()).is_err());
        for options in [
            BlastoSmtpOptions {
                user: Some("cafe@b.c".into()),
                ..relay()
            },
            BlastoSmtpOptions {
                access_token_env: Some("MAIL_TOKEN"),
                ..relay()
            },
            BlastoSmtpOptions {
                token_env: Some("MAIL_PASSWORD"),
                ..relay()
            },
        ] {
            assert!(go(mail, options).is_err());
        }
    }

    #[test]
    fn wrong_json_is_refused() {
        for json in [
            "not json",
            "[]",
            "{}",
            r#"{"to":"a@b.c","subject":"Hi"}"#,
            r#"{"to":[],"subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":7}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea",}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea"} x"#,
            r#"{"to":"a@b.c","to":"d@b.c","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","bbc":"d@b.c"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"\ud83c"}"#,
        ] {
            assert!(send(json).is_err(), "{json}");
        }
        let reply = r#"{"to":"a@b.c","subject":"Hi","body":"Tea"}"#;
        assert!(blasto_smtp_reply(reply.into(), Default::default()).is_err());
        let full = format!(
            r#"{{"to":"a@b.c","subject":"Hi","body":"{}"}}"#,
            "x".repeat(BLASTO_MAIL_LIMIT)
        );
        assert!(send(&full).is_err());
    }

    #[test]
    fn long_headers_and_bodies_stay_inside_mail_limits() {
        let mail = send(&format!(
            r#"{{"to":"a@b.c","subject":"{}","body":"{}","html":"<p>Tea</p>","attachments":[{{"filename":"Menü \"1\".txt","mimeType":"text/plain","contentBase64":"VGVh"}}]}}"#,
            "é".repeat(200),
            "tea ".repeat(500)
        ))
        .unwrap();
        assert!(
            mail.lines()
                .all(|line| line.len() <= 100 && !line.starts_with('.')),
            "{mail}"
        );
        assert!(
            mail.contains("filename*=UTF-8''Men%C3%BC%20%221%22.txt"),
            "{mail}"
        );
    }
}
