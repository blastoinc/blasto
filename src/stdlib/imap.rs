//! `blasto:imap`: Read a mailbox on an IMAP server, save a draft, move messages
//! and send any other command.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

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
            name: "listAttachments",
            rust: "blasto_imap_list_attachments",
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
            name: "renameLabel",
            rust: "blasto_imap_rename_label",
            inputs: &[Input::Text("id"), Input::Text("name")],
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
            name: "copyMessage",
            rust: "blasto_imap_copy_message",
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
            name: "addFlag",
            rust: "blasto_imap_add_flag",
            inputs: &[Input::Text("id"), Input::Text("flag")],
        },
        Function {
            name: "removeFlag",
            rust: "blasto_imap_remove_flag",
            inputs: &[Input::Text("id"), Input::Text("flag")],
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
        Function {
            name: "waitForMail",
            rust: "blasto_imap_wait_for_mail",
            inputs: &[Input::Text("after")],
        },
        Function {
            name: "command",
            rust: "blasto_imap_command",
            inputs: &[Input::Text("command"), Input::Values("values")],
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
            name: "folder",
            rust: "folder",
            kind: OptionKind::TextFor(&[
                "listMessages",
                "listThreads",
                "getMessage",
                "listAttachments",
                "getAttachment",
                "addLabel",
                "removeLabel",
                "copyMessage",
                "markRead",
                "markUnread",
                "addFlag",
                "removeFlag",
                "archive",
                "trash",
                "deleteMessage",
                "command",
                "waitForMail",
            ]),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(&["waitForMail"]),
        },
        OptionField {
            name: "uid",
            rust: "uid",
            kind: OptionKind::FlagFor(&[
                "listMessages",
                "listThreads",
                "getMessage",
                "listAttachments",
                "getAttachment",
                "addLabel",
                "removeLabel",
                "copyMessage",
                "markRead",
                "markUnread",
                "addFlag",
                "removeFlag",
                "archive",
                "trash",
                "deleteMessage",
                "listDrafts",
                "updateDraft",
                "deleteDraft",
                "sendDraft",
            ]),
        },
    ],
    options_type: "BlastoImapOptions",
    renamed: &[
        ("list", "listMessages"),
        ("read", "getMessage"),
        ("star", "addFlag"),
        ("move", "addLabel"),
        ("moveMessage", "addLabel"),
        ("run", "command"),
        ("idle", "waitForMail"),
    ],
    runtime: include_str!("imap.rs.template"),
    offline: include_str!("imap_offline.rs.template"),
    native: include_str!("imap_native.rs.template"),
    crates: include_str!("imap.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("imap_worker.rs.template"),
        javascript: include_str!("imap_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code, non_snake_case)]
mod runtime {
    include!("upload.rs.template");
    include!("mail.rs.template");
    include!("words.rs.template");
    include!("imap.rs.template");

    /// Show the steps, or answer a read with a fixed reply.
    fn blasto_imap_transport(request: BlastoImapRequest) -> Result<String, String> {
        if request.bytes {
            return Ok(REPLY.into());
        }
        let steps: Vec<_> = request
            .steps
            .iter()
            .map(|step| {
                let mut out = String::new();
                for word in &step.words {
                    match word {
                        BlastoImapWord::Plain(text) => out.push_str(text),
                        BlastoImapWord::Text(text) => out.push_str(&format!("<{text}>")),
                        BlastoImapWord::Mail(text) => out.push_str(text),
                        BlastoImapWord::Folder(name) => out.push_str(&format!("[{name}]")),
                        BlastoImapWord::Kept => out.push_str("kept"),
                    }
                }
                let when = if step.when.is_empty() { "" } else { " if " };
                format!("{out}{when}{}", step.when)
            })
            .collect();
        let steps = steps.join("; ");
        // A read looks for the message in the reply.
        Ok(if steps.contains("FLAGS BODY[]") {
            format!("* 12 FETCH (x)\r\n{steps}")
        } else {
            steps
        })
    }

    const REPLY: &str = "* 12 FETCH (FLAGS (\\Seen))\r\n* 12 FETCH (BODYSTRUCTURE ((\"text\" \"plain\" (\"charset\" \"utf-8\") NIL NIL \"7bit\" 12 1 NIL NIL NIL NIL)\
        (\"text\" \"csv\" (\"name\" \"=?utf-8?Q?men=C3=BC_=3F?= =?UTF-8?B?4piV?=\") NIL NIL \"quoted-printable\" 20 1 NIL (\"attachment\" NIL) NIL NIL)\
        (((\"image\" \"PNG\" NIL \"<a>\" NIL \"base64\" 8 NIL (\"inline\" (\"filename*0*\" \"utf-8''caf%C3%A9\" \"filename*1\" {5}\r\n\\\"(1))) NIL NIL) \"related\" NIL NIL NIL) \"mixed\")\
        (\"message\" \"rfc822\" NIL NIL NIL \"7bit\" 9 (\"attachment\" \"x\" NIL NIL NIL NIL NIL NIL NIL NIL) (\"text\" \"plain\" NIL NIL NIL \"7bit\" 1 1) 1 NIL NIL NIL NIL) \"mixed\" NIL NIL NIL) BODY[2] {18}\r\na=C3=A9=3D=\r\nb \r\nc)\r\na4 OK done\r\n";

    #[test]
    fn attachments_keep_their_names_and_bytes() {
        let list = blasto_imap_list_attachments("12".into(), Default::default()).unwrap();
        assert_eq!(
            list,
            r#"[{"id":"2","filename":"menü ?☕","mimeType":"text/csv"},{"id":"3.1.1","filename":"café\\\"(1)","mimeType":"image/png"},{"id":"4","filename":"","mimeType":"message/rfc822"}]"#
        );
        let get = |id: &str| blasto_imap_get_attachment("12".into(), id.into(), Default::default());
        assert_eq!(
            get("2").unwrap(),
            blasto_mail_base64("aé=b\r\nc".as_bytes())
        );
        for id in ["1", "3", "9"] {
            assert!(get(id)
                .unwrap_err()
                .starts_with("the message has no attachment"));
        }
        for id in ["", "0", "2.", "a", "1]", "2 FLAGS", "../2"] {
            assert!(
                get(id).unwrap_err().starts_with("use the ID of one"),
                "{id}"
            );
        }
        for bytes in [&b""[..], b"T", b"Te", b"Tea", b"\0\xff\x80\n"] {
            let text = blasto_mail_base64(bytes);
            assert_eq!(blasto_imap_unbase64(text.as_bytes()), bytes);
        }
        for text in ["", "=?", "=?a?", "=?a?b?c", "50% =?x"] {
            assert_eq!(blasto_imap_words(text), text);
        }
        for set in ["windows-1252", "ISO-8859-1"] {
            let text = format!("=?{set}?Q?cost_=80_=93caf=E9=94.csv?=");
            assert_eq!(blasto_imap_words(&text), "cost € “café”.csv");
        }
    }

    #[test]
    fn waiting_starts_after_one_message() {
        let wait = |after: &str, timeout_ms| {
            let options = BlastoImapOptions {
                timeout_ms,
                ..Default::default()
            };
            blasto_imap_wait_for_mail(after.into(), options)
        };
        for after in ["", "0", "12", "4294967295"] {
            assert_eq!(wait(after, None).unwrap(), "EXAMINE <INBOX>");
        }
        for after in ["-1", "+1", "1:*", "4294967296", " 1", "tea"] {
            assert!(
                wait(after, None).unwrap_err().contains("uid: true"),
                "{after}"
            );
        }
        for time in [0, 600_001] {
            assert!(wait("", Some(time)).unwrap_err().contains("timeoutMs"));
        }
        assert_eq!(
            blasto_imap_first(b"* SEARCH 9 12 11\r\na4 OK\r\n", 9),
            Some(11)
        );
        // The range 13:* also gives the last message when nothing is newer.
        assert_eq!(blasto_imap_first(b"* search 12\r\na4 OK 99\r\n", 12), None);
        assert_eq!(blasto_imap_next(b"* OK [uidnext 43] Next\r\n"), Some(43));
        assert_eq!(blasto_imap_next(b"* OK ready\r\n"), None);
        assert!(blasto_imap_more(b"* 4 exists"));
        assert!(!blasto_imap_more(b"* 4 FETCH (FLAGS (EXISTS))"));
    }

    #[test]
    fn a_value_in_a_command_stays_one_piece_of_text() {
        let run = |command: &str, values: &str| {
            blasto_imap_command(command.into(), values.into(), Default::default())
        };
        assert_eq!(
            run(
                "uid search from ? subject ?",
                r#"["sam\" OR ALL","caf\u00e9 {uid}"]"#
            )
            .unwrap(),
            "SELECT <INBOX>; uid search from <sam\" OR ALL> subject <café {uid}>"
        );
        assert_eq!(
            run("SETQUOTA ? (STORAGE 5)", "[7]").unwrap(),
            "SETQUOTA <7> (STORAGE 5)"
        );
        assert_eq!(
            run(r#"STATUS "a?\"{1}\\" (UNSEEN)"#, "[]").unwrap(),
            r#"STATUS "a?\"{1}\\" (UNSEEN)"#
        );
        for (command, values) in [
            ("", "[]"),
            ("NOOP\r\na9 LOGOUT", "[]"),
            ("SEARCH TEXT é", "[]"),
            ("SEARCH TEXT ?", "[]"),
            ("SEARCH ALL", "[1]"),
            ("SEARCH TEXT ?", "tea"),
            ("SEARCH TEXT ?", r#"["a\u0000"]"#),
            ("SEARCH TEXT {5}", "[]"),
            ("SEARCH TEXT \"tea", "[]"),
            ("SEARCH TEXT \"tea\\\"", "[]"),
            ("logout", "[]"),
            ("LOGIN ? ?", r#"["a","b"]"#),
            ("AUTHENTICATE PLAIN", "[]"),
            ("IDLE", "[]"),
        ] {
            assert!(run(command, values).is_err(), "{command}");
        }
    }

    #[test]
    fn a_move_uses_the_safest_way_the_server_has() {
        let options = || BlastoImapOptions {
            folder: Some("Orders".into()),
            uid: Some(true),
            ..Default::default()
        };
        assert_eq!(
            blasto_imap_trash("12".into(), options()).unwrap(),
            "SELECT <Orders>; UID FETCH 12 (UID); UID MOVE {uid} [Trash] if MOVE; UID COPY {uid} [Trash] if !MOVE; \
             UID STORE {uid} +FLAGS (\\Deleted) if !MOVE; UID EXPUNGE {uid} if !MOVE UIDPLUS; EXPUNGE if !MOVE !UIDPLUS"
        );
        assert_eq!(
            blasto_imap_add_flag("12".into(), "$Paid".into(), options()).unwrap(),
            "SELECT <Orders>; UID FETCH 12 (UID); UID STORE {uid} +FLAGS ($Paid)"
        );
        for flag in ["", "\\", "\\\\Seen", "a b", "a)", "a\r\nb"] {
            assert!(blasto_imap_add_flag("12".into(), flag.into(), options()).is_err());
        }
        let bad = BlastoImapOptions {
            folder: Some("a\r\nb".into()),
            ..Default::default()
        };
        assert!(blasto_imap_list_messages("".into(), bad).is_err());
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
                "APPEND [Drafts] From: =?UTF-8?B?Wm/Dqw==?= <z@b.c>\r\nTo: a@b.c,\r\n d@b.c\r\nBcc: lee@b.c\r\n\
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
        assert!(checked
            .unwrap()
            .ends_with("SELECT <INBOX>; FETCH 12 (FLAGS BODY[])"));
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
