//! `blasto:oauth`: let a person connect their own account with a service, and
//! keep it as one encrypted text.
use super::{Function, Input, Module, OptionField, OptionKind};

const ACCOUNT: &[Input] = &[Input::Text("account")];
/// The functions that send a request to the service.
const CALLS: &[&str] = &["finish", "fresh", "signOut"];
const SERVICES: &[&str] = &[
    "google",
    "microsoft",
    "slack",
    "github",
    "dropbox",
    "hubspot",
    "notion",
    "airtable",
    "x",
    "shopify",
    "salesforce",
    "quickbooks",
    "linear",
    "discord",
    "asana",
    "calendly",
    "clickup",
    "figma",
    "intercom",
    "linkedin",
    "meta",
    "reddit",
    "spotify",
    "square",
    "tiktok",
    "zendesk",
    "jira",
    "docusign",
    "xero",
    "coinbase",
];

/// The service whose accounts a module can use.
pub(super) fn service(module: &str) -> Option<&'static str> {
    match module {
        "gmail" | "gcalendar" | "gcontacts" | "gdocs" | "gsheets" | "gslides" | "gdrive"
        | "youtube" => Some("google"),
        // The account says which mail server to use.
        "imap" | "smtp" => Some("google or microsoft"),
        "outlook" | "mscalendar" | "onedrive" | "teams" => Some("microsoft"),
        name => SERVICES.iter().copied().find(|service| *service == name),
    }
}

pub(super) static MODULE: Module = Module {
    name: "oauth",
    // The compiler adds the HTTP client and what else an account needs.
    uses_http: false,
    functions: &[
        Function {
            name: "start",
            rust: "blasto_oauth_start",
            inputs: &[
                Input::Choice("service", SERVICES),
                Input::Text("returnUrl"),
                Input::Text("scopes"),
            ],
        },
        Function {
            name: "signInUrl",
            rust: "blasto_oauth_sign_in_url",
            inputs: &[Input::Text("pending")],
        },
        Function {
            name: "finish",
            rust: "blasto_oauth_finish",
            inputs: &[Input::Text("pending"), Input::Text("query")],
        },
        Function {
            name: "fresh",
            rust: "blasto_oauth_fresh",
            inputs: ACCOUNT,
        },
        Function {
            name: "describe",
            rust: "blasto_oauth_describe",
            inputs: ACCOUNT,
        },
        Function {
            name: "signOut",
            rust: "blasto_oauth_sign_out",
            inputs: ACCOUNT,
        },
    ],
    options: &[
        OptionField {
            name: "clientIdEnv",
            rust: "client_id_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "clientSecretEnv",
            rust: "client_secret_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "signInUrlEnv",
            rust: "sign_in_url_env",
            kind: OptionKind::EnvFor(&["signInUrl"]),
        },
        OptionField {
            name: "tokenUrlEnv",
            rust: "token_url_env",
            kind: OptionKind::EnvFor(CALLS),
        },
        OptionField {
            name: "site",
            rust: "site",
            kind: OptionKind::TextFor(&["start"]),
        },
        OptionField {
            name: "extra",
            rust: "extra",
            kind: OptionKind::TextFor(&["start"]),
        },
        OptionField {
            name: "renew",
            rust: "renew",
            kind: OptionKind::FlagFor(&["fresh"]),
        },
        OptionField {
            name: "timeoutMs",
            rust: "timeout_ms",
            kind: OptionKind::CountFor(CALLS),
        },
    ],
    options_type: "BlastoOauthOptions",
    renamed: &[],
    crates: "",
    runtime: include_str!("oauth.rs.template"),
    offline: super::REST_SHARED,
    native: super::REST_SHARED,
    worker: Some(super::REST_SHARED_WORKER),
};
