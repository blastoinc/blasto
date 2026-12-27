//! Compile Phase 3 and 4A modules and run them against local mock servers.
//!
//! REST calls go through the same `reqwest` stand-in as the HTTP mock tests, so
//! `cargo test --offline` needs no packages. `tests/imap.mjs` covers IMAP and `tests/smtp_worker.mjs` covers SMTP.
#[path = "support/standin.rs"]
mod standin;

use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

const MAIL: &str = r#"{"to":"sam@cafe.test","subject":"Hi","body":"Tea","inReplyTo":"<1>","attachments":[{"filename":"menu.txt","mimeType":"text/plain","contentBase64":"VGVh"}]}"#;

static NEXT: AtomicUsize = AtomicUsize::new(0);

fn email_calls() -> Vec<(&'static str, String)> {
    vec![
        ("listMessages", r#"listMessages("tea")"#.into()),
        ("listThreads", r#"listThreads("tea")"#.into()),
        ("getMessage", r#"getMessage("m1")"#.into()),
        ("getAttachment", r#"getAttachment("m1", "a1")"#.into()),
        ("listDrafts", "listDrafts()".into()),
        ("createDraft", format!("createDraft({MAIL:?})")),
        ("updateDraft", format!("updateDraft(\"d1\", {MAIL:?})")),
        ("deleteDraft", r#"deleteDraft("d1")"#.into()),
        ("send", format!("send({MAIL:?})")),
        ("sendDraft", r#"sendDraft("d1")"#.into()),
        ("listLabels", "listLabels()".into()),
        ("createLabel", r#"createLabel("Receipts")"#.into()),
        ("deleteLabel", r#"deleteLabel("Label_1")"#.into()),
        ("addLabel", r#"addLabel("m1", "Label_1")"#.into()),
        ("removeLabel", r#"removeLabel("m1", "Label_1")"#.into()),
        ("markRead", r#"markRead("m1")"#.into()),
        ("markUnread", r#"markUnread("m1")"#.into()),
        ("archive", r#"archive("m1")"#.into()),
        ("trash", r#"trash("m1")"#.into()),
        ("deleteMessage", r#"deleteMessage("m1")"#.into()),
    ]
}

fn work(name: &str) -> PathBuf {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!(
        "saas-{}-{}-{}",
        name,
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn blasto(dir: &Path, args: &[&str]) -> std::process::Output {
    Command::new(env!("CARGO_BIN_EXE_blasto"))
        .current_dir(dir)
        .args(args)
        .output()
        .unwrap()
}

fn rust_program(dir: &Path, source: &str) -> PathBuf {
    fs::write(dir.join("main.blasto"), source).unwrap();
    let built = blasto(
        dir,
        &["build", "main.blasto", "--emit=rust", "-o", "main.rs"],
    );
    assert!(
        built.status.success(),
        "{}",
        String::from_utf8_lossy(&built.stderr)
    );
    standin::compile(dir)
}

// The method, address, body and headers of one request.
type Seen = (String, String, String, HashMap<String, String>);

struct HttpMock {
    url: String,
    seen: Arc<Mutex<Vec<Seen>>>,
}

impl HttpMock {
    fn new() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let log = log.clone();
                std::thread::spawn(move || serve_http(stream, &log));
            }
        });
        Self { url, seen }
    }
}

fn serve_http(stream: TcpStream, log: &Mutex<Vec<Seen>>) -> Option<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let mut parts = line.split_whitespace();
    let method = parts.next()?.to_owned();
    let path = parts.next()?.to_owned();
    let mut headers = HashMap::new();
    loop {
        line.clear();
        reader.read_line(&mut line).ok()?;
        if line == "\r\n" || line == "\n" {
            break;
        }
        if let Some((name, value)) = line.trim_end().split_once(':') {
            headers.insert(name.to_ascii_lowercase(), value.trim().to_owned());
        }
    }
    let size = headers
        .get("content-length")
        .and_then(|size| size.parse().ok())
        .unwrap_or(0);
    let mut body = vec![0; size];
    reader.read_exact(&mut body).ok()?;
    log.lock().unwrap().push((
        method,
        path.clone(),
        String::from_utf8_lossy(&body).into_owned(),
        headers,
    ));
    let reply: &[u8] = if path.contains("/jmap/session") {
        br#"{"ok":true,"apiUrl":"/jmap/","primaryAccounts":{"urn:ietf:params:jmap:mail":"u1"}}"#
    } else if body.windows(11).any(|part| part == b"Mailbox/get") {
        br#"{"ok":true,"methodResponses":[["Mailbox/get",{"list":[{"id":"inbox","role":"inbox"},{"id":"drafts","role":"drafts"},{"id":"archive","role":"archive"},{"id":"trash","role":"trash"}]},"m"]]}"#
    } else {
        br#"{"ok":true,"id":"m1"}"#
    };
    let (status, extra, reply): (u16, &str, &[u8]) = match path.as_str() {
        "/v1.0/me/drive/items/moved/content" | "/moved" => (302, "Location: /file?key=1\r\n", b""),
        "/v1.0/me/drive/items/away/content" => (302, "Location: http://away.test/\r\n", b""),
        "/file?key=1" => (200, "", b"Tea"),
        "/rest/posts" => (201, "x-restli-id: urn:li:share:9\r\n", b""),
        _ => (200, "", reply),
    };
    let stream = reader.get_mut();
    write!(
        stream,
        "HTTP/1.1 {status} Mock\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n",
        reply.len()
    )
    .ok()?;
    stream.write_all(reply).ok()?;
    stream.flush().ok()
}

fn email_source(module: &str) -> String {
    let calls = email_calls();
    let names: Vec<_> = calls.iter().map(|(name, _)| *name).collect();
    let mut source = format!(
        "import {{ {} }} from \"blasto:{module}\";\n",
        names.join(", ")
    );
    source.push_str("function main(action: string): void {\n");
    for (name, call) in &calls {
        source.push_str(&format!(
            "if (action === \"{name}\") {{ console.log({call} ?? \"failed\"); return; }}\n"
        ));
    }
    source.push_str("console.log(\"unknown\");\n}\n");
    source
}

#[test]
fn every_new_module_checks_and_stays_offline_in_tests() {
    let dir = work("offline");
    let modules = [
        ("gmail", "listMessages", "\"tea\""),
        ("gdocs", "getDocument", "\"abc123\""),
        ("gsheets", "getSpreadsheet", "\"abc123\""),
        ("gslides", "getPresentation", "\"abc123\""),
        ("gcalendar", "listEvents", "\"tea\""),
        ("gcontacts", "listContacts", "\"tea\""),
        ("outlook", "listMessages", "\"tea\""),
        ("onedrive", "listFiles", "\"tea\""),
        ("teams", "listTeams", ""),
        ("mscalendar", "listEvents", "\"tea\""),
        ("imap", "listMessages", "\"tea\""),
        ("smtp", "send", ""),
        ("fastmail", "listMessages", "\"tea\""),
        ("shopify", "listProducts", "\"tea\""),
        ("woocommerce", "listProducts", "\"tea\""),
        ("square", "listPayments", "\"tea\""),
        ("paypal", "getOrder", "\"abc123\""),
        ("amazon", "listOrders", "\"tea\""),
        ("x", "searchPosts", "\"tea\""),
        ("meta", "listPosts", "\"abc123\""),
        ("linkedin", "getProfile", ""),
        ("youtube", "search", "\"tea\""),
        ("tiktok", "listVideos", "\"tea\""),
        ("reddit", "listPosts", "\"tea\""),
        ("airtable", "listRecords", "\"base1\", \"Menu\""),
        ("asana", "listTasks", "\"tea\""),
        ("jira", "searchIssues", "\"tea\""),
        ("clickup", "listTasks", "\"abc123\""),
        ("trello", "listBoards", ""),
        ("calendly", "getUser", ""),
        ("docusign", "listEnvelopes", "\"tea\""),
    ];
    for (module, function, args) in modules {
        let args = if module == "smtp" {
            format!("{MAIL:?}")
        } else {
            args.to_owned()
        };
        let source = format!(
            "import {{ {function} }} from \"blasto:{module}\";\n\
             function main(): void {{\n\
             console.log({function}({args}) ?? \"offline\");\n\
             }}\n\
             test(({function}({args}) ?? \"offline\") === \"offline\");\n"
        );
        fs::write(dir.join("main.blasto"), &source).unwrap();
        let checked = blasto(&dir, &["check", "main.blasto", "--json"]);
        assert!(
            checked.status.success(),
            "{module}: {}",
            String::from_utf8_lossy(&checked.stderr)
        );
        let tested = blasto(&dir, &["test", "main.blasto", "--json"]);
        assert!(
            tested.status.success(),
            "{module}: {}",
            String::from_utf8_lossy(&tested.stderr)
        );
        let report: Value = serde_json::from_slice(&tested.stdout).unwrap();
        assert_eq!(report["ok"], true, "{module}: {report}");
        assert_eq!(report["tests"], 1, "{module}: {report}");
    }
}

#[test]
fn email_rest_modules_cover_inbox_drafts_and_send() {
    // tests/fastmail.mjs checks Fastmail, which needs a server that answers.
    for module in ["gmail", "outlook"] {
        let dir = work(module);
        let mock = HttpMock::new();
        let program = rust_program(&dir, &email_source(module));
        let (token, url_env) = match module {
            "gmail" => ("GMAIL_ACCESS_TOKEN", "GMAIL_API_URL"),
            _ => ("OUTLOOK_ACCESS_TOKEN", "OUTLOOK_API_URL"),
        };
        for (action, _) in email_calls() {
            // Outlook cannot change the files of a draft. Another test checks
            // the reason and a change that it can make.
            if (module, action) == ("outlook", "updateDraft") {
                continue;
            }
            let output = Command::new(&program)
                .args([&action])
                .env(token, "sample-token")
                .env(url_env, &mock.url)
                .output()
                .unwrap();
            let stdout = String::from_utf8_lossy(&output.stdout);
            assert!(
                output.status.success() && stdout.contains("ok"),
                "{module} {action}: {stdout} {}",
                String::from_utf8_lossy(&output.stderr)
            );
        }
        let seen = mock.seen.lock().unwrap().clone();
        assert!(
            seen.iter().any(|(_, path, body, _)| {
                body.contains("sam@cafe.test")
                    || body.contains("raw")
                    || body.contains("draft")
                    || path.contains("sendMail")
            }),
            "{module} {seen:?}"
        );
        assert!(seen.iter().any(|(method, path, _, _)| {
            method == "POST" || method == "PUT" || method == "PATCH" || path.contains("draft")
        }));
    }
}

struct Call {
    module: &'static str,
    call: &'static str,
    // The method, a space and the whole address after the host.
    line: &'static str,
    body: &'static str,
    header: (&'static str, &'static str),
}

const BEARER: (&str, &str) = ("authorization", "Bearer sample-token");

const fn call(
    module: &'static str,
    call: &'static str,
    line: &'static str,
    body: &'static str,
    header: (&'static str, &'static str),
) -> Call {
    Call {
        module,
        call,
        line,
        body,
        header,
    }
}

const PAIR: (&str, &str) = ("authorization", "Basic c2FtcGxlLXRva2Vu");
const LINKEDIN: (&str, &str) = ("linkedin-version", "202611");
const FORM: (&str, &str) = ("content-type", "application/x-www-form-urlencoded");
const FIELDS: &str = "fields=id,title,video_description,create_time,duration,share_url,view_count,like_count,comment_count";

#[rustfmt::skip]
const CALLS: &[Call] = &[
    call("x", r#"searchPosts("tea & cake")"#, "GET /2/tweets/search/recent?query=tea%20%26%20cake", "", BEARER),
    call("x", r#"createPost("{\"text\":\"Tea\"}")"#, "POST /2/tweets", r#"{"text":"Tea"}"#, BEARER),
    call("x", r#"getUser("me")"#, "GET /2/users/me", "", BEARER),
    call("x", r#"request("DELETE", "/2/tweets/9", "")"#, "DELETE /2/tweets/9", "", BEARER),
    call("airtable", r#"createRecord("base1", "Café menu", "{\"fields\":{}}")"#, "POST /v0/base1/Caf%C3%A9%20menu", r#"{"fields":{}}"#, BEARER),
    call("amazon", r#"listOrders("createdAfter=2026-12-01T00:00:00Z")"#, "GET /orders/2026-01-01/orders?createdAfter=2026-12-01T00:00:00Z", "", ("x-amz-access-token", "sample-token")),
    call("amazon", r#"getOrder("111-222")"#, "GET /orders/2026-01-01/orders/111-222", "", ("x-amz-access-token", "sample-token")),
    call("amazon", r#"listCatalog("green tea")"#, "GET /catalog/2022-04-01/items?marketplaceIds=SHOP1&keywords=green%20tea", "", ("x-amz-access-token", "sample-token")),
    call("amazon", r#"getCatalogItem("B0TEA")"#, "GET /catalog/2022-04-01/items/B0TEA?marketplaceIds=SHOP1", "", ("x-amz-access-token", "sample-token")),
    call("asana", r#"listTasks("project=12&limit=5")"#, "GET /api/1.0/tasks?project=12&limit=5", "", BEARER),
    call("asana", r#"createTask("{\"name\":\"Tea\"}")"#, "POST /api/1.0/tasks", r#"{"data":{"name":"Tea"}}"#, BEARER),
    call("asana", r#"updateTask("7", "{\"data\":{\"name\":\"Tea\"}}")"#, "PUT /api/1.0/tasks/7", r#"{"data":{"name":"Tea"}}"#, BEARER),
    call("asana", r#"createTask("{\"custom_fields\":{\"9\":1.5e+3}}")"#, "POST /api/1.0/tasks", r#"{"data":{"custom_fields":{"9":1.5e+3}}}"#, BEARER),
    call("calendly", r#"listEvents("user=https://api.calendly.com/users/ME")"#, "GET /scheduled_events?user=https://api.calendly.com/users/ME", "", BEARER),
    call("clickup", r#"getTask("9hx")"#, "GET /api/v2/task/9hx", "", BEARER),
    call("docusign", r#"listEnvelopes("from_date=2026-12-01")"#, "GET /restapi/v2.1/accounts/ACC-1/envelopes?from_date=2026-12-01", "", BEARER),
    call("docusign", r#"request("GET", "/restapi/v2.1/accounts/ACCOUNT/templates", "")"#, "GET /restapi/v2.1/accounts/ACC-1/templates", "", BEARER),
    call("gcalendar", r#"getEvent("e1")"#, "GET /calendar/v3/calendars/primary/events/e1", "", BEARER),
    call("gcontacts", r#"listContacts("Sam Lee")"#, "GET /v1/people:searchContacts?readMask=names,emailAddresses&pageSize=30&query=Sam%20Lee", "", BEARER),
    call("gcontacts", r#"listContacts("")"#, "GET /v1/people/me/connections?personFields=names,emailAddresses&pageSize=100", "", BEARER),
    call("gcontacts", r#"getContact("people/c42")"#, "GET /v1/people/c42?personFields=names,emailAddresses", "", BEARER),
    call("gcontacts", r#"deleteContact("c42")"#, "DELETE /v1/people/c42:deleteContact", "", BEARER),
    call("gsheets", r#"getValues("s1", "Menu!A1:B2")"#, "GET /v4/spreadsheets/s1/values/Menu%21A1%3AB2", "", BEARER),
    call("jira", r#"searchIssues("project = CAFE")"#, "GET /rest/api/3/search/jql?fields=*navigable&jql=project%20%3D%20CAFE", "", PAIR),
    call("linkedin", r#"getPost("urn:li:share:6")"#, "GET /rest/posts/urn%3Ali%3Ashare%3A6", "", LINKEDIN),
    call("linkedin", r#"getPost("urn:li:share:7", { headers: { "Linkedin-Version": "202701" } })"#, "GET /rest/posts/urn%3Ali%3Ashare%3A7", "", ("linkedin-version", "202701")),
    call("linkedin", r#"deletePost("urn:li:share:6")"#, "DELETE /rest/posts/urn%3Ali%3Ashare%3A6", "", ("x-restli-protocol-version", "2.0.0")),
    call("meta", r#"createPost("1", "{\"message\":\"Tea\"}")"#, "POST /v27.0/1/feed", r#"{"message":"Tea"}"#, BEARER),
    call("mscalendar", r#"listEvents("Sam's tea")"#, "GET /v1.0/me/events?$filter=contains(subject,'Sam%27%27s%20tea')", "", BEARER),
    call("onedrive", r#"upload("menu.txt", "Tea")"#, "PUT /v1.0/me/drive/root:/menu.txt:/content", "Tea", ("content-type", "text/plain; charset=utf-8")),
    call("onedrive", r#"deleteFile("A1!7")"#, "DELETE /v1.0/me/drive/items/A1%217", "", BEARER),
    call("outlook", r#"listMessages("green \"tea\"")"#, "GET /v1.0/me/messages?$search=%22green%20%20tea%22", "", BEARER),
    call("outlook", r#"listMessages("")"#, "GET /v1.0/me/messages", "", BEARER),
    call("gmail", r#"removeLabel("m1", "Label+1=")"#, "POST /gmail/v1/users/me/messages/m1/modify", r#"{"removeLabelIds":["Label+1="]}"#, BEARER),
    call("gmail", r#"sendDraft("d+1")"#, "POST /gmail/v1/users/me/drafts/send", r#"{"id":"d+1"}"#, BEARER),
    call("outlook", r#"addLabel("m+1=", "folder+1=")"#, "POST /v1.0/me/messages/m%2B1%3D/move", r#"{"destinationId":"folder+1="}"#, BEARER),
    call("outlook", r#"markRead("AAMk=")"#, "PATCH /v1.0/me/messages/AAMk%3D", r#"{"isRead":true}"#, BEARER),
    call("paypal", r#"captureOrder("5O1")"#, "POST /v2/checkout/orders/5O1/capture", "{}", BEARER),
    call("reddit", r#"submitPost("{\"sr\":\"tea\",\"kind\":\"self\",\"title\":\"Hi & bye\"}")"#, "POST /api/submit", "sr=tea&kind=self&title=Hi%20%26%20bye", FORM),
    call("shopify", r#"getProduct("1")"#, "GET /admin/api/2026-10/products/1.json", "", ("x-shopify-access-token", "sample-token")),
    call("square", r#"listPayments("limit=5")"#, "GET /v2/payments?limit=5", "", BEARER),
    call("square", r#"request("POST", "/v2/refunds", "{\"id\":1}", { headers: { "Square-Version": "2026-10-15" } })"#, "POST /v2/refunds", r#"{"id":1}"#, ("square-version", "2026-10-15")),
    call("teams", r#"listMessages("t1", "19:abc@thread.tacv2")"#, "GET /v1.0/teams/t1/channels/19%3Aabc%40thread.tacv2/messages", "", BEARER),
    call("tiktok", r#"listVideos("")"#, "POST /v2/video/list/?FIELDS", r#"{"max_count":20}"#, BEARER),
    call("trello", r#"listBoards()"#, "GET /1/members/me/boards", "", ("authorization", "OAuth oauth_consumer_key=\"sample-key\", oauth_token=\"sample-token\"")),
    call("woocommerce", r#"getOrder("3")"#, "GET /wp-json/wc/v3/orders/3", "", PAIR),
    call("youtube", r#"listPlaylists("UC1")"#, "GET /youtube/v3/playlists?part=snippet&channelId=UC1", "", BEARER),
];

const REFUSED: &[(&str, &str, &str)] = &[
    ("asana", r#"createTask("{\"n\":1e}")"#, "write"),
    ("reddit", r#"comment("{\"text\":1e3}")"#, "write"),
    ("asana", r#"listTasks("tea")"#, "write fields such as"),
    (
        "asana",
        r#"createTask("[]")"#,
        "write the task as a JSON object",
    ),
    (
        "square",
        r#"listCatalog("a=1#b")"#,
        "start the path with one /",
    ),
    ("trello", r#"getCard("../1")"#, "use an id of letters"),
    (
        "shopify",
        r#"request("GET", "//evil.test/", "")"#,
        "start the path with one /",
    ),
];

// Each module gets a file, since two modules can share a function name.
fn office_program(dir: &Path, calls: &[(&str, &str)]) -> PathBuf {
    let mut main = String::new();
    let mut body = String::new();
    for (index, (module, call)) in calls.iter().enumerate() {
        let name = call.split('(').next().unwrap();
        fs::write(
            dir.join(format!("part{index}.blasto")),
            format!(
                "import {{ {name} }} from \"blasto:{module}\";\nexport function part{index}(): string {{\n    if (const reply = {call}) {{ return \"=\" + reply; }} else (const reason) {{ return \"!\" + reason; }}\n}}\n"
            ),
        )
        .unwrap();
        main.push_str(&format!(
            "import {{ part{index} }} from \"./part{index}.blasto\";\n"
        ));
        body.push_str(&format!(
            "if (action === \"{index}\") {{ console.log(part{index}()); return; }}\n"
        ));
    }
    rust_program(
        dir,
        &format!("{main}function main(action: string): void {{\n{body}}}\n"),
    )
}

fn office_run(program: &Path, index: usize, url: &str, token: &str) -> String {
    let mut command = Command::new(program);
    command
        .arg(index.to_string())
        .env("TRELLO_API_KEY", "sample-key")
        .env("DOCUSIGN_ACCOUNT_ID", "ACC-1")
        .env("AMAZON_MARKETPLACE_ID", "SHOP1");
    for name in [
        "AIRTABLE",
        "X",
        "AMAZON",
        "ASANA",
        "CALENDLY",
        "CLICKUP",
        "DOCUSIGN",
        "GOOGLE_CALENDAR",
        "GOOGLE_CONTACTS",
        "GOOGLE_SHEETS",
        "GMAIL",
        "LINKEDIN",
        "META",
        "MSCALENDAR",
        "ONEDRIVE",
        "OUTLOOK",
        "PAYPAL",
        "REDDIT",
        "SQUARE",
        "TEAMS",
        "TIKTOK",
        "TRELLO",
        "YOUTUBE",
        "JIRA",
        "SHOPIFY",
    ] {
        command
            .env(format!("{name}_ACCESS_TOKEN"), token)
            .env(format!("{name}_API_URL"), url);
    }
    let output = command
        .env("JIRA_URL", url)
        .env("SHOPIFY_STORE_URL", url)
        .env("WOOCOMMERCE_KEY", token)
        .env("WOOCOMMERCE_URL", url)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout).unwrap().trim().to_owned()
}

#[test]
fn each_call_sends_what_the_service_documents() {
    let dir = work("office");
    let mock = HttpMock::new();
    // One program can hold at most 32 files.
    let mut programs = Vec::new();
    for (index, part) in CALLS.chunks(30).enumerate() {
        let dir = dir.join(index.to_string());
        fs::create_dir(&dir).unwrap();
        let calls: Vec<_> = part.iter().map(|call| (call.module, call.call)).collect();
        programs.push(office_program(&dir, &calls));
    }
    for (index, call) in CALLS.iter().enumerate() {
        let (program, index) = (&programs[index / 30], index % 30);
        let name = format!("{} {}", call.module, call.call);
        let reply = office_run(program, index, &mock.url, "sample-token");
        assert_eq!(reply, r#"={"ok":true,"id":"m1"}"#, "{name}");
        let (method, path, body, headers) = mock.seen.lock().unwrap().last().unwrap().clone();
        let line = call.line.replace("FIELDS", FIELDS);
        assert_eq!(format!("{method} {path}"), line, "{name}");
        assert_eq!(body, call.body, "{name}");
        let (header, value) = call.header;
        assert_eq!(headers.get(header).unwrap(), value, "{name}");
        let kind = headers.get("content-type").map(String::as_str);
        assert_eq!(kind.is_some(), !body.is_empty(), "{name}");
    }
    assert_eq!(mock.seen.lock().unwrap().len(), CALLS.len());
}

#[test]
fn a_mistake_is_refused_before_anything_is_sent() {
    let dir = work("office-refused");
    let mock = HttpMock::new();
    let calls: Vec<_> = REFUSED.iter().map(|call| (call.0, call.1)).collect();
    let program = office_program(&dir, &calls);
    for (index, (module, call, reason)) in REFUSED.iter().enumerate() {
        let reply = office_run(&program, index, &mock.url, "sample-token");
        assert!(
            reply.starts_with('!') && reply.contains(reason),
            "{module} {call}: {reply}"
        );
    }
    assert!(mock.seen.lock().unwrap().is_empty());
}

#[test]
fn files_new_posts_and_personal_tokens_work() {
    let dir = work("office-files");
    let mock = HttpMock::new();
    let calls = [
        ("onedrive", r#"download("moved")"#),
        ("onedrive", r#"requestBytes("GET", "/moved", "")"#),
        ("onedrive", r#"request("GET", "/moved", "")"#),
        ("onedrive", r#"download("away")"#),
        ("linkedin", r#"createPost("{}")"#),
        ("clickup", r#"getTask("9hx")"#),
    ];
    let program = office_program(&dir, &calls);
    let run = |index, token| office_run(&program, index, &mock.url, token);
    assert_eq!(run(0, "sample-token"), "=Tea");
    let (_, path, _, headers) = mock.seen.lock().unwrap().last().unwrap().clone();
    assert_eq!(path, "/file?key=1");
    assert!(!headers.contains_key("authorization"));
    assert_eq!(run(1, "sample-token"), "=VGVh");
    assert_eq!(
        run(2, "sample-token"),
        "!OneDrive rejected the request with HTTP 302"
    );
    assert_eq!(
        run(3, "sample-token"),
        "!the service sent an address that is not usable"
    );
    assert_eq!(run(4, "sample-token"), r#"={"id":"urn:li:share:9"}"#);
    assert!(run(5, "pk_sample").starts_with('='));
    let (_, _, _, headers) = mock.seen.lock().unwrap().last().unwrap().clone();
    assert_eq!(headers["authorization"], "pk_sample");
}

#[test]
fn a_whole_email_reaches_gmail_and_outlook() {
    let dir = work("office-mail");
    let mock = HttpMock::new();
    // Two people, a copy, a blind copy, a reply, a web page and two files.
    let mail = r##""{\"to\":[\"Sam <sam@cafe.test>\",\"ana@cafe.test\"],\"cc\":\"cc@cafe.test\",\"bcc\":\"hid@cafe.test\",\"subject\":\"Say \\\"hi\\\"\",\"body\":\"Tea?\",\"html\":\"<p>Tea?</p>\",\"inReplyTo\":\"<m1@cafe.test>\",\"attachments\":[{\"filename\":\"a.txt\",\"mimeType\":\"text/plain\",\"contentBase64\":\"VGVh\"},{\"filename\":\"b.txt\",\"mimeType\":\"text/plain\",\"contentBase64\":\"TWlsaw==\"}]}""##;
    let raw = "VG86ICJTYW0iIDxzYW1AY2FmZS50ZXN0PiwNCiBhbmFAY2FmZS50ZXN0DQpDYzogY2NAY2FmZS50ZXN0DQpCY2M6IGhpZEBjYWZlLnRlc3QNClN1YmplY3Q6IFNheSAiaGkiDQpJbi1SZXBseS1UbzogPG0xQGNhZmUudGVzdD4NClJlZmVyZW5jZXM6IDxtMUBjYWZlLnRlc3Q+DQpNSU1FLVZlcnNpb246IDEuMA0KQ29udGVudC1UeXBlOiBtdWx0aXBhcnQvbWl4ZWQ7IGJvdW5kYXJ5PSJibGFzdG8tbWl4ZWQiDQoNCi0tYmxhc3RvLW1peGVkDQpDb250ZW50LVR5cGU6IG11bHRpcGFydC9hbHRlcm5hdGl2ZTsgYm91bmRhcnk9ImJsYXN0by1hbHRlcm5hdGl2ZSINCg0KLS1ibGFzdG8tYWx0ZXJuYXRpdmUNCkNvbnRlbnQtVHlwZTogdGV4dC9wbGFpbjsgY2hhcnNldD11dGYtOA0KQ29udGVudC1UcmFuc2Zlci1FbmNvZGluZzogYmFzZTY0DQoNClZHVmhQdz09DQotLWJsYXN0by1hbHRlcm5hdGl2ZQ0KQ29udGVudC1UeXBlOiB0ZXh0L2h0bWw7IGNoYXJzZXQ9dXRmLTgNCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpQSEErVkdWaFB6d3ZjRDQ9DQotLWJsYXN0by1hbHRlcm5hdGl2ZS0tDQotLWJsYXN0by1taXhlZA0KQ29udGVudC1UeXBlOiB0ZXh0L3BsYWluDQpDb250ZW50LURpc3Bvc2l0aW9uOiBhdHRhY2htZW50Ow0KIGZpbGVuYW1lPSJhLnR4dCINCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpWR1ZoDQotLWJsYXN0by1taXhlZA0KQ29udGVudC1UeXBlOiB0ZXh0L3BsYWluDQpDb250ZW50LURpc3Bvc2l0aW9uOiBhdHRhY2htZW50Ow0KIGZpbGVuYW1lPSJiLnR4dCINCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpUV2xzYXc9PQ0KLS1ibGFzdG8tbWl4ZWQtLQ0K";
    let safe = "VG86ICJTYW0iIDxzYW1AY2FmZS50ZXN0PiwNCiBhbmFAY2FmZS50ZXN0DQpDYzogY2NAY2FmZS50ZXN0DQpCY2M6IGhpZEBjYWZlLnRlc3QNClN1YmplY3Q6IFNheSAiaGkiDQpJbi1SZXBseS1UbzogPG0xQGNhZmUudGVzdD4NClJlZmVyZW5jZXM6IDxtMUBjYWZlLnRlc3Q-DQpNSU1FLVZlcnNpb246IDEuMA0KQ29udGVudC1UeXBlOiBtdWx0aXBhcnQvbWl4ZWQ7IGJvdW5kYXJ5PSJibGFzdG8tbWl4ZWQiDQoNCi0tYmxhc3RvLW1peGVkDQpDb250ZW50LVR5cGU6IG11bHRpcGFydC9hbHRlcm5hdGl2ZTsgYm91bmRhcnk9ImJsYXN0by1hbHRlcm5hdGl2ZSINCg0KLS1ibGFzdG8tYWx0ZXJuYXRpdmUNCkNvbnRlbnQtVHlwZTogdGV4dC9wbGFpbjsgY2hhcnNldD11dGYtOA0KQ29udGVudC1UcmFuc2Zlci1FbmNvZGluZzogYmFzZTY0DQoNClZHVmhQdz09DQotLWJsYXN0by1hbHRlcm5hdGl2ZQ0KQ29udGVudC1UeXBlOiB0ZXh0L2h0bWw7IGNoYXJzZXQ9dXRmLTgNCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpQSEErVkdWaFB6d3ZjRDQ9DQotLWJsYXN0by1hbHRlcm5hdGl2ZS0tDQotLWJsYXN0by1taXhlZA0KQ29udGVudC1UeXBlOiB0ZXh0L3BsYWluDQpDb250ZW50LURpc3Bvc2l0aW9uOiBhdHRhY2htZW50Ow0KIGZpbGVuYW1lPSJhLnR4dCINCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpWR1ZoDQotLWJsYXN0by1taXhlZA0KQ29udGVudC1UeXBlOiB0ZXh0L3BsYWluDQpDb250ZW50LURpc3Bvc2l0aW9uOiBhdHRhY2htZW50Ow0KIGZpbGVuYW1lPSJiLnR4dCINCkNvbnRlbnQtVHJhbnNmZXItRW5jb2Rpbmc6IGJhc2U2NA0KDQpUV2xzYXc9PQ0KLS1ibGFzdG8tbWl4ZWQtLQ0K";
    let change = r##""{\"to\":\"Sam <sam@cafe.test>\",\"subject\":\"Say \\\"hi\\\"\",\"body\":\"One\\ntwo\"}""##;
    let bad =
        r##""{\"to\":\"sam@cafe.test\\r\\nBcc: x@y.test\",\"subject\":\"Hi\",\"body\":\"Tea\"}""##;
    let line =
        r##""{\"to\":\"sam@cafe.test\",\"subject\":\"Hi\\r\\nBcc: x@y.test\",\"body\":\"Tea\"}""##;
    let typo =
        r##""{\"to\":\"sam@cafe.test\",\"subject\":\"Hi\",\"body\":\"Tea\",\"attachment\":[]}""##;
    let sources = [
        ("gmail", format!("send({mail})")),
        ("gmail", format!("createDraft({mail})")),
        ("gmail", format!("updateDraft(\"d1\", {mail})")),
        ("outlook", format!("send({mail})")),
        ("outlook", format!("createDraft({mail})")),
        ("outlook", format!("updateDraft(\"d1\", {change})")),
        ("gmail", r##"createLabel("Say \"hi\"")"##.into()),
        ("outlook", format!("updateDraft(\"d1\", {mail})")),
        ("gmail", format!("send({bad})")),
        ("outlook", format!("send({line})")),
        ("gmail", format!("createDraft({typo})")),
    ];
    let calls: Vec<_> = sources
        .iter()
        .map(|(module, call)| (*module, call.as_str()))
        .collect();
    let program = office_program(&dir, &calls);
    let changed = r##"{"subject":"Say \"hi\"","body":{"contentType":"text","content":"One\ntwo"},"toRecipients":[{"emailAddress":{"name":"Sam","address":"sam@cafe.test"}}],"ccRecipients":[],"bccRecipients":[],"replyTo":[]}"##;
    for (index, line, kind, body) in [
        (
            0,
            "POST /gmail/v1/users/me/messages/send",
            "application/json",
            format!(r#"{{"raw":"{safe}"}}"#),
        ),
        (
            1,
            "POST /gmail/v1/users/me/drafts",
            "application/json",
            format!(r#"{{"message":{{"raw":"{safe}"}}}}"#),
        ),
        (
            2,
            "PUT /gmail/v1/users/me/drafts/d1",
            "application/json",
            format!(r#"{{"message":{{"raw":"{safe}"}}}}"#),
        ),
        (3, "POST /v1.0/me/sendMail", "text/plain", raw.to_owned()),
        (4, "POST /v1.0/me/messages", "text/plain", raw.to_owned()),
        (
            5,
            "PATCH /v1.0/me/messages/d1",
            "application/json",
            changed.to_owned(),
        ),
        (
            6,
            "POST /gmail/v1/users/me/labels",
            "application/json",
            r#"{"name":"Say \"hi\""}"#.to_owned(),
        ),
    ] {
        let reply = office_run(&program, index, &mock.url, "sample-token");
        assert!(reply.starts_with('='), "{index} {reply}");
        let (method, path, sent, headers) = mock.seen.lock().unwrap().last().unwrap().clone();
        assert_eq!(format!("{method} {path}"), line);
        assert_eq!(headers["content-type"], kind, "{line}");
        assert_eq!(sent, body, "{line}");
    }
    let sent = mock.seen.lock().unwrap().len();
    for (index, reason) in [
        (7, "!Outlook cannot change the attachments or inReplyTo of a draft. Delete it and create a new one"),
        (8, "!write each address as sam@cafe.test or Sam <sam@cafe.test>"),
        (9, "!write the subject on one line"),
        (10, "!write a JSON object with to, subject and body"),
    ] {
        let reply = office_run(&program, index, &mock.url, "sample-token");
        assert!(reply.starts_with(reason), "{index} {reply}");
    }
    assert_eq!(mock.seen.lock().unwrap().len(), sent);
}

#[test]
fn workers_reject_imap_and_accept_gmail() {
    let dir = work("worker");
    fs::write(
        dir.join("main.blasto"),
        "import { listMessages } from \"blasto:imap\";\n@GET(\"/inbox\") function inbox(): string { return listMessages(\"\") ?? \"[]\"; }\nfunction main(): void {}\n",
    )
    .unwrap();
    let built = blasto(
        &dir,
        &["build", "main.blasto", "--emit=worker", "-o", "imap-worker"],
    );
    let imap_error = String::from_utf8_lossy(&built.stderr);
    assert!(!built.status.success(), "{imap_error}");
    assert!(
        imap_error.contains("`blasto:imap` does not support Cloudflare Workers"),
        "{imap_error}"
    );

    fs::write(
        dir.join("gmail.blasto"),
        "import { listMessages } from \"blasto:gmail\";\n@GET(\"/inbox\") function inbox(): string { return listMessages(\"\") ?? \"[]\"; }\nfunction main(): void {}\n",
    )
    .unwrap();
    let checked = blasto(&dir, &["check", "gmail.blasto"]);
    assert!(
        checked.status.success(),
        "{}",
        String::from_utf8_lossy(&checked.stderr)
    );
    let gmail = blasto(
        &dir,
        &[
            "build",
            "gmail.blasto",
            "--emit=worker",
            "-o",
            "gmail-worker",
        ],
    );
    let gmail_error = String::from_utf8_lossy(&gmail.stderr);
    assert!(
        !gmail_error.contains("does not support Cloudflare Workers"),
        "{gmail_error}"
    );
    let wasi = Command::new("rustup")
        .args(["target", "list", "--installed"])
        .output()
        .ok()
        .is_some_and(|output| {
            String::from_utf8_lossy(&output.stdout)
                .lines()
                .any(|line| line.trim() == "wasm32-wasip1")
        });
    if wasi {
        assert!(gmail.status.success(), "{gmail_error}");
    }
}
