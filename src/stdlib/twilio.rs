//! `blasto:twilio`: REST calls to Twilio through the shared HTTP transport.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "twilio",
    uses_http: false,
    functions: &[
        Function {
            name: "sendSms",
            rust: "blasto_twilio_send_sms",
            inputs: &[Input::Text("to"), Input::Text("from"), Input::Text("body")],
        },
        Function {
            name: "getMessage",
            rust: "blasto_twilio_get_message",
            inputs: &[Input::Text("sid")],
        },
        Function {
            name: "listMessages",
            rust: "blasto_twilio_list_messages",
            inputs: &[],
        },
        Function {
            name: "sendMessage",
            rust: "blasto_twilio_send_message",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "createCall",
            rust: "blasto_twilio_create_call",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getCall",
            rust: "blasto_twilio_get_call",
            inputs: &[Input::Text("sid")],
        },
        Function {
            name: "updateCall",
            rust: "blasto_twilio_update_call",
            inputs: &[Input::Text("sid"), Input::Text("fieldsJson")],
        },
        Function {
            name: "searchNumbers",
            rust: "blasto_twilio_search_numbers",
            inputs: &[Input::Text("country"), Input::Text("areaCode")],
        },
        Function {
            name: "buyNumber",
            rust: "blasto_twilio_buy_number",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "listNumbers",
            rust: "blasto_twilio_list_numbers",
            inputs: &[],
        },
        Function {
            name: "updateNumber",
            rust: "blasto_twilio_update_number",
            inputs: &[Input::Text("sid"), Input::Text("fieldsJson")],
        },
        Function {
            name: "releaseNumber",
            rust: "blasto_twilio_release_number",
            inputs: &[Input::Text("sid")],
        },
        Function {
            name: "createMessagingService",
            rust: "blasto_twilio_create_messaging_service",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "listMessagingServices",
            rust: "blasto_twilio_list_messaging_services",
            inputs: &[],
        },
        Function {
            name: "addServiceNumber",
            rust: "blasto_twilio_add_service_number",
            inputs: &[Input::Text("serviceSid"), Input::Text("fieldsJson")],
        },
        Function {
            name: "startVerification",
            rust: "blasto_twilio_start_verification",
            inputs: &[
                Input::Text("serviceSid"),
                Input::Text("to"),
                Input::Text("channel"),
            ],
        },
        Function {
            name: "checkVerification",
            rust: "blasto_twilio_check_verification",
            inputs: &[
                Input::Text("serviceSid"),
                Input::Text("to"),
                Input::Text("code"),
            ],
        },
        Function {
            name: "request",
            rust: "blasto_twilio_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_twilio_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_twilio_request_full",
            inputs: super::REST_REQUEST,
        },
    ],
    options: &[
        OptionField {
            name: "tokenEnv",
            rust: "token_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "baseUrlEnv",
            rust: "base_url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "accountEnv",
            rust: "account_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "product",
            rust: "product",
            kind: OptionKind::BindingFor(&["request", "requestBytes", "requestFull"]),
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::Headers,
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::Count,
        },
    ],
    options_type: "BlastoTwilioOptions",
    renamed: &[
        ("send", "sendSms"),
        ("createMessage", "sendMessage"),
        ("sendMms", "sendMessage"),
    ],
    runtime: include_str!("twilio.rs.template"),
    offline: include_str!("twilio_offline.rs.template"),
    native: include_str!("twilio_native.rs.template"),
    crates: include_str!("twilio.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("twilio_worker.rs.template"),
        javascript: include_str!("twilio_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;
    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("twilio.rs.template");
    include!("twilio_worker.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_worker_gets_names_of_variables_and_a_checked_path() {
        let none = BlastoTwilioOptions::default;
        let data = message(blasto_twilio_send_sms(
            "+15551212".into(),
            "+15550000".into(),
            "Tea".into(),
            none(),
        ));
        assert_eq!(data["module"], "twilio");
        assert_eq!(data["action"], "sendSms");
        assert_eq!(data["method"], "POST");
        assert_eq!(data["tokenEnv"], "TWILIO_AUTH_TOKEN");
        assert_eq!(data["baseEnv"], "TWILIO_API_BASE");
        assert_eq!(data["retries"], 0);
        let options = BlastoTwilioOptions {
            token_env: Some("CAFE_TOKEN"),
            base_url_env: Some("CAFE_BASE"),
            account_env: Some("CAFE_ACCOUNT"),
            max_retries: Some(0),
            ..none()
        };
        let data = message(blasto_twilio_send_sms(
            "+15551212".into(),
            "+15550000".into(),
            "Tea".into(),
            options,
        ));
        assert_eq!(data["tokenEnv"], "CAFE_TOKEN");
        assert_eq!(data["baseEnv"], "CAFE_BASE");
        assert_eq!(data["retries"], 0);
    }

    #[test]
    fn each_part_of_twilio_has_its_own_address() {
        let none = BlastoTwilioOptions::default;
        let calls = message(blasto_twilio_get_call("CA1".into(), none()));
        let services = message(blasto_twilio_list_messaging_services(none()));
        let start = |to: &str, options| {
            blasto_twilio_start_verification("VA1".into(), to.into(), "sms".into(), options)
        };
        let code = message(start("+15551212", none()));
        for (data, host, variable, retries) in [
            (&calls, "api", "TWILIO_API_BASE", 2),
            (&services, "messaging", "TWILIO_MESSAGING_BASE", 2),
            (&code, "verify", "TWILIO_VERIFY_BASE", 0),
        ] {
            assert_eq!(data["defaultBase"], format!("https://{host}.twilio.com"));
            assert_eq!(data["baseEnv"], variable);
            assert_eq!(data["retries"], retries);
        }
        let options = BlastoTwilioOptions {
            max_retries: Some(1),
            ..none()
        };
        assert_eq!(message(start("+15551212", options))["retries"], 1);
        assert!(start("", none()).is_err());
    }

    #[test]
    fn a_number_search_checks_the_country_and_area_code() {
        let search = |country: &str, area: &str| {
            let options = BlastoTwilioOptions::default();
            blasto_twilio_search_numbers(country.into(), area.into(), options)
        };
        let path = message(search("US", ""))["path"].clone();
        assert!(path.as_str().unwrap().ends_with("/US/Local.json"));
        for (country, area) in [
            ("us", "415"),
            ("USA", "415"),
            ("U/", "415"),
            ("US", "4&a=1"),
        ] {
            assert!(search(country, area).is_err(), "{country} {area}");
        }
    }

    #[test]
    fn bad_input_and_retries_give_a_reason() {
        let none = BlastoTwilioOptions::default;
        let err = blasto_twilio_get_message("../x".into(), none()).unwrap_err();
        assert!(err.contains("id"), "{err}");
        let options = BlastoTwilioOptions {
            max_retries: Some(11),
            ..none()
        };
        let err = blasto_twilio_send_sms(
            "+15551212".into(),
            "+15550000".into(),
            "Tea".into(),
            options,
        )
        .unwrap_err();
        assert!(err.contains("maxRetries"), "{err}");
    }
    #[test]
    fn a_general_request_reaches_each_product() {
        let ask = |product, path: &str| {
            let options = BlastoTwilioOptions {
                product,
                ..Default::default()
            };
            blasto_twilio_request("GET", path.into(), String::new(), options)
        };
        let data = message(ask(Some("lookups"), "/v2/PhoneNumbers/+15551212"));
        assert_eq!(data["defaultBase"], "https://lookups.twilio.com");
        assert_eq!(data["baseEnv"], "TWILIO_API_BASE");
        let data = message(ask(Some("verify"), "/v2/Services"));
        assert_eq!(data["defaultBase"], "https://verify.twilio.com");
        assert_eq!(data["baseEnv"], "TWILIO_VERIFY_BASE");
        let data = message(ask(None, "/2010-04-01/Accounts/ACCOUNT/Usage.json"));
        assert_eq!(data["defaultBase"], "https://api.twilio.com");
        for name in ["", "example.com/", "a.b", "Lookups"] {
            let reason = ask(Some(name), "/v2").unwrap_err();
            assert!(reason.contains("product name"), "{reason}");
        }
    }
}
