//! `blasto:shopify`: List products and read an order from a Shopify shop.
use super::{Function, Input, Module, OptionField, OptionKind};

pub(super) static MODULE: Module = Module {
    name: "shopify",
    uses_http: false,
    functions: &[
        Function {
            name: "listProducts",
            rust: "blasto_shopify_list_products",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "getProduct",
            rust: "blasto_shopify_get_product",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "createProduct",
            rust: "blasto_shopify_create_product",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "updateProduct",
            rust: "blasto_shopify_update_product",
            inputs: &[Input::Text("id"), Input::Text("json")],
        },
        Function {
            name: "deleteProduct",
            rust: "blasto_shopify_delete_product",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "listOrders",
            rust: "blasto_shopify_list_orders",
            inputs: &[Input::Text("query")],
        },
        Function {
            name: "getOrder",
            rust: "blasto_shopify_get_order",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "request",
            rust: "blasto_shopify_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_shopify_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_shopify_request_full",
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
            name: "urlEnv",
            rust: "url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "headers",
            rust: "headers",
            kind: OptionKind::Headers,
        },
        OptionField {
            name: "maxRetries",
            rust: "max_retries",
            kind: OptionKind::Count,
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::Count,
        },
    ],
    options_type: "BlastoShopifyOptions",
    renamed: &[],
    runtime: include_str!("shopify.rs.template"),
    offline: super::REST_SHARED,
    native: super::REST_SHARED,
    crates: include_str!("rest.crates.template"),
    worker: Some(super::REST_SHARED_WORKER),
};

#[cfg(test)]
#[allow(dead_code, non_snake_case)]
mod runtime {
    use crate::json::quoted;

    include!("upload.rs.template");
    include!("rest.rs.template");
    include!("shopify.rs.template");
    include!("rest_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn a_checked_call_keeps_secrets_out_of_the_request() {
        let result = blasto_shopify_list_products("tea".into(), Default::default());
        assert!(result.is_ok(), "{result:?}");
        let data = message(result);
        assert_eq!(data["module"], "rest");
        assert_eq!(data["tokenEnv"], "SHOPIFY_ACCESS_TOKEN");
        assert!(data.get("secret").is_none());
    }

    #[test]
    fn an_account_of_a_shop_stays_with_that_shop() {
        let account = BlastoAccount {
            service: "shopify".into(),
            token: "shop-token".into(),
            base: "https://my-cafe.myshopify.com".into(),
            id: String::new(),
        };
        BLASTO_ACCOUNT.with(|place| *place.borrow_mut() = Some(Ok(account)));
        let call = || {
            message(blasto_shopify_list_products(
                "tea".into(),
                Default::default(),
            ))
        };
        let data = {
            let _end = BlastoAccountEnd;
            call()
        };
        assert_eq!(data["defaultBase"], "https://my-cafe.myshopify.com");
        assert_eq!(
            (&data["baseEnv"], &data["tokenEnv"]),
            (&"".into(), &"".into())
        );
        let sign_in = serde_json::json!(["X-Shopify-Access-Token", "shop-token"]);
        assert!(data["extra"].as_array().unwrap().contains(&sign_in));
        assert_eq!(call()["tokenEnv"], "SHOPIFY_ACCESS_TOKEN");
    }

    #[test]
    fn bad_ids_and_text_are_rejected() {
        let result = blasto_shopify_get_product("a/b".into(), Default::default());
        let reason = result.unwrap_err();
        assert!(
            reason.contains("ID") || reason.contains("name") || reason.contains("use "),
            "{reason}"
        );
    }
}
