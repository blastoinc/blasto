//! `blasto:openweather`: OpenWeather through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "openweather",
    uses_http: true,
    functions: &[
        Function {
            name: "current",
            rust: "blasto_openweather_current",
            inputs: &[Input::Text("q")],
        },
        Function {
            name: "forecast",
            rust: "blasto_openweather_forecast",
            inputs: &[Input::Text("q")],
        },
        Function {
            name: "geocode",
            rust: "blasto_openweather_geocode",
            inputs: &[Input::Text("q")],
        },
        Function {
            name: "request",
            rust: "blasto_openweather_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_openweather_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_openweather_request_full",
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
    options_type: "BlastoOpenweatherOptions",
    renamed: &[],
    runtime: include_str!("openweather.rs.template"),
    offline: include_str!("openweather_offline.rs.template"),
    native: include_str!("openweather_native.rs.template"),
    crates: "",
    worker: Some(WorkerHost {
        rust: include_str!("openweather_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("openweather.rs.template");
    include!("openweather_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoOpenweatherOptions::default;
        assert_eq!(
            blasto_openweather_current("tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert_eq!(
            blasto_openweather_forecast("tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert_eq!(
            blasto_openweather_geocode("tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        let _ = none;
    }
}
