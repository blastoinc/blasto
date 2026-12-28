//! `blasto:mongodb`: checked document calls through the official Rust driver.
//! A Worker speaks to the database over a socket, or to a REST gateway.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const COLLECTION: Input = Input::Text("collection");
const FILTER: Input = Input::Text("filter");
const ANY: Input = Input::Optional("filter", "{}");

const WATCH: &[Input] = &[Input::Open("watch")];

pub(super) static MODULE: Module = Module {
    name: "mongodb",
    uses_http: false,
    functions: &[
        Function {
            name: "find",
            rust: "blasto_mongodb_find",
            inputs: &[COLLECTION, ANY],
        },
        Function {
            name: "findOne",
            rust: "blasto_mongodb_find_one",
            inputs: &[COLLECTION, ANY],
        },
        Function {
            name: "findOneAndUpdate",
            rust: "blasto_mongodb_find_one_and_update",
            inputs: &[COLLECTION, FILTER, Input::Text("update")],
        },
        Function {
            name: "findOneAndDelete",
            rust: "blasto_mongodb_find_one_and_delete",
            inputs: &[COLLECTION, FILTER],
        },
        Function {
            name: "insertOne",
            rust: "blasto_mongodb_insert_one",
            inputs: &[COLLECTION, Input::Text("document")],
        },
        Function {
            name: "insertMany",
            rust: "blasto_mongodb_insert_many",
            inputs: &[COLLECTION, Input::Text("documents")],
        },
        Function {
            name: "updateOne",
            rust: "blasto_mongodb_update_one",
            inputs: &[COLLECTION, FILTER, Input::Text("update")],
        },
        Function {
            name: "updateMany",
            rust: "blasto_mongodb_update_many",
            inputs: &[COLLECTION, FILTER, Input::Text("update")],
        },
        Function {
            name: "replaceOne",
            rust: "blasto_mongodb_replace_one",
            inputs: &[COLLECTION, FILTER, Input::Text("document")],
        },
        Function {
            name: "deleteOne",
            rust: "blasto_mongodb_delete_one",
            inputs: &[COLLECTION, FILTER],
        },
        Function {
            name: "deleteMany",
            rust: "blasto_mongodb_delete_many",
            inputs: &[COLLECTION, FILTER],
        },
        Function {
            name: "countDocuments",
            rust: "blasto_mongodb_count_documents",
            inputs: &[COLLECTION, ANY],
        },
        Function {
            name: "distinct",
            rust: "blasto_mongodb_distinct",
            inputs: &[COLLECTION, Input::Text("field"), ANY],
        },
        Function {
            name: "aggregate",
            rust: "blasto_mongodb_aggregate",
            inputs: &[COLLECTION, Input::Text("pipeline")],
        },
        Function {
            name: "command",
            rust: "blasto_mongodb_command",
            inputs: &[Input::Text("command")],
        },
        Function {
            name: "transaction",
            rust: "blasto_mongodb_transaction",
            inputs: &[Input::Text("commands")],
        },
        Function {
            name: "uploadFile",
            rust: "blasto_mongodb_upload_file",
            inputs: &[Input::Text("name"), Input::Text("bytes")],
        },
        Function {
            name: "downloadFile",
            rust: "blasto_mongodb_download_file",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "deleteFile",
            rust: "blasto_mongodb_delete_file",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "watch",
            rust: "blasto_mongodb_watch",
            inputs: &[Input::Optional("collection", "")],
        },
        Function {
            name: "next",
            rust: "blasto_mongodb_next",
            inputs: WATCH,
        },
        Function {
            name: "close",
            rust: "blasto_mongodb_close",
            inputs: WATCH,
        },
    ],
    options: &[
        OptionField {
            name: "uriEnv",
            rust: "uri_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "databaseEnv",
            rust: "database_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "database",
            rust: "database",
            kind: OptionKind::Name { dash: true },
        },
        OptionField {
            name: "restEnv",
            rust: "rest_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "sort",
            rust: "sort",
            kind: OptionKind::TextFor(&["find", "findOne", "findOneAndUpdate", "findOneAndDelete"]),
        },
        OptionField {
            name: "projection",
            rust: "projection",
            kind: OptionKind::TextFor(&["find", "findOne"]),
        },
        OptionField {
            name: "limit",
            rust: "limit",
            kind: OptionKind::CountFor(&["find"]),
        },
        OptionField {
            name: "skip",
            rust: "skip",
            kind: OptionKind::CountFor(&["find"]),
        },
        OptionField {
            name: "upsert",
            rust: "upsert",
            kind: OptionKind::FlagFor(&[
                "updateOne",
                "updateMany",
                "replaceOne",
                "findOneAndUpdate",
            ]),
        },
        OptionField {
            name: "bucket",
            rust: "bucket",
            kind: OptionKind::NameFor(&["uploadFile", "downloadFile", "deleteFile"]),
        },
        OptionField {
            name: "metadata",
            rust: "metadata",
            kind: OptionKind::TextFor(&["uploadFile"]),
        },
        OptionField {
            name: "pipeline",
            rust: "pipeline",
            kind: OptionKind::TextFor(&["watch"]),
        },
        OptionField {
            name: "resumeAfter",
            rust: "resume_after",
            kind: OptionKind::TextFor(&["watch"]),
        },
        OptionField {
            name: "fullDocument",
            rust: "full_document",
            kind: OptionKind::FlagFor(&["watch"]),
        },
        OptionField {
            name: "beforeChange",
            rust: "before_change",
            kind: OptionKind::FlagFor(&["watch"]),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(&["watch"]),
        },
    ],
    options_type: "BlastoMongodbOptions",
    renamed: &[
        ("insert", "insertOne"),
        ("update", "updateOne"),
        ("remove", "deleteOne"),
        ("count", "countDocuments"),
        ("runCommand", "command"),
    ],
    runtime: include_str!("mongodb.rs.template"),
    offline: include_str!("mongodb_offline.rs.template"),
    native: include_str!("mongodb_native.rs.template"),
    crates: include_str!("mongodb.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("mongodb_worker.rs.template"),
        javascript: include_str!("mongodb_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("words.rs.template");
    include!("wire.rs.template");
    include!("mongodb.rs.template");

    struct BlastoMongodbSource(Vec<String>);

    fn blasto_mongodb_listen(
        _id: u32,
        request: BlastoMongodbRequest,
        _timeout_ms: Option<u32>,
    ) -> Result<BlastoMongodbSource, String> {
        Ok(BlastoMongodbSource(vec![request.document, request.filter]))
    }

    impl BlastoMongodbSource {
        fn pull(&mut self) -> Result<Option<String>, String> {
            Ok(self.0.pop())
        }

        fn close(self) {}
    }

    // Show what the driver would receive.
    fn blasto_mongodb_transport(request: BlastoMongodbRequest) -> Result<String, String> {
        Ok([
            request.action,
            &request.collection,
            &request.filter,
            &request.document,
            request.uri_env,
            request.database.unwrap_or(request.database_env),
        ]
        .join(" "))
    }

    mod worker {
        use super::*;
        use crate::json::quoted;

        include!("mongodb_worker.rs.template");

        fn blasto_std_host(request: &str) -> Result<String, String> {
            Ok(request.to_owned())
        }

        #[test]
        fn a_worker_call_names_both_addresses() {
            let parts = ["orders", "{}", "", ""].map(String::from);
            let request = blasto_mongodb_prepare("find", parts, Default::default()).unwrap();
            let data: serde_json::Value =
                serde_json::from_str(&blasto_mongodb_message(&request)).unwrap();
            assert_eq!(data["module"], "mongodb");
            assert_eq!(data["endpoint"], "MONGODB_REST_URL");
            assert_eq!(data["token"], "MONGODB_API_KEY");
            assert_eq!(data["uri"], "MONGODB_URI");
            assert_eq!(data["databaseIsEnv"], true);
            assert_eq!(data["refused"], "");

            let parts = ["orders", "{}", "", ""].map(String::from);
            let options = BlastoMongodbOptions {
                limit: Some(5),
                ..Default::default()
            };
            let request = blasto_mongodb_prepare("find", parts, options).unwrap();
            let data: serde_json::Value =
                serde_json::from_str(&blasto_mongodb_message(&request)).unwrap();
            assert_eq!(data["limit"], 5);
            assert_eq!(data["refused"], BLASTO_MONGODB_SIMPLE);
            assert_eq!(
                blasto_mongodb_explain("#11000".into()),
                "a document with the same unique value already exists"
            );
            assert_eq!(blasto_mongodb_explain("late".into()), "late");
        }
    }

    #[test]
    fn each_call_sends_its_own_parts() {
        let none = BlastoMongodbOptions::default;
        let name = || "orders".to_owned();
        let (a, b) = (r#"{"a":1}"#, r#"{"b":2}"#);
        for (result, start) in [
            (
                blasto_mongodb_find(name(), a.into(), none()),
                r#"find orders {"a":1} "#,
            ),
            (
                blasto_mongodb_find_one(name(), a.into(), none()),
                r#"findOne orders {"a":1} "#,
            ),
            (
                blasto_mongodb_insert_one(name(), b.into(), none()),
                r#"insertOne orders {} {"b":2}"#,
            ),
            (
                blasto_mongodb_update_one(name(), a.into(), b.into(), none()),
                r#"updateOne orders {"a":1} {"b":2}"#,
            ),
            (
                blasto_mongodb_delete_one(name(), a.into(), none()),
                r#"deleteOne orders {"a":1} "#,
            ),
            (
                blasto_mongodb_replace_one(name(), a.into(), b.into(), none()),
                r#"replaceOne orders {"a":1} {"b":2}"#,
            ),
            (
                blasto_mongodb_distinct(name(), "item".into(), a.into(), none()),
                r#"distinct orders {"a":1} "#,
            ),
            (
                blasto_mongodb_aggregate(name(), "[]".into(), none()),
                "aggregate orders {} []",
            ),
            (
                blasto_mongodb_command(b.into(), none()),
                r#"command  {} {"b":2}"#,
            ),
        ] {
            let expected = format!("{start} MONGODB_URI MONGODB_DATABASE");
            assert_eq!(result.unwrap(), expected);
        }
    }

    #[test]
    fn options_choose_the_variables_or_a_database_name() {
        let find = |options| blasto_mongodb_find("orders".into(), "{}".into(), options);
        let fixed = BlastoMongodbOptions {
            uri_env: Some("CAFE_URI"),
            database: Some("cafe"),
            ..Default::default()
        };
        assert!(find(fixed).unwrap().ends_with("CAFE_URI cafe"));
        let named = BlastoMongodbOptions {
            database_env: Some("CAFE_DATABASE"),
            ..Default::default()
        };
        assert!(find(named).unwrap().ends_with("MONGODB_URI CAFE_DATABASE"));
        let both = BlastoMongodbOptions {
            database_env: Some("CAFE_DATABASE"),
            database: Some("cafe"),
            ..Default::default()
        };
        assert!(find(both).unwrap_err().contains("not both"));
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let none = BlastoMongodbOptions::default;
        for name in ["", "system.users", "a$b", "a\0b", &"x".repeat(201)] {
            assert!(blasto_mongodb_find(name.into(), "{}".into(), none()).is_err());
        }
        for text in ["", "[]", "{", "Tea"] {
            let filter = blasto_mongodb_find("orders".into(), text.into(), none());
            assert!(filter.unwrap_err().contains("filter"), "{text}");
            let document = blasto_mongodb_insert_one("orders".into(), text.into(), none());
            assert!(document.unwrap_err().contains("document"), "{text}");
        }
        for text in ["", "{}", "[", "Tea"] {
            for problem in [
                blasto_mongodb_insert_many("orders".into(), text.into(), none()),
                blasto_mongodb_aggregate("orders".into(), text.into(), none()),
                blasto_mongodb_transaction(text.into(), none()),
            ] {
                assert!(problem.unwrap_err().contains("JSON array"), "{text}");
            }
        }
        let sorted = BlastoMongodbOptions {
            sort: Some("price".into()),
            ..none()
        };
        let sorted = blasto_mongodb_find("orders".into(), "{}".into(), sorted);
        assert!(sorted.unwrap_err().contains("sort"));
        let nothing = BlastoMongodbOptions {
            limit: Some(0),
            ..none()
        };
        let nothing = blasto_mongodb_find("orders".into(), "{}".into(), nothing);
        assert!(nothing.unwrap_err().contains("limit"));
        assert!(blasto_mongodb_distinct("orders".into(), "".into(), "{}".into(), none()).is_err());
        let large = "x".repeat(BLASTO_MONGODB_LIMIT);
        let document = format!("{{{large}}}");
        assert!(blasto_mongodb_insert_one("orders".into(), document, none()).is_err());
        assert!(blasto_mongodb_text(large.clone()).is_ok());
        assert!(blasto_mongodb_text(large + "x").is_err());
    }

    #[test]
    fn files_and_watches_check_their_parts() {
        let none = BlastoMongodbOptions::default;
        let saved = blasto_mongodb_upload_file("menu.txt".into(), "VGVh".into(), none());
        assert!(saved.unwrap().starts_with("uploadFile fs {} VGVh "));
        for (name, bytes) in [("", "VGVh"), ("a\0b", "VGVh"), ("menu.txt", "V?")] {
            assert!(blasto_mongodb_upload_file(name.into(), bytes.into(), none()).is_err());
        }
        let options = BlastoMongodbOptions {
            bucket: Some("menus"),
            ..none()
        };
        let read = blasto_mongodb_download_file("tea".into(), options).unwrap();
        assert!(read.starts_with("downloadFile menus "));
        assert!(blasto_mongodb_delete_file(String::new(), none()).is_err());

        let id = blasto_mongodb_watch(String::new(), none()).unwrap();
        assert_eq!(blasto_mongodb_next(id.clone()).unwrap(), "{}");
        assert_eq!(blasto_mongodb_next(id.clone()).unwrap(), "[]");
        let late = blasto_mongodb_next(id.clone());
        assert_eq!(late.unwrap_err(), "no change came in time");
        assert_eq!(blasto_mongodb_close(id.clone()).unwrap(), "OK");
        assert_eq!(blasto_mongodb_next(id).unwrap_err(), BLASTO_MONGODB_CLOSED);
        assert!(blasto_mongodb_next("0".into()).is_err());
        for (after, pipeline, timeout_ms) in [
            (Some("tea"), None, None),
            (None, Some("{}"), None),
            (None, None, Some(0)),
        ] {
            let options = BlastoMongodbOptions {
                resume_after: after.map(str::to_owned),
                pipeline: pipeline.map(str::to_owned),
                timeout_ms,
                ..none()
            };
            assert!(blasto_mongodb_watch("orders".into(), options).is_err());
        }
        for _ in 0..BLASTO_MONGODB_OPEN {
            blasto_mongodb_watch("orders".into(), none()).unwrap();
        }
        assert!(blasto_mongodb_watch("orders".into(), none()).is_err());
        drop(BlastoMongodbVisit);
        assert!(blasto_mongodb_watch("orders".into(), none()).is_ok());
    }

    #[test]
    fn a_rejection_has_a_fixed_reason_or_a_code() {
        for (code, reason) in [
            (18, "user name or password"),
            (11000, "already exists"),
            (2, "part of this request"),
            (7, "with code 7"),
        ] {
            assert!(blasto_mongodb_rejected(code).ends_with(reason), "{code}");
        }
    }
}
