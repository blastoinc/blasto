//! `blasto:stripe`: REST calls to Stripe through the shared HTTP transport.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "stripe",
    uses_http: false,
    functions: &[
        Function {
            name: "createCustomer",
            rust: "blasto_stripe_create_customer",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getCustomer",
            rust: "blasto_stripe_get_customer",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createPaymentIntent",
            rust: "blasto_stripe_create_payment_intent",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getPaymentIntent",
            rust: "blasto_stripe_get_payment_intent",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createRefund",
            rust: "blasto_stripe_create_refund",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "updateCustomer",
            rust: "blasto_stripe_update_customer",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "confirmPaymentIntent",
            rust: "blasto_stripe_confirm_payment_intent",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "capturePaymentIntent",
            rust: "blasto_stripe_capture_payment_intent",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "cancelPaymentIntent",
            rust: "blasto_stripe_cancel_payment_intent",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "createSetupIntent",
            rust: "blasto_stripe_create_setup_intent",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getSetupIntent",
            rust: "blasto_stripe_get_setup_intent",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "getPaymentMethod",
            rust: "blasto_stripe_get_payment_method",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "listPaymentMethods",
            rust: "blasto_stripe_list_payment_methods",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "attachPaymentMethod",
            rust: "blasto_stripe_attach_payment_method",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "detachPaymentMethod",
            rust: "blasto_stripe_detach_payment_method",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createCheckoutSession",
            rust: "blasto_stripe_create_checkout_session",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getCheckoutSession",
            rust: "blasto_stripe_get_checkout_session",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createPortalSession",
            rust: "blasto_stripe_create_portal_session",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "createSubscription",
            rust: "blasto_stripe_create_subscription",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getSubscription",
            rust: "blasto_stripe_get_subscription",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "updateSubscription",
            rust: "blasto_stripe_update_subscription",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "cancelSubscription",
            rust: "blasto_stripe_cancel_subscription",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createInvoiceItem",
            rust: "blasto_stripe_create_invoice_item",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "createInvoice",
            rust: "blasto_stripe_create_invoice",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "getInvoice",
            rust: "blasto_stripe_get_invoice",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "finalizeInvoice",
            rust: "blasto_stripe_finalize_invoice",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "payInvoice",
            rust: "blasto_stripe_pay_invoice",
            inputs: &[Input::Text("id"), Input::Text("fieldsJson")],
        },
        Function {
            name: "createTransfer",
            rust: "blasto_stripe_create_transfer",
            inputs: &[Input::Text("fieldsJson")],
        },
        Function {
            name: "createConnectionToken",
            rust: "blasto_stripe_create_connection_token",
            inputs: &[],
        },
        Function {
            name: "request",
            rust: "blasto_stripe_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_stripe_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_stripe_request_full",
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
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "idempotencyKey",
            rust: "idempotency_key",
            kind: OptionKind::Header("Idempotency-Key"),
        },
        OptionField {
            name: "account",
            rust: "account",
            kind: OptionKind::Header("Stripe-Account"),
        },
        OptionField {
            name: "apiVersion",
            rust: "api_version",
            kind: OptionKind::Header("Stripe-Version"),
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
    options_type: "BlastoStripeOptions",
    renamed: &[
        ("createCharge", "createPaymentIntent"),
        ("refund", "createRefund"),
    ],
    runtime: include_str!("stripe.rs.template"),
    offline: include_str!("stripe_offline.rs.template"),
    native: include_str!("stripe_native.rs.template"),
    crates: include_str!("stripe.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("stripe_worker.rs.template"),
        javascript: include_str!("stripe_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;
    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("stripe.rs.template");
    include!("stripe_worker.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_worker_gets_names_of_variables_and_a_checked_path() {
        let none = BlastoStripeOptions::default;
        let data = message(blasto_stripe_create_customer(
            "{\"name\":\"Tea\"}".into(),
            none(),
        ));
        assert_eq!(data["module"], "stripe");
        assert_eq!(data["action"], "createCustomer");
        assert_eq!(data["method"], "POST");
        assert_eq!(data["tokenEnv"], "STRIPE_SECRET_KEY");
        assert_eq!(data["baseEnv"], "STRIPE_API_BASE");
        assert_eq!(data["retries"], 0);
        let options = BlastoStripeOptions {
            token_env: Some("CAFE_TOKEN"),
            base_url_env: Some("CAFE_BASE"),
            max_retries: Some(0),
            ..none()
        };
        let data = message(blasto_stripe_create_customer(
            "{\"name\":\"Tea\"}".into(),
            options,
        ));
        assert_eq!(data["tokenEnv"], "CAFE_TOKEN");
        assert_eq!(data["baseEnv"], "CAFE_BASE");
        assert_eq!(data["retries"], 0);
    }

    #[test]
    fn a_change_repeats_only_when_stripe_can_recognize_it() {
        let none = BlastoStripeOptions::default;
        let pay = |options| blasto_stripe_create_payment_intent("{\"amount\":500}".into(), options);
        assert_eq!(message(pay(none()))["retries"], 0);
        let data = message(pay(BlastoStripeOptions {
            idempotency_key: Some("order-1042".into()),
            account: Some("acct_tea".into()),
            api_version: Some("2025-01-27.acacia".into()),
            ..none()
        }));
        assert_eq!(data["retries"], 2);
        assert_eq!(
            data["extra"],
            serde_json::json!([
                ["Idempotency-Key", "order-1042"],
                ["Stripe-Account", "acct_tea"],
                ["Stripe-Version", "2025-01-27.acacia"]
            ])
        );
        let data = message(pay(BlastoStripeOptions {
            max_retries: Some(1),
            ..none()
        }));
        assert_eq!(data["retries"], 1);
        // Reading or ending something twice has the same result as once.
        let read = blasto_stripe_get_invoice("in_tea".into(), none());
        assert_eq!(message(read)["retries"], 2);
        let end = message(blasto_stripe_cancel_subscription("sub_tea".into(), none()));
        assert_eq!(
            (&end["method"], &end["retries"]),
            (&"DELETE".into(), &2.into())
        );

        let long = "k".repeat(256);
        for wrong in ["", "two words", "a\r\nX-Other: b", "café", &long] {
            let reason = pay(BlastoStripeOptions {
                idempotency_key: Some(wrong.into()),
                ..none()
            })
            .unwrap_err();
            assert!(reason.contains("idempotencyKey"), "{reason}");
        }
    }

    #[test]
    fn bad_input_and_retries_give_a_reason() {
        let none = BlastoStripeOptions::default;
        let err = blasto_stripe_get_customer("../x".into(), none()).unwrap_err();
        assert!(err.contains("id"), "{err}");
        let options = BlastoStripeOptions {
            max_retries: Some(11),
            ..none()
        };
        let err = blasto_stripe_create_customer("{\"name\":\"Tea\"}".into(), options).unwrap_err();
        assert!(err.contains("maxRetries"), "{err}");
    }
    #[test]
    fn a_general_request_keeps_the_form_and_the_headers_of_stripe() {
        let send = |method, path: &str, body: &str, options| {
            blasto_stripe_request(method, path.into(), body.into(), options)
        };
        let none = BlastoStripeOptions::default;
        let order = r#"{"items":[{"price":"tea","quantity":2}],"metadata":{"to":"\ud83c\udf75"}}"#;
        let data = message(send("POST", "/v1/subscriptions", order, none()));
        assert_eq!(
            data["body"],
            "items%5B0%5D%5Bprice%5D=tea&items%5B0%5D%5Bquantity%5D=2&metadata%5Bto%5D=%F0%9F%8D%B5"
        );
        assert_eq!(data["retries"], 0);
        assert_eq!(data["bytes"], false);
        let keyed = BlastoStripeOptions {
            idempotency_key: Some("order-1".into()),
            headers: vec![("stripe-version", "2025-01-27.acacia".into())],
            timeout_ms: Some(900),
            ..none()
        };
        let data = message(send("POST", "/v2/core/events", "{\"a\":[1]}", keyed));
        assert_eq!(data["body"], "{\"a\":[1]}");
        assert_eq!(data["contentType"], "application/json");
        assert_eq!(data["retries"], 2);
        assert_eq!(data["timeoutMs"], 900);
        let with = |name, value: &str| BlastoStripeOptions {
            headers: vec![(name, value.into())],
            ..none()
        };
        let data = message(send(
            "POST",
            "/v1/files",
            "tea",
            with("content-type", "text/plain"),
        ));
        assert_eq!(
            (&data["body"], &data["contentType"]),
            (&"tea".into(), &"".into())
        );
        let deep = format!("{{\"a\":{}{}}}", "[".repeat(5000), "]".repeat(5000));
        for (method, path, body, options, part) in [
            ("GET", "/v1/charges", "{}", none(), "no body"),
            ("GET", "//example.com", "", none(), "one /"),
            ("GET", "/v1/%2E%2e/x", "", none(), "one /"),
            ("POST", "/v1/charges", "tea", none(), "JSON"),
            (
                "POST",
                "/v1/charges",
                "{\"a\":null}",
                none(),
                "write the fields",
            ),
            (
                "POST",
                "/v1/charges",
                "{\"a\":\"\\ud83c\"}",
                none(),
                "write the fields",
            ),
            ("POST", "/v1/charges", deep.as_str(), none(), "16 levels"),
            (
                "GET",
                "/v1/charges",
                "",
                with("AUTHORIZATION", "x"),
                "leave the",
            ),
            (
                "GET",
                "/v1/charges",
                "",
                with("X-Tea", "a\r\nb"),
                "ordinary letters",
            ),
        ] {
            let reason = send(method, path, body, options).unwrap_err();
            assert!(reason.contains(part), "{reason}");
        }
    }
}
