//! Exercise the Phase 1 REST modules through the CLI and a local mock server.
//!
//! `cargo test --offline` compiles the generated Rust with the small `reqwest`
//! stand-in in `tests/support`. No test calls an outside service.
#[path = "support/standin.rs"]
mod standin;

use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

const MODULES: &[(&str, &str, &str)] = &[
    (
        "stripe",
        "createCustomer, getCustomer, createPaymentIntent, getPaymentIntent, createRefund, updateCustomer, confirmPaymentIntent, capturePaymentIntent, cancelPaymentIntent, createSetupIntent, getSetupIntent, getPaymentMethod, listPaymentMethods, attachPaymentMethod, detachPaymentMethod, createCheckoutSession, getCheckoutSession, createPortalSession, createSubscription, getSubscription, updateSubscription, cancelSubscription, createInvoiceItem, createInvoice, getInvoice, finalizeInvoice, payInvoice, createTransfer, createConnectionToken",
        r#"if (action === "createCustomer") { if (const reply = createCustomer(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getCustomer") { if (const reply = getCustomer(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createPaymentIntent") { if (const reply = createPaymentIntent(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getPaymentIntent") { if (const reply = getPaymentIntent(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createRefund") { if (const reply = createRefund(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateCustomer") { if (const reply = updateCustomer("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "confirmPaymentIntent") { if (const reply = confirmPaymentIntent("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "capturePaymentIntent") { if (const reply = capturePaymentIntent("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "cancelPaymentIntent") { if (const reply = cancelPaymentIntent("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createSetupIntent") { if (const reply = createSetupIntent(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getSetupIntent") { if (const reply = getSetupIntent(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getPaymentMethod") { if (const reply = getPaymentMethod(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listPaymentMethods") { if (const reply = listPaymentMethods(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "attachPaymentMethod") { if (const reply = attachPaymentMethod("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "detachPaymentMethod") { if (const reply = detachPaymentMethod(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createCheckoutSession") { if (const reply = createCheckoutSession(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getCheckoutSession") { if (const reply = getCheckoutSession(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createPortalSession") { if (const reply = createPortalSession(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createSubscription") { if (const reply = createSubscription(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getSubscription") { if (const reply = getSubscription(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateSubscription") { if (const reply = updateSubscription("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "cancelSubscription") { if (const reply = cancelSubscription(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createInvoiceItem") { if (const reply = createInvoiceItem(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createInvoice") { if (const reply = createInvoice(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getInvoice") { if (const reply = getInvoice(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "finalizeInvoice") { if (const reply = finalizeInvoice(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "payInvoice") { if (const reply = payInvoice("tea_1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createTransfer") { if (const reply = createTransfer(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createConnectionToken") { if (const reply = createConnectionToken(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "keyed") { if (const reply = createPaymentIntent("{\"amount\":500}", { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 1, idempotencyKey: text, account: "acct_tea", apiVersion: "2025-01-27.acacia" })) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "unkeyed") { if (const reply = createPaymentIntent(text, { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE" })) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "retry") { if (const reply = getCustomer(text, { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", maxRetries: 2 })) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "slack",
        "postMessage, updateMessage, listChannels, getUser",
        r#"if (action === "postMessage") { if (const reply = postMessage("cafe", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateMessage") { if (const reply = updateMessage("cafe", "1.2", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listChannels") { if (const reply = listChannels(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getUser") { if (const reply = getUser(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "twilio",
        "sendSms, getMessage, listMessages, sendMessage, createCall, getCall, updateCall, searchNumbers, buyNumber, listNumbers, updateNumber, releaseNumber, createMessagingService, listMessagingServices, addServiceNumber, startVerification, checkVerification",
        r#"if (action === "sendMessage") { if (const reply = sendMessage(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createCall") { if (const reply = createCall(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getCall") { if (const reply = getCall(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateCall") { if (const reply = updateCall("tea_1", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "searchNumbers") { if (const reply = searchNumbers("US", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "buyNumber") { if (const reply = buyNumber(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listNumbers") { if (const reply = listNumbers(twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateNumber") { if (const reply = updateNumber("tea_1", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "releaseNumber") { if (const reply = releaseNumber(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createMessagingService") { if (const reply = createMessagingService(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listMessagingServices") { if (const reply = listMessagingServices(twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "addServiceNumber") { if (const reply = addServiceNumber("tea_1", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "startVerification") { if (const reply = startVerification("tea_1", "+15551212", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "checkVerification") { if (const reply = checkVerification("tea_1", "+15551212", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "smsOnce") { if (const reply = sendSms("+15551212", "+15550000", text, { tokenEnv: "CAFE_TOKEN", baseUrlEnv: "CAFE_BASE", accountEnv: "CAFE_ACCOUNT" })) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "sendSms") { if (const reply = sendSms("+15551212", "+15550000", text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getMessage") { if (const reply = getMessage(text, twilio)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listMessages") { if (const reply = listMessages(twilio)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "sendgrid",
        "sendEmail",
        r#"if (action === "sendEmail") { if (const reply = sendEmail(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "resend",
        "sendEmail, getEmail",
        r#"if (action === "sendEmail") { if (const reply = sendEmail(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getEmail") { if (const reply = getEmail(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "discord",
        "sendMessage, getChannel, editMessage, deleteMessage, getMe",
        r#"if (action === "sendMessage") { if (const reply = sendMessage("123", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getChannel") { if (const reply = getChannel(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "editMessage") { if (const reply = editMessage("123", "456", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "deleteMessage") { if (const reply = deleteMessage("123", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getMe") { if (const reply = getMe(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "openai",
        "chat, embeddings, listModels",
        r#"if (action === "chat") { if (const reply = chat(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "embeddings") { if (const reply = embeddings(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listModels") { if (const reply = listModels(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "anthropic",
        "messages",
        r#"if (action === "messages") { if (const reply = messages(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "xai",
        "chat, listModels",
        r#"if (action === "chat") { if (const reply = chat(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listModels") { if (const reply = listModels(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "github",
        "getRepo, listIssues, createIssue, getUser, listPulls",
        r#"if (action === "getRepo") { if (const reply = getRepo("cafe", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listIssues") { if (const reply = listIssues("cafe", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createIssue") { if (const reply = createIssue("cafe", "menu", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getUser") { if (const reply = getUser(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listPulls") { if (const reply = listPulls("cafe", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "linear",
        "query, createIssue, getIssue",
        r#"if (action === "query") { if (const reply = query(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createIssue") { if (const reply = createIssue(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getIssue") { if (const reply = getIssue(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "notion",
        "getPage, queryDatabase, createPage, search",
        r#"if (action === "getPage") { if (const reply = getPage(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "queryDatabase") { if (const reply = queryDatabase("db1", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createPage") { if (const reply = createPage(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "search") { if (const reply = search(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "hubspot",
        "getContact, createContact, updateContact, listContacts",
        r#"if (action === "getContact") { if (const reply = getContact(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createContact") { if (const reply = createContact(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateContact") { if (const reply = updateContact("42", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "listContacts") { if (const reply = listContacts(cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
    (
        "salesforce",
        "query, getRecord, createRecord, updateRecord",
        r#"if (action === "query") { if (const reply = query(text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "getRecord") { if (const reply = getRecord("Account", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "createRecord") { if (const reply = createRecord("Account", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }
if (action === "updateRecord") { if (const reply = updateRecord("Account", "001", text, cafe)) { return reply; } else (const reason) { return "failed " + reason; } }"#,
    ),
];

fn source(module: &str, names: &str, calls: &str) -> String {
    let cafe = "{ tokenEnv: \"CAFE_TOKEN\", baseUrlEnv: \"CAFE_BASE\", maxRetries: 0 }";
    let twilio = "{ tokenEnv: \"CAFE_TOKEN\", baseUrlEnv: \"CAFE_BASE\", accountEnv: \"CAFE_ACCOUNT\", maxRetries: 0 }";
    let own = if module == "twilio" { twilio } else { cafe };
    let extra = own.replace(
        "maxRetries: 0",
        "maxRetries: 0, headers: { \"X-Table\": \"4\" }, timeoutMs: 3000",
    );
    let any = format!(
        r#"if (action === "change") {{ if (const reply = request("PATCH", "/cafe/menu?day=today", text, {extra})) {{ return reply; }} else (const reason) {{ return "failed " + reason; }} }}
if (action === "photo") {{ if (const reply = requestBytes("GET", text, "", {own})) {{ return reply; }} else (const reason) {{ return "failed " + reason; }} }}
if (action === "once") {{ if (const reply = request("PUT", "/cafe", text, {})) {{ return reply; }} else (const reason) {{ return "failed " + reason; }} }}
"#,
        own.replace(", maxRetries: 0", "")
    );
    let calls = calls
        .replace("twilio)", &format!("{twilio})"))
        .replace("cafe)", &format!("{cafe})"));
    format!(
        "import {{ request, requestBytes, {names} }} from \"blasto:{module}\";\n\
         export function {module}(action: string, text: string): string {{\n\
             {any}{calls}\n\
             return \"unknown\";\n\
         }}\n"
    )
}

fn project() -> PathBuf {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("rest mock");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let mut main = String::new();
    let mut choose = String::new();
    for (module, names, calls) in MODULES {
        fs::write(
            dir.join(format!("{module}.blasto")),
            source(module, names, calls),
        )
        .unwrap();
        main += &format!("import {{ {module} }} from \"./{module}.blasto\";\n");
        choose +=
            &format!("if (module === \"{module}\") {{ console.log({module}(action, text)); }}\n");
    }
    main += &format!(
        "function main(module: string, action: string, text: string): void {{\n{choose}}}\n"
    );
    fs::write(dir.join("main.blasto"), main).unwrap();
    dir
}

fn finish(command: &mut Command) {
    let output = command.output().unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{command:?}\n{stderr}");
}

fn blasto(dir: &Path, args: &[&str]) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_blasto"));
    finish(command.current_dir(dir).args(args));
}

fn program() -> &'static Path {
    static PROGRAM: OnceLock<PathBuf> = OnceLock::new();
    PROGRAM.get_or_init(|| {
        let dir = project();
        blasto(
            &dir,
            &["build", "main.blasto", "--emit=rust", "-o", "main.rs"],
        );
        standin::compile(&dir)
    })
}

#[derive(Clone, Debug)]
struct Request {
    method: String,
    path: String,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}

impl Request {
    fn header(&self, name: &str) -> &str {
        self.headers.get(name).map_or("", String::as_str)
    }

    fn text(&self) -> &str {
        std::str::from_utf8(&self.body).unwrap()
    }
}

struct Mock {
    url: String,
    seen: Arc<Mutex<Vec<Request>>>,
}

impl Mock {
    fn new(
        answer: impl Fn(&Request, usize) -> (u16, &'static str) + Send + Sync + 'static,
    ) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                serve(stream, &log, &answer);
            }
        });
        Self { url, seen }
    }

    fn always(body: &'static str) -> Self {
        Self::new(move |_, _| (200, body))
    }

    fn seen(&self) -> Vec<Request> {
        self.seen.lock().unwrap().clone()
    }

    fn only(&self) -> Request {
        let seen = self.seen();
        assert_eq!(seen.len(), 1, "{seen:?}");
        seen[0].clone()
    }
}

fn serve(
    stream: TcpStream,
    log: &Mutex<Vec<Request>>,
    answer: &dyn Fn(&Request, usize) -> (u16, &'static str),
) -> Option<()> {
    stream
        .set_read_timeout(Some(Duration::from_secs(10)))
        .ok()?;
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut start = line.split_whitespace().map(str::to_owned);
    let (method, path) = (start.next()?, start.next()?);
    let mut headers = HashMap::new();
    loop {
        line.clear();
        reader.read_line(&mut line).ok()?;
        let Some((name, value)) = line.trim_end().split_once(':') else {
            break;
        };
        headers.insert(name.to_ascii_lowercase(), value.trim().to_owned());
    }
    let size = headers
        .get("content-length")
        .and_then(|size| size.parse().ok());
    let mut body = vec![0; size.unwrap_or(0)];
    reader.read_exact(&mut body).ok()?;
    let request = Request {
        method,
        path,
        headers,
        body,
    };
    let number = {
        let mut log = log.lock().unwrap();
        log.push(request.clone());
        log.len() - 1
    };
    let (status, body) = answer(&request, number);
    let stream = reader.get_mut();
    write!(
        stream,
        "HTTP/1.1 {status} Mock\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .ok()?;
    stream.flush().ok()
}

fn call(module: &str, action: &str, text: &str, mock: &Mock) -> Result<String, String> {
    let mut command = Command::new(program());
    for name in ["http_proxy", "HTTP_PROXY", "all_proxy", "ALL_PROXY"] {
        command.env_remove(name);
    }
    let output = command
        .env("CAFE_TOKEN", "sample-token")
        .env("CAFE_BASE", &mock.url)
        .env("CAFE_ACCOUNT", "ACcafe")
        .args([module, action, text])
        .output()
        .unwrap();
    assert!(output.status.success(), "{module} {action}: {output:?}");
    let text = String::from_utf8(output.stdout).unwrap();
    let text = text.trim_end_matches(['\r', '\n']);
    assert_ne!(text, "unknown", "{module} {action}");
    match text.strip_prefix("failed ") {
        Some(reason) => Err(reason.into()),
        None => Ok(text.into()),
    }
}

#[test]
fn checks_and_tests_stay_offline() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("rest offline");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    fs::write(
        dir.join("cafe.blasto"),
        r#"import { getCustomer } from "blasto:stripe";

function menu(): string {
    return getCustomer("cus_tea") ?? "Tea";
}

test(menu() === "Tea");

function main(): void {
    console.log(menu());
}
"#,
    )
    .unwrap();
    let mut check = Command::new(env!("CARGO_BIN_EXE_blasto"));
    finish(
        check
            .current_dir(&dir)
            .args(["check", "cafe.blasto", "--json"]),
    );
    let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(&dir)
        .args(["test", "cafe.blasto", "--json"])
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    let report: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["tests"], 1);
}

#[test]
fn a_key_in_the_source_is_rejected_without_repeating_it() {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("rest secrets");
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    for (module, name, call) in [
        (
            "stripe",
            "getCustomer",
            "getCustomer(\"cus_tea\", { tokenEnv: \"sample-pw\" })",
        ),
        (
            "stripe",
            "getCustomer",
            "getCustomer(\"cus_tea\", { token: \"sample-pw\" })",
        ),
        (
            "openai",
            "listModels",
            "listModels({ tokenEnv: \"sample-pw\" })",
        ),
        (
            "github",
            "getUser",
            "getUser(\"cafe\", { token: \"sample-pw\" })",
        ),
    ] {
        fs::write(
            dir.join("cafe.blasto"),
            format!(
                "import {{ {name} }} from \"blasto:{module}\";\nfunction main(): void {{\nconsole.log({call});\n}}"
            ),
        )
        .unwrap();
        let output = Command::new(env!("CARGO_BIN_EXE_blasto"))
            .current_dir(&dir)
            .args(["check", "cafe.blasto", "--json"])
            .output()
            .unwrap();
        assert!(!output.status.success(), "{call}");
        let error: Value = serde_json::from_slice(&output.stdout).unwrap();
        let text = error.to_string();
        assert!(
            text.contains("environment variable") || text.contains("unknown option"),
            "{text}"
        );
        assert!(!text.contains("sample-pw"), "{text}");
    }
}

#[test]
fn generated_code_uses_the_shared_rest_transport() {
    let rust = fs::read_to_string(program().with_file_name("main.rs")).unwrap();
    assert_eq!(rust.matches("fn blasto_rest_transport(").count(), 1);
    for part in [
        "STRIPE_SECRET_KEY",
        "SLACK_BOT_TOKEN",
        "TWILIO_AUTH_TOKEN",
        "SENDGRID_API_KEY",
        "RESEND_API_KEY",
        "DISCORD_BOT_TOKEN",
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
        "XAI_API_KEY",
        "GITHUB_TOKEN",
        "LINEAR_API_KEY",
        "NOTION_TOKEN",
        "HUBSPOT_ACCESS_TOKEN",
        "SALESFORCE_ACCESS_TOKEN",
        "reqwest::redirect::Policy::none()",
        "user_agent(\"blasto\")",
    ] {
        assert!(rust.contains(part), "{part}");
    }
    assert!(!rust.contains("the network is off in tests"));
}

#[test]
fn each_module_talks_to_a_local_mock_server() {
    let cases = [
        (
            "stripe",
            "createCustomer",
            "{\"name\":\"Tea\"}",
            "POST",
            "/v1/customers",
            "name=Tea",
            "Bearer sample-token",
        ),
        (
            "stripe",
            "getCustomer",
            "cus_tea",
            "GET",
            "/v1/customers/cus_tea",
            "",
            "Bearer sample-token",
        ),
        (
            "slack",
            "postMessage",
            "Tea is ready",
            "POST",
            "/chat.postMessage",
            "{\"channel\":\"cafe\",\"text\":\"Tea is ready\"}",
            "Bearer sample-token",
        ),
        (
            "twilio",
            "sendSms",
            "Tea is ready",
            "POST",
            "/2010-04-01/Accounts/ACcafe/Messages.json",
            "To=%2B15551212&From=%2B15550000&Body=Tea%20is%20ready",
            "",
        ),
        (
            "sendgrid",
            "sendEmail",
            "{\"from\":\"cafe@example.com\"}",
            "POST",
            "/v3/mail/send",
            "{\"from\":\"cafe@example.com\"}",
            "Bearer sample-token",
        ),
        (
            "resend",
            "sendEmail",
            "{\"from\":\"cafe@example.com\"}",
            "POST",
            "/emails",
            "{\"from\":\"cafe@example.com\"}",
            "Bearer sample-token",
        ),
        (
            "discord",
            "sendMessage",
            "Tea is ready",
            "POST",
            "/channels/123/messages",
            "{\"content\":\"Tea is ready\"}",
            "Bot sample-token",
        ),
        (
            "openai",
            "chat",
            "{\"model\":\"cafe\"}",
            "POST",
            "/v1/chat/completions",
            "{\"model\":\"cafe\"}",
            "Bearer sample-token",
        ),
        (
            "anthropic",
            "messages",
            "{\"model\":\"cafe\"}",
            "POST",
            "/v1/messages",
            "{\"model\":\"cafe\"}",
            "",
        ),
        (
            "xai",
            "chat",
            "{\"model\":\"cafe\"}",
            "POST",
            "/v1/chat/completions",
            "{\"model\":\"cafe\"}",
            "Bearer sample-token",
        ),
        (
            "github",
            "getRepo",
            "menu",
            "GET",
            "/repos/cafe/menu",
            "",
            "Bearer sample-token",
        ),
        (
            "linear",
            "query",
            "{\"query\":\"{ viewer { id } }\"}",
            "POST",
            "/graphql",
            "{\"query\":\"{ viewer { id } }\"}",
            "sample-token",
        ),
        (
            "notion",
            "getPage",
            "page1",
            "GET",
            "/v1/pages/page1",
            "",
            "Bearer sample-token",
        ),
        (
            "hubspot",
            "getContact",
            "42",
            "GET",
            "/crm/v3/objects/contacts/42",
            "",
            "Bearer sample-token",
        ),
        (
            "salesforce",
            "getRecord",
            "001",
            "GET",
            "/services/data/v59.0/sobjects/Account/001",
            "",
            "Bearer sample-token",
        ),
    ];
    for (module, action, text, method, path, body, auth) in cases {
        let mock = Mock::always("{\"ok\":true}");
        let reply = call(module, action, text, &mock).unwrap();
        assert_eq!(reply, "{\"ok\":true}", "{module} {action}");
        let seen = mock.only();
        assert_eq!(seen.method, method, "{module} {action}");
        assert_eq!(seen.path, path, "{module} {action}");
        assert_eq!(seen.text(), body, "{module} {action}");
        if module == "anthropic" {
            assert_eq!(seen.header("x-api-key"), "sample-token");
            assert_eq!(seen.header("anthropic-version"), "2023-06-01");
        } else if module == "twilio" {
            assert!(
                seen.header("authorization").starts_with("Basic "),
                "{}",
                seen.header("authorization")
            );
        } else if module == "notion" {
            assert_eq!(seen.header("authorization"), auth);
            assert_eq!(seen.header("notion-version"), "2022-06-28");
        } else if module == "github" {
            assert_eq!(seen.header("authorization"), auth);
            assert_eq!(seen.header("accept"), "application/vnd.github+json");
        } else {
            assert_eq!(seen.header("authorization"), auth, "{module} {action}");
        }
    }
}

#[test]
fn a_busy_service_is_tried_again_and_a_refusal_gives_a_reason() {
    let mock = Mock::new(|_, earlier| {
        if earlier == 0 {
            (503, "busy")
        } else {
            (200, "{\"id\":\"cus_tea\"}")
        }
    });
    let reply = call("stripe", "retry", "cus_tea", &mock).unwrap();
    assert_eq!(reply, "{\"id\":\"cus_tea\"}");
    assert_eq!(mock.seen().len(), 2);

    let mock = Mock::new(|_, _| (401, "no"));
    let reason = call("stripe", "getCustomer", "cus_tea", &mock).unwrap_err();
    assert_eq!(
        reason,
        "stripe refused the key or token. It may have expired"
    );
}

#[test]
fn stripe_billing_calls_reach_the_matching_paths() {
    #[rustfmt::skip]
    let cases = [
        ("updateCustomer", "POST", "/v1/customers/tea_1", "{\"amount\":500}", "amount=500"),
        ("confirmPaymentIntent", "POST", "/v1/payment_intents/tea_1/confirm", "{\"amount\":500}", "amount=500"),
        ("capturePaymentIntent", "POST", "/v1/payment_intents/tea_1/capture", "{\"amount\":500}", "amount=500"),
        ("cancelPaymentIntent", "POST", "/v1/payment_intents/tea_1/cancel", "{\"amount\":500}", "amount=500"),
        ("createSetupIntent", "POST", "/v1/setup_intents", "{\"amount\":500}", "amount=500"),
        ("getSetupIntent", "GET", "/v1/setup_intents/tea_1", "tea_1", ""),
        ("getPaymentMethod", "GET", "/v1/payment_methods/tea_1", "tea_1", ""),
        ("listPaymentMethods", "GET", "/v1/customers/tea_1/payment_methods", "tea_1", ""),
        ("attachPaymentMethod", "POST", "/v1/payment_methods/tea_1/attach", "{\"amount\":500}", "amount=500"),
        ("detachPaymentMethod", "POST", "/v1/payment_methods/tea_1/detach", "tea_1", ""),
        ("createCheckoutSession", "POST", "/v1/checkout/sessions", "{\"amount\":500}", "amount=500"),
        ("getCheckoutSession", "GET", "/v1/checkout/sessions/tea_1", "tea_1", ""),
        ("createPortalSession", "POST", "/v1/billing_portal/sessions", "{\"amount\":500}", "amount=500"),
        ("createSubscription", "POST", "/v1/subscriptions", "{\"amount\":500}", "amount=500"),
        ("getSubscription", "GET", "/v1/subscriptions/tea_1", "tea_1", ""),
        ("updateSubscription", "POST", "/v1/subscriptions/tea_1", "{\"amount\":500}", "amount=500"),
        ("cancelSubscription", "DELETE", "/v1/subscriptions/tea_1", "tea_1", ""),
        ("createInvoiceItem", "POST", "/v1/invoiceitems", "{\"amount\":500}", "amount=500"),
        ("createInvoice", "POST", "/v1/invoices", "{\"amount\":500}", "amount=500"),
        ("getInvoice", "GET", "/v1/invoices/tea_1", "tea_1", ""),
        ("finalizeInvoice", "POST", "/v1/invoices/tea_1/finalize", "tea_1", ""),
        ("payInvoice", "POST", "/v1/invoices/tea_1/pay", "{\"amount\":500}", "amount=500"),
        ("createTransfer", "POST", "/v1/transfers", "{\"amount\":500}", "amount=500"),
        ("createConnectionToken", "POST", "/v1/terminal/connection_tokens", "", ""),
    ];
    for (action, method, path, text, body) in cases {
        let mock = Mock::always("{\"ok\":true}");
        assert_eq!(
            call("stripe", action, text, &mock).unwrap(),
            "{\"ok\":true}"
        );
        let seen = mock.only();
        assert_eq!((seen.method.as_str(), seen.path.as_str()), (method, path));
        assert_eq!(seen.text(), body, "{action}");
        assert_eq!(seen.header("authorization"), "Bearer sample-token");
    }
}

#[test]
fn a_stripe_payment_is_sent_again_only_with_an_idempotency_key() {
    let busy = || Mock::new(|_, _| (503, "busy"));
    let mock = busy();
    call("stripe", "unkeyed", "{\"amount\":500}", &mock).unwrap_err();
    assert_eq!(mock.only().header("idempotency-key"), "");

    let mock = busy();
    call("stripe", "keyed", "order-1042", &mock).unwrap_err();
    let seen = mock.seen();
    assert_eq!(seen.len(), 2);
    for request in seen {
        assert_eq!(request.header("idempotency-key"), "order-1042");
        assert_eq!(request.header("stripe-account"), "acct_tea");
        assert_eq!(request.header("stripe-version"), "2025-01-27.acacia");
    }
}

#[test]
fn remaining_calls_reach_the_matching_paths() {
    let extras = [
        (
            "stripe",
            "createPaymentIntent",
            "{\"amount\":\"500\"}",
            "/v1/payment_intents",
        ),
        (
            "stripe",
            "getPaymentIntent",
            "pi_tea",
            "/v1/payment_intents/pi_tea",
        ),
        (
            "stripe",
            "createRefund",
            "{\"payment_intent\":\"pi_tea\"}",
            "/v1/refunds",
        ),
        ("slack", "updateMessage", "Tea is ready", "/chat.update"),
        ("slack", "listChannels", "", "/conversations.list"),
        ("slack", "getUser", "U123", "/users.info?user=U123"),
        (
            "twilio",
            "getMessage",
            "SM123",
            "/2010-04-01/Accounts/ACcafe/Messages/SM123.json",
        ),
        (
            "twilio",
            "listMessages",
            "",
            "/2010-04-01/Accounts/ACcafe/Messages.json",
        ),
        ("resend", "getEmail", "em_1", "/emails/em_1"),
        ("discord", "getChannel", "123", "/channels/123"),
        (
            "discord",
            "editMessage",
            "Tea is ready",
            "/channels/123/messages/456",
        ),
        (
            "discord",
            "deleteMessage",
            "456",
            "/channels/123/messages/456",
        ),
        ("discord", "getMe", "", "/users/@me"),
        (
            "openai",
            "embeddings",
            "{\"input\":\"Tea\"}",
            "/v1/embeddings",
        ),
        ("openai", "listModels", "", "/v1/models"),
        ("xai", "listModels", "", "/v1/models"),
        ("github", "listIssues", "menu", "/repos/cafe/menu/issues"),
        (
            "github",
            "createIssue",
            "{\"title\":\"Tea\"}",
            "/repos/cafe/menu/issues",
        ),
        ("github", "getUser", "cafe", "/users/cafe"),
        ("github", "listPulls", "menu", "/repos/cafe/menu/pulls"),
        ("linear", "createIssue", "{\"title\":\"Tea\"}", "/graphql"),
        ("linear", "getIssue", "ISSUE1", "/graphql"),
        ("notion", "queryDatabase", "{}", "/v1/databases/db1/query"),
        ("notion", "createPage", "{\"parent\":{}}", "/v1/pages"),
        ("notion", "search", "{\"query\":\"Tea\"}", "/v1/search"),
        (
            "hubspot",
            "createContact",
            "{\"properties\":{}}",
            "/crm/v3/objects/contacts",
        ),
        (
            "hubspot",
            "updateContact",
            "{\"properties\":{}}",
            "/crm/v3/objects/contacts/42",
        ),
        ("hubspot", "listContacts", "", "/crm/v3/objects/contacts"),
        (
            "salesforce",
            "query",
            "SELECT Id FROM Account",
            "/services/data/v59.0/query?q=SELECT%20Id%20FROM%20Account",
        ),
        (
            "salesforce",
            "createRecord",
            "{\"Name\":\"Tea\"}",
            "/services/data/v59.0/sobjects/Account",
        ),
        (
            "salesforce",
            "updateRecord",
            "{\"Name\":\"Tea\"}",
            "/services/data/v59.0/sobjects/Account/001",
        ),
    ];
    for (module, action, text, path) in extras {
        let mock = Mock::always("{\"ok\":true}");
        let reply = call(module, action, text, &mock).unwrap();
        assert_eq!(reply, "{\"ok\":true}", "{module} {action}");
        assert_eq!(mock.only().path, path, "{module} {action}");
    }
}

#[test]
fn twilio_calls_reach_the_matching_paths() {
    #[rustfmt::skip]
    let cases = [
        ("sendMessage", "POST", "/2010-04-01/Accounts/ACcafe/Messages.json", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("createCall", "POST", "/2010-04-01/Accounts/ACcafe/Calls.json", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("getCall", "GET", "/2010-04-01/Accounts/ACcafe/Calls/tea_1.json", "tea_1", ""),
        ("updateCall", "POST", "/2010-04-01/Accounts/ACcafe/Calls/tea_1.json", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("searchNumbers", "GET", "/2010-04-01/Accounts/ACcafe/AvailablePhoneNumbers/US/Local.json?AreaCode=415", "415", ""),
        ("buyNumber", "POST", "/2010-04-01/Accounts/ACcafe/IncomingPhoneNumbers.json", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("listNumbers", "GET", "/2010-04-01/Accounts/ACcafe/IncomingPhoneNumbers.json", "", ""),
        ("updateNumber", "POST", "/2010-04-01/Accounts/ACcafe/IncomingPhoneNumbers/tea_1.json", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("releaseNumber", "DELETE", "/2010-04-01/Accounts/ACcafe/IncomingPhoneNumbers/tea_1.json", "tea_1", ""),
        ("createMessagingService", "POST", "/v1/Services", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("listMessagingServices", "GET", "/v1/Services", "", ""),
        ("addServiceNumber", "POST", "/v1/Services/tea_1/PhoneNumbers", "{\"To\":\"+15551212\"}", "To=%2B15551212"),
        ("startVerification", "POST", "/v2/Services/tea_1/Verifications", "sms", "To=%2B15551212&Channel=sms"),
        ("checkVerification", "POST", "/v2/Services/tea_1/VerificationCheck", "123456", "To=%2B15551212&Code=123456"),
    ];
    for (action, method, path, text, body) in cases {
        let mock = Mock::always("{\"ok\":true}");
        assert_eq!(
            call("twilio", action, text, &mock).unwrap(),
            "{\"ok\":true}"
        );
        let seen = mock.only();
        assert_eq!((seen.method.as_str(), seen.path.as_str()), (method, path));
        assert_eq!(seen.text(), body, "{action}");
        assert!(seen.header("authorization").starts_with("Basic "));
    }
}

#[test]
fn a_text_message_is_sent_once_when_the_reply_is_lost() {
    let mock = Mock::new(|_, _| (503, "busy"));
    call("twilio", "smsOnce", "Tea is ready", &mock).unwrap_err();
    assert_eq!(
        mock.only().text(),
        "To=%2B15551212&From=%2B15550000&Body=Tea%20is%20ready"
    );
}

#[test]
fn every_service_has_a_general_request() {
    for (module, _, _) in MODULES {
        let mock = Mock::always("{\"ok\":true}");
        let menu = "{\"item\":\"Tea\",\"sizes\":[\"S\",\"L\"]}";
        assert_eq!(
            call(module, "change", menu, &mock).unwrap(),
            "{\"ok\":true}"
        );
        let seen = mock.only();
        assert_eq!(seen.method, "PATCH", "{module}");
        assert_eq!(seen.path, "/cafe/menu?day=today", "{module}");
        assert_eq!(seen.header("x-table"), "4", "{module}");
        let (kind, body) = match *module {
            "stripe" => (
                "application/x-www-form-urlencoded",
                "item=Tea&sizes%5B0%5D=S&sizes%5B1%5D=L",
            ),
            "twilio" => (
                "application/x-www-form-urlencoded",
                "item=Tea&sizes=S&sizes=L",
            ),
            _ => ("application/json", menu),
        };
        assert_eq!(seen.header("content-type"), kind, "{module}");
        assert_eq!(seen.text(), body, "{module}");
        let key = if *module == "anthropic" {
            "x-api-key"
        } else {
            "authorization"
        };
        assert!(!seen.header(key).is_empty(), "{module}");

        let mock = Mock::always("Tea");
        assert_eq!(call(module, "photo", "/menu.pdf", &mock).unwrap(), "VGVh");
        assert_eq!(mock.only().path, "/menu.pdf");
        let reason = call(module, "photo", "/menu/../secret", &mock).unwrap_err();
        assert!(reason.contains("start the path with one /"), "{reason}");
        assert_eq!(mock.seen().len(), 1);

        // A change is sent once, even when the service is busy.
        let mock = Mock::new(|_, _| (503, "busy"));
        call(module, "once", "{\"item\":\"Tea\"}", &mock).unwrap_err();
        assert_eq!(mock.seen().len(), 1, "{module}");
    }
}
