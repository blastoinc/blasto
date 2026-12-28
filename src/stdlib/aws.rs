//! `blasto:aws`: S3, SQS and Secrets Manager through the official AWS SDK, or
//! with signed requests in a Worker.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

const OBJECT: &[Input] = &[Input::Text("bucket"), Input::Text("key")];

// The calls that take headers.
const SAVES: &[&str] = &["s3Put", "request", "requestBytes", "requestFull"];

pub(super) static MODULE: Module = Module {
    name: "aws",
    uses_http: false,
    functions: &[
        Function {
            name: "s3Get",
            rust: "blasto_aws_s3_get",
            inputs: OBJECT,
        },
        Function {
            name: "s3GetBytes",
            rust: "blasto_aws_s3_get_bytes",
            inputs: OBJECT,
        },
        Function {
            name: "s3Put",
            rust: "blasto_aws_s3_put",
            inputs: &[
                Input::Text("bucket"),
                Input::Text("key"),
                Input::Text("body"),
            ],
        },
        Function {
            name: "s3Delete",
            rust: "blasto_aws_s3_delete",
            inputs: OBJECT,
        },
        Function {
            name: "sqsSend",
            rust: "blasto_aws_sqs_send",
            inputs: &[Input::Text("queueUrl"), Input::Text("message")],
        },
        Function {
            name: "getSecret",
            rust: "blasto_aws_get_secret",
            inputs: &[Input::Text("secretId")],
        },
        Function {
            name: "request",
            rust: "blasto_aws_request",
            inputs: super::CLOUD_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_aws_request_bytes",
            inputs: super::CLOUD_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_aws_request_full",
            inputs: super::CLOUD_REQUEST,
        },
    ],
    // No option holds a key. The SDK finds credentials by itself.
    options: &[
        OptionField {
            name: "regionEnv",
            rust: "region_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "signAs",
            rust: "sign_as",
            kind: OptionKind::NameFor(super::GENERAL),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::HeadersFor(SAVES),
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::CountFor(super::GENERAL),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(super::GENERAL),
        },
    ],
    options_type: "BlastoAwsOptions",
    renamed: &[
        ("getObject", "s3Get"),
        ("putObject", "s3Put"),
        ("deleteObject", "s3Delete"),
        ("sendMessage", "sqsSend"),
        ("getSecretValue", "getSecret"),
    ],
    runtime: include_str!("aws.rs.template"),
    offline: include_str!("aws_offline.rs.template"),
    native: include_str!("aws_native.rs.template"),
    crates: include_str!("aws.crates.template"),
    // The SDK opens its own TLS connections from Rust. A Worker cannot run it.
    worker: Some(WorkerHost {
        rust: include_str!("aws_worker.rs.template"),
        javascript: include_str!("aws_worker.mjs.template"),
    }),
};

// Compile the same request checks that go into every generated program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("sign.rs.template");
    include!("aws.rs.template");

    const QUEUE: &str = "https://sqs.us-east-1.amazonaws.com/123456789012/orders";

    // Show what the SDK would receive.
    fn blasto_aws_transport(request: BlastoAwsRequest) -> Result<String, String> {
        let BlastoAwsRequest {
            action,
            target,
            key,
            body,
            region_env,
        } = request;
        let region = region_env.unwrap_or("default");
        Ok(format!("{action} {target} [{key}] [{body}] {region}"))
    }

    #[test]
    fn each_call_sends_its_own_parts() {
        let none = BlastoAwsOptions::default;
        let bucket = || "cafe-menu".to_owned();
        let key = || "today.txt".to_owned();
        for (result, expected) in [
            (
                blasto_aws_s3_get(bucket(), key(), none()),
                "s3Get cafe-menu [today.txt] [] default".to_owned(),
            ),
            (
                blasto_aws_s3_put(bucket(), key(), "Tea".into(), none()),
                "s3Put cafe-menu [today.txt] [Tea] default".to_owned(),
            ),
            (
                blasto_aws_s3_delete(bucket(), key(), none()),
                "s3Delete cafe-menu [today.txt] [] default".to_owned(),
            ),
            (
                blasto_aws_sqs_send(QUEUE.into(), "Tea".into(), none()),
                format!("sqsSend {QUEUE} [] [Tea] default"),
            ),
            (
                blasto_aws_get_secret("menu-key".into(), none()),
                "getSecret menu-key [] [] default".to_owned(),
            ),
        ] {
            assert_eq!(result.unwrap(), expected);
        }
        let options = BlastoAwsOptions {
            region_env: Some("CAFE_REGION"),
            ..none()
        };
        let secret = blasto_aws_get_secret("menu-key".into(), options);
        assert!(secret.unwrap().ends_with("CAFE_REGION"));
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let none = BlastoAwsOptions::default;
        let get = |bucket: &str, key: &str| blasto_aws_s3_get(bucket.into(), key.into(), none());
        assert!(get(&"x".repeat(63), &"x".repeat(1024)).is_ok());
        for bucket in ["", "ab", "a/b", "-menu", "menu.", "a b", &"x".repeat(64)] {
            assert!(get(bucket, "today").unwrap_err().contains("bucket name"));
        }
        for key in ["", "a\0b", &"x".repeat(1025)] {
            assert!(get("cafe-menu", key).unwrap_err().contains("1024 bytes"));
        }

        let send = |to: &str, text: &str| blasto_aws_sqs_send(to.into(), text.into(), none());
        for queue in ["", "orders", "ftp://sqs.test/a", "https://sqs.test/a b"] {
            assert!(send(queue, "Tea").unwrap_err().contains("full address"));
        }
        let fifo = format!("{QUEUE}.fifo");
        assert!(send(&fifo, "Tea").unwrap_err().contains("not FIFO"));
        assert!(send(QUEUE, "").unwrap_err().contains("empty"));

        for name in ["", "a\nb", &"x".repeat(2049)] {
            assert!(blasto_aws_get_secret(name.into(), none()).is_err());
        }

        let large = "x".repeat(BLASTO_AWS_LIMIT);
        assert!(send(QUEUE, &large).is_ok());
        assert!(blasto_aws_text(large.clone().into_bytes()).is_ok());
        let large = large + "x";
        assert!(send(QUEUE, &large).is_err());
        assert!(blasto_aws_text(large.into_bytes()).is_err());
        assert!(blasto_aws_text(vec![0xff]).is_err());
    }

    #[test]
    fn a_region_cannot_change_the_address() {
        for (region, valid) in [
            ("us-east-1", true),
            ("eu-central-2", true),
            ("", false),
            ("US-EAST-1", false),
            ("us-east-1.example.test/", false),
        ] {
            assert_eq!(blasto_aws_region_name(region), valid, "{region}");
        }
    }

    #[test]
    fn a_rejection_shows_only_a_short_code() {
        for (code, reason) in [
            ("NoSuchKey", "under this key"),
            ("AWS.SimpleQueueService.NonExistentQueue", "this address"),
            ("ResourceNotFoundException", "in this region"),
            ("AccessDenied", "may not do that"),
            ("ExpiredToken", "have expired"),
            ("InvalidAccessKeyId", "refused the credentials"),
            ("SlowDown", "with code SlowDown"),
        ] {
            let text = blasto_aws_rejected(Some(code));
            assert!(text.ends_with(reason), "{text}");
        }
        let long = "x".repeat(65);
        for code in [None, Some(""), Some("sample Key"), Some(long.as_str())] {
            assert_eq!(blasto_aws_rejected(code), "AWS rejected the request");
        }
    }

    // Show what the signer would receive.
    fn blasto_sign_transport(sign: BlastoSign) -> Result<String, String> {
        let request = sign.request;
        let place = format!("{} {}", sign.service, sign.region);
        let what = format!(
            "{} {}{}",
            request.method, request.default_base, request.path
        );
        Ok(format!("{place} | {what} | {}", request.content_type))
    }

    #[test]
    fn an_address_names_the_service_and_the_region() {
        for (host, service, region) in [
            ("sns.REGION.amazonaws.com", "sns", ""),
            ("dynamodb.eu-west-2.amazonaws.com", "dynamodb", "eu-west-2"),
            (
                "streams.dynamodb.us-east-1.amazonaws.com",
                "dynamodb",
                "us-east-1",
            ),
            ("cafe.s3.us-east-1.amazonaws.com", "s3", "us-east-1"),
            ("s3.dualstack.us-east-1.amazonaws.com", "s3", "us-east-1"),
            ("1.s3-control.us-east-1.amazonaws.com", "s3", "us-east-1"),
            ("cafe.s3-us-west-2.amazonaws.com", "s3", "us-west-2"),
            ("s3-fips-us-gov-west-1.amazonaws.com", "s3", "us-gov-west-1"),
            ("s3-us-west-2.s3.amazonaws.com", "s3", "us-east-1"),
            (
                "cafe.s3express-use1-az4.us-east-1.amazonaws.com",
                "s3express",
                "us-east-1",
            ),
            ("email.us-east-1.amazonaws.com", "ses", "us-east-1"),
            (
                "bedrock-runtime.us-west-2.amazonaws.com",
                "bedrock",
                "us-west-2",
            ),
            (
                "bedrock-runtime-fips.us-west-2.amazonaws.com",
                "bedrock",
                "us-west-2",
            ),
            ("api.ecr.us-east-1.amazonaws.com", "ecr", "us-east-1"),
            (
                "runtime.sagemaker.us-east-1.amazonaws.com",
                "sagemaker",
                "us-east-1",
            ),
            (
                "a1b2.execute-api.us-east-1.amazonaws.com",
                "execute-api",
                "us-east-1",
            ),
            ("a1b2.lambda-url.us-east-1.on.aws", "lambda", "us-east-1"),
            ("search-menu.us-east-1.es.amazonaws.com", "es", "us-east-1"),
            (
                "cafe.cluster-1.us-east-1.neptune.amazonaws.com",
                "neptune-db",
                "us-east-1",
            ),
            ("a1-ats.iot.us-east-1.amazonaws.com", "iotdata", "us-east-1"),
            ("iot.us-east-1.amazonaws.com", "iot", "us-east-1"),
            (
                "metering.marketplace.us-east-1.amazonaws.com",
                "aws-marketplace",
                "us-east-1",
            ),
            ("lambda.us-east-1.api.aws", "lambda", "us-east-1"),
            ("iam.amazonaws.com", "iam", "us-east-1"),
            ("iam.us-gov.amazonaws.com", "iam", "us-gov-west-1"),
            ("cloudfront.amazonaws.com", "cloudfront", "us-east-1"),
            ("sts.us-gov-west-1.amazonaws.com", "sts", "us-gov-west-1"),
            ("s3.cn-north-1.amazonaws.com.cn", "s3", "cn-north-1"),
            ("budgets.amazonaws.com.cn", "budgets", "cn-northwest-1"),
            ("sqs.eusc-de-east-1.amazonaws.eu", "sqs", "eusc-de-east-1"),
        ] {
            let place = blasto_aws_place(&format!("https://{host}/")).unwrap();
            assert_eq!(
                (place.service.as_str(), place.region.as_str()),
                (service, region),
                "{host}"
            );
        }
    }

    #[test]
    fn only_amazon_gets_a_signed_request() {
        for url in [
            "",
            "sns.us-east-1.amazonaws.com/",
            "http://sns.us-east-1.amazonaws.com/",
            "https://sns.us-east-1.amazonaws.com.example.com/",
            "https://example.com/.amazonaws.com",
            "https://example.com?.amazonaws.com",
            "https://amazonaws.com/",
            "https://.amazonaws.com/",
            "https://a@sns.amazonaws.com/",
            "https://sns.amazonaws.com:444/",
            "https://example.com#.amazonaws.com/",
            "https://example.com\\.amazonaws.com/",
        ] {
            let none = BlastoAwsOptions::default();
            let reason = blasto_aws_request("GET", url.into(), "".into(), none).unwrap_err();
            assert!(reason.contains("https address of AWS"), "{url}: {reason}");
        }
    }

    #[test]
    fn a_general_call_is_ready_to_sign() {
        let none = BlastoAwsOptions::default;
        let call = |method, url: &str, body: &str, options| {
            blasto_aws_request(method, url.into(), body.into(), options)
        };
        let list = "https://ec2.REGION.amazonaws.com?Version=2016-11-15&Action=DescribeRegions";
        assert_eq!(
            call("GET", list, "", none()).unwrap(),
            "ec2  | GET https://ec2.REGION.amazonaws.com/?Action=DescribeRegions&Version=2016-11-15 | "
        );
        let table = "https://dynamodb.us-east-1.amazonaws.com/";
        let sent = call("POST", table, "{}", none()).unwrap();
        assert!(sent.ends_with("/ | application/json"), "{sent}");
        assert!(call("POST", table, "a=1", none())
            .unwrap_err()
            .contains("JSON"));
        let named = BlastoAwsOptions {
            sign_as: Some("tea"),
            ..none()
        };
        assert!(call("GET", table, "", named)
            .unwrap()
            .starts_with("tea us-east-1"));
        let store = "https://s3.us-east-1.amazonaws.com/cafe?delete";
        let sent = call("POST", store, "<Delete/>", none()).unwrap();
        assert!(sent.ends_with("/cafe?delete= | application/xml"), "{sent}");
        let own = BlastoAwsOptions {
            headers: vec![("X-Amz-Date", "now".into())],
            ..none()
        };
        assert!(call("GET", table, "", own)
            .unwrap_err()
            .contains("leave the"));
    }

    #[test]
    fn paths_are_written_in_the_form_that_gets_signed() {
        for (path, expected) in [
            ("/a/b", "/a/b"),
            ("/a+b(1)*", "/a%2Bb%281%29%2A"),
            ("/caf%c3%a9%20x", "/caf%C3%A9%20x"),
            ("/a?b=2&a=1&acl", "/a?a=1&acl=&b=2"),
            ("/a?x=1/2=3", "/a?x=1%2F2%3D3"),
            ("/a?", "/a"),
        ] {
            assert_eq!(blasto_sign_path(path).unwrap(), expected);
        }
        for path in ["/a%", "/a%2", "/a%zz"] {
            assert!(blasto_sign_path(path).unwrap_err().contains("%25"));
        }
        assert_eq!(blasto_sign_key("a b/c").unwrap(), "a%20b/c");
        assert!(blasto_sign_key("a/../b").is_err());
    }

    #[test]
    fn the_check_on_a_body_matches_known_answers() {
        // The answers come from RFC 1321.
        for (text, expected) in [
            ("", "1B2M2Y8AsgTpgAmY7PhCfg=="),
            ("abc", "kAFQmDzST7DWlj99KOF/cg=="),
            (
                "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
                "V+30oivjyVWsSdouIQe2eg==",
            ),
        ] {
            assert_eq!(
                blasto_sign_base64(&blasto_sign_md5(text.as_bytes())),
                expected
            );
        }
    }
}
