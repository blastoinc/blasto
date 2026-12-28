//! `blasto:kafka`: Send and read messages, manage topics and groups, and send
//! any other request that a Kafka client can make.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const READER: &[Input] = &[Input::Open("reader")];

pub(super) static MODULE: Module = Module {
    name: "kafka",
    uses_http: false,
    functions: &[
        Function {
            name: "produce",
            rust: "blasto_kafka_produce",
            inputs: &[Input::Text("topic"), Input::Text("message")],
        },
        Function {
            name: "produceMany",
            rust: "blasto_kafka_produce_many",
            inputs: &[Input::Text("topic"), Input::Values("messages")],
        },
        Function {
            name: "consume",
            rust: "blasto_kafka_consume",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "readMessages",
            rust: "blasto_kafka_read_messages",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "listTopics",
            rust: "blasto_kafka_list_topics",
            inputs: &[],
        },
        Function {
            name: "describeTopic",
            rust: "blasto_kafka_describe_topic",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "createTopic",
            rust: "blasto_kafka_create_topic",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "deleteTopic",
            rust: "blasto_kafka_delete_topic",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "setPartitions",
            rust: "blasto_kafka_set_partitions",
            inputs: &[Input::Text("topic"), Input::Count("count")],
        },
        Function {
            name: "getSettings",
            rust: "blasto_kafka_get_settings",
            inputs: &[Input::Text("topic")],
        },
        Function {
            name: "setSetting",
            rust: "blasto_kafka_set_setting",
            inputs: &[
                Input::Text("topic"),
                Input::Text("name"),
                Input::Text("value"),
            ],
        },
        Function {
            name: "listGroups",
            rust: "blasto_kafka_list_groups",
            inputs: &[],
        },
        Function {
            name: "getOffsets",
            rust: "blasto_kafka_get_offsets",
            inputs: &[Input::Text("group")],
        },
        Function {
            name: "saveOffset",
            rust: "blasto_kafka_save_offset",
            inputs: &[
                Input::Text("group"),
                Input::Text("topic"),
                Input::Text("offset"),
            ],
        },
        Function {
            name: "deleteGroup",
            rust: "blasto_kafka_delete_group",
            inputs: &[Input::Text("group")],
        },
        Function {
            name: "joinGroup",
            rust: "blasto_kafka_join_group",
            inputs: &[Input::Text("group"), Input::Values("topics")],
        },
        Function {
            name: "next",
            rust: "blasto_kafka_next",
            inputs: READER,
        },
        Function {
            name: "nextFull",
            rust: "blasto_kafka_next_full",
            inputs: READER,
        },
        Function {
            name: "done",
            rust: "blasto_kafka_done",
            inputs: READER,
        },
        Function {
            name: "close",
            rust: "blasto_kafka_close",
            inputs: READER,
        },
        Function {
            name: "command",
            rust: "blasto_kafka_command",
            inputs: &[Input::Text("name"), Input::Text("fields")],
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
            kind: OptionKind::Env,
        },
        OptionField {
            name: "userEnv",
            rust: "user_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "passwordEnv",
            rust: "password_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "accessTokenEnv",
            rust: "access_token_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "awsRegionEnv",
            rust: "aws_region_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "certificateEnv",
            rust: "certificate_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "certificateKeyEnv",
            rust: "certificate_key_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "key",
            rust: "key",
            kind: OptionKind::TextFor(&["produce"]),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::TextFor(&["produce"]),
        },
        OptionField {
            name: "compress",
            rust: "compress",
            kind: OptionKind::FlagFor(&["produce", "produceMany"]),
        },
        OptionField {
            name: "compressAs",
            rust: "compress_as",
            kind: OptionKind::TextFor(&["produce", "produceMany"]),
        },
        OptionField {
            name: "partition",
            rust: "partition",
            kind: OptionKind::CountFor(&[
                "produce",
                "produceMany",
                "consume",
                "readMessages",
                "saveOffset",
            ]),
        },
        OptionField {
            name: "offset",
            rust: "offset",
            kind: OptionKind::TextFor(&["consume", "readMessages"]),
        },
        OptionField {
            name: "group",
            rust: "group",
            kind: OptionKind::TextFor(&["consume", "readMessages"]),
        },
        OptionField {
            name: "limit",
            rust: "limit",
            kind: OptionKind::CountFor(&["consume", "readMessages", "joinGroup"]),
        },
        OptionField {
            name: "waitMs",
            rust: "wait_ms",
            kind: OptionKind::CountFor(&["consume", "readMessages", "joinGroup"]),
        },
        OptionField {
            name: "workMs",
            rust: "work_ms",
            kind: OptionKind::CountFor(&["joinGroup"]),
        },
        OptionField {
            name: "partitions",
            rust: "partitions",
            kind: OptionKind::CountFor(&["createTopic"]),
        },
        OptionField {
            name: "copies",
            rust: "copies",
            kind: OptionKind::CountFor(&["createTopic"]),
        },
        OptionField {
            name: "server",
            rust: "server",
            kind: OptionKind::CountFor(&["command"]),
        },
    ],
    options_type: "BlastoKafkaOptions",
    renamed: &[
        ("send", "produce"),
        ("sendMany", "produceMany"),
        ("read", "consume"),
        ("request", "command"),
        ("commit", "saveOffset"),
        ("addPartitions", "setPartitions"),
        ("subscribe", "joinGroup"),
        ("leaveGroup", "close"),
    ],
    runtime: concat!(
        include_str!("unpack.rs.template"),
        include_str!("pack.rs.template"),
        include_str!("kafka.rs.template"),
        include_str!("kafka_group.rs.template"),
        "/// Every request that a client can send, for all versions of Kafka. Blasto's\n",
        "/// scripts/kafka-schema.py explains the form.\n",
        "const BLASTO_KAFKA_SCHEMA: &str = r#\"",
        include_str!("kafka_schema.txt"),
        "\"#;\n"
    ),
    offline: include_str!("kafka_offline.rs.template"),
    native: include_str!("kafka_native.rs.template"),
    crates: include_str!("kafka.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("kafka_worker.rs.template"),
        javascript: include_str!("kafka_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("words.rs.template");
    include!("wire.rs.template");
    include!("unpack.rs.template");
    include!("pack.rs.template");
    include!("kafka.rs.template");
    include!("kafka_group.rs.template");
    include!("kafka_worker.rs.template");
    const BLASTO_KAFKA_SCHEMA: &str = include_str!("kafka_schema.txt");

    std::thread_local! {
        // The replies that a pretend server still has to give.
        static REPLIES: std::cell::RefCell<Vec<Vec<u8>>> = const { std::cell::RefCell::new(Vec::new()) };
    }

    // Stand in for the Worker so a request can be inspected here.
    fn blasto_std_host(request: &str) -> Result<String, String> {
        if request.contains("late.test") {
            let next = REPLIES.with(|replies| replies.borrow_mut().pop());
            return next
                .map(|reply| blasto_wire_base64(&reply))
                .ok_or_else(|| "no more replies".into());
        }
        if request.contains(r#""wait":300"#) {
            return Ok(String::new());
        }
        if request.contains("GATEWAY") && request.contains("wire") {
            return Err("#gateway".into());
        }
        if request.contains("missing") {
            return Err("HTTP 404".into());
        }
        Err(request.to_owned())
    }

    fn json(text: &str) -> BlastoWireJson {
        BlastoWireJson::parse(text).unwrap()
    }

    #[test]
    fn a_request_names_variables_and_never_their_values() {
        let none = BlastoKafkaOptions::default();
        let sent = blasto_kafka_produce("orders".into(), "Tea".into(), none).unwrap_err();
        let data: serde_json::Value = serde_json::from_str(&sent).unwrap();
        assert_eq!(data["module"], "kafka");
        assert_eq!(data["url"], "KAFKA_BROKERS");
        assert_eq!(data["password"], "KAFKA_PASSWORD");
        assert_eq!(data["signIn"], false);
        assert_eq!(data["awsRegion"], "");
        assert_eq!(data["frames"].as_array().unwrap().len(), 2);
        assert!(!sent.contains("Tea"));
    }

    #[test]
    fn a_gateway_gets_only_the_basic_calls() {
        let options = || BlastoKafkaOptions {
            rest_env: Some("GATEWAY"),
            ..Default::default()
        };
        let sent = blasto_kafka_produce("orders".into(), "Tea".into(), options()).unwrap_err();
        let data: serde_json::Value = serde_json::from_str(&sent).unwrap();
        assert_eq!(
            (&data["action"], &data["target"], &data["body"]),
            (&"produce".into(), &"orders".into(), &"Tea".into())
        );
        let missing = blasto_kafka_produce("missing".into(), "Tea".into(), options());
        assert!(missing.unwrap_err().contains("nothing was found"));
        let keyed = BlastoKafkaOptions {
            key: Some("1".into()),
            ..options()
        };
        for reply in [
            blasto_kafka_produce("orders".into(), "Tea".into(), keyed),
            blasto_kafka_list_topics(options()),
            blasto_kafka_produce(
                "orders".into(),
                "Tea".into(),
                BlastoKafkaOptions {
                    compress: Some(true),
                    ..options()
                },
            ),
        ] {
            assert!(reply
                .unwrap_err()
                .starts_with("a REST gateway has only produce"));
        }
    }

    #[test]
    fn wrong_input_is_refused_before_a_connection() {
        let none = BlastoKafkaOptions::default;
        let command =
            |name: &str, fields: &str| blasto_kafka_command(name.into(), fields.into(), none());
        for (reply, reason) in [
            (
                blasto_kafka_produce("".into(), "Tea".into(), none()),
                "use a topic",
            ),
            (
                blasto_kafka_consume("a\nb".into(), none()),
                "use a topic of 1 to 249",
            ),
            (
                blasto_kafka_produce_many("orders".into(), "[]".into(), none()),
                "write the messages",
            ),
            (
                blasto_kafka_produce(
                    "orders".into(),
                    "Tea".into(),
                    BlastoKafkaOptions {
                        compress_as: Some("zip".into()),
                        ..none()
                    },
                ),
                "compressAs can be",
            ),
            (command("Teapot", "{}"), "Kafka has no request"),
            (command("SaslHandshake", "{}"), "Blasto signs in"),
            (command("Metadata", "[]"), "write the fields"),
            (command("Produce", r#"{"acks":0}"#), "set acks"),
        ] {
            let found = reply.unwrap_err();
            assert!(found.starts_with(reason), "{found}");
        }
    }

    #[test]
    fn every_request_and_reply_can_be_read_in_every_version() {
        for line in BLASTO_KAFKA_SCHEMA.lines() {
            let name = line.split(' ').nth(1).unwrap();
            let api = blasto_kafka_api(name).unwrap();
            assert!(!api.reply.is_empty(), "{name}");
            for version in api.span.0..=api.span.1 {
                let empty = BlastoWireJson::Map(Vec::new());
                let mut out = BlastoKafkaWriter {
                    version,
                    compact: api.compact.has(version),
                    out: Vec::new(),
                };
                // Zeros are a valid value for almost every field.
                out.fields(&api.reply, &empty).unwrap();
                let mut frame = 1i32.to_be_bytes().to_vec();
                if out.compact && api.key != 18 {
                    frame.push(0);
                }
                frame.extend(out.out);
                let reply = blasto_kafka_answer(&api, version, 1, &frame).unwrap();
                assert!(matches!(reply, BlastoWireJson::Map(_)));
                blasto_kafka_frame(&api, version, 1, &empty).unwrap();
            }
        }
    }

    #[test]
    fn a_server_may_need_a_moment_for_a_new_partition() {
        let api = blasto_kafka_api("ListOffsets").unwrap();
        let reply = |code: i64| {
            let mut out = BlastoKafkaWriter {
                version: 2,
                compact: false,
                out: 1i32.to_be_bytes().to_vec(),
            };
            let text = format!(
                r#"{{"topics":[{{"name":"orders","partitions":[{{"partitionIndex":0,"errorCode":{code},"timestamp":-1,"offset":7}}]}}]}}"#
            );
            out.fields(&api.reply, &json(&text)).unwrap();
            out.out
        };
        let ends = |codes: &[i64]| {
            // The pretend server gives the last one first.
            let replies = codes.iter().rev().map(|code| reply(*code)).collect();
            REPLIES.with(|all| *all.borrow_mut() = replies);
            let cluster = BlastoKafkaCluster {
                call: BlastoKafkaCall::new(&BlastoKafkaOptions::default()),
                versions: vec![(2, 2, 2)],
                known: json(r#"{"brokers":[{"nodeId":1,"host":"late.test","port":9092}]}"#),
            };
            cluster.ends("orders", &[(0, 1)], -1)
        };
        assert_eq!(ends(&[3, 6, 3, 0]), Ok(vec![(0, 7)]));
        // It gives up in the end, and does not wait for other problems.
        let gone = ends(&[3; 8]).unwrap_err();
        assert!(
            gone.starts_with("Kafka has no topic with that name"),
            "{gone}"
        );
        assert_eq!(ends(&[29, 0]).unwrap_err(), blasto_kafka_code(29));
    }

    #[test]
    fn messages_come_back_as_they_were_sent() {
        let list = json(
            r#"["Tea",{"key":"1","value":null,"headers":{"shop":"é","none":null},"timestamp":5},{"valueBase64":"AP8="}]"#,
        );
        let mut packed = blasto_kafka_pack(&list).unwrap();
        packed.extend(blasto_kafka_pack(&json(r#"["Pie"]"#)).unwrap());
        let opened = blasto_kafka_open_messages(&packed, &[]).unwrap();
        assert_eq!((opened.messages.len(), opened.next), (4, 1));
        let shown = |at: usize| {
            let mut out = String::new();
            opened.messages[at].show().write(&mut out);
            out
        };
        assert_eq!(
            shown(1),
            r#"{"offset":1,"timestamp":5,"key":"1","value":null,"headers":{"shop":"é","none":null}}"#
        );
        assert!(shown(2).contains(r#""key":null,"valueBase64":"AP8=""#));
        // A reply can end in the middle of a group.
        let cut = blasto_kafka_open_messages(&packed[..packed.len() - 3], &[]).unwrap();
        assert_eq!((cut.messages.len(), cut.next), (3, 3));
        // An undone transaction can start before the reply. A mark ends it.
        let group = |base: i64, flags: u8, value: &str| {
            let mut group = blasto_kafka_pack(&json(value)).unwrap();
            group[..8].copy_from_slice(&base.to_be_bytes());
            group[22] |= flags;
            let sum = blasto_kafka_checksum(&group[21..]);
            group[17..21].copy_from_slice(&sum.to_be_bytes());
            group
        };
        let sent = r#"{"producerId":7,"producerEpoch":0,"baseSequence":0,"transactional":true,"messages":["Tea"]}"#;
        let mark = sent.replace(r#""Tea""#, r#"{"keyBase64":"AAAAAA==","value":""}"#);
        let bytes = [
            group(100, 0, sent),
            group(101, 32, &mark),
            group(102, 0, sent),
        ]
        .concat();
        for (undone, left) in [
            (vec![], 2),
            (vec![(7, 90)], 1),
            (vec![(7, 100)], 1),
            (vec![(7, 90), (7, 102)], 0),
            (vec![(7, 102)], 1),
            (vec![(8, 90)], 2),
        ] {
            let opened = blasto_kafka_open_messages(&bytes, &undone).unwrap();
            assert_eq!(opened.messages.len(), left, "{undone:?}");
        }
        // One changed bit is noticed.
        packed[70] ^= 1;
        assert!(blasto_kafka_open_messages(&packed, &[]).is_err());
    }

    #[test]
    fn packed_bytes_come_back_whole() {
        let mut dice = 1u32;
        let mut noise = |size: usize, sides: u32| -> Vec<u8> {
            std::iter::repeat_with(|| {
                dice = dice.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                (dice >> 16).checked_rem(sides).unwrap_or_default() as u8
            })
            .take(size)
            .collect()
        };
        let mut all = vec![Vec::new(), b"Tea".to_vec(), vec![7; 100_000]];
        // Copies of every size, and from every distance that is allowed.
        for size in 3..270 {
            all.push([&b"-"[..], &vec![b'a'; size], b"-"].concat());
        }
        for back in [
            4, 5, 8, 9, 257, 4097, 24_577, 32_767, 32_768, 32_769, 40_000,
        ] {
            let far = noise(back, 256);
            all.push([&far[..], &far[..far.len().min(300)], b"end"].concat());
        }
        for sides in [2, 5, 256] {
            all.push(noise(70_000, sides));
            all.push(noise(300_000, sides));
        }
        for data in all {
            type Pack = fn(&[u8]) -> Vec<u8>;
            type Open = fn(&[u8], usize) -> Option<Vec<u8>>;
            let forms: [(Pack, Open); 4] = [
                (blasto_pack_gzip, blasto_unpack_gzip),
                (blasto_pack_snappy, blasto_unpack_snappy),
                (blasto_pack_lz4, blasto_unpack_lz4),
                (blasto_pack_zstd, blasto_unpack_zstd),
            ];
            for (at, (pack, open)) in forms.into_iter().enumerate() {
                let packed = pack(&data);
                assert!(packed.len() <= data.len() + data.len() / 8 + 32);
                let opened = open(&packed, 1 << 20);
                assert!(opened.as_ref() == Some(&data), "{at}: {} bytes", data.len());
            }
        }
        assert!(blasto_pack_snappy(&[7; 100_000]).len() < 6000);
        assert!(blasto_pack_lz4(&[7; 100_000]).len() < 1000);
        assert!(blasto_pack_zstd(&[7; 100_000]).len() < 100);
        assert!(blasto_pack_gzip(&[7; 100_000]).len() < 1000);
    }

    #[test]
    fn programs_of_a_group_share_every_partition_once() {
        let topics = |list: &[&str]| list.iter().map(|name| name.to_string()).collect::<Vec<_>>();
        let members = [
            ("b".to_owned(), topics(&["orders", "bills"])),
            ("a".to_owned(), topics(&["orders"])),
            ("c".to_owned(), topics(&["orders", "gone"])),
        ];
        let counts = [("bills".to_owned(), 1), ("orders".to_owned(), 5)];
        let shares = blasto_kafka_share(&members, &counts);
        let shown: Vec<_> = shares
            .iter()
            .map(|(name, share)| format!("{name} {share:?}"))
            .collect();
        assert_eq!(
            shown,
            [
                r#"a [("orders", [0, 1])]"#,
                r#"b [("bills", [0]), ("orders", [2, 3])]"#,
                r#"c [("orders", [4])]"#
            ]
        );
        // What this program writes for another one, it can read itself.
        let read = blasto_kafka_read_share(&blasto_kafka_write_share(&shares[1].1)).unwrap();
        let bills = ("bills".to_owned(), 0);
        let orders = |part| ("orders".to_owned(), part);
        assert_eq!(read, [bills, orders(2), orders(3)]);
        assert_eq!(blasto_kafka_read_share(&[]), Some(Vec::new()));
        assert_eq!(blasto_kafka_read_share(&[0, 0, 0, 0, 0, 9]), None);
        // Newer Java programs add more after the topics.
        let wants = b"\0\x03\0\0\0\x02\0\x05bills\0\x06orders\xff\xff\xff\xff\0\0";
        assert_eq!(blasto_kafka_wants(wants).unwrap(), ["bills", "orders"]);
        assert_eq!(blasto_kafka_wants(&wants[..14]), None);
    }

    #[test]
    fn a_partition_keeps_its_own_offsets_and_its_turn() {
        // Kafka lists partitions in any order.
        let cluster = BlastoKafkaCluster {
            call: BlastoKafkaCall::new(&BlastoKafkaOptions::default()),
            versions: Vec::new(),
            known: json(
                r#"{"topics":[{"name":"orders","partitions":[{"partitionIndex":2,"leaderId":1},{"partitionIndex":0,"leaderId":2},{"partitionIndex":1,"leaderId":1}]},{"name":"bills","partitions":[{"partitionIndex":0,"leaderId":3}]}]}"#,
            ),
        };
        assert_eq!(cluster.partitions_of("orders"), [(0, 2), (1, 1), (2, 1)]);
        assert_eq!(cluster.partitions_of("bills"), [(0, 3)]);
        // The first one stays first, so taking turns works.
        assert_eq!(blasto_kafka_once([2, 1, 2, 3, 1].into_iter()), [2, 1, 3]);
    }

    #[test]
    fn a_message_that_cannot_be_shown_is_not_passed_over() {
        let write = |name: &str, version: i16, body: &str| {
            let api = blasto_kafka_api(name).unwrap();
            let mut out = BlastoKafkaWriter {
                version,
                compact: false,
                out: 1i32.to_be_bytes().to_vec(),
            };
            out.fields(&api.reply, &json(body)).unwrap();
            out.out
        };
        // JSON needs two characters for each tab.
        let tabs = "\\t".repeat(600_000);
        let packed = blasto_kafka_pack(&json(&format!(r#"["{tabs}"]"#))).unwrap();
        let fetched = format!(
            r#"{{"responses":[{{"topic":"orders","partitions":[{{"partitionIndex":0,"highWatermark":1,"records":"{}"}}]}}]}}"#,
            blasto_wire_base64(&packed)
        );
        let cluster = BlastoKafkaCluster {
            call: BlastoKafkaCall::new(&BlastoKafkaOptions::default()),
            versions: vec![(1, 4, 4)],
            known: json(r#"{"brokers":[{"nodeId":1,"host":"late.test","port":9092}]}"#),
        };
        let spot = BlastoKafkaSpot {
            topic: "orders".into(),
            part: 0,
            leader: 1,
            at: 0,
            end: i64::MAX,
        };
        REPLIES.with(|all| *all.borrow_mut() = vec![write("Fetch", 4, &fetched)]);
        let mut spots = [spot];
        let found = blasto_kafka_gather(&cluster, &mut spots, 10, 1000, true, true).unwrap();
        // The reader keeps its old spots when this fails.
        assert!(BlastoWireJson::List(found).show().is_err());
    }

    #[test]
    fn older_servers_let_one_member_leave() {
        let api = blasto_kafka_api("LeaveGroup").unwrap();
        let one = json(r#"{"groupId":"kitchen","memberId":"a"}"#);
        let list = json(r#"{"groupId":"kitchen","members":[{"memberId":"a"}]}"#);
        for version in api.span.0..=api.span.1 {
            let body = if version >= 3 { &list } else { &one };
            assert!(
                blasto_kafka_frame(&api, version, 1, body).is_ok(),
                "{version}"
            );
        }
        assert!(blasto_kafka_frame(&api, 2, 1, &list).is_err());
    }

    #[test]
    fn a_reader_is_checked_before_a_connection() {
        let join = |group: &str, topics: &str, options| {
            blasto_kafka_join_group(group.into(), topics.into(), options).unwrap_err()
        };
        let none = BlastoKafkaOptions::default;
        assert!(join("", "[\"orders\"]", none()).starts_with("use a group name"));
        assert!(join("kitchen", "[]", none()).starts_with("use a list of 1 to 100"));
        assert!(join("kitchen", "[1", none()).starts_with("use a list of 1 to 100"));
        let work = BlastoKafkaOptions {
            work_ms: Some(10),
            ..none()
        };
        assert!(join("kitchen", "[\"orders\"]", work).starts_with("use a workMs"));
        let wait = BlastoKafkaOptions {
            wait_ms: Some(20_001),
            ..none()
        };
        assert!(join("kitchen", "[\"orders\"]", wait).starts_with("use a waitMs"));
        for reply in [
            blasto_kafka_next("7".into()),
            blasto_kafka_done("".into()),
            blasto_kafka_close("tea".into()),
        ] {
            assert_eq!(reply.unwrap_err(), "use the value that joinGroup returned");
        }
    }

    #[test]
    fn a_smaller_group_opens_to_the_same_messages() {
        let long = format!(r#"["{}","Pie"]"#, "Tea ".repeat(200));
        let ask = |compress: &str, list: &str| {
            let value = json(&format!(r#"{{"compress":{compress},"messages":{list}}}"#));
            let packed = blasto_kafka_pack(&value).unwrap();
            let opened = blasto_kafka_open_messages(&packed, &[]).unwrap();
            let values: Vec<_> = opened.messages.into_iter().map(|item| item.value).collect();
            (packed[22] & 7, packed.len(), values)
        };
        let (plain, small) = (ask("false", &long), ask("true", &long));
        assert_eq!((plain.0, small.0), (0, 1));
        assert!(small.1 * 5 < plain.1);
        assert_eq!(plain.2, small.2);
        // A short message would only grow.
        assert_eq!(ask("true", r#"["Tea"]"#).0, 0);
        for (form, number) in [("gzip", 1), ("snappy", 2), ("lz4", 3), ("zstd", 4)] {
            let other = ask(&format!("{form:?}"), &long);
            assert_eq!((other.0, &other.2), (number, &plain.2));
            assert!(other.1 * 5 < plain.1);
        }
        assert!(blasto_kafka_pack(&json(r#"{"compress":"zip","messages":["Tea"]}"#)).is_err());
        assert!(blasto_kafka_pack(&json(r#"{"compress":1,"messages":["Tea"]}"#)).is_err());
    }

    #[test]
    fn a_key_goes_where_the_java_client_puts_it() {
        // Values from Kafka's own test of its hash.
        for (key, hash) in [
            ("21", -973_932_308_i32),
            ("foobar", -790_332_482),
            ("a-little-bit-long-string", -985_981_536),
            ("a-little-bit-longer-string", -1_486_304_829),
            (
                "lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8",
                -58_897_971,
            ),
            ("abc", 479_470_107),
        ] {
            assert_eq!(
                blasto_kafka_spread(key.as_bytes()),
                i64::from(hash & 0x7fff_ffff),
                "{key}"
            );
        }
        assert_eq!(blasto_kafka_checksum(b"123456789"), 0xe306_9283);
    }
}
