//! Standard library modules, imported by name as in `from "blasto:http"`.
//!
//! To add a module, write its `Module` table and templates beside `http.rs`
//! and list it in `MODULES`. The parser, import checks, target diagnostics,
//! Cargo project and Worker adapter all read this registry.
use crate::backend::{self, Failure, Scratch};
use crate::frontend::Translation;
use crate::{interop, Options};
use std::path::PathBuf;

mod airtable;
mod amazon;
mod anthropic;
mod apns;
mod applepay;
mod appstore;
mod asana;
mod auth0;
mod aws;
mod azure;
mod bunny;
mod calendly;
mod catalog;
mod cgi;
mod clerk;
mod cli_docs;
mod clickup;
mod cloudflare;
mod cloudinary;
mod cloudkit;
mod coinbase;
mod compress;
mod crypto;
mod csv;
mod datadog;
mod digitalocean;
mod discord;
mod docusign;
mod dropbox;
mod easypost;
mod elevenlabs;
mod env;
mod fastmail;
mod fedex;
mod figma;
mod firebase;
mod freshdesk;
mod fs;
mod gcalendar;
mod gcontacts;
mod gcp;
mod gdocs;
mod gdrive;
mod github;
mod gmail;
mod gmaps;
mod gsheets;
mod gslides;
mod http;
mod hubspot;
mod imap;
mod intercom;
mod jira;
mod json;
mod kafka;
mod linear;
mod linkedin;
mod mapbox;
mod memcached;
mod meta;
mod mongodb;
mod mscalendar;
mod mux;
mod mysql;
mod notion;
mod oauth;
mod onedrive;
mod openai;
mod openweather;
mod outlook;
mod pagerduty;
mod path;
mod paypal;
mod plaid;
mod postgres;
mod process;
mod quickbooks;
mod r2;
mod rabbitmq;
mod reddit;
mod redis;
mod regex;
mod resend;
mod s3;
mod salesforce;
mod sendgrid;
mod sentry;
mod shippo;
mod shopify;
mod slack;
mod smtp;
mod spotify;
mod sql;
mod sqs;
mod square;
mod stripe;
mod supabase;
mod sync;
mod teams;
mod tiktok;
mod time;
mod toml;
mod trello;
mod twilio;
mod ups;
mod url;
mod usps;
mod websocket;
mod woocommerce;
mod x;
mod xai;
mod xero;
mod yaml;
mod youtube;
mod zendesk;

pub(crate) const PREFIX: &str = "blasto:";
static MODULES: &[&Module] = &[
    &http::MODULE,
    &websocket::MODULE,
    &sql::MODULE,
    &postgres::MODULE,
    &mysql::MODULE,
    &mongodb::MODULE,
    &redis::MODULE,
    &memcached::MODULE,
    &kafka::MODULE,
    &rabbitmq::MODULE,
    &sqs::MODULE,
    &aws::MODULE,
    &gcp::MODULE,
    &azure::MODULE,
    &digitalocean::MODULE,
    &cloudflare::MODULE,
    &bunny::MODULE,
    &dropbox::MODULE,
    &gdrive::MODULE,
    &gmail::MODULE,
    &gdocs::MODULE,
    &gsheets::MODULE,
    &gslides::MODULE,
    &gcalendar::MODULE,
    &gcontacts::MODULE,
    &outlook::MODULE,
    &onedrive::MODULE,
    &teams::MODULE,
    &mscalendar::MODULE,
    &imap::MODULE,
    &smtp::MODULE,
    &fastmail::MODULE,
    &shopify::MODULE,
    &woocommerce::MODULE,
    &square::MODULE,
    &paypal::MODULE,
    &amazon::MODULE,
    &x::MODULE,
    &meta::MODULE,
    &linkedin::MODULE,
    &youtube::MODULE,
    &tiktok::MODULE,
    &reddit::MODULE,
    &airtable::MODULE,
    &asana::MODULE,
    &jira::MODULE,
    &clickup::MODULE,
    &trello::MODULE,
    &calendly::MODULE,
    &docusign::MODULE,
    &supabase::MODULE,
    &firebase::MODULE,
    &auth0::MODULE,
    &clerk::MODULE,
    &s3::MODULE,
    &r2::MODULE,
    &datadog::MODULE,
    &sentry::MODULE,
    &pagerduty::MODULE,
    &appstore::MODULE,
    &apns::MODULE,
    &applepay::MODULE,
    &cloudkit::MODULE,
    &quickbooks::MODULE,
    &xero::MODULE,
    &plaid::MODULE,
    &coinbase::MODULE,
    &zendesk::MODULE,
    &intercom::MODULE,
    &freshdesk::MODULE,
    &shippo::MODULE,
    &easypost::MODULE,
    &ups::MODULE,
    &fedex::MODULE,
    &usps::MODULE,
    &mux::MODULE,
    &cloudinary::MODULE,
    &elevenlabs::MODULE,
    &spotify::MODULE,
    &figma::MODULE,
    &gmaps::MODULE,
    &mapbox::MODULE,
    &openweather::MODULE,
    &stripe::MODULE,
    &slack::MODULE,
    &twilio::MODULE,
    &sendgrid::MODULE,
    &resend::MODULE,
    &discord::MODULE,
    &openai::MODULE,
    &anthropic::MODULE,
    &xai::MODULE,
    &github::MODULE,
    &linear::MODULE,
    &notion::MODULE,
    &hubspot::MODULE,
    &salesforce::MODULE,
    &cgi::MODULE,
    &fs::MODULE,
    &path::MODULE,
    &env::MODULE,
    &time::MODULE,
    &json::MODULE,
    &regex::MODULE,
    &url::MODULE,
    &compress::MODULE,
    &process::MODULE,
    &sync::MODULE,
    &crypto::MODULE,
    &oauth::MODULE,
    &csv::MODULE,
    &yaml::MODULE,
    &toml::MODULE,
];

/// Shared by every module: stop at the source line of an unhandled failure.
pub(crate) const RUNTIME: &str = include_str!("runtime.rs.template");
/// Shared by the modules that read and write files as plain Rust code.
pub(crate) const VALUES: &str = include_str!("value.rs.template");
/// Lists of words, for the modules that send commands to a cache.
pub(crate) const WORDS: &str = include_str!("words.rs.template");
pub(crate) const WIRE: &str = include_str!("wire.rs.template");
/// Shared REST helpers. Loaded once when a program calls a Hybrid SDK.
pub(crate) const SDKREST: &str = include_str!("sdkrest.rs.template");
const SDKREST_NATIVE: &str = include_str!("sdkrest_native.rs.template");
const SDKREST_WORKER: &str = include_str!("sdkrest_worker.rs.template");
/// Files and upload forms, for `blasto:http` and every module that uses REST.
pub(crate) const UPLOAD: &str = include_str!("upload.rs.template");
pub(crate) const REST_RUNTIME: &str = include_str!("rest.rs.template");
pub(crate) const REST_OFFLINE: &str = include_str!("rest_offline.rs.template");
const REST_NATIVE: &str = include_str!("rest_native.rs.template");
const REST_WORKER: &str = include_str!("rest_worker.rs.template");
const REST_WORKER_JS: &str = include_str!("rest_worker.mjs.template");
const WORKER_BRIDGE: &str = include_str!("worker.rs.template");
const WORKER_HOST: &str = include_str!("worker.mjs.template");
const MODULE_BRIDGE: &str = include_str!("module.rs.template");
const MODULE_HOST: &str = include_str!("module.mjs.template");
/// How a Worker opens a connection. A module's own host can bring another way.
const CONNECT_JS: &str = include_str!("connect.mjs.template");
const CONNECT_MODULE_JS: &str = include_str!("connect_module.mjs.template");
/// The same connections from a Node.js server.
pub(crate) const NODE_JS: &str = include_str!("node.mjs.template");
pub(crate) const NODE_TYPES: &str = include_str!("node.d.mts.template");
/// A module that needs only the shared REST transport on every target.
const REST_SHARED: &str = "// The shared REST transport opens the connection.\n";
const REST_SHARED_WORKER: WorkerHost = WorkerHost {
    rust: REST_SHARED,
    javascript: "",
};
const REST_MODULES: &[&str] = &[
    "stripe",
    "slack",
    "twilio",
    "sendgrid",
    "resend",
    "discord",
    "openai",
    "anthropic",
    "xai",
    "github",
    "linear",
    "notion",
    "hubspot",
    "salesforce",
    "airtable",
    "amazon",
    "asana",
    "calendly",
    "clickup",
    "docusign",
    "gcalendar",
    "gcontacts",
    "gdocs",
    "gmail",
    "gsheets",
    "gslides",
    "jira",
    "linkedin",
    "meta",
    "mscalendar",
    "onedrive",
    "outlook",
    "paypal",
    "reddit",
    "shopify",
    "square",
    "teams",
    "tiktok",
    "trello",
    "woocommerce",
    "youtube",
    "fastmail",
    "x",
    "supabase",
    "firebase",
    "auth0",
    "clerk",
    "datadog",
    "sentry",
    "pagerduty",
    "dropbox",
    "gdrive",
    "bunny",
    "cloudflare",
    "digitalocean",
    "aws",
    "gcp",
    "azure",
    "s3",
    "r2",
    "sqs",
    "rabbitmq",
];

pub(crate) fn uses_upload(modules: &[&Module]) -> bool {
    uses_rest(modules)
        || uses_mail(modules)
        || modules
            .iter()
            .any(|module| module.uses_http || module.name == "http")
}

pub(crate) fn uses_rest(modules: &[&Module]) -> bool {
    modules
        .iter()
        .any(|module| REST_MODULES.contains(&module.name))
}

/// The inputs of a general call to a cloud with many addresses.
pub(crate) const CLOUD_REQUEST: &[Input] = &[
    Input::Choice("method", &["GET", "POST", "PUT", "PATCH", "DELETE"]),
    Input::Text("url"),
    Input::Text("body"),
];

/// Modules that sign each request, as AWS wants. They are REST modules too.
pub(crate) const SIGN_RUNTIME: &str = include_str!("sign.rs.template");
pub(crate) const SIGN_OFFLINE: &str = include_str!("sign_offline.rs.template");
const SIGN_NATIVE: &str = include_str!("sign_native.rs.template");
const SIGN_WORKER: &str = include_str!("sign_worker.rs.template");
const SIGN_WORKER_JS: &str = include_str!("sign_worker.mjs.template");
/// How a native program finds the keys. Only AWS has more places than variables.
const SIGN_CHAIN: &str = include_str!("sign_chain.rs.template");
const SIGN_ENV: &str = include_str!("sign_env.rs.template");
const SIGN_CHAIN_MODULES: &[&str] = &["aws", "s3", "sqs"];

pub(crate) fn uses_sign(modules: &[&Module]) -> bool {
    uses_sign_chain(modules)
        || modules
            .iter()
            .any(|module| matches!(module.name, "r2" | "digitalocean"))
}

fn uses_sign_chain(modules: &[&Module]) -> bool {
    modules
        .iter()
        .any(|module| SIGN_CHAIN_MODULES.contains(&module.name))
}

/// Modules that can sign with the private key file from an Apple account.
pub(crate) const APPLE_RUNTIME: &str = include_str!("apple.rs.template");
const APPLE_SEND: &str = include_str!("apple_send.rs.template");
const APPLE_NATIVE: &str = include_str!("apple_native.rs.template");
const APPLE_WORKER: &str = include_str!("apple_worker.rs.template");
const APPLE_WORKER_JS: &str = include_str!("apple_worker.mjs.template");

pub(crate) fn uses_apple(modules: &[&Module]) -> bool {
    modules
        .iter()
        .any(|module| matches!(module.name, "appstore" | "apns" | "cloudkit"))
}

/// Modules that check and write a whole email with `mail.rs.template`.
pub(crate) fn uses_words(modules: &[&Module]) -> bool {
    modules.iter().any(|module| module.name == "imap") || uses_wire(modules)
}

/// Modules that write whole JSON values and bytes with `wire.rs.template`.
pub(crate) fn uses_wire(modules: &[&Module]) -> bool {
    modules
        .iter()
        .any(|module| ["kafka", "rabbitmq", "memcached", "redis", "mongodb"].contains(&module.name))
}

pub(crate) const MAIL_RUNTIME: &str = include_str!("mail.rs.template");
const MAIL_MODULES: &[&str] = &["gmail", "outlook", "fastmail", "imap", "smtp"];

pub(crate) fn uses_mail(modules: &[&Module]) -> bool {
    modules
        .iter()
        .any(|module| MAIL_MODULES.contains(&module.name))
}

const PROGRAM: &str = "program";
pub(crate) const MANIFEST: &str = include_str!("program.toml.template");

pub(crate) struct Module {
    /// The part of the import path after `blasto:`.
    pub name: &'static str,
    /// REST SDKs send every call through `blasto:http`, so native programs
    /// and Workers share one client. Importing the SDK also loads HTTP.
    pub uses_http: bool,
    pub functions: &'static [Function],
    /// Checked options in the final object argument.
    pub options: &'static [OptionField],
    /// Rust type with a `Default` value and one field per option. Leave it
    /// empty when there are no options.
    pub options_type: &'static str,
    /// Names people may try first, with the name to use instead.
    pub renamed: &'static [(&'static str, &'static str)],
    /// Rust shared by all targets. It ends in a call to the transport.
    pub runtime: &'static str,
    /// Transport for `check` and `test`. It never opens a connection.
    pub offline: &'static str,
    pub native: &'static str,
    /// Dependency lines for the generated Cargo project. Leave them empty for
    /// a module that needs only Rust's standard library.
    pub crates: &'static str,
    /// Leave empty for a module that cannot run on Cloudflare Workers.
    pub worker: Option<WorkerHost>,
}

pub(crate) struct WorkerHost {
    pub rust: &'static str,
    /// JavaScript declaring `async function host_<name>(request, env)`.
    pub javascript: &'static str,
}

pub(crate) struct Function {
    pub name: &'static str,
    /// The runtime function. It takes the inputs, then the options if the
    /// module has any, and returns `Result<T, String>`.
    pub rust: &'static str,
    pub inputs: &'static [Input],
}

pub(crate) enum Input {
    Text(&'static str),
    Bytes(&'static str),
    /// Text that a call can leave out, with the text used instead. List it
    /// after the required inputs.
    Optional(&'static str, &'static str),
    /// A list of database values in brackets, or the same list as JSON text.
    /// A call can leave it out.
    Values(&'static str),
    /// A whole number, as a `u32`.
    Count(&'static str),
    /// The value that stands for an open reply. A function that takes one has
    /// no options, since the request has already gone out.
    Open(&'static str),
    /// One fixed string from a list, checked at compile time.
    Choice(&'static str, &'static [&'static str]),
}

pub(crate) struct OptionField {
    pub name: &'static str,
    pub rust: &'static str,
    pub kind: OptionKind,
}

#[derive(Clone, Copy)]
pub(crate) enum OptionKind {
    /// The name of an environment variable that holds a secret.
    Env,
    /// The same, for an option that only the named functions accept.
    EnvFor(&'static [&'static str]),
    /// Like `Env`, for functions that cannot work without a key. A call to one
    /// of them must set it. Other functions reject it.
    KeyEnv { only: &'static [&'static str] },
    /// Header names with ordinary text values.
    Headers,
    /// The same, for an option that only the named functions accept.
    HeadersFor(&'static [&'static str]),
    /// Header names with environment variable names as values.
    HeadersEnv,
    /// Names of fields in the body with environment variable names as values.
    FieldsEnv,
    /// A fixed, public name such as a binding. It can never hold an address.
    Name { dash: bool },
    /// The name of a binding that only the named functions accept.
    BindingFor(&'static [&'static str]),
    /// A fixed, public name with dashes that only the named functions accept.
    NameFor(&'static [&'static str]),
    /// What a sign-in token is good for, such as the address of a service.
    ScopeFor(&'static [&'static str]),
    /// A whole number, as a `u32`. The runtime checks its range.
    Count,
    /// The same, for an option that only the named functions accept.
    CountFor(&'static [&'static str]),
    /// `true` or `false`.
    Flag,
    /// The same, for an option that only the named functions accept.
    FlagFor(&'static [&'static str]),
    /// Ordinary text that only the named functions accept.
    TextFor(&'static [&'static str]),
    /// Ordinary text for one fixed header.
    Header(&'static str),
}

/// Modules called by a program. Tests never get one, so they stay offline.
#[derive(Debug)]
pub(crate) struct Usage {
    pub modules: Vec<&'static Module>,
    /// First call to each module in the same order, for target diagnostics.
    pub at: Vec<(usize, usize)>,
    /// Bytes and lines of generated Rust before the offline transport.
    pub transport: (usize, usize),
}

/// The inputs of `request` in a service module. It reaches every part of the
/// service, so a program never has to wait for a named function.
const REST_REQUEST: &[Input] = &[
    Input::Choice("method", &["GET", "POST", "PUT", "PATCH", "DELETE"]),
    Input::Text("path"),
    Input::Text("body"),
];
/// The functions that send through the shared REST transport in a module whose
/// other functions have a transport of their own.
const GENERAL: &[&str] = &["request", "requestBytes", "requestFull"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Host {
    Cli,
    Server,
    Worker,
    /// A program with its own `main` that another Worker runs.
    WorkerModule,
}

impl std::fmt::Debug for Module {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{PREFIX}{}", self.name)
    }
}

impl Module {
    pub fn function(&self, name: &str) -> Option<&'static Function> {
        self.functions.iter().find(|f| f.name == name)
    }

    /// The options of this function. Reading an open reply takes none.
    pub fn options_for(&self, function: &Function) -> &'static [OptionField] {
        let open = |input: &Input| matches!(input, Input::Open(_));
        if function.inputs.iter().any(open) {
            &[]
        } else {
            self.options
        }
    }

    /// The option that a call to this function must set, if there is one.
    pub fn key_option(&self, function: &Function) -> Option<&'static str> {
        let mut options = self.options.iter();
        let needed = |option: &&OptionField| match option.kind {
            OptionKind::KeyEnv { only } => only.contains(&function.name),
            _ => false,
        };
        options.find(needed).map(|option| option.name)
    }
}

impl Module {
    /// True for a module that is only Rust code. It needs no host and no
    /// crate, so it runs in tests and on every target.
    pub fn portable(&self) -> bool {
        self.offline.is_empty()
    }
}

impl OptionKind {
    /// The functions that accept this option. Empty when all of them do.
    pub fn only(&self) -> &[&'static str] {
        match self {
            Self::EnvFor(names) | Self::BindingFor(names) | Self::KeyEnv { only: names } => names,
            Self::HeadersFor(names) | Self::CountFor(names) | Self::NameFor(names) => names,
            Self::ScopeFor(names) | Self::FlagFor(names) | Self::TextFor(names) => names,
            Self::Env | Self::Headers | Self::HeadersEnv | Self::FieldsEnv => &[],
            Self::Name { .. } => &[],
            Self::Count | Self::Flag | Self::Header(_) => &[],
        }
    }
}

impl Input {
    pub fn name(&self) -> &'static str {
        match self {
            Self::Text(name) | Self::Bytes(name) | Self::Count(name) | Self::Open(name) => name,
            Self::Values(name) | Self::Optional(name, _) | Self::Choice(name, _) => name,
        }
    }

    /// The text to use if a call leaves this input out.
    pub fn default(&self) -> Option<&'static str> {
        match self {
            Self::Values(_) => Some("[]"),
            Self::Optional(_, default) => Some(default),
            _ => None,
        }
    }
}

/// The service whose connected accounts this module can use, if there is one.
pub(crate) fn account_service(module: &Module) -> Option<&'static str> {
    oauth::service(module.name)
}

pub(crate) fn module(path: &str) -> Option<&'static Module> {
    let name = path.strip_prefix(PREFIX)?;
    MODULES.iter().copied().find(|module| module.name == name)
}

pub(crate) fn modules() -> &'static [&'static Module] {
    MODULES
}

pub(crate) use catalog::{lsp_modules, print_cli, print_errors, print_reference, print_stdlib};

pub(crate) fn unknown_module(path: &str) -> String {
    let known = MODULES
        .iter()
        .map(|module| format!("`{module:?}`"))
        .collect::<Vec<_>>()
        .join(", ");
    format!("unknown standard library module `{path}`. Choose from {known}")
}

pub(crate) fn unknown_function(module: &Module, name: &str) -> String {
    if let Some((_, better)) = module.renamed.iter().find(|(other, _)| *other == name) {
        return format!("`{module:?}` does not export `{name}`. Use `{better}`");
    }
    let known = module
        .functions
        .iter()
        .map(|f| format!("`{}`", f.name))
        .collect::<Vec<_>>()
        .join(", ");
    format!("`{module:?}` does not export `{name}`. Choose from {known}")
}

pub(crate) fn cgi_program(code: &Translation) -> bool {
    code.routes.is_empty()
        && code
            .stdlib
            .as_ref()
            .is_some_and(|usage| usage.modules.iter().any(|module| module.name == "cgi"))
}

/// Stop before rustc or Cargo when a target has no transport for a module.
pub(crate) fn check_target(code: &Translation, opt: &Options) -> Result<(), Failure> {
    use backend::Emit;
    let Some(usage) = &code.stdlib else {
        return Ok(());
    };
    let place = match opt.emit {
        Emit::Native => "native bindings",
        Emit::Browser => "browser builds",
        Emit::Cgi => "CGI builds",
        Emit::Asm => "assembly listings",
        Emit::Worker | Emit::WorkerModule => "Cloudflare Workers",
        _ if opt
            .target
            .as_deref()
            .is_some_and(|t| !backend::desktop_target(t)) =>
        {
            "builds with --target"
        }
        Emit::Bin | Emit::Rust | Emit::Server => return Ok(()),
    };
    let form = matches!(opt.emit, Emit::Cgi) && cgi_program(code);
    let unsupported = usage
        .modules
        .iter()
        .zip(&usage.at)
        .filter(|(module, _)| !module.portable())
        .filter(|(module, _)| !form || !matches!(module.name, "cgi" | "env" | "fs"))
        .find(|(module, _)| {
            !matches!(opt.emit, Emit::Worker | Emit::WorkerModule) || module.worker.is_none()
        });
    let Some((module, &(line, column))) = unsupported else {
        return Ok(());
    };
    let choices = if module.worker.is_some() {
        "a native program, a native server or a Cloudflare Worker"
    } else {
        "a native program or a native server"
    };
    let (path, line) = code.source_location(line);
    let message = format!("`{module:?}` does not support {place}. Use {choices}");
    let error = Failure::new("target", message)
        .with_hint(crate::error_help::Hint::UnsupportedModule)
        .at_line(line)
        .at_column(column);
    Err(match path {
        Some(path) => error.at_file(path),
        None => error,
    })
}

/// Replace the offline transport, which is the last part of a translation.
/// Call this before adding a dispatcher or any other generated code.
pub(crate) fn link(code: &mut Translation, host: Host) -> Vec<&'static Module> {
    let Some(usage) = &code.stdlib else {
        return Vec::new();
    };
    let modules = usage.modules.clone();
    let (bytes, lines) = usage.transport;
    code.rust.truncate(bytes);
    code.lines.truncate(lines);
    let mut transport = String::new();
    let worker = matches!(host, Host::Worker | Host::WorkerModule);
    if worker {
        transport.push_str(include_str!("../json.rs"));
        transport.push_str(match host {
            Host::WorkerModule => MODULE_BRIDGE,
            _ => WORKER_BRIDGE,
        });
    }
    if modules.iter().any(|module| module.uses_http) {
        transport.push_str(if worker {
            SDKREST_WORKER
        } else {
            SDKREST_NATIVE
        });
    }
    if uses_apple(&modules) {
        transport.push_str(if worker { APPLE_WORKER } else { APPLE_NATIVE });
        transport.push_str(APPLE_SEND);
    }
    // A server handler shares its thread and has five seconds to reply.
    let seconds = if host == Host::Server { "4" } else { "30" };
    if uses_rest(&modules) {
        transport.push_str(if worker { REST_WORKER } else { REST_NATIVE });
    }
    if uses_sign(&modules) {
        transport.push_str(if worker { SIGN_WORKER } else { SIGN_NATIVE });
        if !worker {
            let chain = uses_sign_chain(&modules);
            transport.push_str(if chain { SIGN_CHAIN } else { SIGN_ENV });
        }
    }
    for module in &modules {
        transport.push_str(match (worker, &module.worker) {
            (true, Some(worker)) => worker.rust,
            (true, None) => module.offline,
            (false, _) => module.native,
        });
    }
    // Some calls must never run in a server, such as one that ends the program.
    let server = (host == Host::Server).to_string();
    let transport = transport
        .replace("__BLASTO_SECONDS__", seconds)
        .replace("__BLASTO_SERVER__", &server);
    for line in transport.lines() {
        code.emit(1, line);
    }
    modules
}

/// Add the crates used by these modules to a generated Cargo.toml.
pub(crate) fn manifest(base: &str, modules: &[&Module]) -> String {
    let name = |line: &str| line.split('=').next().unwrap_or_default().trim().to_owned();
    let listed: Vec<_> = base.lines().map(name).collect();
    let mut crates: Vec<&str> = Vec::new();
    for line in modules.iter().flat_map(|module| module.crates.lines()) {
        // Two modules, or a module and the server, can need the same crate.
        // TOML allows each name once, so keep the line with more features.
        if listed.contains(&name(line)) {
            continue;
        }
        match crates.iter_mut().find(|other| name(other) == name(line)) {
            Some(other) if line.len() > other.len() => *other = line,
            Some(_) => {}
            None => crates.push(line),
        }
    }
    let crates: String = crates.iter().map(|line| format!("{line}\n")).collect();
    let needle = if base.contains("[dependencies]\r\n") {
        "[dependencies]\r\n"
    } else {
        "[dependencies]\n"
    };
    let section = format!("{needle}{crates}");
    base.replacen(needle, &section, 1)
}

/// JavaScript for the calls a Worker makes on behalf of its WASI program.
pub(crate) fn worker_hosts(modules: &[&Module], host: Host) -> String {
    let mut functions = String::new();
    let mut names = Vec::new();
    if uses_rest(modules) {
        functions.push_str(REST_WORKER_JS);
        functions.push('\n');
        names.push("rest: host_rest".into());
    }
    if uses_sign(modules) {
        functions.push_str(SIGN_WORKER_JS);
        functions.push('\n');
        names.push("sign: host_sign".into());
    }
    if uses_apple(modules) {
        functions.push_str(APPLE_WORKER_JS);
        functions.push('\n');
        names.push("apple: host_apple".into());
    }
    for module in modules {
        if let Some(worker) = &module.worker {
            if worker.javascript.is_empty() || module.portable() {
                continue;
            }
            functions.push_str(worker.javascript);
            functions.push('\n');
            names.push(format!("{0}: host_{0}", module.name));
        }
    }
    if functions.contains("blastoConnect()") {
        functions.push_str(CONNECT_JS);
        if host == Host::WorkerModule {
            functions.push_str(CONNECT_MODULE_JS);
        }
    }
    let runner = match host {
        Host::WorkerModule => MODULE_HOST,
        _ => WORKER_HOST,
    };
    functions + &runner.replace("__BLASTO_HOSTS__", &names.join(", "))
}

/// Does any of these modules need a crate from outside Rust's own library?
pub(crate) fn needs_crates(modules: &[&Module]) -> bool {
    modules.iter().any(|module| !module.crates.is_empty())
}

/// The bundled SDK works offline, so it cannot fetch the crates a module uses.
pub(crate) fn require_crates(modules: &[&Module]) -> Result<(), Failure> {
    let Some(module) = modules.iter().find(|module| !module.crates.is_empty()) else {
        return Ok(());
    };
    if cfg!(feature = "bundled-sdk") {
        let message = format!(
            "the offline SDK cannot build native programs with `{module:?}`. Use standard Blasto"
        );
        return Err(Failure::new("toolchain", message));
    }
    Ok(())
}

/// Build a native command-line program. Cargo is only needed for crates.
pub(crate) fn compile(
    scratch: &Scratch,
    code: &mut Translation,
    opt: &Options,
) -> Result<PathBuf, Failure> {
    let crates = code.stdlib.as_ref();
    let crates = crates.is_some_and(|usage| needs_crates(&usage.modules));
    let cargo = crates && !matches!(opt.emit, backend::Emit::Rust);
    if cargo {
        // Report source errors before Cargo downloads anything.
        backend::compile(scratch, code, opt, true)?;
    }
    let modules = link(code, Host::Cli);
    if !cargo {
        return backend::compile(scratch, code, opt, false);
    }
    require_crates(&modules)?;
    let dir = &scratch.0;
    // A watch session reuses its private Cargo project after a save.
    std::fs::create_dir_all(dir.join("src"))?;
    std::fs::write(dir.join("src/main.rs"), &code.rust)?;
    let text = interop::manifest(&manifest(MANIFEST, &modules), &code.interop.crates);
    std::fs::write(dir.join("Cargo.toml"), text)?;
    let link = interop::link_args(&interop::libraries(code, opt)?);
    backend::cargo_build(dir, PROGRAM, false, opt, &link)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::frontend::{translate_project, Mode};
    use crate::modules::Project;
    use std::path::Path;

    const PAGE: &str = r#"import { get } from "blasto:http";
@GET("/page") function page(): string { return get("https://example.com/") ?? ""; }
function main(): void { console.log(page()); }"#;

    fn translate(source: &str, mode: Mode) -> Translation {
        let path = Path::new("main.blasto");
        let project = Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        translate_project(&project, mode, false).unwrap()
    }

    #[test]
    fn each_host_replaces_only_the_offline_transport() {
        for (host, marker) in [
            (Host::Cli, "from_secs(30)"),
            (Host::Server, "from_secs(4)"),
            (Host::Worker, "fn blasto_std_host("),
        ] {
            let mut code = translate(PAGE, Mode::Server);
            assert!(code.rust.contains("network is off"));
            let program = code.rust[..code.stdlib.as_ref().unwrap().transport.0].to_owned();
            assert_eq!(link(&mut code, host).len(), 1);
            assert!(code.rust.starts_with(&program));
            assert!(code.rust.contains(marker), "{host:?}");
            assert!(!code.rust.contains("network is off"));
            assert!(!code.rust.contains("__BLASTO"));
            assert_eq!(code.rust.contains("reqwest::"), host != Host::Worker);
            let transports = code.rust.matches("fn blasto_http_transport(");
            assert_eq!(transports.count(), 1);
            assert_eq!(code.lines.len(), code.rust.lines().count());
        }
    }

    #[test]
    fn only_programs_that_call_a_module_need_its_crates() {
        let unused = r#"import { get } from "blasto:http"; function main(): void {}"#;
        for source in [unused, crate::HELLO] {
            let mut code = translate(source, Mode::Program);
            assert!(code.stdlib.is_none());
            let before = code.rust.clone();
            assert!(link(&mut code, Host::Cli).is_empty());
            assert_eq!(code.rust, before);
            assert!(!before.contains("blasto_http"));
        }
        let server = include_str!("../http.toml.template");
        assert_eq!(manifest(server, &[]), server);
        let modules = [&http::MODULE];
        for base in [MANIFEST, server] {
            let text = manifest(base, &modules);
            assert_eq!(text.matches("reqwest = {").count(), 1);
            assert!(text.contains("default-features = false"));
            assert!(text.contains("\"rustls-tls\""));
        }
        assert!(MANIFEST.contains(&format!("name = \"blasto-{PROGRAM}\"")));

        // Shared crates appear once, whatever the line endings are.
        let shared = ["reqwest", "sqlx", "mongodb", "tokio", "serde_json"];
        let single = ["redis", "rustls"];
        let cloud = [
            "aws-config",
            "aws-sdk-s3",
            "aws-sdk-sqs",
            "aws-sdk-secretsmanager",
            "aws-smithy-http-client",
            "google-cloud-storage",
            "google-cloud-pubsub",
            "google-cloud-secretmanager-v1",
            "azure_core",
            "azure_identity",
            "azure_storage_blob",
            "azure_storage_queue",
            "azure_security_keyvault_secrets",
            "azure-reqwest",
        ];
        let storage = ["dropbox-sdk", "google-cloud-auth"];
        let core = ["chrono", "regex", "url", "flate2", "base64"];
        let crypto = [
            "aes-gcm", "argon2", "base64", "hex", "hmac", "rand", "sha2", "uuid",
        ];
        for base in [MANIFEST, server] {
            let unix = base.replace("\r\n", "\n");
            for base in [unix.replace('\n', "\r\n"), unix] {
                let text = manifest(&base, MODULES);
                let names = shared.iter().chain(&single).chain(&cloud);
                for name in names.chain(&storage).chain(&core).chain(&crypto) {
                    let start = format!("{name} = ");
                    let lines = text.lines().filter(|line| line.starts_with(&start));
                    assert_eq!(lines.count(), 1, "{name}");
                }
            }
        }
    }

    #[test]
    fn tests_stay_offline() {
        let code = translate(PAGE, Mode::Tests { coverage: false });
        assert!(code.stdlib.is_none());
        assert!(code.rust.contains("network is off"));
        assert!(!code.rust.contains("reqwest"));
    }

    #[test]
    fn unsupported_targets_name_the_call_and_the_alternatives() {
        let code = translate(PAGE, Mode::Server);
        for args in [
            &["--emit=cgi"][..],
            &["--emit=asm"],
            &["--target", "wasm32-wasip1"],
            &["--emit=browser", "--function", "page"],
        ] {
            let args = args.iter().map(|arg| arg.to_string());
            let opt = Options::parse("build", args).unwrap();
            let error = check_target(&code, &opt).unwrap_err();
            assert_eq!(error.line(), Some(2));
            assert!(error.message().contains("`blasto:http` does not support"));
            assert!(error.message().contains("Cloudflare Worker"));
        }
        for emit in ["bin", "rust", "server", "worker"] {
            let arg = format!("--emit={emit}");
            let opt = Options::parse("build", std::iter::once(arg)).unwrap();
            assert!(check_target(&code, &opt).is_ok(), "{emit}");
        }
    }

    #[test]
    fn a_target_error_points_to_the_module_that_cannot_run_there() {
        let source = r#"import { query } from "blasto:sql";
import { readText } from "blasto:fs";
@GET("/menu") function menu(): string {
    const rows = query("SELECT 1") ?? "";
    return readText("menu.txt") ?? rows;
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        let error = check_target(&code, &opt).unwrap_err();
        assert_eq!(error.line(), Some(5));
        assert_eq!(
            error.message(),
            "`blasto:fs` does not support Cloudflare Workers. \
             Use a native program or a native server"
        );
        assert_eq!(link(&mut code, Host::Server).len(), 2);
        assert!(!code.rust.contains("network is off"));
        assert!(!code.rust.contains("__BLASTO"));
        assert_eq!(code.lines.len(), code.rust.lines().count());
    }

    #[test]
    fn both_caches_fit_in_one_server() {
        let source = r#"import { get } from "blasto:redis";
import { incr } from "blasto:memcached";
@GET("/visits") function visits(): string {
    const greeting = get("greeting") ?? "Welcome";
    const visits = incr("visits") ?? "0";
    return greeting + visits;
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        check_target(&code, &opt).unwrap();
        assert_eq!(link(&mut code, Host::Server).len(), 2);
        assert!(!code.rust.contains("network is off"));
        assert!(!code.rust.contains("__BLASTO"));
        assert_eq!(code.rust.matches("from_secs(4)").count(), 4);
        assert_eq!(code.rust.matches("fn blasto_words_list(").count(), 1);
        assert_eq!(code.lines.len(), code.rust.lines().count());
    }

    #[test]
    fn both_clouds_fit_in_one_server() {
        let source = r#"import { s3Get } from "blasto:aws";
import { storageGet } from "blasto:gcp";
@GET("/menu") function menu(): string {
    const first = s3Get("cafe-menu", "today.txt") ?? "Tea";
    return storageGet("cafe-menu", "today.txt") ?? first;
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let modules = link(&mut code, Host::Server);
        assert_eq!(modules.len(), 2);
        assert!(!code.rust.contains("network is off"));
        assert!(!code.rust.contains("__BLASTO"));
        assert_eq!(code.rust.matches("from_secs(4)").count(), 3);
        assert_eq!(code.lines.len(), code.rust.lines().count());

        // An SDK release that needs a newer Rust than 1.88 would not build.
        let text = manifest(MANIFEST, &modules);
        for line in text.lines() {
            if line.starts_with("aws-") || line.starts_with("google-cloud-") {
                assert!(line.contains("version = \"="), "{line}");
            }
        }
    }

    const FILES: &str = r#"import { getFile } from "blasto:bunny";
import { listFolder } from "blasto:dropbox";
import { upload } from "blasto:gdrive";
@GET("/menu") function menu(): string {
    const page = getFile("today.txt") ?? "Tea";
    const list = listFolder("/menus") ?? "[]";
    return upload("today.txt", page) ?? list;
}
function main(): void {}"#;

    #[test]
    fn all_three_file_services_fit_in_one_server() {
        let mut code = translate(FILES, Mode::Server);
        let modules = link(&mut code, Host::Server);
        assert_eq!(modules.len(), 3);
        assert!(!code.rust.contains("network is off"));
        assert!(!code.rust.contains("__BLASTO"));
        assert_eq!(code.rust.matches("from_secs(4)").count(), 4);
        assert_eq!(code.lines.len(), code.rust.lines().count());

        // They share one HTTP client with `blasto:http`, on the same terms.
        let line = http::MODULE.crates.lines().next().unwrap();
        assert!(line.starts_with("reqwest = "));
        for module in &modules {
            assert!(module.crates.lines().any(|other| other == line));
        }
        let text = manifest(MANIFEST, &modules);
        assert_eq!(text.lines().filter(|other| *other == line).count(), 1);
        // An SDK release that needs a newer Rust than 1.88 would not build.
        for start in ["dropbox-sdk = ", "google-cloud-auth = "] {
            let line = text.lines().find(|line| line.starts_with(start));
            assert!(line.unwrap().contains("version = \"="), "{start}");
        }
    }

    #[test]
    fn all_three_file_services_fit_in_one_worker() {
        let mut code = translate(FILES, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        assert!(check_target(&code, &opt).is_ok());
        let modules = link(&mut code, Host::Worker);
        assert!(!code.rust.contains("network is off"));
        for native in ["reqwest::", "dropbox_sdk::", "tokio::", "std::env::var("] {
            assert!(!code.rust.contains(native), "{native}");
        }
        assert_eq!(code.lines.len(), code.rust.lines().count());
        let script = worker_hosts(&modules, Host::Worker);
        let hosts =
            "{ rest: host_rest, bunny: host_bunny, dropbox: host_dropbox, gdrive: host_gdrive }";
        assert!(script.contains(hosts));
        for module in &modules {
            let start = format!("async function host_{}(request, env) {{", module.name);
            assert_eq!(script.matches(&start).count(), 1);
        }
        assert_eq!(script.matches("await fetch(").count(), 5);
        assert_eq!(script.matches("redirect: 'manual'").count(), 5);
        assert_eq!(script.matches("AbortSignal.timeout(30000)").count(), 3);
    }

    #[test]
    fn three_more_clouds_fit_in_one_server() {
        let source = r#"import { blobGet } from "blasto:azure";
import { spacesGet } from "blasto:digitalocean";
import { kvGet } from "blasto:cloudflare";
@GET("/menu") function menu(): string {
    const saved = kvGet("menu") ?? "Tea";
    const first = blobGet("cafe-menu", "today.txt") ?? saved;
    return spacesGet("cafe-menu", "today.txt") ?? first;
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        check_target(&code, &opt).unwrap();
        let modules = link(&mut code, Host::Server);
        assert_eq!(modules.len(), 3);
        assert!(!code.rust.contains("network is off"));
        assert!(!code.rust.contains("__BLASTO"));
        assert_eq!(code.rust.matches("from_secs(4)").count(), 3);
        assert_eq!(code.lines.len(), code.rust.lines().count());

        // Every SDK stays at a version that builds with Rust 1.88.
        let text = manifest(MANIFEST, &modules);
        for line in text.lines() {
            if line.starts_with("aws-") || line.starts_with("azure_") {
                assert!(line.contains("version = \"="), "{line}");
            }
        }
    }

    #[test]
    fn modules_that_share_a_crate_ask_for_the_same_version() {
        let mut seen: Vec<(&str, &str)> = Vec::new();
        for line in MODULES.iter().flat_map(|module| module.crates.lines()) {
            let (name, rest) = line.split_once(" = ").unwrap();
            if let Some((_, other)) = seen.iter().find(|(other, _)| *other == name) {
                // One may ask for more features. The longer line is the one kept.
                let start = |text: &str| text.trim_end_matches(['"', ']', ' ', '}']).to_owned();
                let (one, two) = (start(other), start(rest));
                assert!(one.starts_with(&two) || two.starts_with(&one), "{name}");
            }
            seen.push((name, rest));
        }
        for modules in [
            [&http::MODULE, &apns::MODULE],
            [&apns::MODULE, &http::MODULE],
        ] {
            let text = manifest(MANIFEST, &modules);
            assert_eq!(text.matches("reqwest = ").count(), 1);
            assert!(text.contains("\"http2\""));
        }
    }

    #[test]
    fn a_file_module_works_in_native_builds_only() {
        let source = r#"import { readText } from "blasto:fs";
import { basename } from "blasto:path";
@GET("/menu") function menu(): string {
    return readText(basename("cafe/menu.txt")) ?? "Tea";
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        let error = check_target(&code, &opt).unwrap_err();
        assert_eq!(error.line(), Some(4));
        assert_eq!(
            error.message(),
            "`blasto:fs` does not support Cloudflare Workers. \
             Use a native program or a native server"
        );
        let modules = link(&mut code, Host::Server);
        assert_eq!(modules.len(), 2);
        assert!(!needs_crates(&modules));
        assert!(require_crates(&modules).is_ok());
        assert_eq!(manifest(MANIFEST, &modules), MANIFEST);
        assert!(!code.rust.contains("files are off"));
        assert_eq!(code.lines.len(), code.rust.lines().count());
    }

    #[test]
    fn processes_and_shared_values_work_in_native_builds_only() {
        let source = r#"import { add } from "blasto:sync";
import { exit, run } from "blasto:process";
@GET("/visits") function visits(): string {
    const visits = add("visits", 1) ?? "0";
    return run("date", "[]") ?? visits;
}
function main(): void { exit(3); }"#;
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        let error = check_target(&translate(source, Mode::Server), &opt).unwrap_err();
        assert_eq!(error.line(), Some(4));
        assert_eq!(
            error.message(),
            "`blasto:sync` does not support Cloudflare Workers. \
             Use a native program or a native server"
        );
        for (host, server, seconds) in [(Host::Cli, "false", 30), (Host::Server, "true", 4)] {
            let mut code = translate(source, Mode::Server);
            assert!(code.rust.contains("programs are off in tests"));
            assert!(code.rust.contains("shared values are off in tests"));
            let modules = link(&mut code, host);
            assert_eq!(modules.len(), 2);
            assert!(!needs_crates(&modules));
            assert_eq!(manifest(MANIFEST, &modules), MANIFEST);
            assert!(!code.rust.contains("off in tests"));
            assert!(!code.rust.contains("__BLASTO"));
            // Only a command-line program can reach the real exit.
            let guard = format!("BlastoProcessCall::Exit(_) if {server} =>");
            assert_eq!(code.rust.matches(&guard).count(), 1);
            let limit = format!("from_secs({seconds})");
            assert_eq!(code.rust.matches(&limit).count(), 1);
            assert_eq!(code.lines.len(), code.rust.lines().count());
        }
    }

    #[test]
    fn a_hybrid_sdk_fits_in_one_worker() {
        let source = r#"import { getCompany } from "blasto:quickbooks";
@GET("/company") function company(): string {
    return getCompany("abc123") ?? "none";
}
function main(): void {}"#;
        let mut code = translate(source, Mode::Server);
        let worker = std::iter::once("--emit=worker".to_string());
        let opt = Options::parse("build", worker).unwrap();
        assert!(check_target(&code, &opt).is_ok());
        let modules = link(&mut code, Host::Worker);
        let names: Vec<_> = modules.iter().map(|module| module.name).collect();
        assert!(names.contains(&"quickbooks"), "{names:?}");
        assert!(names.contains(&"http"), "{names:?}");
        assert!(names.contains(&"env"), "{names:?}");
        assert!(code.rust.contains("fn blasto_http_transport("));
        assert!(code.rust.contains("fn blasto_sdkrest_send("));
        assert!(code.rust.contains("fn blasto_std_host("));
        assert!(!code.rust.contains("reqwest::"));
        assert!(!code.rust.contains("network is off"));
        let script = worker_hosts(&modules, Host::Worker);
        assert!(script.contains("host_http"), "{script}");
        assert!(
            script.contains("queryEnv") || script.contains("fetch"),
            "{script}"
        );
        assert_eq!(code.lines.len(), code.rust.lines().count());
    }

    #[test]
    fn rest_services_share_one_http_client() {
        let source = r#"import { getCustomer } from "blasto:stripe";
import { postMessage } from "blasto:slack";
@GET("/menu") function menu(): string {
    const customer = getCustomer("cus_tea") ?? "Tea";
    return postMessage("cafe", customer) ?? customer;
}
function main(): void {}"#;
        for host in [Host::Cli, Host::Server, Host::Worker] {
            let mut code = translate(source, Mode::Server);
            let modules = link(&mut code, host);
            assert_eq!(modules.len(), 2);
            assert_eq!(code.rust.matches("fn blasto_rest_transport(").count(), 1);
            assert!(!code.rust.contains("network is off"), "{host:?}");
            assert!(!code.rust.contains("__BLASTO"), "{host:?}");
            if host == Host::Worker {
                let script = worker_hosts(&modules, Host::Worker);
                assert_eq!(script.matches("async function host_rest(").count(), 1);
                // One sends the request. The other reads a file that has moved.
                assert_eq!(script.matches("await fetch(").count(), 2);
                assert!(script.contains("stripe: host_stripe"));
                assert!(script.contains("slack: host_slack"));
            } else {
                assert!(code.rust.contains("reqwest::blocking::Client"));
                // A long `timeoutMs` must not hold up a server.
                let cap = format!(
                    "    if {} {{\n        limit.min(BLASTO_REST_WAIT)",
                    host == Host::Server
                );
                assert!(code.rust.contains(&cap), "{host:?}");
            }
            assert_eq!(code.lines.len(), code.rust.lines().count());
        }
    }

    #[test]
    fn every_portable_module_fits_in_one_server_and_one_worker() {
        let source = r#"import { get } from "blasto:env";
import { join } from "blasto:path";
import { nowIso } from "blasto:time";
import { minify } from "blasto:json";
import { isMatch } from "blasto:regex";
import { encode } from "blasto:url";
import { gzip } from "blasto:compress";
@GET("/menu") function menu(): string {
    const name = get("CAFE_NAME") ?? join("cafe", "menu");
    const now = nowIso() ?? "";
    const list = minify("[1, 2]") ?? gzip(encode(name));
    return (isMatch("Tea", name) ?? false) ? now : list;
}
function main(): void {}"#;
        for host in [Host::Cli, Host::Server, Host::Worker] {
            let mut code = translate(source, Mode::Server);
            let modules = link(&mut code, host);
            assert_eq!(modules.len(), 7);
            assert!(needs_crates(&modules));
            assert!(!code.rust.contains("off in tests"), "{host:?}");
            assert!(!code.rust.contains("__BLASTO"), "{host:?}");
            for krate in ["chrono::", "serde_json::", "regex::", "url::", "flate2::"] {
                let native = host != Host::Worker;
                assert_eq!(code.rust.contains(krate), native, "{host:?} {krate}");
            }
            for module in &modules {
                let transport = format!("fn blasto_{}_transport(", module.name);
                assert_eq!(code.rust.matches(&transport).count(), 1, "{transport}");
            }
            assert_eq!(code.lines.len(), code.rust.lines().count());
        }
    }

    #[test]
    fn file_formats_are_the_same_code_on_every_target() {
        let source = r#"import { parse } from "blasto:csv";
import { stringify } from "blasto:yaml";
import { encode } from "blasto:url";
@GET("/menu") function menu(): string {
    return stringify(parse("Tea,3"));
}
function main(): void { console.log(encode("a b")); }"#;
        let formats = source.replace("encode(\"a b\")", "\"a b\"");
        for mode in [Mode::Server, Mode::Tests { coverage: false }] {
            let code = translate(&formats, mode);
            // Two modules share one copy of the JSON reader.
            assert_eq!(code.rust.matches("fn blasto_value_read(").count(), 1);
            assert!(!code.rust.contains("fn blasto_toml_parse("));
        }
        for host in [Host::Cli, Host::Server, Host::Worker] {
            let mut code = translate(&formats, Mode::Server);
            let modules = link(&mut code, host);
            assert_eq!(modules.len(), 2);
            assert!(!needs_crates(&modules));
            assert_eq!(manifest(MANIFEST, &modules), MANIFEST);
            // A Worker has no JavaScript to run for them.
            assert!(!worker_hosts(&modules, Host::Worker).contains("host_"));
            assert!(code.rust.contains("fn blasto_csv_parse("));
            assert_eq!(code.lines.len(), code.rust.lines().count());
        }
        let options = |args: &[&str]| {
            let args = args.iter().map(|arg| arg.to_string());
            Options::parse("build", args).unwrap()
        };
        for args in [
            &["--emit=cgi"][..],
            &["--emit=asm"],
            &["--emit=worker"],
            &["--target", "wasm32-wasip1"],
            &["--emit=browser", "--function", "menu"],
        ] {
            let opt = options(args);
            assert!(check_target(&translate(&formats, Mode::Server), &opt).is_ok());
        }
        // Another module in the same program still needs its host.
        let code = translate(source, Mode::Server);
        let error = check_target(&code, &options(&["--emit=asm"])).unwrap_err();
        assert!(error.message().contains("`blasto:url` does not support"));
        assert_eq!(error.line(), Some(7));
    }

    #[test]
    fn phase2_worker_builds_keep_native_crates_out() {
        let cases = [
            (
                "postgres",
                r#"import { query } from "blasto:postgres";
@GET("/menu") function menu(): string { return query("SELECT 1") ?? "[]"; }
function main(): void {}"#,
            ),
            (
                "mysql",
                r#"import { query } from "blasto:mysql";
@GET("/menu") function menu(): string { return query("SELECT 1") ?? "[]"; }
function main(): void {}"#,
            ),
            (
                "mongodb",
                r#"import { find } from "blasto:mongodb";
@GET("/menu") function menu(): string { return find("orders") ?? "[]"; }
function main(): void {}"#,
            ),
            (
                "memcached",
                r#"import { get } from "blasto:memcached";
@GET("/menu") function menu(): string { return get("today") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "kafka",
                r#"import { produce } from "blasto:kafka";
@GET("/menu") function menu(): string { return produce("orders", "Tea") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "rabbitmq",
                r#"import { publish } from "blasto:rabbitmq";
@GET("/menu") function menu(): string { return publish("orders", "Tea") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "sqs",
                r#"import { send } from "blasto:sqs";
@GET("/menu") function menu(): string { return send("https://sqs.example/orders", "Tea") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "supabase",
                r#"import { select } from "blasto:supabase";
@GET("/menu") function menu(): string { return select("menu", "select=name") ?? "[]"; }
function main(): void {}"#,
            ),
            (
                "firebase",
                r#"import { get } from "blasto:firebase";
@GET("/menu") function menu(): string { return get("menus/today") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "auth0",
                r#"import { getUser } from "blasto:auth0";
@GET("/menu") function menu(): string { return getUser("auth0|1") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "clerk",
                r#"import { getUser } from "blasto:clerk";
@GET("/menu") function menu(): string { return getUser("user_1") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "s3",
                r#"import { get } from "blasto:s3";
@GET("/menu") function menu(): string { return get("cafe-menu", "today.txt") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "r2",
                r#"import { get } from "blasto:r2";
@GET("/menu") function menu(): string { return get("today.txt") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "datadog",
                r#"import { metric } from "blasto:datadog";
@GET("/menu") function menu(): string { return metric("cafe.cups", "3") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "sentry",
                r#"import { capture } from "blasto:sentry";
@GET("/menu") function menu(): string { return capture("menu missing") ?? "none"; }
function main(): void {}"#,
            ),
            (
                "pagerduty",
                r#"import { trigger } from "blasto:pagerduty";
@GET("/menu") function menu(): string { return trigger("oven down") ?? "none"; }
function main(): void {}"#,
            ),
        ];
        for (name, source) in cases {
            let mut code = translate(source, Mode::Server);
            let worker = std::iter::once("--emit=worker".to_string());
            let opt = Options::parse("build", worker).unwrap();
            assert!(check_target(&code, &opt).is_ok(), "{name}");
            let modules = link(&mut code, Host::Worker);
            assert_eq!(modules.len(), 1, "{name}");
            for native in [
                "sqlx::",
                "reqwest::",
                "aws_sdk_",
                "tokio::",
                "mongodb::",
                "rskafka::",
                "blasto_rabbitmq_enter",
            ] {
                assert!(!code.rust.contains(native), "{name} {native}");
            }
            let script = worker_hosts(&modules, Host::Worker);
            let host = if REST_MODULES.contains(&name) {
                "rest"
            } else {
                name
            };
            let start = format!("async function host_{host}(request, env");
            assert_eq!(script.matches(&start).count(), 1, "{name}");
            assert!(!script.contains("sqlx"), "{name}");
            assert_eq!(code.lines.len(), code.rust.lines().count(), "{name}");
        }
    }

    #[test]
    fn registry_names_are_unique_and_importable() {
        for (index, module) in MODULES.iter().enumerate() {
            assert!(MODULES[..index].iter().all(|m| m.name != module.name));
            for function in module.functions {
                let twins = module.functions.iter().filter(|f| f.name == function.name);
                assert_eq!(twins.count(), 1);
                assert!(!crate::frontend::reserved(function.name));
                let definition = format!("fn {}(", function.rust);
                assert!(module.runtime.contains(&definition));
                // Nothing required can follow an input that a call leaves out.
                let optional = |input: &Input| input.default().is_some();
                let first = function.inputs.iter().position(optional);
                let first = first.unwrap_or(function.inputs.len());
                assert!(function.inputs[first..].iter().all(optional));
            }
            assert_eq!(module.options.is_empty(), module.options_type.is_empty());
            for option in module.options {
                for name in option.kind.only() {
                    assert!(module.function(name).is_some());
                }
            }
        }
        assert!(module("blasto:http").is_some());
        assert!(module("http").is_none());
    }

    // Compile the Worker bridge here too, since tests cannot start a Worker.
    #[allow(dead_code)]
    mod bridge {
        include!("runtime.rs.template");
        include!("worker.rs.template");

        #[test]
        fn a_reply_is_text_or_a_reason() {
            assert_eq!(blasto_std_reply("=!Tea"), Ok("!Tea".into()));
            assert_eq!(blasto_std_reply("="), Ok(String::new()));
            assert_eq!(blasto_std_reply("!HTTP 404"), Err("HTTP 404".into()));
            assert_eq!(blasto_std_reply("--std"), Err("invalid reply".into()));
            assert_eq!(blasto_std_require("blasto:http", Ok(3)), 3);
        }

        #[test]
        #[should_panic(expected = "blasto:http: HTTP 404")]
        fn an_unhandled_failure_names_the_module_and_the_reason() {
            blasto_std_require::<()>("blasto:http", Err("HTTP 404".into()));
        }
    }
}
