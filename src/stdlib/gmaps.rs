//! `blasto:gmaps`: Google Maps through the portable HTTP client.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "gmaps",
    uses_http: true,
    functions: &[
        Function {
            name: "geocode",
            rust: "blasto_gmaps_geocode",
            inputs: &[Input::Text("address")],
        },
        Function {
            name: "reverseGeocode",
            rust: "blasto_gmaps_reverse_geocode",
            inputs: &[Input::Text("latlng")],
        },
        Function {
            name: "directions",
            rust: "blasto_gmaps_directions",
            inputs: &[Input::Text("origin"), Input::Text("destination")],
        },
        Function {
            name: "distanceMatrix",
            rust: "blasto_gmaps_distance_matrix",
            inputs: &[Input::Text("origins"), Input::Text("destinations")],
        },
        Function {
            name: "computeRoutes",
            rust: "blasto_gmaps_compute_routes",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "computeRouteMatrix",
            rust: "blasto_gmaps_compute_route_matrix",
            inputs: &[Input::Text("json")],
        },
        Function {
            name: "searchPlaces",
            rust: "blasto_gmaps_search_places",
            inputs: &[Input::Text("text")],
        },
        Function {
            name: "getPlace",
            rust: "blasto_gmaps_get_place",
            inputs: &[Input::Text("id")],
        },
        Function {
            name: "request",
            rust: "blasto_gmaps_request",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestBytes",
            rust: "blasto_gmaps_request_bytes",
            inputs: super::REST_REQUEST,
        },
        Function {
            name: "requestFull",
            rust: "blasto_gmaps_request_full",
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
    options_type: "BlastoGmapsOptions",
    renamed: &[],
    runtime: include_str!("gmaps.rs.template"),
    offline: include_str!("gmaps_offline.rs.template"),
    native: include_str!("gmaps_native.rs.template"),
    crates: "",
    worker: Some(WorkerHost {
        rust: include_str!("gmaps_worker.rs.template"),
        javascript: "",
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    include!("upload.rs.template");
    include!("http.rs.template");
    include!("sdkrest.rs.template");
    include!("gmaps.rs.template");
    include!("gmaps_offline.rs.template");

    include!("http_offline.rs.template");

    #[test]
    fn every_call_stays_offline_and_rejects_bad_input() {
        let none = BlastoGmapsOptions::default;
        assert_eq!(
            blasto_gmaps_geocode("tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert_eq!(
            blasto_gmaps_reverse_geocode("tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert_eq!(
            blasto_gmaps_directions("tea".into(), "tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        assert_eq!(
            blasto_gmaps_distance_matrix("tea".into(), "tea".into(), none()).unwrap_err(),
            "the network is off in tests"
        );
        let _ = none;
    }

    #[test]
    fn a_path_stays_on_the_service_and_never_repeats_a_key() {
        let send = |path: &str, headers| {
            let options = BlastoGmapsOptions {
                headers,
                ..Default::default()
            };
            blasto_gmaps_request("GET", path.into(), String::new(), options).unwrap_err()
        };
        for path in [
            "/maps/api/place/details/json?place_id=1&fields=a%2Cb",
            "/",
            "/a?b=../c",
        ] {
            assert_eq!(send(path, vec![]), "the network is off in tests", "{path}");
        }
        for path in [
            "",
            "maps",
            "//evil.example/",
            "https://evil.example/",
            "/a/../b",
            "/a/%2E%2e",
            "/a b",
            "/a#b",
            "/a\\b",
            "/caf\u{e9}",
            "/a\r\nb",
            "/@/./",
        ] {
            assert!(send(path, vec![]).starts_with("start the path"), "{path}");
        }
        assert!(send("/a?b=1&key=mine", vec![]).contains("leave key out"));
        let given = |name, value: &str| vec![(name, value.to_owned())];
        assert!(send("/a", given("X-Shop", "1")).contains("network is off"));
    }

    #[test]
    fn a_request_asks_for_json_unless_the_program_says_otherwise() {
        let ready = |auth, body: &str, bytes, headers| {
            blasto_sdkrest_ready(BlastoSdkRestRequest {
                method: "POST",
                path: "/a".into(),
                body: body.into(),
                default_base: "https://cafe.example",
                base_env: "CAFE_URL",
                auth,
                headers,
                headers_env: vec![("X-Tenant", "TENANT")],
                max_retries: None,
                timeout_ms: None,
                answer: if bytes {
                    BlastoAnswer::Bytes
                } else {
                    BlastoAnswer::Text
                },
            })
        };
        let bearer = || BlastoSdkRestAuth::Bearer("KEY");
        let json = || "application/json".to_owned();
        let sent =
            |body: &str, bytes, headers| ready(bearer(), body, bytes, headers).unwrap().headers;
        assert_eq!(
            sent("{}", false, vec![]),
            [("Content-Type", json()), ("Accept", json())]
        );
        assert_eq!(sent("{}", true, vec![]), [("Content-Type", json())]);
        assert_eq!(sent("", false, vec![]), [("Accept", json())]);
        let form = || {
            vec![
                ("content-type", "text/csv".to_owned()),
                ("accept", "a/b".to_owned()),
            ]
        };
        assert_eq!(sent("Tea,3", false, form()), form());
        assert!(ready(bearer(), "Tea,3", false, vec![]).is_err());
        for (auth, name) in [
            (bearer(), "authorization"),
            (BlastoSdkRestAuth::Basic("KEY"), "Authorization"),
            (BlastoSdkRestAuth::Header("X-Key", "KEY"), "x-key"),
            (BlastoSdkRestAuth::None, "x-tenant"),
        ] {
            let headers = vec![(name, "mine".to_owned())];
            let reason = ready(auth, "", false, headers).err().unwrap();
            assert!(reason.contains("header out"), "{reason}");
        }
    }
}
