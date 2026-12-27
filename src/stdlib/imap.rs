//! `blasto:imap`: Read a mailbox on an IMAP server, save a draft and move messages.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "imap",
    uses_http: false,
    functions: &[
        Function {
            name: "listMessages",
            rust: "blasto_imap_list_messages",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "listThreads",
            rust: "blasto_imap_list_threads",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "getMessage",
            rust: "blasto_imap_get_message",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "getAttachment",
            rust: "blasto_imap_get_attachment",
            inputs: &[Input::Text("id"), Input::Text("attachmentId")],
        },
        Function {
            name: "listDrafts",
            rust: "blasto_imap_list_drafts",
            inputs: &[],
        },
        Function {
            name: "createDraft",
            rust: "blasto_imap_create_draft",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "updateDraft",
            rust: "blasto_imap_update_draft",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "deleteDraft",
            rust: "blasto_imap_delete_draft",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "send",
            rust: "blasto_imap_send",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "sendDraft",
            rust: "blasto_imap_send_draft",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "listLabels",
            rust: "blasto_imap_list_labels",
            inputs: &[],
        },
        Function {
            name: "createLabel",
            rust: "blasto_imap_create_label",
            inputs: &[Input::Text("name")],
        },
        Function {
            name: "deleteLabel",
            rust: "blasto_imap_delete_label",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "addLabel",
            rust: "blasto_imap_add_label",
            inputs: &[Input::Text("id"), Input::Text("labelId")],
        },
        Function {
            name: "removeLabel",
            rust: "blasto_imap_remove_label",
            inputs: &[Input::Text("id"), Input::Text("labelId")],
        },
        Function {
            name: "markRead",
            rust: "blasto_imap_mark_read",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "markUnread",
            rust: "blasto_imap_mark_unread",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "archive",
            rust: "blasto_imap_archive",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "trash",
            rust: "blasto_imap_trash",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "deleteMessage",
            rust: "blasto_imap_delete_message",
            inputs: &[Input::Text("id")],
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
    ],
    options_type: "BlastoImapOptions",
    renamed: &[("list", "listMessages"), ("read", "getMessage")],
    runtime: include_str!("imap.rs.template"),
    offline: include_str!("imap_offline.rs.template"),
    native: include_str!("imap_native.rs.template"),
    crates: include_str!("imap.crates.template"),
    worker: None,
};

#[cfg(test)]
#[allow(dead_code, non_snake_case)]
mod runtime {
    include!("mail.rs.template");
    include!("imap.rs.template");

    fn blasto_imap_transport(request: BlastoImapRequest) -> Result<String, String> {
        Ok(format!(
            "{} {} {}",
            request.action, request.id, request.text
        ))
    }

    fn draft(json: &str) -> Result<String, String> {
        blasto_imap_create_draft(json.into(), Default::default())
    }

    #[test]
    fn a_draft_is_a_real_message() {
        let mail = draft(r#"{"bcc":"lee@b.c","from":"Zoë <z@b.c>","to":["a@b.c","d@b.c"],"subject":"Say \"hi\"","body":"One \"to\":\"x\"\r\nBcc: y","inReplyTo":"<1>"}"#).unwrap();
        let body = blasto_mail_base64("One \"to\":\"x\"\r\nBcc: y".as_bytes());
        assert_eq!(
            mail,
            format!(
                "createDraft  From: =?UTF-8?B?Wm/Dqw==?= <z@b.c>\r\nTo: a@b.c,\r\n d@b.c\r\nBcc: lee@b.c\r\n\
                 Subject: Say \"hi\"\r\nIn-Reply-To: <1>\r\nReferences: <1>\r\nMIME-Version: 1.0\r\n\
                 Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n{body}\r\n"
            )
        );
    }

    #[test]
    fn wrong_json_is_refused_without_repeating_it() {
        for json in [
            "not json",
            "[]",
            r#"{"to":"a@b.c","subject":"Hi"}"#,
            r#"{"note":"\"to\" \"subject\" \"body\""}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":7}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea"} x"#,
            r#"{"to":"a@b.c","to":"d@b.c","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c\r\nBcc: x@y.z","subject":"Hi","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi\r\nBcc: x@y.z","body":"Tea"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","inReplyTo":"1>\r\nX: y"}"#,
            r#"{"to":"a@b.c","subject":"Hi","body":"Tea","attachments":[{"filename":"a\r\nb","contentBase64":"VGVh"}]}"#,
        ] {
            let reason = draft(json).unwrap_err();
            for private in ["a@b.c", "x@y.z", "Tea", "Hi"] {
                assert!(!reason.contains(private), "{reason}");
            }
        }
    }

    #[test]
    fn a_saved_message_can_always_be_read_back() {
        let mail = |size: usize| {
            draft(&format!(
                r#"{{"to":"a@b.c","subject":"Hi","body":"{}"}}"#,
                "x".repeat(size)
            ))
        };
        assert!(mail(700_000).unwrap().len() < BLASTO_IMAP_LIMIT);
        for size in [800_000, BLASTO_IMAP_LIMIT] {
            assert!(mail(size)
                .unwrap_err()
                .starts_with("the message exceeds 1 MiB"));
        }
    }

    #[test]
    fn only_one_message_number_is_an_id() {
        for id in [
            "",
            "0",
            "a/b",
            "1:*",
            "1,2",
            "*",
            "1 2",
            "+1",
            "1\r\na9 LOGOUT",
            "4294967296",
        ] {
            assert!(
                blasto_imap_get_message(id.into(), Default::default()).is_err(),
                "{id}"
            );
        }
        let checked = blasto_imap_get_message("12".into(), Default::default());
        assert_eq!(checked.unwrap(), "getMessage 12 ");
    }

    #[test]
    fn folders_and_searches_stay_on_one_line() {
        for name in ["", " ", "A\r\na9 DELETE INBOX", "A\0", "Caf\u{e9}"] {
            assert!(blasto_imap_create_label(name.into(), Default::default()).is_err());
            assert!(blasto_imap_delete_label(name.into(), Default::default()).is_err());
            assert!(blasto_imap_add_label("1".into(), name.into(), Default::default()).is_err());
        }
        assert!(blasto_imap_delete_label("[Mail]/Tea \"hot\"".into(), Default::default()).is_ok());
        let search = "tea\r\na9 LOGOUT";
        assert!(blasto_imap_list_messages(search.into(), Default::default()).is_err());
    }

    #[test]
    fn an_address_is_encrypted_from_the_start_unless_it_says_otherwise() {
        let place = |url| blasto_imap_place(url, "IMAP_URL");
        for (url, host, port, secure) in [
            ("mail.test", "mail.test", 993, true),
            ("imaps://mail.test/", "mail.test", 993, true),
            ("imaps://mail.test:1993", "mail.test", 1993, true),
            ("imap://mail.test:993", "mail.test", 993, true),
            ("imap://mail.test", "mail.test", 143, false),
            ("mail.test:143", "mail.test", 143, false),
            ("127.0.0.1:1143", "127.0.0.1", 1143, false),
            ("[::1]:1143", "::1", 1143, false),
            ("[::1]", "::1", 993, true),
        ] {
            assert_eq!(place(url), Ok((host.to_owned(), port, secure)), "{url}");
        }
        for url in [
            "",
            "imaps://",
            "https://mail.test",
            "imap://sam:secret@mail.test",
            "mail.test:0",
            "mail.test:99999",
            "mail.test/inbox",
        ] {
            let reason = place(url).unwrap_err();
            assert!(
                reason.starts_with("write IMAP_URL as ") && !reason.contains("secret"),
                "{reason}"
            );
        }
    }
}
