//! Exercise the editor protocol over the same pipes an editor uses.
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicUsize, Ordering},
        mpsc::{channel, Receiver},
    },
    time::Duration,
};

struct Server {
    child: Child,
    messages: Receiver<Value>,
}

impl Server {
    fn start() -> Self {
        Self::start_with(&[])
    }

    fn start_with(env: &[(&str, &std::path::Path)]) -> Self {
        let mut command = Command::new(env!("CARGO_BIN_EXE_blasto"));
        command
            .arg("lsp")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped());
        for (key, value) in env {
            command.env(key, value);
        }
        let mut child = command.spawn().unwrap();
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        let (sender, messages) = channel();
        std::thread::spawn(move || loop {
            let mut length = None;
            loop {
                let mut line = String::new();
                if stdout.read_line(&mut line).unwrap() == 0 {
                    return;
                }
                if line == "\r\n" {
                    break;
                }
                if let Some(size) = line.strip_prefix("Content-Length:") {
                    length = Some(size.trim().parse::<usize>().unwrap());
                }
            }
            let mut body = vec![0; length.expect("missing Content-Length")];
            stdout.read_exact(&mut body).unwrap();
            sender.send(serde_json::from_slice(&body).unwrap()).unwrap();
        });
        Self { child, messages }
    }

    fn send(&mut self, message: Value) {
        let body = message.to_string();
        let stdin = self.child.stdin.as_mut().unwrap();
        write!(stdin, "Content-Length: {}\r\n\r\n{body}", body.len()).unwrap();
        stdin.flush().unwrap();
    }

    fn receive(&self) -> Value {
        let message = self.messages.recv_timeout(Duration::from_secs(10)).unwrap();
        assert_eq!(message["jsonrpc"], "2.0");
        message
    }

    fn request(&mut self, id: u32, method: &str, params: Value) -> Value {
        self.send(json!({"jsonrpc":"2.0","id":id,"method":method,"params":params}));
        let reply = self.receive();
        assert_eq!(reply["id"], id, "{reply}");
        assert!(reply.get("result").is_some(), "{reply}");
        reply["result"].clone()
    }

    fn diagnostics(&mut self, method: &str, params: Value) -> Value {
        let uri = params["textDocument"]["uri"].as_str().unwrap();
        self.send(json!({"jsonrpc":"2.0","method":method,"params":params}));
        self.published(uri)
    }

    fn watched(&mut self, changes: Value) {
        self.send(json!({
            "jsonrpc": "2.0",
            "method": "workspace/didChangeWatchedFiles",
            "params": {"changes": changes}
        }));
    }

    fn published(&self, uri: &str) -> Value {
        let message = self.receive();
        assert_eq!(
            message["method"], "textDocument/publishDiagnostics",
            "{message}"
        );
        assert_eq!(message["params"]["uri"], uri);
        message["params"]["diagnostics"].clone()
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[test]
fn editor_marks_the_literal_and_clears_the_error_after_an_edit() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///warning.blasto";
    let sensor = include_str!("../examples/iot-monitor/warning.blasto");
    open_program(&mut server, uri, sensor);
    for (version, (value, problem)) in [
        ("256", "out of range for `u8`"),
        ("-1", "out of range for `u8`"),
        ("'hot'", "found `string`"),
        ("2.0", "found `float`"),
        ("1e2", "found `float`"),
        ("-1.2e-3", "found `float`"),
        ("255", ""),
        ("2", ""),
    ]
    .iter()
    .enumerate()
    {
        let prefix = r#"        const unit = "🌡"; return "#;
        let text = sensor.replace("        return 2;", &format!("{prefix}{value};"));
        let result = server.diagnostics(
            "textDocument/didChange",
            json!({"textDocument":{"uri":uri,"version":version+2},"contentChanges":[{"text":text}]}),
        );
        if problem.is_empty() {
            assert_eq!(result, json!([]), "{value}");
            continue;
        }
        let start = prefix.encode_utf16().count();
        assert_eq!(
            result[0]["range"],
            json!({
                "start":{"line":3,"character":start},
                "end":{"line":3,"character":start+value.encode_utf16().count()}
            }),
            "{value}: {result}"
        );
        assert!(
            result[0]["message"].as_str().unwrap().contains(problem),
            "{value}: {result}"
        );
    }
}

#[test]
fn editor_checks_declared_literal_types_and_exact_integer_limits() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    for (i, (statement, expected)) in [
        ("const n: u64 = 18446744073709551615;", ""),
        (
            "let n: u64 = 18446744073709551616;",
            "out of range for `u64`",
        ),
        ("const n: i64 = -9223372036854775808;", ""),
        (
            "let n: i64 = -9223372036854775809;",
            "out of range for `i64`",
        ),
        ("const n: i8 = - // cold\n    128;", ""),
        ("const n: i8 = - // cold\n    129;", "out of range for `i8`"),
        ("let n: float = 1;", "expected `float`, found `integer`"),
        ("let n: f64 = 1.25E+2;", ""),
        ("const n: boolean = -1;", "found `integer`"),
        ("const n: string = -0.25;", "found `float`"),
        ("const n: string = 'Tea';", ""),
        ("const n: u8 = u8(1);", ""),
        ("const n: u32 = 1 + 2;", ""),
    ]
    .iter()
    .enumerate()
    {
        let uri = format!("file:///item{i}.blasto");
        let text = format!("function main(): void {{ {statement} }}");
        let errors = server.diagnostics(
            "textDocument/didOpen",
            json!({"textDocument":{"uri":uri,"version":1,"text":text}}),
        );
        if expected.is_empty() {
            assert_eq!(errors, json!([]), "{statement}");
        } else {
            assert!(
                errors[0]["message"].as_str().unwrap().contains(expected),
                "{statement}: {errors}"
            );
        }
    }
}

#[test]
fn editor_distinguishes_helper_results_from_arrow_and_rust_returns() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    for (i, (source, expected)) in [
        ("function f(): string { const n = (x: u32): u32 => { return 3; }; return 'ok'; }", ""),
        ("function f(xs: u32[]): string { const flags = xs.map(x => { return true; }); return 'ok'; }", ""),
        ("function f(): string { const n = rust(u32) { let a = || { return 3; }; a() }; return 'ok'; }", ""),
        ("function f(x: Option<u8>): u8 { match (x) { Option.Some(n) => { return n; } Option.None => { return 256; } } }", "out of range for `u8`"),
        ("async function f(): Promise<float> { return 2; }", "expected `float`, found `integer`"),
    ].iter().enumerate() {
        let uri = format!("file:///result{i}.blasto");
        let text = format!("{source}\nfunction main(): void {{}}");
        let errors = server.diagnostics("textDocument/didOpen",
            json!({"textDocument":{"uri":uri,"version":1,"text":text}}));
        if expected.is_empty() {
            assert_eq!(errors, json!([]), "{source}");
        } else {
            assert!(errors[0]["message"].as_str().unwrap().contains(expected), "{source}: {errors}");
        }
    }
}

#[test]
fn editor_resumes_blasto_literal_checks_after_embedded_rust_lifetimes() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///embedded.blasto";
    let source = r###"function read(): u8 {
    const n = rust(u32) { fn inner<'a>(s: &'a str) -> u32 { return 256; } inner("x") };
    rust { let _ = r#" } "#; /* /* } */ */ }
    return 2;
}
function main(): void {}"###;
    open_program(&mut server, uri, source);
    let errors = server.diagnostics(
        "textDocument/didChange",
        json!({"textDocument":{"uri":uri,"version":2},
            "contentChanges":[{"text":source.replace("return 2;", "return 500;")}]}),
    );
    assert_eq!(errors[0]["range"]["start"]["line"], 3, "{errors}");
    assert_eq!(errors[0]["message"], "literal out of range for `u8`");
}

#[test]
fn editor_session_uses_unsaved_buffers() {
    let mut server = Server::start();
    let init = server.request(
        1,
        "initialize",
        json!({"processId":null,"rootUri":null,"capabilities":{}}),
    );
    let caps = &init["capabilities"];
    assert_eq!(caps["hoverProvider"], true);
    assert_eq!(caps["definitionProvider"], true);
    assert!(caps["completionProvider"].is_object());
    let sync = &caps["textDocumentSync"];
    assert_eq!(sync.get("change").unwrap_or(sync), 1);
    server.send(json!({"jsonrpc":"2.0","method":"initialized","params":{}}));

    let uri = "file:///menu.blasto";
    let errors = server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","version":1,
            "text":"function price(): u32 {\n    return \"tea\";\n}"
        }}),
    );
    assert_eq!(errors[0]["range"]["start"]["line"], 1, "{errors}");
    assert_eq!(errors[0]["severity"], 1);
    let message = errors[0]["message"].as_str().unwrap();
    assert!(
        message.contains("u32") && message.contains("string"),
        "{message}"
    );

    let source = r#"import { basename } from "blasto:path";
function menu(): string {
    return basename("café/menu.txt") ?? "none";
}
function main(): void {
    console.log(menu());
}"#;
    let cleared = server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":uri,"version":2},"contentChanges":[{"text":source}]
        }),
    );
    assert_eq!(cleared, json!([]));
    let at = |line: u32, character: u32| json!({"textDocument":{"uri":uri},"position":{ "line":line,"character":character }});
    for (id, character, expected) in [(2, 34, "blasto:path"), (3, 12, "basename")] {
        let completion = server.request(id, "textDocument/completion", at(0, character));
        let items = completion
            .get("items")
            .unwrap_or(&completion)
            .as_array()
            .unwrap();
        if expected == "blasto:path" {
            assert!(items.len() >= 110);
        }
        assert!(
            items.iter().any(|item| item["label"] == expected),
            "missing {expected}"
        );
    }
    let hover = server.request(4, "textDocument/hover", at(2, 14));
    let contents = hover["contents"].to_string();
    assert!(
        contents.contains("basename") && contents.contains("Return the last name in a path."),
        "{contents}"
    );

    let location = server.request(5, "textDocument/definition", at(5, 18));
    let target = location.get(0).unwrap_or(&location);
    assert_eq!(target["uri"], uri, "{location}");
    assert_eq!(target["range"]["start"]["line"], 1);

    let spec = server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":"file:///menu.blastospec","languageId":"blastospec","version":1,
            "text":"{\n  \"name\": }"
        }}),
    );
    assert_eq!(spec[0]["range"]["start"]["line"], 1, "{spec}");
    assert!(!spec[0]["message"].as_str().unwrap().is_empty());
    assert_eq!(
        server.request(
            15,
            "textDocument/documentSymbol",
            json!({
                "textDocument":{"uri":"file:///menu.blastospec"}
            })
        ),
        json!([])
    );
    let update_spec = |version: u32, text: &str| {
        json!({
            "textDocument":{"uri":"file:///menu.blastospec","version":version},
            "contentChanges":[{"text":text}]
        })
    };
    let invalid = server.diagnostics("textDocument/didChange", update_spec(2, "{}"));
    assert_eq!(invalid[0]["source"], "BlastoSpec");
    let valid = server.diagnostics(
        "textDocument/didChange",
        update_spec(3, include_str!("../spec/room.blastospec")),
    );
    assert_eq!(valid, json!([]));
    // A service spec can be larger than 64 KiB.
    let service = server.diagnostics(
        "textDocument/didChange",
        update_spec(4, include_str!("../spec/language.blastospec")),
    );
    assert_eq!(service, json!([]));
    assert_eq!(server.request(6, "shutdown", Value::Null), Value::Null);
    server.send(json!({"jsonrpc":"2.0","method":"exit"}));
    for _ in 0..500 {
        if let Some(status) = server.child.try_wait().unwrap() {
            assert!(status.success(), "{status}");
            return;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    panic!("server did not exit");
}

#[test]
fn editor_handles_local_imports_aliases_and_utf16() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/my%20shop/main.blasto";
    let library = "file:///C:/my%20shop/prices.blasto";
    let open = |uri: &str, text: &str| json!({"textDocument":{"uri":uri,"text":text,"version":1,"languageId":"blasto"}});
    let lib = "/// Price in cents.\nexport function price(): u32 { return 12; }";
    assert_eq!(
        server.diagnostics("textDocument/didOpen", open(library, lib)),
        json!([])
    );
    let text = r#"import { price } from "./prices.blasto";
import { basename as last } from "blasto:path";
/// One order.
interface Order { cents: u32; }
function main(): void {
    console.log("🍎"); console.log(price());
    console.log(last("menu.txt") ?? "none");
}"#;
    assert_eq!(
        server.diagnostics("textDocument/didOpen", open(uri, text)),
        json!([])
    );
    let at = |word: &str| {
        let before = &text[..text.rfind(word).unwrap()];
        json!({"textDocument":{"uri":uri},"position":{"line":before.matches('\n').count(),"character":before.rsplit('\n').next().unwrap().encode_utf16().count()}})
    };
    let location = server.request(2, "textDocument/definition", at("price"));
    assert_eq!(location["uri"], library);
    assert_eq!(location["range"]["start"]["line"], 1);
    for (word, expected) in [
        ("price", "Price in cents."),
        ("Order", "One order."),
        ("last", "basename("),
        ("blasto:path", "Example:"),
    ] {
        let hover = server.request(3, "textDocument/hover", at(word));
        assert!(
            hover["contents"]["value"]
                .as_str()
                .unwrap()
                .contains(expected),
            "{hover}"
        );
    }
    let items = server.request(4, "textDocument/completion", at("last"));
    for label in [
        "last",
        "price",
        "function",
        "Order",
        "Set.keys",
        "Set.union",
        "Set.intersection",
        "Set.difference",
        "Set.symmetricDifference",
        "Set.isSubsetOf",
        "Set.isSupersetOf",
        "Set.isDisjointFrom",
        "Math.max",
        "console.log",
    ] {
        assert!(
            items
                .as_array()
                .unwrap()
                .iter()
                .any(|i| i["label"] == label),
            "missing {label}"
        );
    }
    let errors = server.diagnostics(
        "textDocument/didSave",
        json!({"textDocument":{"uri":uri},"text":"function main(): void {\n  const = ;\n}"}),
    );
    assert_eq!(errors[0]["range"]["start"]["line"], 1, "{errors}");
    assert_eq!(
        server.diagnostics("textDocument/didClose", json!({"textDocument":{"uri":uri}})),
        json!([])
    );
}

#[test]
fn editor_resolves_namespaced_helpers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///cart.blasto";
    let text = concat!(
        "/// Add one.\n",
        "function cart.total(n: u32): u32 { return n + 1; }\n",
        "function cart.tax(n: u32): u32 { return n; }\n",
        "function main(): void { console.log(cart.tax(2)); }\n",
    );
    assert_eq!(
        server.diagnostics(
            "textDocument/didOpen",
            json!({"textDocument":{"uri":uri,"text":text,"version":1,"languageId":"blasto"}})
        ),
        json!([])
    );
    let at = |line: u32, word: &str, source_line: &str| json!({"textDocument":{"uri":uri},"position":{"line":line,"character":source_line.find(word).unwrap()}});
    let hover = server.request(
        2,
        "textDocument/hover",
        at(2, "cart", "function cart.tax(n: u32): u32 { return n; }"),
    );
    assert!(
        hover["contents"]["value"]
            .as_str()
            .unwrap()
            .contains("function cart.tax(n: u32): u32"),
        "{hover}"
    );
    let location = server.request(
        3,
        "textDocument/definition",
        at(
            3,
            "tax",
            "function main(): void { console.log(cart.tax(2)); }",
        ),
    );
    assert_eq!(location["range"]["start"]["line"], 2, "{location}");
    let items = server.request(
        4,
        "textDocument/completion",
        at(
            3,
            "tax",
            "function main(): void { console.log(cart.tax(2)); }",
        ),
    );
    for label in ["cart.total", "cart.tax"] {
        assert!(
            items
                .as_array()
                .unwrap()
                .iter()
                .any(|item| item["label"] == label),
            "missing {label} in {items}"
        );
    }
}

#[test]
fn editor_resolves_an_enum_name_in_a_variant() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///light.blasto";
    let text = concat!(
        "/// Traffic light.\n",
        "enum Light { Red, Green }\n",
        "function main(): void { console.log(Light.Red); }\n",
    );
    assert_eq!(
        server.diagnostics(
            "textDocument/didOpen",
            json!({"textDocument":{"uri":uri,"text":text,"version":1,"languageId":"blasto"}})
        ),
        json!([])
    );
    let at = json!({"textDocument":{"uri":uri},"position":{"line":2,"character":text.lines().nth(2).unwrap().find("Light").unwrap()}});
    let hover = server.request(2, "textDocument/hover", at.clone());
    assert!(
        hover["contents"]["value"]
            .as_str()
            .unwrap()
            .contains("enum Light { Red, Green }"),
        "{hover}"
    );
    let location = server.request(3, "textDocument/definition", at);
    assert_eq!(location["range"]["start"]["line"], 1, "{location}");
}

#[test]
fn editor_resolves_an_imported_enum_name_in_a_variant() {
    let root = std::env::temp_dir().join(format!(
        "blasto-lsp-enum-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&root).unwrap();
    let lights = root.join("lights.blasto");
    let main = root.join("main.blasto");
    let library = "/// Traffic light.\nexport enum Light { Red, Green }\n";
    let text = concat!(
        "import { Light } from \"./lights.blasto\";\n",
        "function main(): void { console.log(Light.Red); }\n",
    );
    fs::write(&lights, library).unwrap();
    fs::write(&main, text).unwrap();
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let open = |path: &Path, source: &str| json!({"textDocument":{"uri":file_uri(path),"text":source,"version":1,"languageId":"blasto"}});
    assert_eq!(
        server.diagnostics("textDocument/didOpen", open(&lights, library)),
        json!([])
    );
    assert_eq!(
        server.diagnostics("textDocument/didOpen", open(&main, text)),
        json!([])
    );
    let at = json!({"textDocument":{"uri":file_uri(&main)},"position":{"line":1,"character":text.lines().nth(1).unwrap().find("Light").unwrap()}});
    let hover = server.request(2, "textDocument/hover", at.clone());
    assert!(
        hover["contents"]["value"]
            .as_str()
            .unwrap()
            .contains("enum Light { Red, Green }"),
        "{hover}"
    );
    let location = server.request(3, "textDocument/definition", at);
    assert!(
        location["uri"]
            .as_str()
            .unwrap()
            .ends_with("/lights.blasto"),
        "{location}"
    );
    let members = on(&file_uri(&main), text, "Red);");
    server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":file_uri(&lights),"version":2},
            "contentChanges":[{"text":"export enum Light { Red, Amber }"}]
        }),
    );
    let items = server.request(4, "textDocument/completion", members.clone());
    assert_eq!(items[1]["label"], "Light.Amber");
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":file_uri(&lights)}}),
    );
    let items = server.request(5, "textDocument/completion", members);
    assert_eq!(items[1]["label"], "Light.Green");
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn editor_keeps_later_names_after_an_incomplete_declaration() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shop.blasto";
    let text = concat!(
        "function (\n",
        "/// Price in cents.\n",
        "function price(): u32 { return 12; }\n",
        "function main(): void { console.log(price()); }\n",
    );
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1,"languageId":"blasto"}}),
    );
    let items = server.request(
        2,
        "textDocument/completion",
        json!({"textDocument":{"uri":uri},"position":{"line":0,"character":0}}),
    );
    for label in ["price", "main"] {
        assert!(
            items
                .as_array()
                .unwrap()
                .iter()
                .any(|item| item["label"] == label),
            "missing {label} in {items}"
        );
    }
    let at = json!({"textDocument":{"uri":uri},"position":{"line":3,"character":text.lines().nth(3).unwrap().find("price").unwrap()}});
    let hover = server.request(3, "textDocument/hover", at.clone());
    assert!(
        hover["contents"]["value"]
            .as_str()
            .unwrap()
            .contains("Price in cents."),
        "{hover}"
    );
    let location = server.request(4, "textDocument/definition", at.clone());
    assert_eq!(location["range"]["start"]["line"], 2, "{location}");
    // A partial declaration is enough for navigation. Never edit by guessing.
    assert_eq!(
        server.request(5, "textDocument/prepareRename", at),
        Value::Null
    );
}

fn file_uri(path: &Path) -> String {
    let mut uri = String::from("file://");
    if !path.to_string_lossy().starts_with('/') {
        uri.push('/');
    }
    for c in path.to_string_lossy().bytes() {
        match c {
            b'\\' => uri.push('/'),
            b'/' | b'-' | b'.' | b'_' | b'~' | b':' => uri.push(c as char),
            _ if c.is_ascii_alphanumeric() => uri.push(c as char),
            _ => uri.push_str(&format!("%{c:02X}")),
        }
    }
    uri
}

struct PackageApp {
    root: PathBuf,
}

impl PackageApp {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let root = std::env::temp_dir().join(format!(
            "blasto-lsp-pkg-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(root.join("app")).unwrap();
        fs::create_dir_all(root.join("cache")).unwrap();
        fs::create_dir_all(root.join("mirror")).unwrap();
        let src = root.join("src");
        fs::create_dir_all(src.join("src")).unwrap();
        fs::write(
            src.join("src/lib.blasto"),
            "export function price(): u32 { return 6; }\nexport interface Quote { cents: u32; }\n",
        )
        .unwrap();
        let git = |args: &[&str]| {
            let output = Command::new("git")
                .current_dir(&src)
                .args(args)
                .env("GIT_AUTHOR_NAME", "Test")
                .env("GIT_AUTHOR_EMAIL", "test@example.test")
                .env("GIT_COMMITTER_NAME", "Test")
                .env("GIT_COMMITTER_EMAIL", "test@example.test")
                .output()
                .unwrap();
            assert!(output.status.success(), "{args:?}: {output:?}");
        };
        git(&["init"]);
        git(&["add", "."]);
        git(&["commit", "-m", "package"]);
        git(&["tag", "v1"]);
        let bare = root.join("mirror/acme/prices.git");
        fs::create_dir_all(bare.parent().unwrap()).unwrap();
        let cloned = Command::new("git")
            .args(["clone", "--bare", "--"])
            .arg(&src)
            .arg(&bare)
            .output()
            .unwrap();
        assert!(cloned.status.success(), "{cloned:?}");
        Self { root }
    }

    fn server(&self) -> Server {
        Server::start_with(&[
            ("BLASTO_PKG_CACHE", &self.root.join("cache")),
            ("BLASTO_PKG_MIRROR", &self.root.join("mirror")),
        ])
    }
}

impl Drop for PackageApp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[test]
fn nested_load_errors_point_to_the_import_that_started_the_lookup() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let main = dir.join("main.blasto");
    let bill = dir.join("bill.blasto");
    fs::write(
        dir.join("tea.blasto"),
        "export function tea(): u32 { return 2; }",
    )
    .unwrap();
    fs::write(
        dir.join("order.blasto"),
        concat!(
            "import { bill } from \"./bill.blasto\";\n",
            "export function total(): u32 { return bill(); }",
        ),
    )
    .unwrap();
    let text = concat!(
        "import { get } from \"blasto:env\";\r\n",
        "import { tea } from \"./tea.blasto\";\r\n",
        "  import { total } from \"./order.blasto\";\r\n",
        "function main(): void { console.log(total() + tea()); }\r\n",
    );
    let broken = concat!(
        "// Next delivery\n\n\n\n",
        "    import { price } from \"pkg:acme/prices@v1\";\n",
        "export function bill(): u32 { return price(); }\n",
    );
    fs::write(&bill, broken).unwrap();
    let mut server = Server::start_with(&[
        ("BLASTO_PKG_OFFLINE", Path::new("1")),
        ("BLASTO_PKG_CACHE", &app.root.join("cache")),
    ]);
    server.request(1, "initialize", json!({}));
    let open = |path: &Path, text: &str| {
        json!({"textDocument":{
            "uri":file_uri(path),"text":text,"version":1,"languageId":"blasto"
        }})
    };
    let errors = server.diagnostics("textDocument/didOpen", open(&main, text));
    let warning = &errors[0];
    assert_eq!(
        warning["range"]["start"],
        json!({"line":2,"character":2}),
        "{errors}"
    );
    let message = warning["message"].as_str().unwrap();
    assert!(
        message.starts_with("bill.blasto:5:5: ") && message.contains("pkg:acme/prices@v1"),
        "{message}"
    );
    let local = server.diagnostics("textDocument/didOpen", open(&bill, broken));
    assert_eq!(local[0]["range"]["start"], json!({"line":4,"character":4}));
    assert!(!local[0]["message"]
        .as_str()
        .unwrap()
        .contains("bill.blasto"));

    // Repair the helper without touching the entry, then discard the unsaved repair.
    let change = |path: &Path, text: &str| {
        json!({
            "textDocument":{"uri":file_uri(path),"version":2},"contentChanges":[{"text":text}]
        })
    };
    let fixed = "export function bill(): u32 { return 6; }";
    assert_eq!(
        server.diagnostics("textDocument/didChange", change(&bill, fixed)),
        json!([])
    );
    assert_eq!(server.published(&file_uri(&main)), json!([]));
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":file_uri(&bill)}}),
    );
    assert_eq!(server.published(&file_uri(&main)), errors);
    assert_eq!(fs::read_to_string(&bill).unwrap(), broken);
    assert!(!dir.join("blasto.lock").exists());
}

#[test]
fn opening_a_missing_helper_refreshes_only_open_importers_with_changed_diagnostics() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    let first = file_uri(&dir.join("first.blasto"));
    let second = file_uri(&dir.join("second.blasto"));
    let price = file_uri(&dir.join("price.blasto"));
    let open = |uri: &str, text: &str| json!({"textDocument":{"uri":uri,"text":text,"version":1,"languageId":"blasto"}});
    let entry = "import { price } from \"./price.blasto\";\nfunction main(): void { console.log(price()); }";
    let fixed = "export function price(): u32 { return 6; }";
    for uri in [&second, &first] {
        let errors = server.diagnostics("textDocument/didOpen", open(uri, entry));
        assert!(errors[0]["message"]
            .as_str()
            .unwrap()
            .contains("cannot load price.blasto"));
    }
    assert_eq!(
        server.diagnostics("textDocument/didOpen", open(&price, fixed)),
        json!([])
    );
    assert_eq!(server.published(&first), json!([]));
    assert_eq!(server.published(&second), json!([]));
    // No duplicate publication on save, and closing an importer drops its subscription.
    server.diagnostics(
        "textDocument/didSave",
        json!({"textDocument":{"uri":price},"text":fixed}),
    );
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":first}}),
    );
    let broken = "export function price(): u32 { return ; }";
    server.diagnostics(
        "textDocument/didSave",
        json!({"textDocument":{"uri":price},"text":broken}),
    );
    let errors = server.published(&second);
    assert!(
        errors[0]["message"]
            .as_str()
            .unwrap()
            .contains("price.blasto"),
        "{errors}"
    );
    server.request(2, "shutdown", Value::Null);
}

#[test]
fn disk_events_refresh_each_affected_importer_once_in_uri_order() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    let first = file_uri(&dir.join("first.blasto"));
    let second = file_uri(&dir.join("second.blasto"));
    let price = dir.join("price.blasto");
    let price_uri = file_uri(&price);
    let order = dir.join("order.blasto");
    fs::write(
        &order,
        concat!(
            "import { price } from \"./price.blasto\";\n",
            "export function total(): u32 { return price(); }",
        ),
    )
    .unwrap();
    let entry = "import { total } from \"./order.blasto\";\nfunction main(): void { console.log(total()); }";
    for uri in [&second, &first] {
        let errors = server.diagnostics(
            "textDocument/didOpen",
            json!({
                "textDocument":{"uri":uri,"text":entry,"version":1,"languageId":"blasto"}
            }),
        );
        assert!(errors[0]["message"]
            .as_str()
            .unwrap()
            .contains("price.blasto"));
    }
    let fixed = "export function price(): u32 { return 6; }";
    fs::write(&price, fixed).unwrap();
    // An unrelated event must not pick up the unannounced repair.
    server.watched(json!([
        {"uri":file_uri(&dir.join("other.blasto")),"type":1},
        {"uri":price_uri,"type":0}, {"type":2}, {"uri":"untitled:price.blasto","type":1}
    ]));
    server.request(
        2,
        "textDocument/documentSymbol",
        json!({"textDocument":{"uri":first}}),
    );
    let edit = json!({"uri":price_uri,"type":2});
    server.watched(json!([{"uri":price_uri,"type":1},edit,edit,
        {"uri":file_uri(&order),"type":2}]));
    for uri in [&first, &second] {
        assert_eq!(server.published(uri), json!([]));
    }
    server.watched(json!([edit]));
    // Wait until the unchanged check finishes before writing a different file.
    server.request(
        3,
        "textDocument/documentSymbol",
        json!({"textDocument":{"uri":first}}),
    );
    fs::write(&price, "export function price(): u32 { return ; }").unwrap();
    server.watched(json!([edit]));
    for uri in [&first, &second] {
        let errors = server.published(uri);
        assert!(
            errors[0]["message"]
                .as_str()
                .unwrap()
                .contains("price.blasto"),
            "{errors}"
        );
    }
    fs::write(&price, fixed).unwrap();
    server.watched(json!([edit]));
    for uri in [&first, &second] {
        assert_eq!(server.published(uri), json!([]));
    }
    // The open buffer still supplies the helper after a disk deletion.
    open_program(&mut server, &price_uri, fixed);
    fs::remove_file(&price).unwrap();
    let deleted = json!([{"uri":price_uri,"type":3}]);
    server.watched(deleted.clone());
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":price_uri}}),
    );
    for uri in [&first, &second] {
        let errors = server.published(uri);
        assert!(errors[0]["message"]
            .as_str()
            .unwrap()
            .contains("cannot load price.blasto"));
    }
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":first}}),
    );
    fs::write(&price, fixed).unwrap();
    server.watched(json!([{"uri":price_uri,"type":1}]));
    assert_eq!(server.published(&second), json!([]));
    fs::remove_file(&price).unwrap();
    server.watched(deleted);
    assert!(!server.published(&second).as_array().unwrap().is_empty());
    server.request(4, "shutdown", Value::Null);
}

#[test]
fn refreshing_an_importer_does_not_fetch_a_newly_reachable_package() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let main = file_uri(&dir.join("main.blasto"));
    let fee = file_uri(&dir.join("fee.blasto"));
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    let source = concat!(
        "import { fee } from \"./fee.blasto\";\n",
        "import { price } from \"pkg:acme/prices@v1\";\n",
        "function main(): void { console.log(price() + fee()); }"
    );
    let errors = server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":main,"text":source,"version":1,"languageId":"blasto"}}),
    );
    assert!(errors[0]["message"]
        .as_str()
        .unwrap()
        .contains("cannot load fee.blasto"));
    open_program(
        &mut server,
        &fee,
        "export function fee(): u32 { return 2; }",
    );
    let errors = server.published(&main);
    assert!(
        errors[0]["message"]
            .as_str()
            .unwrap()
            .contains("not in the lockfile"),
        "{errors}"
    );
    assert!(!dir.join("blasto.lock").exists());
    assert_eq!(fs::read_dir(app.root.join("cache")).unwrap().count(), 0);
    server.diagnostics("textDocument/didClose", json!({"textDocument":{"uri":fee}}));
    assert!(server.published(&main)[0]["message"]
        .as_str()
        .unwrap()
        .contains("cannot load fee.blasto"));
    fs::write(
        dir.join("fee.blasto"),
        "export function fee(): u32 { return 2; }",
    )
    .unwrap();
    server.watched(json!([{"uri":fee,"type":1}]));
    assert_eq!(server.published(&main), errors);
    assert!(!dir.join("blasto.lock").exists());
    assert_eq!(fs::read_dir(app.root.join("cache")).unwrap().count(), 0);
}

#[test]
fn an_unsaved_syntax_error_in_a_shared_file_marks_its_first_import() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    for name in ["first", "second"] {
        fs::write(dir.join(format!("{name}.blasto")), format!(
            "import {{ price }} from \"./price.blasto\";\nexport function {name}(): u32 {{ return price(); }}\n"
        )).unwrap();
    }
    let open = |name: &str, text: &str| {
        json!({"textDocument":{
            "uri":file_uri(&dir.join(name)),"text":text,"version":1,"languageId":"blasto"
        }})
    };
    let broken = "export function price(): u32 {\n    const = 6;\n    return 6;\n}\n";
    let local = server.diagnostics("textDocument/didOpen", open("price.blasto", broken));
    assert_eq!(local[0]["range"]["start"]["line"], 1, "{local}");
    let text = concat!(
        "// Compare both prices\n",
        "   import { first } from \"./first.blasto\";\n",
        "import { second } from \"./second.blasto\";\n",
        "function main(): void { console.log(first() + second()); }",
    );
    let errors = server.diagnostics("textDocument/didOpen", open("main.blasto", text));
    assert_eq!(
        errors[0]["range"]["start"],
        json!({"line":1,"character":3}),
        "{errors}"
    );
    let message = errors[0]["message"].as_str().unwrap();
    assert!(message.starts_with("price.blasto:2:"), "{message}");
    assert!(
        message.ends_with(local[0]["message"].as_str().unwrap()),
        "{message}"
    );
}

#[test]
fn editor_loads_a_package_imported_by_a_local_dependency() {
    let app = PackageApp::new();
    let main = app.root.join("app/main.blasto");
    let prices = app.root.join("app/prices.blasto");
    fs::write(
        &prices,
        "import { price } from \"pkg:acme/prices@v1\";\nexport function total(): u32 { return price(); }\n",
    )
    .unwrap();
    let text = "import { total } from \"./prices.blasto\";\nfunction main(): void { console.log(total()); }\n";
    fs::write(&main, text).unwrap();
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    let open = |path: &Path, text: &str| json!({"textDocument":{"uri":file_uri(path),"text":text,"version":1,"languageId":"blasto"}});
    assert_eq!(
        server.diagnostics(
            "textDocument/didOpen",
            open(&prices, &fs::read_to_string(&prices).unwrap())
        ),
        json!([])
    );
    let errors = server.diagnostics("textDocument/didOpen", open(&main, text));
    assert_eq!(errors, json!([]), "{errors}");
}

#[test]
fn editor_keeps_an_unsaved_local_dependency_beside_a_package() {
    let app = PackageApp::new();
    let main = app.root.join("app/main.blasto");
    let prices = app.root.join("app/prices.blasto");
    fs::write(
        &prices,
        "export function total(): u32 { return \"old\"; }\n",
    )
    .unwrap();
    let main_text = "import { price } from \"pkg:acme/prices@v1\";\nimport { total } from \"./prices.blasto\";\nfunction main(): void { console.log(price() + total()); }\n";
    fs::write(&main, main_text).unwrap();
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    let unsaved = "export function total(): u32 { return 1; }\n";
    assert_eq!(
        server.diagnostics(
            "textDocument/didOpen",
            json!({"textDocument":{"uri":file_uri(&prices),"text":unsaved,"version":1,"languageId":"blasto"}})
        ),
        json!([])
    );
    let errors = server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":file_uri(&main),"text":main_text,"version":1,"languageId":"blasto"}}),
    );
    assert_eq!(errors, json!([]), "{errors}");
}

#[test]
fn editor_follows_a_package_import() {
    let app = PackageApp::new();
    let main = app.root.join("app/main.blasto");
    let text = "import { price } from \"pkg:acme/prices@v1\";\nfunction main(): void { console.log(price()); }\n";
    fs::write(&main, text).unwrap();
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    assert_eq!(
        server.diagnostics(
            "textDocument/didOpen",
            json!({"textDocument":{"uri":file_uri(&main),"text":text,"version":1,"languageId":"blasto"}})
        ),
        json!([])
    );
    let at = |line: u32, word: &str| {
        let source = text.lines().nth(line as usize).unwrap();
        json!({"textDocument":{"uri":file_uri(&main)},"position":{"line":line,"character":source.rfind(word).unwrap()}})
    };
    let hover = server.request(2, "textDocument/hover", at(1, "price"));
    assert!(
        hover["contents"]["value"]
            .as_str()
            .unwrap()
            .contains("function price(): u32"),
        "{hover}"
    );
    let location = server.request(3, "textDocument/definition", at(1, "price"));
    assert_eq!(location["range"]["start"]["line"], 0, "{location}");
    assert!(
        location["uri"]
            .as_str()
            .unwrap()
            .ends_with("/src/lib.blasto"),
        "{location}"
    );
    let items = server.request(
        4,
        "textDocument/completion",
        json!({"textDocument":{"uri":file_uri(&main)},"position":{"line":0,"character":9}}),
    );
    assert!(
        items
            .as_array()
            .unwrap()
            .iter()
            .any(|item| item["label"] == "price"),
        "{items}"
    );
}

fn open_program(server: &mut Server, uri: &str, text: &str) {
    let diagnostics = server.diagnostics(
        "textDocument/didOpen",
        json!({
            "textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}
        }),
    );
    assert_eq!(diagnostics, json!([]));
}

fn on(uri: &str, text: &str, token: &str) -> Value {
    let prefix = text.split_once(token).unwrap().0;
    json!({"textDocument":{"uri":uri},"position":{
        "line":prefix.matches('\n').count(),
        "character":prefix.rsplit('\n').next().unwrap().encode_utf16().count()
    },"context":{"includeDeclaration":true}})
}

#[test]
fn references_and_rename_use_only_bound_function_sites() {
    let mut server = Server::start();
    let init = server.request(
        1,
        "initialize",
        json!({"capabilities":{
            "workspace":{"workspaceEdit":{"documentChanges":true}},
            "textDocument":{"rename":{"prepareSupport":true}}
        }}),
    );
    assert_eq!(init["capabilities"]["referencesProvider"], true);
    assert_eq!(
        init["capabilities"]["renameProvider"]["prepareProvider"],
        true
    );
    let uri = "file:///C:/my%20shop/main.blasto";
    open_program(&mut server, uri, "function main(): void {}");
    let text = concat!(
        "interface Order { price: u32; }\r\n",
        "function price(n: u32): u32 { return n; }\r\n",
        "test.each(0, 3, i => price(i) === i);\r\n",
        "function shadow(price: (x: u32) => u32, n: u32): u32 { return price(n); }\r\n",
        "function main(): void {\r\n",
        "  const order: Order = { price: 2 }; // price(0)\r\n",
        "  console.log(\"🍎 price(8)\"); console.log(price(order.price));\r\n",
        "  const list = [1, 2].map(price);\r\n",
        "  console.log(shadow(price, 3));\r\n",
        "}\r\n"
    );
    let messages = server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":uri,"version":7},"contentChanges":[{"text":text}]
        }),
    );
    assert_eq!(messages, json!([]));
    let mut at = on(uri, text, "price(order");
    let references = server.request(2, "textDocument/references", at.clone());
    let rows: Vec<_> = references
        .as_array()
        .unwrap()
        .iter()
        .map(|loc| loc["range"]["start"]["line"].as_u64().unwrap())
        .collect();
    assert_eq!(rows, [1, 2, 6, 7, 8], "{references}");
    assert_eq!(references[2]["range"]["start"], at["position"]);
    let prep = server.request(3, "textDocument/prepareRename", at.clone());
    assert_eq!(prep["placeholder"], "price");
    assert_eq!(prep["range"], references[2]["range"]);
    at["newName"] = json!("amount");
    let edits = server.request(4, "textDocument/rename", at);
    let change = &edits["documentChanges"][0];
    assert_eq!(change["textDocument"], json!({"uri":uri,"version":7}));
    assert_eq!(change["edits"].as_array().unwrap().len(), rows.len());
    for (i, edit) in change["edits"].as_array().unwrap().iter().enumerate() {
        assert_eq!(edit["range"], references[i]["range"]);
        assert_eq!(edit["newText"], "amount");
        assert_eq!(
            edit["range"]["end"]["character"].as_u64().unwrap(),
            edit["range"]["start"]["character"].as_u64().unwrap() + 5
        );
    }
    // The callback parameter shadows the helper. Only its two sites change.
    let mut callback = on(uri, text, "price(n);");
    callback["newName"] = json!("calculate");
    let edits = server.request(6, "textDocument/rename", callback);
    let change = &edits["documentChanges"][0];
    assert_eq!(change["textDocument"], json!({"uri":uri,"version":7}));
    let edits = change["edits"].as_array().unwrap();
    assert_eq!(edits.len(), 2);
    for (edit, token) in edits.iter().zip(["price: (x:", "price(n);"]) {
        assert_eq!(edit["range"]["start"], on(uri, text, token)["position"]);
        assert_eq!(edit["newText"], "calculate");
    }
    for token in [
        "price: u32",
        "x: u32",
        "price(0)",
        "price(8)",
        "price));",
        "main()",
    ] {
        assert_eq!(
            server.request(5, "textDocument/prepareRename", on(uri, text, token)),
            Value::Null,
            "{token}"
        );
    }
}

#[test]
fn references_follow_the_selected_import_across_open_files() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let library = "file:///C:/shop/helper.blasto";
    let original = "export function fee(): u32 { return 2; }";
    open_program(&mut server, library, original);
    let program =
        "import { fee } from \"./helper.blasto\";\nfunction main(): void { console.log(fee()); }";
    let first = "file:///C:/shop/a.blasto";
    let second = "file:///C:/shop/b.blasto";
    open_program(&mut server, first, program);
    open_program(&mut server, second, program);
    open_program(&mut server, "file:///C:/other/helper.blasto", original);
    open_program(&mut server, "file:///C:/other/a.blasto", program);
    for (uri, text) in [(first, program), (library, original)] {
        let mut at = on(uri, text, "fee");
        let refs = server.request(2, "textDocument/references", at.clone());
        let mut files: Vec<_> = refs
            .as_array()
            .unwrap()
            .iter()
            .map(|x| x["uri"].as_str().unwrap())
            .collect();
        files.sort_unstable();
        assert_eq!(files, [first, first, second, second, library]);
        assert_eq!(
            server.request(3, "textDocument/prepareRename", at.clone()),
            Value::Null
        );
        at["newName"] = json!("rate");
        assert_eq!(server.request(4, "textDocument/rename", at), Value::Null);
    }
    server.diagnostics(
        "textDocument/didClose",
        json!({"textDocument":{"uri":second}}),
    );
    let mut call = on(first, program, "fee()");
    call["context"]["includeDeclaration"] = json!(false);
    let refs = server.request(5, "textDocument/references", call);
    assert_eq!(refs.as_array().unwrap().len(), 2, "{refs}");
    assert_eq!(refs[0]["range"]["start"]["line"], 0);
    assert_eq!(refs[1]["range"]["start"]["line"], 1);
}

#[test]
fn rename_checks_scope_before_returning_any_edits() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    assert_eq!(init["capabilities"]["renameProvider"], true);
    let uri = "file:///C:/shop/main.blasto";
    let text = concat!(
        "import { add } from \"./library.blasto\";\n",
        "/// test(rate() === 2);\nfunction rate(): u32 { return 2; }\n",
        "function cart.total(): u32 { return add(rate()); }\n",
        "@GET(\"/price\", \"cents\") function publicPrice(): u32 { return cart.total(); }\n",
        "function show(): void { console.log(cart.total()); }\n",
        "function main(): void { const value = 3; show(); }"
    );
    open_program(&mut server, "file:///C:/shop/library.blasto", "function privateName(): u32 { return 1; } export function add(n: u32): u32 { return n + 1; }");
    open_program(&mut server, uri, text);
    for word in ["rate():", "cart.total", "add(rate", "publicPrice()"] {
        assert_eq!(
            server.request(2, "textDocument/prepareRename", on(uri, text, word)),
            Value::Null
        );
    }
    let dotted = server.request(3, "textDocument/references", on(uri, text, "total());"));
    assert_eq!(dotted.as_array().unwrap().len(), 3);
    let mut at = on(uri, text, "show();");
    for name in [
        "",
        "1bad",
        "🐈",
        "new.name",
        "if",
        "main",
        "u32",
        "rate",
        "value",
        "privateName",
        "add",
    ] {
        at["newName"] = json!(name);
        server.send(json!({"jsonrpc":"2.0","id":4,"method":"textDocument/rename","params":at}));
        let error = server.receive();
        assert_eq!(error["error"]["code"], -32803, "{name}: {error}");
        assert!(error.get("result").is_none());
    }
    at["newName"] = json!("displayPrice");
    let edit = server.request(5, "textDocument/rename", at);
    let changes = &edit["changes"][uri];
    assert_eq!(changes.as_array().unwrap().len(), 2);
    assert_eq!(changes[0]["newText"], "displayPrice");
    assert_eq!(
        changes[1]["range"]["start"],
        on(uri, text, "show();")["position"]
    );
}

#[test]
fn editor_formatting_uses_unsaved_text_and_utf16_end_position() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({"capabilities":{}}));
    assert_eq!(init["capabilities"]["documentFormattingProvider"], true);
    let uri = "file:///tmp/seating.blasto";
    let text = "function main(): void {\nconsole.log(3);   \n} // 🎉";
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    for (id, spaces, expected) in [(2, true, "  "), (3, false, "\t")] {
        let edits = server.request(
            id,
            "textDocument/formatting",
            json!({"textDocument":{"uri":uri},"options":{"insertSpaces":spaces,"tabSize":2}}),
        );
        assert_eq!(edits.as_array().unwrap().len(), 1);
        assert_eq!(edits[0]["range"]["end"], json!({"line":2,"character":7}));
        assert_eq!(
            edits[0]["newText"],
            format!("function main(): void {{\n{expected}console.log(3);\n}} // 🎉")
        );
    }
    server.diagnostics("textDocument/didChange",json!({"textDocument":{"uri":uri,"version":2},"contentChanges":[{"text":"function main(): void {\n"}]}));
    assert_eq!(
        server.request(
            4,
            "textDocument/formatting",
            json!({"textDocument":{"uri":uri}})
        ),
        json!([])
    );
}

#[test]
fn references_follow_unopened_imports_once_and_prefer_unsaved_text() {
    let app = PackageApp::new();
    let root = app.root.join("app");
    let fee = root.join("fee.blasto");
    let total = root.join("total.blasto");
    let library = "export function fee(): u32 { return 2; }\nexport function more(): u32 { return fee() + 1; }";
    let middle = concat!(
        "import { fee } from \"./fee.blasto\";\r\n",
        "export function total(): u32 { const s = \"🍵\"; return fee(); }"
    );
    let entry = "import { total } from \"./total.blasto\";\nfunction main(): void { console.log(total()); }";
    fs::write(&fee, library).unwrap();
    fs::write(&total, middle).unwrap();
    fs::write(root.join("unused.blasto"), middle).unwrap();
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    for name in ["a.blasto", "b.blasto"] {
        open_program(&mut server, &file_uri(&root.join(name)), entry);
    }
    let uri = file_uri(&fee);
    open_program(&mut server, &uri, library);
    let mut query = on(&uri, library, "fee()");
    let sites = server.request(2, "textDocument/references", query.clone());
    let sites = sites.as_array().unwrap();
    assert_eq!(sites.len(), 4, "{sites:?}");
    let expected = on(&file_uri(&total), middle, "fee()")["position"].clone();
    assert!(sites
        .iter()
        .any(|site| site["uri"] == file_uri(&total) && site["range"]["start"] == expected));
    assert!(sites
        .iter()
        .all(|s| s["uri"] == uri || s["uri"] == file_uri(&total)));

    let edited = middle.replace("return fee();", "return fee() + fee();");
    open_program(&mut server, &file_uri(&total), &edited);
    query["context"]["includeDeclaration"] = json!(false);
    let sites = server.request(3, "textDocument/references", query);
    let sites = sites.as_array().unwrap();
    assert_eq!(sites.len(), 4, "{sites:?}");
    assert_eq!(
        sites
            .iter()
            .filter(|s| s["uri"] == file_uri(&total))
            .count(),
        3
    );

    // The declaration and calls inside the imported file also work when closed.
    server.diagnostics("textDocument/didClose", json!({"textDocument":{"uri":uri}}));
    let sites = server.request(
        4,
        "textDocument/references",
        on(&file_uri(&total), &edited, "fee"),
    );
    let sites = sites.as_array().unwrap();
    assert_eq!(sites.len(), 5, "{sites:?}");
    assert_eq!(sites.iter().filter(|s| s["uri"] == uri).count(), 2);
}

#[test]
fn searching_other_projects_does_not_fetch_a_missing_package_pin() {
    let app = PackageApp::new();
    let main = app.root.join("app/main.blasto");
    let uri = file_uri(&main);
    let source = "import { price } from \"pkg:acme/prices@v1\";\nfunction main(): void { console.log(price()); }";
    fs::write(&main, source).unwrap();
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    open_program(&mut server, &uri, source);
    let cached = server.request(2, "textDocument/references", on(&uri, source, "price()"));
    assert_eq!(cached.as_array().unwrap().len(), 3, "{cached}");
    let lock = app.root.join("app/blasto.lock");
    fs::rename(&lock, lock.with_extension("saved")).unwrap();
    let other = file_uri(&app.root.join("fee.blasto"));
    let fee = "export function fee(): u32 { return 2; }";
    open_program(&mut server, &other, fee);
    let refs = server.request(3, "textDocument/references", on(&other, fee, "fee"));
    assert_eq!(refs.as_array().unwrap().len(), 1, "{refs}");
    assert!(!lock.exists(), "reference lookup wrote a package lockfile");
}

#[test]
fn editor_completes_after_a_dot_without_repeating_the_receiver() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    let uri = "file:///numbered.blasto";
    let text = concat!(
        "enum Ticket { Group(size: u32, cents: u32), Cancelled }\r\n",
        "function cart.tax(n: u32): u32 { return n; }\r\n",
        "function main(): void {\r\n",
        "    console.log(\"🍵\", Ticket.Grxx);\r\n",
        "    console.log(Math.);\r\n",
        "    console.log(cart.ta);\r\n",
        "    console.log(Result.);\r\n",
        "}\r\n"
    );
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut complete = |line: usize, typed: &str| {
        let segment = text.lines().nth(line).unwrap();
        let before = &segment[..segment.find(typed).unwrap() + typed.len()];
        let character = before.encode_utf16().count();
        let reply = server.request(
            2,
            "textDocument/completion",
            json!({
                "textDocument":{"uri":uri},"position":{"line":line,"character":character}
            }),
        );
        reply.as_array().unwrap().clone()
    };
    let variants = complete(3, "Ticket.Gr");
    let group = variants
        .iter()
        .find(|item| item["label"] == "Ticket.Group")
        .expect("offer the payload variant after an emoji");
    let start = "    console.log(\"🍵\", Ticket.".encode_utf16().count();
    assert_eq!(group["filterText"], "Group");
    assert_eq!(group["kind"], 20);
    assert_eq!(
        group["textEdit"],
        json!({"newText":"Group","range":{
            "start":{"line":3,"character":start},"end":{"line":3,"character":start + 4}
        }})
    );
    assert!(group["detail"]
        .as_str()
        .unwrap()
        .contains("size: u32, cents: u32"));
    assert_eq!(variants.len(), 2, "{variants:?}");
    assert!(variants.iter().any(|v| v["label"] == "Ticket.Cancelled"));
    let math = complete(4, "Math.");
    assert!(math
        .iter()
        .all(|m| m["label"].as_str().unwrap().starts_with("Math.")));
    assert!(math
        .iter()
        .any(|m| m["label"] == "Math.max" && m["textEdit"]["newText"] == "max"));
    let cart = complete(5, "cart.ta");
    assert_eq!(cart.len(), 1);
    assert_eq!(cart[0]["textEdit"]["newText"], "tax");
    let result = complete(6, "Result.");
    assert_eq!(result.len(), 2);
    assert!(result.iter().any(|r| r["label"] == "Result.Err"));
    assert!(
        init["capabilities"]["completionProvider"]["triggerCharacters"]
            .as_array()
            .unwrap()
            .iter()
            .any(|v| v == ".")
    );
}

#[test]
fn member_completion_does_not_restore_a_missing_package_pin() {
    let app = PackageApp::new();
    let uri = file_uri(&app.root.join("app/main.blasto"));
    let text = r#"import { price } from "pkg:acme/prices@v1";
function main(): void { console.log(price.); }"#;
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let lock = app.root.join("app/blasto.lock");
    fs::rename(&lock, lock.with_extension("saved")).unwrap();
    let items = server.request(2, "textDocument/completion", on(&uri, text, ");"));
    assert_eq!(items, json!([]));
    assert!(!lock.exists(), "completion wrote a package lockfile");
}

#[test]
fn editor_distinguishes_choice_names_from_values_and_literals() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///choices.blasto";
    let text = r#"type Payment = Cash | Card;
enum Result { Approved, Declined }
interface Option { price: u32; }
function main(): void {
    Payment.
    Result.
    Option.
    // Math.
    console.log(1.
    console.log("Math.
    process.stdout.
}
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut members = |line: usize| {
        let col = text.lines().nth(line).unwrap().len();
        let items = server.request(
            2,
            "textDocument/completion",
            json!({
                "textDocument":{"uri":uri},"position":{"line":line,"character":col}
            }),
        );
        items
            .as_array()
            .unwrap()
            .iter()
            .map(|i| i["textEdit"]["newText"].clone())
            .collect::<Vec<_>>()
    };
    assert_eq!(members(4), [json!("Cash"), json!("Card")]);
    assert_eq!(members(5), [json!("Approved"), json!("Declined")]);
    for line in 6..=9 {
        assert!(
            members(line).is_empty(),
            "unexpected suggestion at line {line}"
        );
    }
    assert_eq!(members(10), [json!("write")]);
}

#[test]
fn editor_looks_up_members_inside_interpolation_only() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///receipt.blasto";
    let text = r#"interface Order { cents: u32; }
function receipt(order: Order): string {
    return `🍎 order.cents plain. \${order.cents} literal ${order.cents}¢
        // ${order.cents} per apple ${choose("}", // }
            order.cents)} end`;
}
function nested(order: Order): string {
    return `One ${`nested ${order.cents} here`} two ${order.cents} there`;
}
function choose(label: string, cents: u32): u32 { return cents; }
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for suffix in [
        "cents}¢",
        "cents} per",
        "cents)}",
        "cents} here",
        "cents} there",
    ] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items[0]["detail"], "cents: u32", "{suffix}");
        assert_eq!(items[0]["textEdit"]["range"]["start"], pos["position"]);
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], "cents: u32", "{suffix}");
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(
            def["range"]["start"],
            on(uri, text, "cents: u32")["position"]
        );
    }
    for suffix in ["cents plain", "cents} literal"] {
        let pos = on(uri, text, suffix);
        assert_eq!(
            server.request(5, "textDocument/completion", pos.clone()),
            json!([])
        );
        assert!(server
            .request(6, "textDocument/hover", pos.clone())
            .is_null());
        assert!(server.request(7, "textDocument/definition", pos).is_null());
    }
}

#[test]
fn editor_completes_a_partial_member_before_the_closing_brace() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///label.blasto";
    let text = r#"interface Order { cents: u32; }
function show(order: Order): string {
    return `Total ${order.} each ${order.ce} and ${order.`;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    for suffix in ["} each", "ce} and", "`;"] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items[0]["textEdit"]["newText"], "cents");
        let range = &items[0]["textEdit"]["range"];
        assert_eq!(range["start"], pos["position"]);
        let width = if suffix == "ce} and" { 2 } else { 0 };
        assert_eq!(
            range["end"]["character"],
            pos["position"]["character"].as_u64().unwrap() + width
        );
    }
}

#[test]
fn editor_offers_string_methods_on_the_drink_search() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///menu-search.blasto";
    let text = include_str!("../examples/menu-search.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "trim()");
    let reply = server.request(2, "textDocument/completion", pos.clone());
    let items = reply.as_array().unwrap();
    assert_eq!(items.len(), 27);
    for (name, detail, kind) in [
        ("length", "length: u32", 10),
        ("trim", "trim(): string", 2),
        ("bytes", "bytes(): i64", 2),
        ("replaceAll", "replaceAll(string, string): string", 2),
        ("split", "split(string): string[]", 2),
        ("indexOf", "indexOf(string): u32", 2),
        ("lastIndexOf", "lastIndexOf(string): u32", 2),
    ] {
        let item = items.iter().find(|i| i["label"] == name).unwrap();
        assert_eq!(item["kind"], kind);
        assert_eq!(item["detail"], detail);
        assert_eq!(item["textEdit"]["newText"], name);
        assert_eq!(item["textEdit"]["range"]["start"], pos["position"]);
        if matches!(name, "indexOf" | "lastIndexOf") {
            assert!(item["documentation"].as_str().unwrap().contains("??"));
        }
    }
    let help = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(help["contents"]["kind"], "plaintext");
    assert!(help["contents"]["value"]
        .as_str()
        .unwrap()
        .starts_with("trim(): string\n\nRemove spaces"));
    assert!(server.request(4, "textDocument/definition", pos).is_null());
}

#[test]
fn string_members_follow_scope_and_replace_only_the_partial_name() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///term.blasto";
    let text = r#"function drink(): string { return "Tea"; }
function title.trim(): u32 { return 1; }
function main(): void {
    const title = "Tea";
    title.trim();
    if (true) { const title = 3; title.hidden; }
    console.log("🍵", title.tri);
    const word: string = " tea ";
    word.first;
    const other = drink();
    other.second;
    const same = "Tea" === "Tea";
    same.comparison;
    const count = "Tea".length;
    count.number;
    order.title.nested;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    let hidden = server.request(2, "textDocument/completion", on(uri, text, "hidden;"));
    assert_eq!(hidden.as_array().unwrap().len(), 1);
    assert_eq!(hidden[0]["label"], "title.trim");
    for site in ["comparison;", "number;", "nested;"] {
        let result = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(result, json!([]), "{site}");
    }
    for site in ["tri)", "first;", "second;"] {
        let pos = on(uri, text, site);
        let result = server.request(3, "textDocument/completion", pos.clone());
        let items = result.as_array().unwrap();
        let edit = &items.iter().find(|i| i["label"] == "trimEnd").unwrap()["textEdit"];
        assert_eq!(edit["newText"], "trimEnd");
        assert_eq!(edit["range"]["start"], pos["position"]);
        if site == "tri)" {
            assert_eq!(
                edit["range"]["end"],
                on(uri, text, ");\n    const word")["position"]
            );
            assert_eq!(
                items.iter().filter(|i| i["filterText"] == "trim").count(),
                1
            );
        }
    }
    let help = server.request(4, "textDocument/hover", on(uri, text, "trim();"));
    assert!(help["contents"]["value"]
        .as_str()
        .unwrap()
        .contains("function title.trim"));
}

#[test]
fn editor_completes_the_packing_list_and_explains_set_comparisons() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///bag.blasto";
    let text = include_str!("../examples/pack-a-bag.blasto");
    open_program(&mut server, uri, text);
    for name in ["isSubsetOf", "isDisjointFrom"] {
        let pos = on(uri, text, name);
        let items = server.request(2, "textDocument/completion", pos.clone());
        let items = items.as_array().unwrap();
        assert_eq!(items.len(), 16);
        let item = items.iter().find(|i| i["label"] == name).unwrap();
        assert_eq!(item["textEdit"]["newText"], name);
        assert_eq!(item["textEdit"]["range"]["start"], pos["position"]);
        assert_eq!(item["detail"], format!("{name}(Set<string>): boolean"));
        assert_eq!(item["kind"], 2);
        let help = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(help["range"], item["textEdit"]["range"]);
        assert_eq!(help["contents"]["kind"], "plaintext");
        assert_eq!(
            help["contents"]["value"],
            format!(
                "{}\n\n{}",
                item["detail"].as_str().unwrap(),
                item["documentation"].as_str().unwrap()
            )
        );
        assert!(server.request(4, "textDocument/definition", pos).is_null());
    }
}

#[test]
fn editor_explains_both_bindings_in_the_seat_labels() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///seat-labels.blasto";
    let text = include_str!("../examples/seat-labels.blasto");
    open_program(&mut server, uri, text);
    let help = server.request(2, "textDocument/hover", on(uri, text, "entries()"));
    let hint = help["contents"]["value"].as_str().unwrap();
    assert!(hint.starts_with("entries() for pairs of string and string"));
    assert!(hint.contains("Both names start with that value."));
}

#[test]
fn editor_shows_the_guest_list_type_for_set_keys() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///guest-list.blasto";
    let text = include_str!("../examples/guest-list.blasto");
    open_program(&mut server, uri, text);
    let help = server.request(2, "textDocument/hover", on(uri, text, "keys()"));
    assert_eq!(
        help["contents"]["value"],
        "keys(): string[]\n\nCopy the distinct values into a sorted list, just like values()."
    );
}

#[test]
fn editor_explains_the_set_returned_by_a_class_list_operation() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///class-lists.blasto";
    let text = include_str!("../examples/class-lists.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "difference");
    let help = server.request(2, "textDocument/hover", pos);
    assert_eq!(
        help["contents"]["value"],
        "difference(Set<string>): Set<string>\n\nReturn a new set with the values only in this set."
    );
}

#[test]
fn editor_limits_set_changes_to_locals_and_restores_the_outer_binding() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///sets.blasto";
    let text = r#"function list(n: u32): Set<u8> { return new Set<u8>(); }
function read(bag: Set<string>): void {
    bag.before;
    if (true) {
        const bag = list(Math.max(1, 2));
        bag.local;
    }
    bag.after;
    const marked: Set<u32> = new Set();
    marked.size;
    const words = new Set(["Tea", "Water"]);
    console.log("🍵", words.haxx);
    const fresh = new Set<string>();
    fresh.
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for (site, ty, mutable) in [
        ("before;", "string", false),
        ("after;", "string", false),
        ("local;", "u8", true),
        ("size;", "u32", true),
        ("xx);", "T", true),
        ("fresh.\n", "string", true),
    ] {
        let mut pos = on(uri, text, site);
        if site == "fresh.\n" {
            pos["position"]["character"] = json!("    fresh.".len());
        }
        let reply = server.request(2, "textDocument/completion", pos);
        let items = reply.as_array().unwrap();
        assert_eq!(items.len(), if mutable { 16 } else { 13 }, "{site} {reply}");
        for name in ["clear", "add", "delete"] {
            assert_eq!(items.iter().any(|i| i["label"] == name), mutable, "{site}");
        }
        for property in ["size", "length"] {
            let item = items.iter().find(|i| i["label"] == property).unwrap();
            assert_eq!(item["kind"], 10);
            assert_eq!(item["detail"], format!("{property}: u32"));
        }
        for method in ["keys", "values"] {
            let item = items.iter().find(|i| i["label"] == method).unwrap();
            assert_eq!(item["detail"], format!("{method}(): {ty}[]"));
        }
        let pairs = items.iter().find(|i| i["label"] == "entries").unwrap();
        assert_eq!(
            pairs["detail"],
            format!("entries() for pairs of {ty} and {ty}")
        );
        for method in ["union", "intersection", "difference", "symmetricDifference"] {
            let item = items.iter().find(|i| i["label"] == method).unwrap();
            assert_eq!(item["detail"], format!("{method}(Set<{ty}>): Set<{ty}>"));
        }
        let has = items.iter().find(|i| i["label"] == "has").unwrap();
        assert_eq!(has["detail"], format!("has({ty}): boolean"));
        if site == "xx);" {
            let start = on(uri, text, "haxx")["position"].clone();
            let end = on(uri, text, ");\n    const fresh")["position"].clone();
            assert_eq!(
                has["textEdit"],
                json!({"range":{"start":start,"end":end},"newText":"has"})
            );
        }
    }
}

#[test]
fn set_inputs_named_like_catalog_types_only_offer_read_operations() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///names.blasto";
    let text = r#"function read(Set: Set<string>, Map: Set<u32>, array: Set<u8>): void {
    console.log(Set.size);
    console.log(Map.length);
    console.log(array.values().length);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for site in ["size);", "length);", "values()"] {
        let reply = server.request(2, "textDocument/completion", on(uri, text, site));
        let items = reply.as_array().unwrap();
        assert_eq!(items.len(), 13, "{site} {reply}");
        assert!(items.iter().any(|i| i["label"] == "isSubsetOf"));
        assert!(items
            .iter()
            .all(|i| i["label"] != "add" && i["label"] != "delete"));
    }
}

#[test]
fn editor_keeps_dotted_helpers_and_skips_ambiguous_set_receivers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///scope.blasto";
    let text = r#"function bag.has(n: u32): u32 { return n; }
function size(): boolean { return false; }
function load(): Set<string> { return new Set<string>(); }
function main(): void {
    const bag = new Set(["Tea"]);
    bag.has(1);
    bag.size;
    const other = new Set<u32>();
    if (true) { const other = 2; other.hidden; }
    other.visible;
    const rows = new Set(["Tea"]).values();
    rows.chained;
    const load = (n: u32): u32 => n;
    const amount = load(1);
    amount.shadow;
    order.other.nested;
    for (const other of rows) other.item;
    rows.map(other => other.callback);
    const many: Set<string>[] = [];
    many.list;
}
function testScope(): void { other.closed; }"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for site in [
        "hidden;",
        "chained;",
        "shadow;",
        "nested;",
        "item;",
        "callback)",
        "list;",
        "closed;",
    ] {
        let reply = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(reply, json!([]), "{site}");
    }
    let visible = server.request(3, "textDocument/completion", on(uri, text, "visible;"));
    assert_eq!(visible.as_array().unwrap().len(), 16);
    let pos = on(uri, text, "has(1)");
    let reply = server.request(4, "textDocument/completion", pos.clone());
    let names = reply
        .as_array()
        .unwrap()
        .iter()
        .filter(|i| i["filterText"] == "has")
        .collect::<Vec<_>>();
    assert_eq!(names.len(), 1);
    assert_eq!(names[0]["label"], "bag.has");
    let help = server.request(5, "textDocument/hover", pos);
    assert!(help["contents"]["value"]
        .as_str()
        .unwrap()
        .contains("function bag.has"));
    let size = server.request(6, "textDocument/hover", on(uri, text, "size;"));
    assert!(size["contents"]["value"]
        .as_str()
        .unwrap()
        .starts_with("size: u32"));
}

#[test]
fn editor_explains_both_seat_searches() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///available-rows.blasto";
    let text = include_str!("../examples/available-rows.blasto");
    open_program(&mut server, uri, text);
    for method in ["findIndex", "findLastIndex"] {
        let pos = on(uri, text, method);
        let reply = server.request(2, "textDocument/completion", pos.clone());
        let items = reply.as_array().unwrap();
        let found = items.iter().find(|i| i["label"] == method).unwrap();
        let detail = format!("{method}((item: u32) => boolean): u32");
        assert_eq!(found["detail"], detail);
        let doc = found["documentation"].as_str().unwrap();
        assert!(doc.contains("??") && doc.contains("if binding"));
        let help = server.request(3, "textDocument/hover", pos);
        assert_eq!(
            help["contents"],
            json!({"kind":"plaintext","value":format!("{detail}\n\n{doc}")})
        );
        assert_eq!(help["range"], found["textEdit"]["range"]);
    }
}

#[test]
fn list_members_follow_the_visible_item_type() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///lists.blasto";
    let text = r#"function labels(n: u8): string[] { return []; }
function show(rows: i64[], flags: Map<string, boolean>): void {
    rows.before;
    if (true) {
        const rows = labels(Math.max(1, 2));
        console.log("🍵", rows.joxx);
    }
    rows.after;
    const saved = flags.values();
    saved.read;
    const seats: u32[] = [];
    seats.
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for (site, ty) in [
        ("before;", "i64"),
        ("xx);", "string"),
        ("after;", "i64"),
        ("read;", "boolean"),
        ("seats.\n", "u32"),
    ] {
        let mut pos = on(uri, text, site);
        if site == "seats.\n" {
            pos["position"]["character"] = json!("    seats.".len());
        }
        let reply = server.request(2, "textDocument/completion", pos);
        let items = reply.as_array().unwrap();
        assert_eq!(
            items.len(),
            if ty == "string" { 29 } else { 28 },
            "{site} {reply}"
        );
        assert!(!items
            .iter()
            .any(|i| matches!(i["label"].as_str(), Some("size" | "clear"))));
        let item = |name: &str| items.iter().find(|i| i["label"] == name).unwrap();
        assert_eq!(item("length")["kind"], 10);
        assert_eq!(item("length")["detail"], "length: u32");
        assert_eq!(item("chunk")["detail"], format!("chunk(u32): {ty}[][]"));
        assert_eq!(item("with")["detail"], format!("with(i64, {ty}): {ty}[]"));
        assert_eq!(
            item("lastIndexOf")["detail"],
            format!("lastIndexOf({ty}): u32")
        );
        assert_eq!(
            item("filter")["detail"],
            format!("filter((item: {ty}) => boolean): {ty}[]")
        );
        assert_eq!(
            item("reduce")["detail"],
            format!("reduce((total: U, item: {ty}) => U, U): U")
        );
        assert_eq!(
            item("zip")["detail"],
            format!("zip(U[], (first: {ty}, second: U) => V): V[]")
        );
        assert_eq!(
            item("entries")["detail"],
            format!("entries() for pairs of u32 and {ty}")
        );
        assert!(item("parallelMap")["documentation"]
            .as_str()
            .unwrap()
            .contains("Native host CLI only"));
        assert_eq!(items.iter().any(|i| i["label"] == "join"), ty == "string");
        if ty == "string" {
            let start = on(uri, text, "joxx")["position"].clone();
            let end = on(uri, text, ");\n    }")["position"].clone();
            assert_eq!(
                item("join")["textEdit"],
                json!({"newText":"join","range":{"start":start,"end":end}})
            );
        }
    }
}

#[test]
fn list_members_skip_unknown_types_and_preserve_dotted_helpers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///names.blasto";
    let text = r#"interface Row { seats: u8; }
function seats.map(x: u8): u8 { return x; }
function show(rows: Row[], nested: u8[][], seats: u8[], names: string[]): void {
    rows.records;
    nested.outer;
    seats.map(1);
    const copy = names.slice(0, 1);
    copy.unknown;
    const plain = [1, 2];
    plain.untyped;
    if (true) { const names = 1; names.hidden; }
    box.names.field;
    for (const names of seats) names.inner;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for site in [
        "records;", "outer;", "unknown;", "untyped;", "hidden;", "field;", "inner;",
    ] {
        let reply = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(reply, json!([]), "{site}");
    }
    let pos = on(uri, text, "map(1)");
    let reply = server.request(2, "textDocument/completion", pos.clone());
    let labels = reply
        .as_array()
        .unwrap()
        .iter()
        .filter(|i| i["filterText"] == "map")
        .map(|i| &i["label"])
        .collect::<Vec<_>>();
    assert_eq!(labels, [&json!("seats.map")]);
    let help = server.request(3, "textDocument/hover", pos);
    assert!(help["contents"]["value"]
        .as_str()
        .unwrap()
        .contains("function seats.map"));
}

#[test]
fn editor_completes_tea_orders_and_explains_pair_loops() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///tea-orders.blasto";
    let text = include_str!("../examples/tea-orders.blasto");
    open_program(&mut server, uri, text);
    for (name, detail) in [
        ("set", "set(string, u32): void"),
        ("entries", "entries() for pairs of string and u32"),
    ] {
        let pos = on(uri, text, &format!("{name}("));
        let reply = server.request(2, "textDocument/completion", pos.clone());
        let items = reply.as_array().unwrap();
        assert_eq!(items.len(), 11);
        let item = items.iter().find(|i| i["label"] == name).unwrap();
        assert_eq!(item["detail"], detail);
        assert_eq!(item["textEdit"]["newText"], name);
        assert_eq!(item["textEdit"]["range"]["start"], pos["position"]);
        let help = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(help["range"], item["textEdit"]["range"]);
        assert_eq!(help["contents"]["kind"], "plaintext");
        let hint = help["contents"]["value"].as_str().unwrap();
        assert!(hint.starts_with(detail));
        if name == "entries" {
            assert!(hint.contains("for (const [key, value] of orders.entries())"));
        }
        assert!(server.request(4, "textDocument/definition", pos).is_null());
    }

    let uri = "file:///first-price.blasto";
    let text = include_str!("../examples/first-price.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "getOrInsert(");
    let help = server.request(5, "textDocument/hover", pos);
    let hint = help["contents"]["value"].as_str().unwrap();
    assert!(hint.starts_with("getOrInsert(string, u32): u32"));
    assert!(hint.contains("Both arguments run on every call"));
}

#[test]
fn map_members_use_the_visible_key_and_value_types() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///orders.blasto";
    let text = r#"interface TicketKV { guests: u32; }
function rates(): Map<u8, u32> { return new Map<u8, u32>(); }
function read(Map: Map<string, TicketKV>): void {
    Map.before;
    if (true) {
        const Map = rates();
        Map.local;
    }
    Map.after;
    const saved: Map<boolean, string> = new Map();
    console.log("🍵", saved.gext);
    const fresh = new Map<u32, boolean>();
    fresh.
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for (site, key, value, mutable) in [
        ("before;", "string", "TicketKV", false),
        ("after;", "string", "TicketKV", false),
        ("local;", "u8", "u32", true),
        ("xt);", "boolean", "string", true),
        ("fresh.\n", "u32", "boolean", true),
    ] {
        let mut pos = on(uri, text, site);
        if site == "fresh.\n" {
            pos["position"]["character"] = json!("    fresh.".len());
        }
        let reply = server.request(2, "textDocument/completion", pos);
        let items = reply.as_array().unwrap();
        assert_eq!(items.len(), if mutable { 11 } else { 7 }, "{site} {reply}");
        for name in ["set", "clear", "delete", "getOrInsert"] {
            assert_eq!(items.iter().any(|i| i["label"] == name), mutable);
        }
        let item = |name: &str| items.iter().find(|i| i["label"] == name).unwrap();
        assert_eq!(item("keys")["detail"], format!("keys(): {key}[]"));
        assert_eq!(item("values")["detail"], format!("values(): {value}[]"));
        assert_eq!(item("get")["detail"], format!("get({key}): {value}"));
        if mutable {
            assert_eq!(
                item("getOrInsert")["detail"],
                format!("getOrInsert({key}, {value}): {value}")
            );
        }
        assert!(item("get")["documentation"]
            .as_str()
            .unwrap()
            .contains("??"));
        if site == "xt);" {
            let start = on(uri, text, "gext")["position"].clone();
            let end = on(uri, text, ");\n    const fresh")["position"].clone();
            assert_eq!(
                item("get")["textEdit"],
                json!({"newText":"get","range":{"start":start,"end":end}})
            );
        }
    }
}

#[test]
fn map_completions_skip_chains_and_preserve_dotted_helpers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///maps.blasto";
    let text = r#"function orders.get(x: u8): u8 { return x; }
function main(): void {
    const orders = new Map<string, u8>();
    orders.get(1);
    if (true) { const orders = 1; orders.hidden; }
    const names = new Map<string, u8>().keys();
    names.list;
    const nested = new Map<string, u8[]>();
    nested.unsupported;
    box.orders.field;
    for (const orders of names) orders.item;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    // Shadowing the map leaves the explicitly declared helper available.
    for site in ["hidden;", "item;"] {
        let reply = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(reply.as_array().unwrap().len(), 1, "{site}");
        assert_eq!(reply[0]["label"], "orders.get");
    }
    for site in ["list;", "unsupported;", "field;"] {
        let reply = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(reply, json!([]), "{site}");
    }
    let pos = on(uri, text, "get(1)");
    let reply = server.request(3, "textDocument/completion", pos.clone());
    let matches: Vec<_> = reply
        .as_array()
        .unwrap()
        .iter()
        .filter(|i| i["filterText"] == "get")
        .collect();
    assert_eq!(matches.len(), 1);
    assert_eq!(matches[0]["label"], "orders.get");
    let help = server.request(4, "textDocument/hover", pos);
    assert!(help["contents"]["value"]
        .as_str()
        .unwrap()
        .contains("function orders.get"));
}

#[test]
fn editor_finds_both_market_order_fields() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///prices.blasto";
    let text = include_str!("../examples/market/prices.blasto");
    open_program(&mut server, uri, text);
    for name in ["unitCents", "quantity"] {
        let pos = on(uri, text, &format!("{name})"));
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 2);
        let item = items
            .as_array()
            .unwrap()
            .iter()
            .find(|f| f["label"] == name)
            .unwrap();
        assert_eq!(item["textEdit"]["newText"], name);
        assert_eq!(item["textEdit"]["range"]["start"], pos["position"]);
        assert_eq!(item["kind"], 5);
        let definition = server.request(3, "textDocument/definition", pos.clone());
        assert_eq!(definition["uri"], uri);
        assert_eq!(
            definition["range"]["start"],
            on(uri, text, name)["position"]
        );
        let help = server.request(4, "textDocument/hover", pos);
        assert_eq!(
            help["contents"],
            json!({"kind":"plaintext","value":format!("{name}: u16")})
        );
    }
}

#[test]
fn editor_prefers_the_unsaved_interface_for_a_typed_local() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/my%20shop/main.blasto";
    let library = "file:///C:/my%20shop/orders.blasto";
    let lib = "/// 🍏\r\nexport interface Order { note?: string; seat: u32 | null; }\r\n";
    open_program(&mut server, library, lib);
    let text = r#"import { Order } from "./orders.blasto";
function note(): u32 { return 2; }
function main(): void {
    const order: Order = { seat: null };
    console.log("🍐", order.nox);
    console.log(order.note);
    console.log(order.missing);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let items = server.request(2, "textDocument/completion", on(uri, text, "x);"));
    assert_eq!(items[0]["detail"], "note?: string");
    assert_eq!(items[1]["detail"], "seat: u32 | null");
    assert_eq!(
        items[0]["textEdit"],
        json!({"newText":"note","range":{
            "start":on(uri,text,"nox")["position"], "end":on(uri,text,");\n    console.log(order.note")["position"]
        }})
    );
    let def = server.request(3, "textDocument/definition", on(uri, text, "note);"));
    assert_eq!(def["uri"], library);
    assert_eq!(def["range"]["start"], on(library, lib, "note")["position"]);
    assert!(server
        .request(4, "textDocument/hover", on(uri, text, "missing"))
        .is_null());
}

#[test]
fn editor_does_not_reuse_a_record_binding_outside_its_scope() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///scopes.blasto";
    let text = r#"interface Order { units: u16; }
interface Price { cents: u32; }
function order.units(): u16 { return 3; }
function print(order: Order): void {
    if (true) { const order: Price = { cents: 10 }; order.inside; }
    order.outside;
    console.log(order.units());
    [1, 2].map(order => order.arrow);
}
function later(): void { order.later; }
function list(order: Order[]): void { order.array; }
function generic<Order>(order: Order): void { order.generic; }
function shadow(order: Order): void { const order = 2; order.local; }
function loop(order: Order): void { for (const [i, order] of rows.entries()) { order.row; } }
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(
            2,
            "textDocument/completion",
            on(uri, text, &format!("{suffix};")),
        );
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["label"].clone())
            .collect::<Vec<_>>()
    };
    assert_eq!(fields("inside"), [json!("cents")]);
    assert_eq!(fields("outside"), [json!("units")]);
    for name in ["arrow)", "later", "array", "generic", "local", "row"] {
        assert!(fields(name).is_empty(), "{name}");
    }
    let help = server.request(3, "textDocument/hover", on(uri, text, "units());"));
    assert_eq!(help["contents"]["value"], "function order.units(): u16");
}

#[test]
fn editor_uses_only_cached_pins_for_imported_fields() {
    let app = PackageApp::new();
    let uri = file_uri(&app.root.join("app/main.blasto"));
    let text = r#"import { Quote } from "pkg:acme/prices@v1";
function show(quote: Quote): void { console.log(quote.cents); }
function main(): void { show({ cents: 5 }); }"#;
    let mut server = app.server();
    server.request(1, "initialize", json!({}));
    open_program(&mut server, &uri, text);
    let pos = on(&uri, text, "cents);");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items[0]["detail"], "cents: u32");
    let location = server.request(3, "textDocument/definition", pos.clone());
    assert!(location["uri"]
        .as_str()
        .unwrap()
        .ends_with("/src/lib.blasto"));
    assert_eq!(location["range"]["start"]["line"], 1);
    let lock = app.root.join("app/blasto.lock");
    fs::rename(&lock, lock.with_extension("saved")).unwrap();
    let items = server.request(4, "textDocument/completion", pos);
    assert_eq!(items, json!([]));
    assert!(!lock.exists());
}

#[test]
fn editor_offers_only_the_required_price_field() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///priced.blasto";
    let text = include_str!("../examples/priced.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "cents * 2");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items.as_array().unwrap().len(), 1);
    assert_eq!(items[0]["label"], "cents");
    assert_eq!(items[0]["kind"], 5);
    assert_eq!(items[0]["detail"], "cents: u32");
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], "cents: u32");
    assert_eq!(hover["range"], items[0]["textEdit"]["range"]);
    let def = server.request(4, "textDocument/definition", pos);
    assert_eq!(def["uri"], uri);
    assert_eq!(
        def["range"]["start"],
        on(uri, text, "cents: u32")["position"]
    );
}

#[test]
fn editor_follows_a_required_price_list() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///order-subtotal.blasto";
    let text = include_str!("../examples/order-subtotal.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "prices;");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items.as_array().unwrap().len(), 1);
    assert_eq!(items[0]["detail"], "prices: u32[]");
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], "prices: u32[]");
    let def = server.request(4, "textDocument/definition", pos);
    assert_eq!(def["uri"], uri);
    assert_eq!(
        def["range"]["start"],
        on(uri, text, "prices: u32[]")["position"]
    );
}

#[test]
fn editor_finds_the_imported_bound_of_a_loop_or_callback_item() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///menu/cart.blasto";
    let prices = "file:///menu/prices.blasto";
    let fields = "/// 🍵\r\nexport interface Priced { cents: u32; }";
    open_program(&mut server, prices, fields);
    let text = r#"import { Priced } from "./prices.blasto";
function total<T extends Priced>(orders: T[]): u32 {
    let sum: u32 = 0;
    for (const order of orders) {
        sum += order.cents;
    }
    const fees = orders.map(entry => entry.cents);
    return sum + fees[0];
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for site in ["cents;", "cents)"] {
        let pos = on(uri, text, site);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items[0]["detail"], "cents: u32");
        let def = server.request(3, "textDocument/definition", pos);
        assert_eq!(def["uri"], prices);
        assert_eq!(
            def["range"]["start"],
            on(prices, fields, "cents")["position"]
        );
    }
}

#[test]
fn editor_keeps_interface_requirements_in_their_scope() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///partial.blasto";
    let text = r#"interface Priced { cents: u32; }
interface Named { title: string; }
interface Optional { name?: string; }
interface Grid { entries: u32[][]; }
interface Box<V> { code: string; }
function read<A extends Priced, B extends Named>(item: A, other: B, rows: A[]): u32 {
    if (true) { const item: Named = other; item.inner; }
    other.right;
    rows.list;
    const row = rows[0];
    row.indexed;
    const note = `🍵 ${item.cex}`;
    return item.outer;
}
function unknown<T>(item: T): void { item.bare; }
function missing<T extends Absent>(item: T): void { item.missing; }
function optional<T extends Optional>(item: T): void { item.optional; }
function grid<T extends Grid>(item: T): void { item.grid; }
function boxed<T extends Box>(item: T): void { item.generic; }"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    let mut complete = |site| server.request(2, "textDocument/completion", on(uri, text, site));
    for site in ["inner;", "right;"] {
        assert_eq!(complete(site)[0]["detail"], "title: string", "{site}");
    }
    for site in ["outer;", "indexed;"] {
        assert_eq!(complete(site)[0]["detail"], "cents: u32", "{site}");
    }
    assert_eq!(
        complete("x}`")[0]["textEdit"],
        json!({"newText":"cents","range":{
        "start":on(uri,text,"cex")["position"],"end":on(uri,text,"}`")["position"]}})
    );
    for site in [
        "bare;",
        "list;",
        "missing;",
        "optional;",
        "grid;",
        "generic;",
    ] {
        assert_eq!(complete(site), json!([]), "{site}");
    }
}

#[test]
fn editor_follows_a_bound_method_to_its_trait() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///parcels.blasto";
    let text = include_str!("../examples/parcel-rates.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "quote(weights);");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items.as_array().unwrap().len(), 1);
    let item = &items[0];
    assert_eq!(item["kind"], 2);
    assert_eq!(item["label"], "quote");
    assert_eq!(item["textEdit"]["newText"], "quote");
    assert_eq!(item["textEdit"]["range"]["start"], pos["position"]);
    assert_eq!(item["detail"], "quote(weights: u32[]): u32");
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], item["detail"]);
    assert_eq!(hover["range"], item["textEdit"]["range"]);
    let target = server.request(4, "textDocument/definition", pos);
    assert_eq!(target["uri"], uri);
    assert_eq!(
        target["range"],
        json!({"start":{"line":1,"character":4},"end":{"line":1,"character":9}})
    );
}

#[test]
fn references_link_the_trait_to_its_implementations_and_calls() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    assert_eq!(init["capabilities"]["implementationProvider"], true);
    let uri = "file:///parcels.blasto";
    let text = include_str!("../examples/parcel-rates.blasto").replace(
        "    console.log(shippingFee(pickup, parcels));",
        "    console.log(\"📦\"); console.log(Pickup.quote(pickup, parcels));",
    );
    open_program(&mut server, uri, &text);
    let sites = [
        "quote(weights: u32[]):",
        "quote(item: Pickup",
        "quote(item: Delivery",
        "quote(weights);",
        "quote(pickup, parcels)",
    ];
    let locations: Vec<_> = sites
        .iter()
        .map(|marker| {
            let start = on(uri, &text, marker)["position"].clone();
            let end =
                json!({"line":start["line"],"character":start["character"].as_u64().unwrap()+5});
            json!({"uri":uri,"range":{"start":start,"end":end}})
        })
        .collect();
    for (i, marker) in sites.iter().enumerate() {
        let mut query = on(uri, &text, marker);
        assert_eq!(
            server.request(6, "textDocument/implementation", query.clone()),
            if i == 0 || i == 3 {
                json!(locations[1..3])
            } else {
                Value::Null
            },
            "{marker}"
        );
        assert_eq!(
            server.request(2, "textDocument/references", query.clone()),
            json!(locations),
            "{marker}"
        );
        query["context"]["includeDeclaration"] = json!(false);
        assert_eq!(
            server.request(3, "textDocument/references", query.clone()),
            json!(locations[3..]),
            "{marker}"
        );
        assert_eq!(
            server.request(4, "textDocument/prepareRename", query),
            Value::Null
        );
    }
    // Selecting the qualifier still looks up just this dotted helper.
    let pickup = on(uri, &text, "Pickup.quote(");
    let found = server.request(5, "textDocument/references", pickup);
    assert_eq!(found.as_array().unwrap().len(), 2);
}

#[test]
fn trait_names_link_only_their_bounds_and_implementing_interfaces() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///quotes.blasto";
    let text = concat!(
        "trait Shipping { quote(): u32; }\r\n",
        "trait Sale { quote(): u32; }\r\n",
        "interface Pickup implements Shipping { fee: u32; }\r\n",
        "interface Courier implements // 📦\r\n",
        "    Shipping { rate: u32; }\r\n",
        "function Pickup.quote(item: Pickup): u32 { return item.fee; }\r\n",
        "function Courier.quote(item: Courier): u32 { return item.rate; }\r\n",
        "function bill<T extends Shipping>(item: T): u32 { return item.quote(); }\r\n",
        "function main(): void { console.log(\"Shipping\"); }\r\n"
    );
    open_program(&mut server, uri, text);
    let location = |marker: &str, name: &str| {
        let start = on(uri, text, marker)["position"].clone();
        let end = json!({"line":start["line"],"character":start["character"].as_u64().unwrap()+name.len() as u64});
        json!({"uri":uri,"range":{"start":start,"end":end}})
    };
    let markers = [
        "Shipping { quote",
        "Shipping { fee",
        "Shipping { rate",
        "Shipping>",
    ];
    let refs = markers.map(|marker| location(marker, "Shipping"));
    let targets = [
        location("Pickup implements", "Pickup"),
        location("Courier implements", "Courier"),
    ];
    for marker in markers {
        let mut query = on(uri, text, marker);
        assert_eq!(
            server.request(2, "textDocument/definition", query.clone()),
            refs[0]
        );
        assert_eq!(
            server.request(3, "textDocument/implementation", query.clone()),
            json!(targets)
        );
        assert_eq!(
            server.request(4, "textDocument/references", query.clone()),
            json!(refs)
        );
        query["context"]["includeDeclaration"] = json!(false);
        assert_eq!(
            server.request(5, "textDocument/references", query.clone()),
            json!(refs[1..])
        );
        assert_eq!(
            server.request(6, "textDocument/prepareRename", query),
            Value::Null
        );
    }
    assert_eq!(
        server.request(7, "textDocument/implementation", on(uri, text, "Sale")),
        json!([])
    );
    assert_eq!(
        server.request(8, "textDocument/references", on(uri, text, "Shipping\"")),
        Value::Null
    );
}

#[test]
fn references_distinguish_trait_bounds_and_shadowed_receivers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///quotes.blasto";
    let text = r#"trait Shipping { quote(): u32; }
trait Tax { quote(): u32; }
function item.quote(): u32 { return 12; }
function cost<T extends Shipping>(item: T): u32 {
    if (true) {
        const item: u32 = 1;
        const cost = item.quote();
    }
    return item.quote();
}
function tax<T extends Tax>(item: T): u32 { return item.quote(); }
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for (marker, expected) in [
        ("quote();\n}", [0, 8]),
        ("quote(); }", [1, 10]),
        ("quote();\n    }", [2, 6]),
    ] {
        let targets = server.request(3, "textDocument/implementation", on(uri, text, marker));
        // Neither trait has an implementation. The shadowed call is a plain helper.
        assert_eq!(
            targets,
            if expected[0] == 2 {
                Value::Null
            } else {
                json!([])
            }
        );
        let found = server.request(2, "textDocument/references", on(uri, text, marker));
        let rows: Vec<_> = found
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v["range"]["start"]["line"].as_u64().unwrap())
            .collect();
        assert_eq!(rows, expected, "{marker}");
    }
}

#[test]
fn editor_shows_the_whole_nested_trait_result() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shipping.blasto";
    let text = include_str!("../examples/shipping-quote.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "quote(boxes))");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(
        items[0]["detail"],
        "quote(boxes: u32): Result<Option<u32>, string>"
    );
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], items[0]["detail"]);
    let target = server.request(4, "textDocument/definition", pos);
    assert_eq!(target["range"]["start"], json!({"line":1,"character":4}));
}

#[test]
fn editor_keeps_nested_trait_inputs_in_completion_and_hover() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///price-tag.blasto";
    let text = include_str!("../examples/price-tag.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "label(price);");
    let result = hint(&mut server, uri, text, "tag.label(");
    assert_eq!(
        result["signatures"][0]["parameters"],
        json!([{"label":"price: Result<Option<u32>, string>"}])
    );
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(
        items[0]["detail"],
        "label(price: Result<Option<u32>, string>): string"
    );
    assert_eq!(result["signatures"][0]["label"], items[0]["detail"]);
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], items[0]["detail"]);
    let target = server.request(4, "textDocument/definition", pos);
    assert_eq!(target["range"]["start"], json!({"line":1,"character":4}));
}

#[test]
fn editor_keeps_list_brackets_in_a_trait_result() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///fees.blasto";
    let text = include_str!("../examples/parcel-fees.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "fees(weights);");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items[0]["detail"], "fees(weights: u32[]): u32[]");
    let hover = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(hover["contents"]["value"], items[0]["detail"]);
    let target = server.request(4, "textDocument/definition", pos);
    assert_eq!(target["range"]["start"], json!({"line":1,"character":4}));
}

#[test]
fn editor_restores_a_trait_method_after_a_shadowed_call() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///scope.blasto";
    let text = r#"trait Shipping {
    label(zone: string, rush: boolean): string;
    quote(boxes: u32): u32;
}
function item.quote(text: string): string { return text; }
function bill<T extends Shipping>(item: T): u32 {
    if (true) {
        const item: u32 = 1;
        const tea = item.quote("tea");
    }
    return item.quote(2);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    let local = on(uri, text, "quote(\"tea\")");
    assert_eq!(
        hint(&mut server, uri, text, "tea = item.quote("),
        Value::Null
    );
    assert_eq!(
        hint(&mut server, uri, text, "return item.quote(")["signatures"][0]["label"],
        "quote(boxes: u32): u32"
    );
    let hover = server.request(2, "textDocument/hover", local);
    assert_eq!(
        hover["contents"]["value"],
        "function item.quote(text: string): string"
    );
    let outer = on(uri, text, "quote(2)");
    let items = server.request(3, "textDocument/completion", outer.clone());
    assert_eq!(items.as_array().unwrap().len(), 2);
    assert_eq!(
        items[0]["detail"],
        "label(zone: string, rush: boolean): string"
    );
    assert_eq!(items[1]["detail"], "quote(boxes: u32): u32");
    let target = server.request(4, "textDocument/definition", outer);
    assert_eq!(
        target["range"]["start"],
        on(uri, text, "quote(boxes")["position"]
    );
}

#[test]
fn editor_keeps_trait_methods_on_the_direct_parameter_only() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///draft.blasto";
    let text = r#"trait Shipping { quote(): u32; }
function bill<X, T extends Shipping>(item: T, other: X, list: T[]): u32 {
    const copy = item;
    copy.local;
    other.unbound;
    list.many;
    box.item.nested;
    for (const item of list) { item.row; }
    list.map(item => item.callback);
    const note = `🚲 ${item.qux}`;
    return item. // unfinished
"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"languageId":"blasto","text":text,"version":1}}),
    );
    for site in [
        "local;",
        "unbound;",
        "many;",
        "nested;",
        "row;",
        "callback)",
    ] {
        let items = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(items, json!([]), "{site}");
    }
    let partial = server.request(3, "textDocument/completion", on(uri, text, "x}`"));
    assert_eq!(
        partial[0]["textEdit"],
        json!({"newText":"quote","range":{
        "start":on(uri,text,"qux")["position"],"end":on(uri,text,"}`")["position"]}})
    );
    let end = server.request(
        4,
        "textDocument/completion",
        on(uri, text, " // unfinished"),
    );
    assert_eq!(end[0]["detail"], "quote(): u32");
}

#[test]
fn editor_keeps_the_receiver_type_of_a_trait_method() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shipping.blasto";
    let text = include_str!("../examples/shipping.blasto");
    open_program(&mut server, uri, text);
    for (name, suffix) in [("fee", "fee;"), ("boxes", "boxes *")] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items[0]["label"], name);
        let help = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(help["contents"]["value"], format!("{name}: u32"));
        let location = server.request(4, "textDocument/definition", pos);
        assert_eq!(location["range"]["start"], on(uri, text, name)["position"]);
    }
}

#[test]
fn editor_skips_outer_fields_for_match_bindings_with_a_trailing_comma() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///reply.blasto";
    let text = r#"interface Order { cents: u32; }
interface Price { cents: u16; }
enum Reply { Found(value: Price), Missing }
function price(order: Order, reply: Reply): u32 {
    return match (reply) {
        Reply.Found(order,) => u32(order.cents),
        Reply.Missing => 0,
    };
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "cents)");
    assert_eq!(
        server.request(2, "textDocument/completion", pos.clone()),
        json!([])
    );
    assert!(server
        .request(3, "textDocument/hover", pos.clone())
        .is_null());
    assert!(server.request(4, "textDocument/definition", pos).is_null());
}

#[test]
fn editor_restores_outer_fields_after_a_callback() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///callback.blasto";
    let text = r#"interface Order { units: u32; }
function show(order: Order): void {
    const totals = [1].map(order => order + 1);
    console.log(order.units);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "units);");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items[0]["label"], "units");
    let help = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(help["contents"]["value"], "units: u32");
    let location = server.request(4, "textDocument/definition", pos);
    assert_eq!(
        location["range"]["start"],
        on(uri, text, "units")["position"]
    );
}

#[test]
fn editor_limits_shadowing_to_the_current_expression_or_block() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shadow.blasto";
    let text = r#"interface Order { units: u32; }
interface Price { cents: u32; }
function show(order: Order): void {
    const prices = rows.map(order => tax(1, order.inMap)); order.afterMap;
    const total = rows.reduce((order, row) => order.inReduce, order.seed);
    const add = (order: u32): u32 => { return order.inClosure; }; order.afterClosure;
    for (const order of rows) { order.inLoop; } order.afterLoop;
    for (const [i, order] of rows.entries()) { order.inEntries; } order.afterEntries;
    if (const order = find()) { order.inGuard; } order.afterGuard;
    for (const order of rows) if (valid) log(order.inSingle); else log(order.inElse);
    order.afterSingle;
    for (const [i, order] of rows.entries()) log(order.inPair);
    order.afterPair;
    if (const order = find()) log(order.inShortGuard); else log(order.fallback);
    const mixed = rows.reduce((order, row: Price) => order.inMixed, order.start);
    const other = rows.reduce((value: u32, order: Price) => order.inTyped, 0);
    order.afterTyped;
    rows.map(order => choose<Map<string, u32>, Box<u8>> (order.inNested, 1));
    rows.reduce((order, n) => order.inComparison < n, order.afterComparison);
    if (true) { const order: Price = make(order.beforeBinding); order.inBlock; }
    order.afterBlock;
    return match (reply) {
        Reply.Found(order,) if (order.inTest) => tax(1, order.inArm),
        Reply.Missing => order.nextArm,
    };
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    for suffix in [
        "inMap",
        "afterMap",
        "inReduce",
        "seed",
        "inClosure",
        "afterClosure",
        "inLoop",
        "afterLoop",
        "inEntries",
        "afterEntries",
        "inGuard",
        "afterGuard",
        "inSingle",
        "inElse",
        "afterSingle",
        "inPair",
        "afterPair",
        "inShortGuard",
        "fallback",
        "inMixed",
        "start",
        "inTyped",
        "afterTyped",
        "inNested",
        "inComparison",
        "afterComparison",
        "beforeBinding",
        "inBlock",
        "afterBlock",
        "inTest",
        "inArm",
        "nextArm",
    ] {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        if suffix == "inBlock" {
            assert_eq!(items[0]["label"], "cents");
        } else if suffix.starts_with("in") {
            assert_eq!(items, json!([]), "{suffix}");
        } else {
            assert_eq!(items[0]["label"], "units", "{suffix}");
        }
    }
}

#[test]
fn editor_does_not_use_outer_fields_in_typed_callbacks_or_unbraced_loops() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shop.blasto";
    let text = r#"interface Order { cents: u32; }
interface Price { cents: u16; }
function show(order: Order, prices: Price[]): void {
    const amounts = prices.map((order: Price) => order.cents);
    for (const order of prices) console.log("each", order.cents);
    console.log("total", order.cents);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for line in [3, 4, 5] {
        let source = text.lines().nth(line).unwrap();
        let pos = json!({"textDocument":{"uri":uri},"position":{"line":line,"character":source.find("cents").unwrap()}});
        let items = server.request(2, "textDocument/completion", pos.clone());
        let info = server.request(3, "textDocument/hover", pos.clone());
        let def = server.request(4, "textDocument/definition", pos);
        if line == 3 || line == 4 {
            assert_eq!(items[0]["detail"], "cents: u16");
            assert_eq!(info["contents"]["value"], "cents: u16");
            assert_eq!(def["range"]["start"]["line"], 1);
        } else {
            assert_eq!(items[0]["detail"], "cents: u32");
            assert_eq!(info["contents"]["value"], "cents: u32");
            assert_eq!(def["range"]["start"]["line"], 0);
        }
    }
}

#[test]
fn editor_distinguishes_generic_dotted_calls_from_field_comparisons() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///orders.blasto";
    let text = r#"interface Order { units: u32; }
function order.units<T>(count: T): T { return count; }
function show(order: Order): void {
    console.log(order.units<u32>(3));
    console.log(order.units < 3);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for (suffix, detail, token) in [
        (
            "units<u32>",
            "function order.units<T>(count: T): T",
            "order.units<T>",
        ),
        ("units < 3", "units: u32", "units: u32"),
    ] {
        let pos = on(uri, text, suffix);
        let help = server.request(2, "textDocument/hover", pos.clone());
        assert_eq!(help["contents"]["value"], detail);
        let def = server.request(3, "textDocument/definition", pos);
        assert_eq!(def["range"]["start"], on(uri, text, token)["position"]);
    }
}

#[test]
fn editor_keeps_callback_scope_across_generic_arguments() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///items.blasto";
    let text = r#"interface Order { cents: u32; }
interface Price { cents: u16; }
function choose<T, U>(a: T, b: U): T { return a; }
function makeMap(cents: u16): Map<string, u32> {
    const result = new Map<string, u32>();
    result.set("total", u32(cents));
    return result;
}
function show(order: Order, prices: Price[]): void {
    const values = prices.map(order => choose<u16, u32>(order.cents, 1));
    const toMap = (order: Price): Map<string, u32> => makeMap(order.cents);
    console.log(order.cents);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "cents, 1");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items[0]["detail"], "cents: u16");
    let info = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(info["contents"]["value"], "cents: u16");
    let def = server.request(4, "textDocument/definition", pos);
    assert_eq!(def["range"]["start"]["line"], 1);

    // The separate arrow has no list receiver. Keep the outer Order hidden.
    let pos = on(uri, text, "cents);\n    console.log");
    assert_eq!(
        server.request(2, "textDocument/completion", pos.clone()),
        json!([])
    );
    assert!(server
        .request(3, "textDocument/hover", pos.clone())
        .is_null());
    assert!(server.request(4, "textDocument/definition", pos).is_null());
    let info = server.request(5, "textDocument/hover", on(uri, text, "cents);\n}"));
    assert_eq!(info["contents"]["value"], "cents: u32");
}

#[test]
fn editor_finds_fields_on_each_worksheet_row() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///order.blasto";
    let text = include_str!("../examples/desktop-sheet/order.blasto");
    open_program(&mut server, uri, text);
    for (use_site, field) in [("bunches >", "bunches: u16"), ("cents >", "cents: u32")] {
        let pos = on(uri, text, use_site);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 2);
        assert_eq!(items[0]["detail"], "bunches: u16");
        assert_eq!(items[1]["detail"], "cents: u32");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn editor_finds_drink_fields_in_a_map_loop_and_successful_lookup() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///drink-menu.blasto";
    let text = include_str!("../examples/drink-menu.blasto");
    open_program(&mut server, uri, text);
    for (use_site, field) in [
        ("name);", "name: string"),
        ("name} costs", "name: string"),
        ("cents} cents", "cents: u32"),
        ("cents;", "cents: u32"),
    ] {
        let pos = on(uri, text, use_site);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 2);
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

fn field_client(server: &mut Server) {
    let reply = server.request(
        1,
        "initialize",
        json!({"capabilities":{
            "workspace":{"workspaceEdit":{"documentChanges":true}},
            "textDocument":{"codeAction":{"codeActionLiteralSupport":{
                "codeActionKind":{"valueSet":["quickfix"]}
            }}}
        }}),
    );
    assert_eq!(reply["capabilities"]["codeActionProvider"], true);
}

#[test]
fn field_quick_fix_replaces_only_the_current_field() {
    let mut server = Server::start();
    field_client(&mut server);
    let uri = "file:///seats.blasto";
    let text = r#"interface Ticket { seats: u32; }
function show(t: Ticket): void { console.log("🎟", t.seat); }
function main(): void {}"#;
    let errors = server.diagnostics(
        "textDocument/didOpen",
        json!({
            "textDocument":{"uri":uri,"version":7,"languageId":"blasto","text":text}
        }),
    );
    let start = &on(uri, text, "seat);")["position"];
    let end = &on(uri, text, ");")["position"];
    let span = json!({"start":start,"end":end});
    assert_eq!(errors[0]["range"], span);
    let params = json!({"textDocument":{"uri":uri},"range":span,"context":{"diagnostics":errors}});
    let expected = json!([{
        "title":"Change field to `seats`","kind":"quickfix","diagnostics":errors,
        "edit":{"documentChanges":[{
            "textDocument":{"uri":uri,"version":7},
            "edits":[{"range":span,"newText":"seats"}]
        }]}
    }]);
    let mut cursor = params.clone();
    cursor["context"]["only"] = json!(["quickfix"]);
    cursor["context"]["diagnostics"][0]["data"] = json!({"newText":"other"});
    for pos in [start, end] {
        cursor["range"] = json!({"start":pos,"end":pos});
        assert_eq!(
            server.request(2, "textDocument/codeAction", cursor.clone()),
            expected
        );
    }
    assert_eq!(
        server.request(3, "textDocument/codeAction", params.clone()),
        expected
    );
    let fixed = text.replace("t.seat);", "t.seats);");
    let cleared = server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":uri,"version":8},"contentChanges":[{"text":fixed}]
        }),
    );
    assert_eq!(cleared, json!([]));
    assert_eq!(
        server.request(4, "textDocument/codeAction", params),
        json!([])
    );
}

#[test]
fn field_quick_fix_respects_context_selection_and_close() {
    let mut server = Server::start();
    field_client(&mut server);
    let uri = "file:///tickets.blasto";
    let text = include_str!("../examples/nested-ticket.blasto")
        .replace("problem.reason,", "problem.reson,");
    let errors = server.diagnostics(
        "textDocument/didOpen",
        json!({
            "textDocument":{"uri":uri,"version":3,"languageId":"blasto","text":text}
        }),
    );
    let span = &errors[0]["range"];
    let params = json!({"textDocument":{"uri":uri},"range":span,"context":{"diagnostics":errors}});
    let method = "textDocument/codeAction";
    assert_eq!(
        server.request(2, method, params.clone())[0]["title"],
        "Change field to `reason`"
    );
    let mut invalid = Vec::new();
    let mut other = params.clone();
    other["context"]["only"] = json!(["refactor", "source"]);
    invalid.push(other);
    for key in ["source", "message", "range"] {
        let mut stale = params.clone();
        stale["context"]["diagnostics"][0][key] = json!("unrelated");
        invalid.push(stale);
    }
    for (from, to) in [
        (&span["end"], &span["start"]),
        (&on(uri, &text, "problem.reson")["position"], &span["start"]),
        (&span["end"], &on(uri, &text, "function main")["position"]),
    ] {
        let mut outside = params.clone();
        outside["range"] = json!({"start":from,"end":to});
        invalid.push(outside);
    }
    for request in invalid {
        assert_eq!(server.request(3, method, request), json!([]));
    }
    server.diagnostics("textDocument/didClose", json!({"textDocument":{"uri":uri}}));
    assert_eq!(server.request(4, method, params), json!([]));
}

#[test]
fn field_quick_fix_requires_support_for_versioned_edits_and_actions() {
    for capabilities in [
        json!({}),
        json!({"workspace":{"workspaceEdit":{"documentChanges":true}}}),
        json!({"textDocument":{"codeAction":{"codeActionLiteralSupport":{}}}}),
    ] {
        let mut server = Server::start();
        let reply = server.request(1, "initialize", json!({"capabilities":capabilities}));
        assert_eq!(reply["capabilities"]["codeActionProvider"], false);
    }
}

#[test]
fn field_spelling_points_to_the_read_and_clears_after_a_correction() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///nested-ticket.blasto";
    let text = include_str!("../examples/nested-ticket.blasto")
        .replace("${ticket.seats}", "🎟 ${ticket.seats}");
    open_program(&mut server, uri, &text);
    let mut version = 1;
    let mut edit = |source: &str| {
        version += 1;
        server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":uri,"version":version},"contentChanges":[{"text":source}]
            }),
        )
    };
    for (site, ty, name, typo) in [
        ("seats ===", "Ticket", "seats", "seat"),
        ("seats}", "Ticket", "seats", "saets"),
        ("reason,", "Problem", "reason", "reson"),
    ] {
        let broken = text.replace(site, &site.replace(name, typo));
        let errors = edit(&broken);
        let start = &on(uri, &text, site)["position"];
        let mut end = start.clone();
        end["character"] = json!(start["character"].as_u64().unwrap() + typo.len() as u64);
        assert_eq!(
            errors,
            json!([{
                "range":{"start":start,"end":end},"severity":1,"source":"Blasto",
                "message":format!("unknown field `{typo}` in `{ty}`. Did you mean `{name}`?")
            }])
        );
        assert_eq!(edit(&text), json!([]));
    }
}

#[test]
fn field_spelling_follows_the_binding_and_skips_uncertain_suggestions() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///tickets.blasto";
    let text = r#"interface Ticket { seats: u32; }
interface Other { seat: u32; }
interface Pair { left: u32; lift: u32; }
function ticket.seat(): u32 { return 1; }
function show(ticket: Ticket, rows: Other[], pair: Pair): void {
    console.log(ticket.seats, ticket.seat(), "ticket.seat");
    // A second ticket.seat belongs to Other.
    for (const ticket of rows) { console.log(ticket.seat); }
    console.log(pair.loft, pair.unknown);
    const saved: Ticket = ticket;
    console.log(saved.seats);
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for (i, read) in ["ticket.seat", "saved.Seats"].iter().enumerate() {
        let edited = text.replace("saved.seats", read);
        let errors = server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":uri,"version":i+2},"contentChanges":[{"text":edited}]
            }),
        );
        assert!(
            errors[0]["message"]
                .as_str()
                .unwrap()
                .contains("Did you mean `seats`?"),
            "{errors}"
        );
        assert_eq!(errors[0]["range"]["start"]["line"], 10);
    }
}

#[test]
fn field_spelling_tracks_unsaved_imported_fields() {
    let app = PackageApp::new();
    let dir = app.root.join("app");
    let mut server = app.server();
    field_client(&mut server);
    let entry = file_uri(&dir.join("entry.blasto"));
    let library = file_uri(&dir.join("ticket.blasto"));
    let ticket = "export interface Ticket { seats: u32; }";
    open_program(&mut server, &library, ticket);
    let text = r#"import { Ticket } from "./ticket.blasto";
function count(ticket: Ticket): u32 { return ticket.seats; }
function main(): void {}"#;
    open_program(&mut server, &entry, text);
    let mut action = Value::Null;
    for (i, key) in ["seat", "seats"].iter().enumerate() {
        let updated = ticket.replace("seats", key);
        let local = server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":library,"version":i+2},"contentChanges":[{"text":updated}]
            }),
        );
        assert_eq!(local, json!([]));
        let errors = server.published(&entry);
        if i == 0 {
            assert_eq!(
                errors[0]["message"],
                "unknown field `seats` in `Ticket`. Did you mean `seat`?"
            );
            action = json!({"textDocument":{"uri":entry},"range":errors[0]["range"],
                "context":{"diagnostics":errors}});
            assert_eq!(
                server.request(2, "textDocument/codeAction", action.clone())[0]["title"],
                "Change field to `seat`"
            );
        } else {
            assert_eq!(errors, json!([]));
            assert_eq!(
                server.request(3, "textDocument/codeAction", action.clone()),
                json!([])
            );
        }
    }
}

#[test]
fn nested_outcome_fields_follow_both_sides_and_the_guard() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///nested-ticket.blasto";
    let text = include_str!("../examples/nested-ticket.blasto");
    open_program(&mut server, uri, text);
    for (site, field) in [
        ("seats ===", "seats: u32"),
        ("seats}", "seats: u32"),
        ("reason,", "reason: string"),
    ] {
        let params = on(uri, text, site);
        let items = server.request(2, "textDocument/completion", params.clone());
        assert_eq!(items[0]["detail"], field, "{site}: {items}");
        let hover = server.request(3, "textDocument/hover", params.clone());
        assert_eq!(hover["contents"]["value"], field, "{site}");
        let def = server.request(4, "textDocument/definition", params);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn nested_outcome_lists_work_from_helpers_and_named_values() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///seats.blasto";
    let text = r#"interface Seat { row: string; }
interface Issue { detail: string; }
function read(x: Option<Result<Seat[], Issue>>): Option<Result<Seat[], Issue>> {
    return x;
}
function show(x: Option<Result<Seat[], Issue>>, item: Seat): void {
    match (read(x)) {
        Option.Some(Result.Ok(items,),) => {
            for (const seat of items) { console.log(seat.row); }
        }
        Option.Some(Result.Err(item)) => { console.log(item.detail); }
        Option.None => { console.log(item.row); }
    }
}
function details(x: Result<Result<Seat, Issue>, Option<Issue[]>>): string {
    const saved: Result<Result<Seat, Issue>, Option<Issue[]>> = x;
    return match (saved) {
        Result.Ok(Result.Ok(place)) => place.row,
        Result.Ok(Result.Err(error)) => error.detail,
        Result.Err(Option.Some(issues)) => issues.map(issue => issue.detail).join(", "),
        Result.Err(Option.None) => "Missing",
    };
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for (site, field) in [
        ("row); }\n        }", "row: string"),
        ("detail);", "detail: string"),
        ("row); }\n    }", "row: string"),
        ("row,", "row: string"),
        ("detail,", "detail: string"),
        ("detail).join", "detail: string"),
    ] {
        let params = on(uri, text, site);
        let fields = server.request(2, "textDocument/completion", params.clone());
        assert_eq!(fields[0]["detail"], field, "{site}: {fields}");
        let def = server.request(3, "textDocument/definition", params);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn nested_outcome_completions_avoid_guessing_in_unfinished_code() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///partial-seat.blasto";
    let text = r#"interface Seat { row: string; }
interface Issue { detail: string; }
function show(reply: Result<Option<Seat>, Issue>, s: Issue): void {
    match (reply) {
        Result.Ok(Option.Some(s)) => { s.good; }
        Result.Ok(s) => { s.whole; }
        Result.Ok(Result.Ok(s)) => { s.wrong; }
        Option.Some(Option.Some(s)) => { s.outer; }
        Result.Ok(Option.Some(s, other)) => { s.pair; }
        Result.Err(problem) => { problem.failure; }
    }
    s.restored;
}
function deep(reply: Option<Option<Option<Seat>>>): void {
    match (reply) { Option.Some(Option.Some(s)) => { s.deep; } }
}
function invalid(reply: Result<Option<Seat>, Issue, Seat>): void {
    match (reply) { Result.Ok(Option.Some(s)) => { s.invalid; } }
}"#;
    let fields = |server: &mut Server, src: &str, site: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, src, site));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|i| i["kind"] == 5)
            .map(|i| i["detail"].clone())
            .collect::<Vec<_>>()
    };
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","version":1,"text":text
        }}),
    );
    assert_eq!(fields(&mut server, text, "good;"), [json!("row: string")]);
    for site in ["failure;", "restored;"] {
        assert_eq!(fields(&mut server, text, site), [json!("detail: string")]);
    }
    for site in ["whole;", "wrong;", "outer;", "pair;", "deep;", "invalid;"] {
        assert!(fields(&mut server, text, site).is_empty(), "{site}");
    }
    for (i, prefix) in [
        "enum Option { Some(x: Issue), None }",
        "enum Result { Ok(x: Seat), Err(y: Issue) }",
        "import { Option } from \"./choices.blasto\";",
    ]
    .iter()
    .enumerate()
    {
        let changed = format!("{prefix}\n{text}");
        server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":uri,"version":i+2},
                "contentChanges":[{"text":changed}]
            }),
        );
        assert!(
            fields(&mut server, &changed, "good;").is_empty(),
            "{prefix}"
        );
    }
}

#[test]
fn nested_reply_binds_the_name_in_its_guard_and_body_only() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///nested-reply.blasto";
    let text = r#"interface Ticket { price: u32; }
function read(reply: Result<Option<u32>, string>, item: Ticket): u32 {
    return match (reply) {
        Result.Ok(Option.Some(item),) if (item > 0) => item,
        Result.Ok(_) => item.price,
        Result.Err(_) => 0,
    };
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item),)", "item > 0", "item,"],
        true,
    );
    let fields = server.request(2, "textDocument/completion", on(uri, text, "price,"));
    assert_eq!(fields[0]["detail"], "price: u32");
    let partial = text
        .replace("item > 0", "item.hidden > 0")
        .replace("=> item,", "=> item.hidden,");
    server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":uri,"version":2},
            "contentChanges":[{"text":partial}],
        }),
    );
    for marker in ["hidden >", "hidden,"] {
        let fields = server.request(2, "textDocument/completion", on(uri, &partial, marker));
        assert!(
            !fields
                .as_array()
                .unwrap()
                .iter()
                .any(|i| i["detail"] == "price: u32"),
            "{fields}"
        );
    }
}

#[test]
fn editor_follows_outcome_fields_in_the_guard_and_body_of_one_arm() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///tickets.blasto";
    let text = r#"interface Ticket { price: u32; }
interface Problem { reason: string; }
function show(reply: Result<Ticket, Problem>, item: Problem): string {
    match (reply) {
        Result.Ok(item) if (item.price > 0) => { return `Pay ${item.price}`; }
        Result.Ok(_) => { return item.reason; }
        Result.Err(issue) => { return issue.reason; }
    }
}
function cost(choice: Option<Ticket>): u32 {
    return match (choice) {
        Option.Some(ticket) => ticket.price,
        Option.None => 0,
    };
}
function main(): void {
    console.log(cost(Option.None));
}"#;
    open_program(&mut server, uri, text);
    for (site, field) in [
        ("price >", "price: u32"),
        ("price}", "price: u32"),
        ("price,", "price: u32"),
        ("reason; }\n        Result.Err", "reason: string"),
        ("reason; }\n    }", "reason: string"),
    ] {
        let params = on(uri, text, site);
        let items = server.request(2, "textDocument/completion", params.clone());
        assert_eq!(items[0]["detail"], field, "{site}: {items}");
        let hover = server.request(3, "textDocument/hover", params.clone());
        assert_eq!(hover["contents"]["value"], field, "{site}");
        let location = server.request(4, "textDocument/definition", params);
        assert_eq!(location["uri"], uri);
        assert_eq!(location["range"]["start"], on(uri, text, field)["position"]);
    }
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item) if", "item.price >", "item.price}"],
        true,
    );
}

#[test]
fn editor_follows_list_items_in_outcome_arms_and_keeps_the_other_type() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///rows.blasto";
    let text = r#"interface Seat { row: string; }
interface Problem { reason: string; }
function seats(choice: Option<Seat[]>): Option<Seat[]> { return choice; }
function show(reply: Result<Seat[], Problem>): string {
    return match (reply) {
        Result.Ok(items) => items.map(item => item.row).join(", "),
        Result.Err(issue) => issue.reason,
    };
}
function printRows(choice: Option<Seat[]>): void {
    match (seats(choice)) {
        Option.Some(items) => {
            for (const seat of items) { console.log(seat.row); }
            for (const [index, seat] of items.entries()) { console.log(index, seat.row); }
            if (const first = items.at(0)) { console.log(first.row); } else {}
        }
        Option.None => {}
    }
}
function report(reply: Result<Seat, Problem[]>): string {
    return match (reply) {
        Result.Ok(item) => item.row,
        Result.Err(issues) => issues.map(issue => issue.reason).join(", "),
    };
}
function combine(choice: Option<string[]>): string {
    return match (choice) {
        Option.Some(names) => names.join(", "),
        Option.None => "",
    };
}
function main(): void { console.log(show(Result.Ok([]))); }"#;
    open_program(&mut server, uri, text);
    for (site, field) in [
        ("row).join", "row: string"),
        ("reason,", "reason: string"),
        ("row); }\n            for", "row: string"),
        ("row); }\n            if", "row: string"),
        ("row); } else", "row: string"),
        ("row,", "row: string"),
        ("reason).join", "reason: string"),
    ] {
        let pos = on(uri, text, site);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items[0]["detail"], field, "{site}: {items}");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field, "{site}");
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
    let pos = on(uri, text, "join(\", \"),\n        Option.None");
    let items = server.request(5, "textDocument/completion", pos);
    assert!(items
        .as_array()
        .unwrap()
        .iter()
        .any(|i| i["label"] == "join"));
}

#[test]
fn editor_follows_outcome_fields_only_for_known_record_payloads() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///choices.blasto";
    let text = r#"interface Ticket { price: u32; }
interface Problem { reason: string; }
function read(): Result<Ticket, Problem> {}
function show(item: Problem, list: Option<Ticket[]>, scalar: Option<u32>): void {
    const saved = read();
    let ticket: Option<Ticket> = Option.None;
    match (saved) {
        Result.Ok(item) => {
            const saved: Option<Problem> = Option.None;
            item.first;
            match (saved) {
                Option.Some(item) => { item.inner; }
                Option.None => { item.restored; }
            }
            item.after;
        }
        Result.Err(item) => { item.failure; }
    }
    item.outer;
    match (ticket) { Option.Some(row,) => { row.local; } }
    match (list) { Option.Some(item) => { item.list; } }
    match (list) {
        Option.Some(rows) => {
            const rows: string[] = [];
            rows.map(r => r.hidden);
        }
        Option.None => { rows.map(r => r.expired); }
    }
    const nested: Option<Ticket[][]> = Option.None;
    match (nested) { Option.Some(rows) => { rows.map(r => r.nested); } }
    match (ticket) { Option.Some(row) => { row.map(r => r.single); } }
    match (scalar) { Option.Some(item) => { item.scalar; } }
    match (ticket) { Result.Ok(item) => { item.wrong; } }
    match (read()) { Result.Ok(item) => { item.call; } }
    match (ticket) { Option.Some(_) => { _.discard; } }
    row.outside;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |site: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, site));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for site in ["first;", "restored;", "after;", "local;", "call;"] {
        assert_eq!(fields(site), [json!("price: u32")], "{site}");
    }
    for site in ["inner;", "failure;", "outer;"] {
        assert_eq!(fields(site), [json!("reason: string")], "{site}");
    }
    for site in [
        "list;",
        "hidden);",
        "expired);",
        "nested);",
        "single);",
        "scalar;",
        "wrong;",
        "discard;",
        "outside;",
    ] {
        assert!(fields(site).is_empty(), "{site}");
    }
    for (version, prefix) in [
        (2, "enum Option { Some(count: u32), None }"),
        (3, "import { Option } from \"./other.blasto\";"),
    ] {
        let source = format!("{prefix}\n{text}");
        server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":uri,"version":version}, "contentChanges":[{"text":source}]
            }),
        );
        let items = server.request(3, "textDocument/completion", on(uri, &source, "local;"));
        assert_eq!(items, json!([]), "{prefix}");
    }
}

#[test]
fn editor_follows_outcome_calls_in_the_ticket_reply() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///ticket-reply.blasto";
    let text = include_str!("../examples/ticket-reply.blasto");
    open_program(&mut server, uri, text);
    for (site, detail) in [
        ("cents ===", "cents: u32"),
        ("seat} costs", "seat: string"),
        ("reason,", "reason: string"),
    ] {
        let pos = on(uri, text, site);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert!(
            items
                .as_array()
                .unwrap()
                .iter()
                .any(|item| item["detail"] == detail),
            "{site}: {items}"
        );
        let hover = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(hover["contents"]["value"], detail);
        let target = server.request(4, "textDocument/definition", pos);
        assert_eq!(target["range"]["start"], on(uri, text, detail)["position"]);
    }
}

#[test]
fn editor_follows_outcome_calls_only_when_the_local_helper_is_unambiguous() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///calls.blasto";
    let text = r#"interface Ticket { seat: string; }
function read(): Option<Ticket> {}
function choose(n: u32, m: u32): Option<Ticket> {}
function pick<T>(n: T): Option<Ticket> {}
function twice(): Option<Ticket> {}
function twice(): Option<Ticket> {}
function shop.read(): Option<Ticket> {}
function show(items: u32[], check: (read: u32) => u32): void {
    match (choose(count(1, 2), 3)) { Option.Some(row) => { row.nested; } }
    match (read() ?? read()) { Option.Some(row) => { row.fallback; } }
    match (read().read()) { Option.Some(row) => { row.chain; } }
    match (shop.read()) { Option.Some(row) => { row.dotted; } }
    match (pick(1)) { Option.Some(row) => { row.generic; } }
    match (twice()) { Option.Some(row) => { row.ambiguous; } }
    if (true) {
        const read = () => 1;
        match (read()) { Option.Some(row) => { row.local; } }
    }
    for (const read of items) {
        match (read()) { Option.Some(row) => { row.loop; } }
    }
    const values = items.map(read => match (read()) { Option.Some(row) => row.arrow, _ => 0 });
    match (read()) { Option.Some(read) => { read.restored; } }
}
function other(read: () => u32): void {
    match (read()) { Option.Some(row) => { row.parameter; } }
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    for site in ["nested;", "restored;"] {
        let items = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(items[0]["detail"], "seat: string", "{site}");
    }
    for site in [
        "fallback;",
        "chain;",
        "dotted;",
        "generic;",
        "ambiguous;",
        "local;",
        "loop;",
        "arrow,",
        "parameter;",
    ] {
        let items = server.request(3, "textDocument/completion", on(uri, text, site));
        assert_eq!(items, json!([]), "{site}");
    }
}

#[test]
fn editor_resolves_map_values_where_the_list_is_read() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///cups.blasto";
    let text = r#"interface Drink { cents: u32; }
interface Order { units: u16; }
function specials(): Map<string, Drink> {}
function show(menu: Map<string, Drink>, cup: Order, groups: Map<string, Drink[]>): void {
    const saved = menu.values();
    for (const cup of menu.values()) {
        const menu = new Map<u32, Order>();
        cup.current;
        for (let cup of menu.values()) cup.inner;
        for (const cup of saved) cup.snapshot;
    }
    cup.outside;
    for (const [i, drink] of saved.entries()) drink.numbered;
    if (const drink = saved.at(0)) drink.first;
    const today = specials();
    let drinks = today.values();
    for (const drink of drinks) drink.special;
    for (const drink of menu.values(1)) drink.extra;
    for (const drink of groups.values()) drink.nested;
    for (const drink of menu.keys()) drink.key;
    for (const drink of menu.values().reverse()) drink.chain;
    const other = menu.values() ?? [];
    for (const drink of other) drink.fallback;
    for (const [key, drink] of saved) drink.badPair;
}
function shop.values(): Order[] {}
function ambiguous(shop: Map<string, Drink>): void {
    for (const cup of shop.values()) cup.dotted;
    const saved = shop.values();
    for (const cup of saved) cup.ambiguous;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in ["current;", "snapshot;", "numbered;", "first;", "special;"] {
        assert_eq!(fields(suffix), [json!("cents: u32")], "{suffix}");
    }
    for suffix in ["inner;", "outside;"] {
        assert_eq!(fields(suffix), [json!("units: u16")], "{suffix}");
    }
    for suffix in [
        "extra;",
        "nested;",
        "key;",
        "chain;",
        "fallback;",
        "badPair;",
        "dotted;",
        "ambiguous;",
    ] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn editor_keeps_map_value_fields_in_their_scope() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///menu.blasto";
    let text = r#"interface Drink { cents: u32; }
interface Order { units: u16; }
function menuFor(day: string): Map<string, Drink> {}
function show(menu: Map<string, Drink>, row: Order, key: Order, groups: Map<string, Drink[]>): void {
    for (const [key, row] of menu) {
        key.noKey;
        row.direct;
        const menu: Map<u32, Order> = new Map();
        row.stillDrink;
        for (const [_, row] of menu.entries()) row.nested;
    }
    key.outerKey;
    row.outside;
    if (const row = menu.get(code(1, 2),)) row.found; else row.absent;
    if (const row = menu.get("tea", "milk")) row.two;
    if (const row = menu.get()) row.empty;
    if (const row = menu.get("tea") ?? fallback) row.coalesced;
    if (const row = groups.get("tea")) row.array;
    for (const [_, row] of groups.entries()) row.nestedArray;
    for (const row of menu) row.single;
    const local = menuFor("Monday");
    for (let [_, row] of local.entries()) row.helper;
    if (const row = local.get("tea")) row.lookup;
    if (true) { const menu = unknown(); for (const [_, row] of menu) row.hidden; }
    for (const [_, row] of menu.entries()) row.restored;
}
function other.entries(): Map<string, Order> {}
function other.get(key: string): Order {}
function ambiguous(other: Map<string, Drink>): void {
    for (const [_, row] of other.entries()) row.dotted;
    if (const row = other.get("tea")) row.method;
}
function generic<Drink>(menu: Map<string, Drink>): void {
    for (const [_, row] of menu) row.generic;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in [
        "direct;",
        "stillDrink;",
        "found;",
        "helper;",
        "lookup;",
        "restored;",
    ] {
        assert_eq!(fields(suffix), [json!("cents: u32")], "{suffix}");
    }
    for suffix in ["nested;", "outerKey;", "outside;", "absent;"] {
        assert_eq!(fields(suffix), [json!("units: u16")], "{suffix}");
    }
    for suffix in [
        "noKey;",
        "two;",
        "empty;",
        "coalesced;",
        "array;",
        "nestedArray;",
        "single;",
        "hidden;",
        "dotted;",
        "method;",
        "generic;",
    ] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn editor_uses_the_list_visible_at_the_loop_header() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///loop.blasto";
    let text = r#"interface Order { units: u16; }
interface Price { cents: u32; }
function show(row: Order, rows: Price[], nested: Price[][], index: Order): void {
    for (const [index, row] of rows.entries()) {
        index.noIndex;
        row.entry;
        const rows: Order[] = [];
        row.sameEntry;
        for (const row of rows) { row.nested; }
        row.restored;
    }
    row.after;
    index.outerIndex;
    for (let row of rows) row.mutable;
    for (const [index, row] of rows.entries()) if (true) log(row.pair); else log(row.alternate);
    if (true) { const rows = []; for (const row of rows) row.unknown; }
    for (const row of nested) row.list;
    for (const row of get(rows)) row.call;
    for (const row of rows) log(row.single);
    row.final;
}
function generic<Price>(rows: Price[]): void {
    for (const row of rows) row.generic;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in [
        "entry;",
        "sameEntry;",
        "restored;",
        "single)",
        "mutable;",
        "pair)",
        "alternate)",
    ] {
        assert_eq!(fields(suffix), [json!("cents: u32")], "{suffix}");
    }
    for suffix in ["nested;", "after;", "final;", "outerIndex;"] {
        assert_eq!(fields(suffix), [json!("units: u16")], "{suffix}");
    }
    for suffix in ["noIndex;", "unknown;", "list;", "call;", "generic;"] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn editor_resolves_the_library_map_and_filter_parameters() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///job_101.blasto";
    let text = include_str!("../examples/job_101.blasto");
    open_program(&mut server, uri, text);
    for (suffix, field) in [
        ("dueDay);", "dueDay: u32"),
        ("returned &&", "returned: boolean"),
        ("dueDay <", "dueDay: u32"),
    ] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 3, "{suffix}");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn editor_knows_the_guest_at_either_end_of_the_line() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///next-guest.blasto";
    let text = include_str!("../examples/next-guest.blasto");
    open_program(&mut server, uri, text);
    for (path, field) in [
        ("last.name", "name: string"),
        ("next.name", "name: string"),
        ("next.seats", "seats: u8"),
        ("cancelled.name", "name: string"),
    ] {
        let start = text.find(path).unwrap() + path.find('.').unwrap() + 1;
        let pos = on(uri, text, &text[start..]);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 2, "{path}");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field, "{path}");
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn editor_only_uses_a_complete_list_read_in_its_success_branch() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///waiting.blasto";
    let text = r#"interface Guest { seats: u8; }
interface Stop { distance: u32; }
function show(item: Stop): void {
    const queue: Guest[] = [];
    if (const item = queue.shift()) { item.first; } else { item.empty; }
    if (let item = queue.pop()) print(item.last); else print(item.missing);
    if (const item = queue.at(position(1, 2))) { item.byIndex; }
    if (const item = queue.at(-1,)) { item.trailing; }
    if (const item = queue.find(g => true,)) { item.matched; }
    if (const item = queue.findLast(g => g.seats > 0,)) { item.latest; }
    item.after;
    if (const queue = queue.shift()) { queue.same; }
    if (const item = queue.pop(1)) { item.extra; }
    if (const item = queue.at()) { item.noIndex; }
    if (const item = queue.at(1, 2)) { item.two; }
    if (const item = queue.at(,)) { item.onlyComma; }
    if (const item = queue.find(g => true,,)) { item.doubleComma; }
    if (const item = queue.shift().next()) { item.chain; }
    if (const item = queue.at(1) ?? other) { item.defaulted; }
    const saved = queue.pop();
    saved.notGuarded;
    const names: string[] = [];
    if (const item = names.pop()) { item.scalar; }
    const other = guests();
    if (const guest = other.pop()) { guest.returned; }
}
function guests(): Guest[] { return []; }"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for site in [
        "first;",
        "last)",
        "byIndex;",
        "trailing;",
        "matched;",
        "latest;",
        "same;",
        "returned;",
    ] {
        assert_eq!(fields(site), [json!("seats: u8")], "{site}");
    }
    for site in ["empty;", "missing)", "after;"] {
        assert_eq!(fields(site), [json!("distance: u32")], "{site}");
    }
    for site in [
        "extra;",
        "noIndex;",
        "two;",
        "onlyComma;",
        "doubleComma;",
        "chain;",
        "defaulted;",
        "notGuarded;",
        "scalar;",
    ] {
        assert!(fields(site).is_empty(), "{site}");
    }
}

#[test]
fn editor_finds_the_latest_price_in_a_checked_search() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///job_010.blasto";
    let text = include_str!("../examples/job_010.blasto");
    open_program(&mut server, uri, text);
    for (suffix, field) in [("item ===", "item: u32"), ("cents);", "cents: u32")] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 2, "{suffix}");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn editor_scopes_a_callback_item_to_the_list_that_supplies_it() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///callback-lists.blasto";
    let text = r#"interface Loan { due: u32; }
interface Order { cents: u16; }
function show(row: Order, rows: Loan[], orders: Order[], nested: Loan[][]): void {
    rows.map(row => row.mapped);
    rows.filter((row) => row.filtered);
    rows.findLast(row => row.latest);
    if (const pos = rows.findIndex(row => row.firstIndex)) { pos.noFields; }
    rows.findLastIndex(row => row.lastIndex) ?? 0;
    rows.find(row => { return row.found; });
    rows.some(row => orders.every(row => row.inner) && row.restored);
    rows.map(rows => rows.sameName);
    rows.map(row => `Book ${row.template}`);
    row.after;
    if (const row = rows.find(book => test(book.due))) {
        row.selected;
    } else {
        row.fallback;
    }
    if (const row = rows.find(book => true).next()) { row.chained; }
    if (const row = rows.filter(book => true)) { row.multiple; }
    other.map(row => row.unknown);
    container.rows.map(row => row.chain);
    rows.map(row => row.due).map(row => row.next);
    nested.map(row => row.nested);
    rows.map((row: Order) => row.conflict);
    rows.reduce((row, item) => row.total, row.initial);
    unrelated(row => row.argument);
    if (true) { const rows: Order[] = []; rows.map(row => row.local); }
    rows.map(row => row.again);
}
function generic<Loan>(rows: Loan[]): void {
    rows.map(row => row.parameter);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in [
        "mapped)",
        "filtered)",
        "latest)",
        "firstIndex)",
        "lastIndex)",
        "found;",
        "selected;",
        "restored)",
        "sameName)",
        "template}",
        "again)",
    ] {
        assert_eq!(fields(suffix), [json!("due: u32")], "{suffix}");
    }
    for suffix in ["inner)", "after;", "fallback;", "initial)", "local)"] {
        assert_eq!(fields(suffix), [json!("cents: u16")], "{suffix}");
    }
    for suffix in [
        "unknown)",
        "noFields;",
        "chain)",
        "next)",
        "nested)",
        "chained;",
        "multiple;",
        "conflict)",
        "total,",
        "argument)",
        "parameter)",
    ] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn editor_finds_the_seat_on_a_successfully_read_ticket() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///read-ticket.blasto";
    let text = include_str!("../examples/read-ticket.blasto");
    open_program(&mut server, uri, text);
    let pos = on(uri, text, "seat}");
    let items = server.request(2, "textDocument/completion", pos.clone());
    assert_eq!(items.as_array().unwrap().len(), 1);
    assert_eq!(items[0]["detail"], "seat: u32");
    let info = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(info["contents"]["value"], "seat: u32");
    let definition = server.request(4, "textDocument/definition", pos);
    assert_eq!(definition["uri"], uri);
    assert_eq!(
        definition["range"]["start"],
        on(uri, text, "seat: u32")["position"]
    );
}

#[test]
fn editor_uses_guard_types_only_in_the_success_branch() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///guard.blasto";
    let text = r#"interface Ticket { seat: u32; }
interface Envelope { body: string; }
function read(row: Envelope, saved: string): void {
    if (const row: Ticket = JSON.parse(row.input)) {
        row.success;
        if (const row: Envelope = JSON.parse(saved)) row.inner; else row.failure;
        row.restored;
    } else (const tooBig) { row.invalid; }
    row.after;
    if (let rows: Ticket[] = JSON.parse(saved)) {
        for (const [index, row] of rows.entries()) row.entry;
        row.outer;
    } else { for (const row of rows) row.missing; }
    if (const row = find()) row.unknown; else row.fallback;
    if (const ticket: Ticket = JSON.parse(saved)) ticket.single; else ticket.absent;
    ticket.past;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in ["success;", "failure;", "restored;", "entry;", "single;"] {
        assert_eq!(fields(suffix), [json!("seat: u32")], "{suffix}");
    }
    for suffix in [
        "input)",
        "inner;",
        "invalid;",
        "after;",
        "outer;",
        "fallback;",
    ] {
        assert_eq!(fields(suffix), [json!("body: string")], "{suffix}");
    }
    for suffix in ["missing;", "unknown;", "absent;", "past;"] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn editor_resolves_the_selected_library_loan() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///job_101.blasto";
    let text = include_str!("../examples/job_101.blasto");
    open_program(&mut server, uri, text);
    for (suffix, field) in [
        ("dueDay, \" \"", "dueDay: u32"),
        ("title));", "title: string"),
    ] {
        let pos = on(uri, text, suffix);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 3);
        assert_eq!(items[0]["detail"], "title: string");
        assert_eq!(items[1]["detail"], "dueDay: u32");
        assert_eq!(items[2]["detail"], "returned: boolean");
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], field);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(def["range"]["start"], on(uri, text, field)["position"]);
    }
}

#[test]
fn editor_follows_only_the_typed_list_at_a_selection() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///selection.blasto";
    let text = r#"interface Ticket { seat: u32; }
interface Order { units: u16; }
function show(row: Order, rows: Ticket[], i: u32, nested: Ticket[][]): void {
    if (const row = rows[0]) {
        row.picked;
        const rows: Order[] = [];
        row.unchanged;
        let choice = rows[i];
        choice.inner;
    } else { row.fallback; }
    row.after;
    if (let first = rows[i]) first.single; else first.absent;
    if (true) { const rows = []; const item = rows[i]; item.unknown; }
    const item = rows[i];
    log(`Ticket ${item.inText}`);
    const sublist = nested[i];
    sublist.list;
    const fromCall = get(rows)[0];
    fromCall.call;
    const withFallback = rows[i] ?? get();
    withFallback.mixed;
    if (const other = rows[i] ?? get()) other.guard;
    const rows = rows[0];
    rows.shadow;
}
function generic<Ticket>(rows: Ticket[]): void {
    const row = rows[0];
    row.parameter;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |suffix: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, suffix));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for suffix in ["picked;", "unchanged;", "single;", "inText}", "shadow;"] {
        assert_eq!(fields(suffix), [json!("seat: u32")], "{suffix}");
    }
    for suffix in ["inner;", "fallback;", "after;"] {
        assert_eq!(fields(suffix), [json!("units: u16")], "{suffix}");
    }
    for suffix in [
        "absent;",
        "unknown;",
        "list;",
        "call;",
        "mixed;",
        "guard;",
        "parameter;",
    ] {
        assert!(fields(suffix).is_empty(), "{suffix}");
    }
}

#[test]
fn outline_lists_the_open_market_helpers_and_their_name_ranges() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    assert_eq!(init["capabilities"]["documentSymbolProvider"], true);
    let uri = "file:///market/prices.blasto";
    let text = include_str!("../examples/market/prices.blasto");
    open_program(&mut server, uri, text);
    let params = json!({"textDocument":{"uri":uri}});
    let items = server.request(2, "textDocument/documentSymbol", params.clone());
    assert_eq!(items.as_array().unwrap().len(), 3);
    for (i, (name, kind)) in [("Order", 11), ("subtotal", 12), ("pickup", 12)]
        .iter()
        .enumerate()
    {
        let symbol = &items[i];
        assert_eq!(symbol["name"], *name);
        assert_eq!(symbol["kind"], *kind);
        assert_eq!(symbol["location"]["uri"], uri);
        let span = &symbol["location"]["range"];
        let start = on(uri, text, name)["position"].clone();
        assert_eq!(span["start"], start);
        assert_eq!(span["end"]["line"], start["line"]);
        assert_eq!(
            span["end"]["character"],
            start["character"].as_u64().unwrap() + name.len() as u64
        );
    }
    let new = text.replace("pickup", "collect");
    server.diagnostics(
        "textDocument/didChange",
        json!({
            "textDocument":{"uri":uri,"version":2},"contentChanges":[{"text":new}]
        }),
    );
    let items = server.request(3, "textDocument/documentSymbol", params.clone());
    assert_eq!(items[2]["name"], "collect");

    let mut large = format!("{text}\n//");
    large.push_str(&" ".repeat(1024 * 1024 - large.len()));
    for (version, count) in [(3, 3), (4, 0)] {
        server.diagnostics(
            "textDocument/didChange",
            json!({"textDocument":{"uri":uri,"version":version},"contentChanges":[{"text":large}]}),
        );
        let items = server.request(4, "textDocument/documentSymbol", params.clone());
        assert_eq!(items.as_array().unwrap().len(), count);
        large.push(' ');
    }
}

#[test]
fn outline_includes_the_body_but_selects_only_the_name() {
    let mut server = Server::start();
    server.request(
        1,
        "initialize",
        json!({"capabilities":{"textDocument":{
            "documentSymbol":{"hierarchicalDocumentSymbolSupport":true}
        }}}),
    );
    let uri = "file:///order.blasto";
    let text = concat!(
        "/* 🍎 */ export interface Order { cents: u32; }\r\n",
        "trait Priced { function cost(): u32; }\r\n",
        "enum Status { Open, Paid }\r\n",
        "type Meal = Breakfast | Lunch;\r\n",
        "export async function shop.order(): Promise<u32> {\r\n",
        "  if (true) { console.log(\"} function fake() {}\"); }\r\n",
        "  // interface Hidden {}\r\n",
        "  return 4;\r\n",
        "}\r\n",
        "function function unfinished(",
    );
    // Exercise an incomplete, unsaved buffer including a duplicate keyword.
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","version":1,"text":text
        }}),
    );
    let items = server.request(
        2,
        "textDocument/documentSymbol",
        json!({"textDocument":{"uri":uri}}),
    );
    let entries = [
        ("Order", 11, 0, 0),
        ("Priced", 11, 1, 1),
        ("Status", 10, 2, 2),
        ("Meal", 10, 3, 3),
        ("shop.order", 12, 4, 8),
        ("unfinished", 12, 9, 9),
    ];
    assert_eq!(items.as_array().unwrap().len(), entries.len(), "{items}");
    for (i, (name, kind, first, last)) in entries.into_iter().enumerate() {
        let item = &items[i];
        assert_eq!(item["name"], name);
        assert_eq!(item["kind"], kind);
        assert_eq!(item["range"]["start"]["line"], first);
        assert_eq!(
            item["range"]["end"],
            json!({"line":last,
            "character":text.lines().nth(last).unwrap().encode_utf16().count()})
        );
        let start = on(uri, text, name)["position"].clone();
        assert_eq!(item["selectionRange"]["start"], start);
        assert_eq!(
            item["selectionRange"]["end"],
            json!({"line":first,
            "character":start["character"].as_u64().unwrap()+name.len() as u64})
        );
    }
    assert_eq!(
        items[0]["range"]["start"],
        on(uri, text, "export interface")["position"]
    );
    assert_eq!(
        items[4]["range"]["start"],
        on(uri, text, "export async")["position"]
    );
}

#[test]
fn editor_resolves_the_worksheet_quote_without_a_local_annotation() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///order.blasto";
    let text = include_str!("../examples/desktop-sheet/order.blasto");
    open_program(&mut server, uri, text);
    let order = text.find("interface Order").unwrap();
    for (site, detail) in [("cents;", "cents: u32"), ("valid;", "valid: boolean")] {
        let offset = text.find(&format!("return order.{site}")).unwrap() + "return order.".len();
        let pos = on(uri, text, &text[offset..]);
        let items = server.request(2, "textDocument/completion", pos.clone());
        let fields: Vec<_> = items
            .as_array()
            .unwrap()
            .iter()
            .map(|item| &item["label"])
            .collect();
        assert_eq!(fields, ["lines", "bunches", "cents", "valid"]);
        let info = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(info["contents"]["value"], detail);
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        let field = order + text[order..].find(detail).unwrap();
        assert_eq!(
            def["range"]["start"],
            on(uri, text, &text[field..])["position"]
        );
    }
}

#[test]
fn editor_follows_whole_calls_and_skips_ambiguous_helper_results() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///helpers.blasto";
    let text = r#"interface Row { price: u32; }
interface Other { title: string; }
function show(): void {
    const options = { make: true };
    if (true) { const make = other; }
    let row = make(cost(1, 2));
    row.single;
    if (true) { const row: Other = other(); row.inner; }
    row.outer;
    const rows = list();
    for (const entry of rows) entry.loopItem;
    const saved = rows[1];
    saved.selected;
    rows.map(item => item.callback);
    rows.notOne;
    const chained = make(1).child;
    chained.member;
    const conditional = make(1) ? a : b;
    conditional.fallback;
    const wrapped = pending();
    wrapped.promise;
    const maybe = generic(1);
    maybe.unknown;
    const two = duplicate();
    two.ambiguous;
    const value = external();
    value.missing;
}
function make(cents: u32): Row { }
function list(): Row[] { }
function pending(): Promise<Row> { }
function generic<T>(price: T): Row { }
function duplicate(): Other { }
function duplicate(): Row { }
function local() {
    const make = (price: u32): Other => ({ title: "Other" });
    const row = make(1);
    row.hidden;
}
function callback(make: (price: u32) => Other) {
    const row = make(1);
    row.parameter;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let mut fields = |site: &str| {
        let items = server.request(2, "textDocument/completion", on(uri, text, site));
        items
            .as_array()
            .unwrap()
            .iter()
            .filter(|item| item["kind"] == 5)
            .map(|item| item["detail"].clone())
            .collect::<Vec<_>>()
    };
    for site in ["single;", "outer;", "loopItem;", "selected;", "callback)"] {
        assert_eq!(fields(site), [json!("price: u32")], "{site}");
    }
    assert_eq!(fields("inner;"), [json!("title: string")]);
    for site in [
        "notOne;",
        "member;",
        "fallback;",
        "promise;",
        "unknown;",
        "ambiguous;",
        "missing;",
        "hidden;",
        "parameter;",
    ] {
        assert!(fields(site).is_empty(), "{site}");
    }
}

#[test]
fn editor_distinguishes_callback_type_labels_from_shadowing_arrow_parameters() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///arrow.blasto";
    let text = r#"interface Row { price: u32; }
interface Other { title: string; }
function make(): Row { return { price: 1 }; }
function show(transform: (make: u32) => u32): void {
    const read = (make: () => Other): Other => {
        const row = make();
        console.log(row.price);
        return row.title;
    };
    const outer = make();
    console.log(outer.price);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let hidden = on(uri, text, "price);");
    let fields = server.request(2, "textDocument/completion", hidden.clone());
    assert_eq!(fields, json!([]));
    for method in ["textDocument/hover", "textDocument/definition"] {
        assert!(server.request(3, method, hidden.clone()).is_null());
    }
    let outer = on(uri, text, "price);\n}");
    let fields = server.request(4, "textDocument/completion", outer.clone());
    assert_eq!(fields[0]["detail"], "price: u32");
    let def = server.request(5, "textDocument/definition", outer);
    assert_eq!(
        def["range"]["start"],
        on(uri, text, "price: u32")["position"]
    );
}

#[test]
fn editor_follows_each_product_in_the_shop_catalog() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shop.blasto";
    let text = include_str!("../examples/local-shop/shop.blasto");
    open_program(&mut server, uri, text);
    for path in ["items.book.", "items.pencils.", "items.tape."] {
        let offset = text.find(path).unwrap() + path.len();
        let pos = on(uri, text, &text[offset..]);
        let items = server.request(2, "textDocument/completion", pos.clone());
        assert_eq!(items.as_array().unwrap().len(), 3);
        assert_eq!(items[0]["detail"], "title: string");
        assert_eq!(items[1]["detail"], "cents: u32");
        assert_eq!(items[2]["detail"], "quantity: u8");
        let hover = server.request(3, "textDocument/hover", pos.clone());
        assert_eq!(hover["contents"]["value"], "cents: u32");
        let def = server.request(4, "textDocument/definition", pos);
        assert_eq!(def["uri"], uri);
        assert_eq!(
            def["range"]["start"],
            on(uri, text, "cents: u32")["position"]
        );
    }
}

#[test]
fn editor_uses_the_owners_import_for_a_nested_field() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///sales/main.blasto";
    let money = "file:///sales/money.blasto";
    let decimal = "file:///sales/decimal.blasto";
    let leaf = "/// 🧾\r\nexport interface Decimal { units: i32; }\r\n";
    open_program(&mut server, decimal, leaf);
    open_program(
        &mut server,
        money,
        r#"import { Decimal } from "./decimal.blasto";
export interface Money { amount: Decimal; }"#,
    );
    let text = r#"import { Money } from "./money.blasto";
interface Decimal { unrelated: string; }
interface Ticket { total: Money; }
function main(ticket: Ticket): void {
    console.log("🧾", ticket.total.amount.unx);
    console.log(ticket.total.amount.units);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    let items = server.request(2, "textDocument/completion", on(uri, text, "x);"));
    assert_eq!(items.as_array().unwrap().len(), 1);
    assert_eq!(
        items[0]["textEdit"],
        json!({"newText":"units","range":{
            "start":on(uri,text,"unx")["position"],
            "end":on(uri,text,");\n    console.log(ticket")["position"]
        }})
    );
    let pos = on(uri, text, "units);");
    let info = server.request(3, "textDocument/hover", pos.clone());
    assert_eq!(info["contents"]["value"], "units: i32");
    let def = server.request(4, "textDocument/definition", pos);
    assert_eq!(def["uri"], decimal);
    assert_eq!(
        def["range"]["start"],
        on(decimal, leaf, "units")["position"]
    );
}

#[test]
fn editor_stops_at_optional_items_calls_and_long_paths() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///partial.blasto";
    let text = r#"interface Row { cents: u32; }
interface Box { rows: Row[]; saved?: Row; maybe: Row | null; next: Box; }
function show(cart: Box, rows: Row, next: Row): void {
    cart.rows.list;
    cart.saved.optional;
    cart.maybe.nullable;
    cart.missing.absent;
    get().rows.call;
    cart.next.next.next.next.next.next.next.next.limit;
    cart.next.next.next.next.next.next.next.next.next.past;
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{
            "uri":uri,"languageId":"blasto","text":text,"version":1
        }}),
    );
    for site in [
        "list;",
        "optional;",
        "nullable;",
        "absent;",
        "call;",
        "past;",
    ] {
        let items = server.request(2, "textDocument/completion", on(uri, text, site));
        assert_eq!(items, json!([]), "{site}");
    }
    let items = server.request(3, "textDocument/completion", on(uri, text, "limit;"));
    assert_eq!(items.as_array().unwrap().len(), 4);
    assert_eq!(items[0]["detail"], "rows: Row[]");
}

#[test]
fn format_the_selected_lines_in_their_enclosing_block() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    assert_eq!(
        init["capabilities"]["documentRangeFormattingProvider"],
        true
    );
    let uri = "file:///tmp/order.blasto";
    let text = concat!(
        "function main(): void {  \r\n",
        "if (true) {\r\n",
        "console.log(\"🍵\");  \r\n",
        "console.log(2);  \r\n",
        "}\r\n",
        "}  "
    );
    open_program(&mut server, uri, text);
    let request = |start: (usize, usize), end: (usize, usize)| {
        json!({"textDocument":{"uri":uri},"options":{"insertSpaces":true,"tabSize":2},
               "range":{"start":{"line":start.0,"character":start.1},
                        "end":{"line":end.0,"character":end.1}}})
    };
    let method = "textDocument/rangeFormatting";
    let edits = server.request(2, method, request((2, 3), (3, 0)));
    let end = "console.log(\"🍵\");  ".encode_utf16().count();
    assert_eq!(
        edits,
        json!([{"range":{"start":{"line":2,"character":0},"end":{"line":2,"character":end}},
               "newText":"    console.log(\"🍵\");"}])
    );
    let mut params = request((2, 0), (4, 1));
    params["options"]["insertSpaces"] = json!(false);
    let edits = server.request(3, method, params);
    assert_eq!(edits.as_array().unwrap().len(), 1);
    assert_eq!(
        edits[0]["newText"],
        "\t\tconsole.log(\"🍵\");\r\n\t\tconsole.log(2);\r\n\t}"
    );
    assert_eq!(edits[0]["range"]["end"], json!({"line":4,"character":1}));
    for (id, selection) in [
        (4, request((3, 1), (3, 1))),
        (5, request((4, 0), (2, 1))),
        (6, request((0, 0), (99, 1))),
    ] {
        assert_eq!(server.request(id, method, selection), json!([]));
    }
}

#[test]
fn formatting_a_selection_keeps_template_lines_and_skips_incomplete_files() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///tmp/selection.blasto";
    let method = "textDocument/rangeFormatting";
    let params = json!({"textDocument":{"uri":uri},"range":{
        "start":{"line":1,"character":0},"end":{"line":3,"character":0}}});
    let text = "function main(): void {\nconsole.log(`Mia   \n  tea`);\nconsole.log(3);\n}";
    open_program(&mut server, uri, text);
    assert_eq!(server.request(2, method, params.clone()), json!([]));
    for (version, expected) in [(2, true), (3, false)] {
        let end = if expected { "}" } else { "" };
        let updated = format!("function main(): void {{\nconsole.log(1);\n    \n{end}");
        server.diagnostics("textDocument/didChange",json!({"textDocument":{"uri":uri,"version":version},"contentChanges":[{"text":updated}]}));
        let edits = server.request(version + 1, method, params.clone());
        if expected {
            assert_eq!(edits[0]["newText"], "    console.log(1);\n");
            assert_eq!(edits[0]["range"]["end"], json!({"line":2,"character":4}));
        } else {
            assert_eq!(edits, json!([]));
        }
    }
}

// Each marker begins with the name and ends with enough context to be unique.
// Ask from every use, including both sides of an update.
fn check_local(
    server: &mut Server,
    uri: &str,
    text: &str,
    name: &str,
    markers: &[&str],
    editable: bool,
) {
    let locations: Vec<_> = markers
        .iter()
        .map(|marker| {
            assert!(marker.starts_with(name));
            assert_eq!(text.matches(marker).count(), 1, "{marker}");
            let start = on(uri, text, marker)["position"].clone();
            let mut end = start.clone();
            end["character"] = json!(start["character"].as_u64().unwrap() + name.len() as u64);
            json!({"uri":uri, "range":{"start":start, "end":end}})
        })
        .collect();
    for (marker, location) in markers.iter().zip(&locations) {
        let mut query = on(uri, text, marker);
        assert_eq!(
            server.request(2, "textDocument/definition", query.clone()),
            locations[0],
            "{marker}"
        );
        assert_eq!(
            server.request(3, "textDocument/references", query.clone()),
            json!(locations),
            "{marker}"
        );
        query["context"]["includeDeclaration"] = json!(false);
        assert_eq!(
            server.request(4, "textDocument/references", query.clone()),
            json!(locations[1..]),
            "{marker}"
        );
        assert_eq!(
            server.request(5, "textDocument/prepareRename", query.clone()),
            if editable {
                json!({"range":location["range"],"placeholder":name})
            } else {
                Value::Null
            },
            "{marker}"
        );
        query["newName"] = json!("newValue");
        let edits = server.request(7, "textDocument/rename", query);
        if !editable {
            assert_eq!(edits, Value::Null, "{marker}");
            continue;
        }
        let expected: Vec<_> = locations
            .iter()
            .zip(markers)
            .map(|(site, marker)| {
                // These fixtures use a trailing space and brace for a shorthand field.
                let replacement = if marker.strip_prefix(name) == Some(" }") {
                    format!("{name}: newValue")
                } else {
                    "newValue".to_owned()
                };
                json!({"range":site["range"],"newText":replacement})
            })
            .collect();
        assert_eq!(edits, json!({"changes":{(uri):expected}}), "{marker}");
    }
}

#[test]
fn private_input_rename_keeps_method_parameters_separate() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/box-rates.blasto";
    let text = include_str!("../examples/box-rates.blasto");
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "boxes",
        &["boxes: u32, price", "boxes);"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item: T,", "item.quote"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item: Delivery", "item.perBox"],
        false,
    );
}

#[test]
fn private_inputs_keep_their_scope_and_record_keys() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/items.blasto";
    let text = r#"interface Item { price: u32; }
function item(price: u32): Item { return { price }; }
function charge(price: u32, tax: u32): u32 {
    const costs = [1, 2].map(price => price + 1);
    return price + tax;
}
function note(price: u32): void { console.log(`🍎 price ${price}`); }
function main(): void { const row = item(3); note(row.price); }"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price: u32): Item", "price }"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price: u32,", "price + tax"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price: u32): void", "price}"],
        true,
    );
    let mut clash = on(uri, text, "price + tax");
    clash["newName"] = json!("tax");
    server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":clash}));
    assert_eq!(server.receive()["error"]["code"], -32803);
}

#[test]
fn private_inputs_exclude_routes_exports_namespaces_and_main() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/orders.blasto";
    let text = r#"@GET("/boxes", "cents", boxes <= 25, pickup <= 1)
function quote(boxes: u16, pickup: u8): u16 { return boxes; }
export function tax(extra: u32): u32 { return extra; }
function rate.local(fee: u32): u32 { return fee; }
function main(@stdin line: string): void { console.log(line); }"#;
    open_program(&mut server, uri, text);
    for (name, markers) in [
        ("boxes", &["boxes: u16", "boxes;"][..]),
        ("pickup", &["pickup: u8"][..]),
        ("extra", &["extra: u32", "extra;"][..]),
        ("fee", &["fee: u32", "fee;"][..]),
        ("line", &["line: string", "line);"][..]),
    ] {
        check_local(&mut server, uri, text, name, markers, false);
    }
}

#[test]
fn private_input_rename_uses_the_open_library() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/pricing.blasto";
    let text = "export function total(n: u32): u32 { return n * 2; }
function pair(n: u32): u32 { return total(n); }";
    open_program(&mut server, uri, text);
    open_program(
        &mut server,
        "file:///C:/shop/main.blasto",
        r#"import { total } from "./pricing.blasto";
function main(): void { console.log(total(3)); }"#,
    );
    check_local(
        &mut server,
        uri,
        text,
        "n",
        &["n: u32): u32 { return total", "n);"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "n",
        &["n: u32): u32 { return n", "n * 2"],
        false,
    );
}

#[test]
fn local_counter_and_helper_keep_separate_definitions_and_references() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/pottery/guests.blasto";
    open_program(&mut server, uri, "function main(): void {}");
    let text = concat!(
        "function count(n: u32): u32 { return n; }\r\n",
        "test.each(0, 2, n => count(n) === n);\r\n",
        "function main(): void {\r\n",
        "    let count = 0; // count\r\n",
        "    const unused = 2;\r\n",
        "    count = count + 1;\r\n",
        "    console.log(`🍵 count ${count}`);\r\n",
        "    console.log(count(2));\r\n",
        "}"
    );
    assert_eq!(
        server.diagnostics(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":uri,"version":2},"contentChanges":[{"text":text}]
            })
        ),
        json!([])
    );
    check_local(
        &mut server,
        uri,
        text,
        "count",
        &["count = 0", "count = count", "count +", "count}"],
        true,
    );
    check_local(&mut server, uri, text, "n", &["n: u32", "n; }"], true);
    check_local(
        &mut server,
        uri,
        text,
        "n",
        &["n =>", "n) ===", "n);"],
        true,
    );
    check_local(&mut server, uri, text, "unused", &["unused ="], true);
    let calls = server.request(6, "textDocument/references", on(uri, text, "count(2)"));
    assert_eq!(calls.as_array().unwrap().len(), 3);
    assert_eq!(
        calls[0]["range"]["start"],
        on(uri, text, "count(n:")["position"]
    );
}

#[test]
fn local_shadowing_is_limited_to_the_selected_scope() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/queue.blasto";
    let text = r#"function main(): void {
    let item = 4;
    const line: u32[] = [];
    line.push(item);
    const next = line.map(item => item + 1);
    for (const [i, item] of next.entries()) { console.log(i, item + 2); }
    if (const item = line.pop()) { console.log(item + 3); } else { console.log(item + 4); }
    item++;
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item = 4", "item);", "item + 4", "item++"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item =>", "item + 1"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item] of", "item + 2"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item = line", "item + 3"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "line",
        &["line:", "line.push", "line.map", "line.pop"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "next",
        &["next =", "next.entries"],
        true,
    );
}

#[test]
fn guard_rename_reads_the_outer_key_before_binding_the_map_value() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/counts.blasto";
    let text = r#"interface Sale { count: u32; }
function main(): void {
    const count = 1;
    const sold: Map<u32, u32> = new Map();
    sold.set(1, 4);
    if (let count = sold.get(count)) {
        count++;
        const sale: Sale = { count };
        console.log(sale.count);
    } else { console.log(count + 1); }
    console.log(count + 2);
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "count",
        &["count = 1", "count))", "count + 1", "count + 2"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "count",
        &["count = sold", "count++", "count }"],
        true,
    );
}

#[test]
fn guard_rename_separates_the_json_value_from_the_error() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/read.blasto";
    let text = r#"function main(): void {
    const data = "[7]";
    if (const data: string[] = JSON.parse(data)) {
        console.log(data.length);
    } else (const data: JSON.Error) {
        console.log(data.code, data.path, data.reason);
    }
    console.log(data);
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "data",
        &["data =", "data))", "data);"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "data",
        &["data: string", "data.length"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "data",
        &["data: JSON", "data.code", "data.path", "data.reason"],
        true,
    );
    let mut clash = on(uri, text, "data.path");
    clash["newName"] = json!("main");
    server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":clash}));
    assert_eq!(server.receive()["error"]["code"], -32803);
}

#[test]
fn guard_rename_restores_the_first_error_after_checking_a_backup() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/backup.blasto";
    let text = &include_str!("../examples/job_050.blasto").replace("\r\n", "\n");
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "tooBig",
        &["tooBig) {\n        let", "tooBig ?"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "tooBig",
        &[
            "tooBig) {\n            if",
            "tooBig) {\n                backupStatus",
        ],
        true,
    );
}

#[test]
fn loop_rename_distinguishes_the_counter_from_its_start_value() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/counter.blasto";
    let text = r#"function main(): void {
    const seat: u32 = 1;
    for (let seat: u32 = seat; seat < 4; ++seat) {
        console.log(`🍵 seat ${seat}`);
    }
    console.log(seat);
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "seat",
        &["seat: u32 = 1", "seat; seat", "seat);"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "seat",
        &["seat: u32 = seat", "seat <", "seat) {", "seat}"],
        true,
    );
}

#[test]
fn loop_rename_preserves_shorthand_and_nested_scopes() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/order.blasto";
    let text = r#"interface Row { cost: u32; }
function main(): void {
    const cost: u32[] = [3, 5];
    for (let cost of cost) {
        cost++;
        for (const cost of [7]) { console.log(cost + 1); }
        const row: Row = { cost };
        console.log(row.cost);
    }
    console.log(cost.length);
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "cost",
        &["cost: u32[]", "cost) {", "cost.length"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "cost",
        &["cost of cost", "cost++", "cost }"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "cost",
        &["cost of [", "cost +"],
        true,
    );
}

#[test]
fn loop_rename_keeps_map_keys_values_and_discards_separate() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/prices.blasto";
    let text = r#"function main(): void {
    const prices = new Map<string, u32>();
    prices.set("Tea", 125);
    for (const [name, price] of prices) { console.log(name, price); }
    for (const [_, cents] of prices) { console.log(cents); }
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "name",
        &["name, price]", "name, price)"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price]", "price);"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "cents",
        &["cents]", "cents);"],
        true,
    );
    assert_eq!(
        server.request(8, "textDocument/prepareRename", on(uri, text, "_,")),
        Value::Null
    );
    let mut clash = on(uri, text, "price]");
    clash["newName"] = json!("name");
    server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":clash}));
    assert_eq!(server.receive()["error"]["code"], -32803);
}

#[test]
fn local_reads_exclude_field_names_and_dotted_helpers() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/menu.blasto";
    let text = r#"interface Order { price: u32; }
function menu.at(n: u32): u32 { return n; }
function main(): void {
    const menu = [5, 7];
    const price = menu.at(0) ?? 0;
    const a: Order = { price };
    const b: Order = { price: price + 1 };
    console.log(a.price, b.price, menu.at(9));
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price = menu", "price }", "price +"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "menu",
        &["menu =", "menu.at(0)"],
        true,
    );
    let calls = server.request(6, "textDocument/references", on(uri, text, "menu.at(9)"));
    assert_eq!(calls.as_array().unwrap().len(), 2);
    assert_eq!(
        calls[0]["range"]["start"],
        on(uri, text, "menu.at(n")["position"]
    );
}

#[test]
fn local_references_follow_callbacks_collections_and_pattern_guards() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/class.blasto";
    let text = r#"enum Booking { Group(size: u32), Empty }
function guests(b: Booking, rate: (n: u32) => u32): u32 {
    return match (b) {
        Booking.Group(size) if (size > 2) => rate(size),
        Booking.Group(size) => size,
        Booking.Empty => 0,
    };
}
function main(): void {
    const seen = new Set<u32>();
    seen.add(1);
    seen.delete(2);
    const needed = new Set<u32>();
    console.log(needed.isSubsetOf(seen), seen.isSupersetOf(needed), seen.isDisjointFrom(needed));
    seen.clear();
    let totals: u32[] = [];
    if (totals.tryPush(2)) { console.log(totals.length); } else { console.log("Full"); }
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "size",
        &["size) if", "size >", "size),"],
        true,
    );
    check_local(&mut server, uri, text, "size", &["size) =>", "size,"], true);
    check_local(
        &mut server,
        uri,
        text,
        "rate",
        &["rate:", "rate(size"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "seen",
        &[
            "seen =",
            "seen.add",
            "seen.delete",
            "seen),",
            "seen.isSupersetOf",
            "seen.isDisjointFrom",
            "seen.clear",
        ],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "totals",
        &["totals:", "totals.tryPush", "totals.length"],
        true,
    );
}

#[test]
fn match_rename_keeps_guard_and_body_together_and_preserves_record_keys() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/guests.blasto";
    let text = r#"enum Ticket { Group(size: u32, paid: boolean), Empty }
interface Row { size: u32; }
function main(): void {
    const size = 3;
    const booking = Ticket.Group(size, true);
    match (booking) {
        Ticket.Group(size, paid) if (paid && size > 1) => {
            const row: Row = { size };
            console.log(row.size);
        },
        Ticket.Group(size, _) => { console.log(size + 1); },
        Ticket.Empty => { console.log(size + 2); },
    }
    console.log(size);
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "size",
        &["size = 3", "size, true", "size + 2", "size);\n}"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "size",
        &["size, paid", "size >", "size }"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "paid",
        &["paid) if", "paid &&"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "size",
        &["size, _", "size + 1"],
        true,
    );
    for marker in ["_) =>", "size: u32, paid"] {
        assert_eq!(
            server.request(8, "textDocument/prepareRename", on(uri, text, marker)),
            Value::Null
        );
    }
}

#[test]
fn arrow_rename_keeps_captures_and_function_type_labels_separate() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/price.blasto";
    let text = r#"function fee(extra: u32): (price: u32) => u32 {
    return (price: u32): u32 => price + extra;
}
function main(): void {
    const price = 4;
    const add = (price: u32): u32 => { return price + 2; };
    const apply = fee(price);
    console.log(add(price), apply(1));
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price: u32): u32 => price", "price + extra"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price = 4", "price);", "price),"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price: u32): u32 => {", "price + 2"],
        true,
    );
    assert_eq!(
        server.request(
            8,
            "textDocument/prepareRename",
            on(uri, text, "price: u32) =>")
        ),
        Value::Null
    );
}

#[test]
fn reduce_rename_excludes_the_starting_value_and_rejects_a_collision() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/sum.blasto";
    let text = r#"function main(): void {
    const sum = 3;
    const prices = [1, 2];
    const cost = prices.reduce((sum, price) => sum + price, sum);
    console.log(cost);
}"#;
    open_program(&mut server, uri, text);
    check_local(&mut server, uri, text, "sum", &["sum = 3", "sum);"], true);
    check_local(
        &mut server,
        uri,
        text,
        "sum",
        &["sum, price", "sum +"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "price",
        &["price) =>", "price, sum"],
        true,
    );
    let mut clash = on(uri, text, "price) =>");
    clash["newName"] = json!("sum");
    server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":clash}));
    assert_eq!(server.receive()["error"]["code"], -32803);
}

#[test]
fn range_rename_checks_the_edited_comparison_length() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/range.blasto";
    let text = format!(
        r#"function price(text: string, amount: u32): u32 {{ return amount; }}
test.eachInclusive(1, 2, cost => price("{}", cost) === cost);
function main(): void {{}}"#,
        "x".repeat(420)
    );
    open_program(&mut server, uri, &text);
    check_local(
        &mut server,
        uri,
        &text,
        "cost",
        &["cost =>", "cost) ===", "cost);"],
        true,
    );
    // Two uses of a 38-byte name put this comparison exactly at 512 bytes.
    let mut query = on(uri, &text, "cost =>");
    query["newName"] = json!("y".repeat(38));
    let edited = server.request(8, "textDocument/rename", query.clone());
    assert_eq!(edited["changes"][uri].as_array().unwrap().len(), 3);
    query["newName"] = json!("y".repeat(39));
    server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":query}));
    assert_eq!(server.receive()["error"]["code"], -32803);
}

#[test]
fn local_references_include_cancellation_await_and_task_join() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/price.blasto";
    let text = r#"function twice(n: u32): u32 { return n * 2; }
function pair(n: u32): u32 {
    const job = Task.spawn(twice, n);
    return Task.join(job);
}
async function price(n: u32): Promise<u32> { return n + 2; }
async function main(): Promise<void> {
    const coffee = price(4);
    const tea = price(3);
    coffee.cancel();
    const total = await tea;
    console.log(total);
}"#;
    open_program(&mut server, uri, text);
    check_local(&mut server, uri, text, "job", &["job =", "job);"], true);
    check_local(
        &mut server,
        uri,
        text,
        "coffee",
        &["coffee =", "coffee.cancel"],
        true,
    );
    check_local(&mut server, uri, text, "tea", &["tea =", "tea;"], true);
}

#[test]
fn local_rename_versions_unsaved_edits_and_keeps_record_keys() {
    let mut server = Server::start();
    server.request(
        1,
        "initialize",
        json!({"capabilities":{"workspace":{"workspaceEdit":{"documentChanges":true}}}}),
    );
    let uri = "file:///C:/shop/total.blasto";
    open_program(&mut server, uri, "function main(): void {}");
    let text = concat!(
        "interface Row { cost: u32; }\r\n",
        "function main(): void {\r\n",
        "    const cost = 3; // cost\r\n",
        "    const row: Row = { cost, // key\r\n    };\r\n",
        "    console.log(`🍎 cost ${cost}`, row.cost);\r\n",
        "}"
    );
    assert_eq!(
        server.diagnostics(
            "textDocument/didChange",
            json!({"textDocument":{"uri":uri,"version":14},"contentChanges":[{"text":text}]})
        ),
        json!([])
    );
    let mut query = on(uri, text, "cost}");
    query["newName"] = json!("amount");
    let edits = server.request(2, "textDocument/rename", query);
    let change = &edits["documentChanges"][0];
    assert_eq!(change["textDocument"], json!({"uri":uri,"version":14}));
    let edits = change["edits"].as_array().unwrap();
    assert_eq!(edits.len(), 3);
    for (edit, (token, replacement)) in edits.iter().zip([
        ("cost =", "amount"),
        ("cost,", "cost: amount"),
        ("cost}", "amount"),
    ]) {
        assert_eq!(edit["range"]["start"], on(uri, text, token)["position"]);
        assert_eq!(edit["newText"], replacement);
    }
}

#[test]
fn local_rename_checks_names_and_accepts_spaced_template_calls() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/price.blasto";
    let text = "function main(): void { let fee = 2; const tax = 3; console.log(fee, tax); }";
    open_program(&mut server, uri, text);
    let mut query = on(uri, text, "fee,");
    query["newName"] = json!("fee");
    assert_eq!(
        server.request(2, "textDocument/rename", query.clone()),
        json!({"changes":{}})
    );
    for name in [
        "",
        "_",
        "if",
        "tax",
        "1price",
        "a.b",
        "💵",
        "html",
        &"n".repeat(129),
    ] {
        query["newName"] = json!(name);
        server.send(json!({"jsonrpc":"2.0","id":3,"method":"textDocument/rename","params":query}));
        let reply = server.receive();
        assert_eq!(reply["error"]["code"], -32803, "{name}: {reply}");
        assert!(reply.get("result").is_none());
    }
    for (i, call) in [
        "html.template",
        "html . template",
        "html // page\n . template",
    ]
    .iter()
    .enumerate()
    {
        let uri = &format!("file:///C:/shop/page{i}.blasto");
        let text =
            &r#"function main(): void { const fee = 3; console.log(CALL("<p>{{ fee }}</p>")); }"#
                .replace("CALL", call);
        open_program(&mut server, uri, text);
        check_local(&mut server, uri, text, "fee", &["fee =", "fee }}"], true);
    }
    let uri = "file:///C:/shop/receipt.blasto";
    let text = r#"function main(): void { const fee = 3; console.log("html.template", fee); }"#;
    open_program(&mut server, uri, text);
    check_local(&mut server, uri, text, "fee", &["fee =", "fee);"], true);
}

#[test]
fn template_rename_follows_values_conditions_and_loop_sources() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/packing.blasto";
    let text = include_str!("../examples/job_021.blasto");
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "subtotal",
        &["subtotal =", "subtotal;", "subtotal}¢"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "hasItems",
        &["hasItems =", "hasItems %}"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "lines",
        &["lines:", "lines.push", "lines %}"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "totalCents",
        &["totalCents =", "totalCents +=", "totalCents }}"],
        true,
    );
}

#[test]
fn template_rename_separates_shadowed_names_and_checks_the_edited_scope() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/menu.blasto";
    let text = r#"function main(): void {
    const item = "Tea";
    const names = ["Sam"];
    console.log(item, html.template("{% for item in names %}{{ item }}{% endfor %}"));
    if (true) {
        const item = "Soup";
        console.log(html.template("<p>{{ item }}</p>"));
    }
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item = \"Tea", "item,"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item = \"Soup", "item }}</p>"],
        true,
    );

    // A draft can mention a missing input. Do not silently bind it by renaming a local.
    let uri = "file:///C:/shop/draft.blasto";
    let text = r#"function main(): void {
    const cost = 3;
    console.log(cost, html.template("<p>{{ price }}</p>"));
}"#;
    open_program(&mut server, uri, text);
    let mut query = on(uri, text, "cost =");
    query["newName"] = json!("price");
    server.send(json!({"jsonrpc":"2.0","id":8,"method":"textDocument/rename","params":query}));
    let reply = server.receive();
    assert_eq!(reply["error"]["code"], -32803, "{reply}");
    assert!(reply.get("result").is_none());
}

#[test]
fn template_references_use_source_positions_after_decoding() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/special.blasto";
    let text = r#"function page(title: string): string {
    return html.template(`<p>🍵 title \\ \"\n{{ title }}</p>
<p>\t{{title}} and {{ title}}</p>`);
}
function main(): void { console.log(page("Tea")); }"#
        .replace('\n', "\r\n");
    open_program(&mut server, uri, &text);
    check_local(
        &mut server,
        uri,
        &text,
        "title",
        &["title:", "title }}", "title}} and", "title}}</p>"],
        true,
    );
    let query = on(uri, &text, "title \\\\");
    assert_eq!(
        server.request(8, "textDocument/references", query),
        Value::Null
    );
}

#[test]
fn a_template_loop_hides_the_outer_name_only_in_its_body() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/choices.blasto";
    let text = r#"function main(): void {
    const item = "Soup";
    const meals = ["Tea"];
    console.log(html.template('{{ item }}{% for item in meals %}{{item}}{% endfor %}{{item }}'));
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item =", "item }}{%", "item }}'"],
        true,
    );
    check_local(
        &mut server,
        uri,
        text,
        "meals",
        &["meals =", "meals %}"],
        true,
    );
    check_local(&mut server, uri, text, "item", &["item in", "item}}"], true);
}

#[test]
fn template_rename_rejects_a_loop_that_would_hide_a_read() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/labels.blasto";
    let text = r#"function main(): void {
    const label = "Price";
    const items = ["Tea"];
    console.log(html.template("<p>{{ label }}</p>{% for item in items %}{{ label }} {{ item }}{% endfor %}"));
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "label",
        &["label =", "label }}</p>", "label }} {{"],
        true,
    );
    for marker in ["label =", "label }}</p>", "label }} {{"] {
        let mut query = on(uri, text, marker);
        query["newName"] = json!("item");
        server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":query}));
        let reply = server.receive();
        assert_eq!(reply["error"]["code"], -32803, "{reply}");
        assert!(reply.get("result").is_none());
    }
    check_local(
        &mut server,
        uri,
        text,
        "item",
        &["item in", "item }}"],
        true,
    );
}

#[test]
fn template_rename_keeps_main_inputs_fixed() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/welcome.blasto";
    let text = r#"function main(guest: string): void {
    console.log(html.template("<p>{{ guest }}</p>"));
}"#;
    open_program(&mut server, uri, text);
    check_local(
        &mut server,
        uri,
        text,
        "guest",
        &["guest:", "guest }}"],
        false,
    );
}

#[test]
fn template_loops_restore_the_nearest_item_after_endfor() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/options.blasto";
    let text = r#"function main(): void {
    const flags = [true, false];
    const meals = ["Tea"];
    console.log(html.template(`🍵\t{% for choice in flags %}
{% if choice %}{% for choice in meals %}{{ choice }}{% endfor %}{% endif %}
{{choice}}{% endfor %}`));
}"#
    .replace('\n', "\r\n");
    open_program(&mut server, uri, &text);
    check_local(
        &mut server,
        uri,
        &text,
        "choice",
        &["choice in flags", "choice %}", "choice}}"],
        true,
    );
    check_local(
        &mut server,
        uri,
        &text,
        "choice",
        &["choice in meals", "choice }}"],
        true,
    );
}

#[test]
fn template_rename_rejects_capture_between_loops() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/labels.blasto";
    let text = r#"function main(): void {
    const rows = ["Soup"];
    console.log(html.template("{% for dish in rows %}{% for side in rows %}{{dish}} {{side}}{% endfor %}{% endfor %}"));
}"#;
    open_program(&mut server, uri, text);
    for (marker, name) in [("dish in", "side"), ("side}}", "dish")] {
        let mut query = on(uri, text, marker);
        query["newName"] = json!(name);
        server.send(json!({"jsonrpc":"2.0","id":9,"method":"textDocument/rename","params":query}));
        let reply = server.receive();
        assert_eq!(reply["error"]["code"], -32803, "{reply}");
        assert!(reply.get("result").is_none());
    }
}

#[test]
fn template_list_lookup_precedes_its_item_declaration() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/team.blasto";
    let text = r#"function main(): void {
    const team = ["Sam"];
    console.log(html.template("{% for team in team %}{{team}}{% endfor %}"));
}"#;
    open_program(&mut server, uri, text);
    check_local(&mut server, uri, text, "team", &["team =", "team %}"], true);
    check_local(&mut server, uri, text, "team", &["team in", "team}}"], true);
}

fn hint(server: &mut Server, uri: &str, text: &str, before: &str) -> Value {
    let end = text.find(before).unwrap() + before.len();
    let prefix = &text[..end];
    server.request(
        3,
        "textDocument/signatureHelp",
        json!({
            "textDocument":{"uri":uri},
            "position":{"line":prefix.matches('\n').count(),
                "character":prefix.rsplit('\n').next().unwrap().encode_utf16().count()}
        }),
    )
}

#[test]
fn signature_help_tracks_the_innermost_call_and_returns_to_the_outer_one() {
    let mut server = Server::start();
    let init = server.request(1, "initialize", json!({}));
    assert_eq!(
        init["capabilities"]["signatureHelpProvider"]["triggerCharacters"],
        json!(["(", ","])
    );
    let uri = "file:///prices.blasto";
    let text = r#"function cost(price: u32, count: u32): u32 { return price * count; }
function order(name: string, cents: u32, tip: u32): u32 { return cents + tip; }
function main(): void {
    console.log(order("🍵,)", cost(125, 3), 25));
}"#;
    open_program(&mut server, uri, text);
    let outer = "function order(name: string, cents: u32, tip: u32): u32";
    for (before, index) in [
        ("console.log(order(", 0),
        (r#""🍵,)"#, 0),
        (r#""🍵,)", "#, 1),
        ("125, 3)", 1),
        ("125, 3),", 2),
    ] {
        let result = hint(&mut server, uri, text, before);
        assert_eq!(result["signatures"][0]["label"], outer, "{before}");
        assert_eq!(result["activeParameter"], index);
    }
    let inner = hint(&mut server, uri, text, "125,");
    assert_eq!(
        inner,
        json!({"signatures":[{"label":"function cost(price: u32, count: u32): u32",
        "parameters":[{"label":"price: u32"},{"label":"count: u32"}]}],
        "activeSignature":0,"activeParameter":1})
    );
    for before in ["function order(", "25)", "25));"] {
        assert_eq!(hint(&mut server, uri, text, before), Value::Null);
    }
}

#[test]
fn signature_help_uses_the_open_import_while_a_call_is_unfinished() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/main.blasto";
    let lib = "file:///C:/shop/prices.blasto";
    open_program(
        &mut server,
        lib,
        "export function order(items: u32[], rate: u32): u32 { return rate; }",
    );
    let text="import { order } from \"./prices.blasto\";\r\nfunction main(): void { order([1, 2], /* 🫖 , ) */ ";
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    let result = hint(&mut server, uri, text, text);
    assert_eq!(result["activeParameter"], 1, "{result}");
    assert_eq!(
        result["signatures"][0]["parameters"][1]["label"],
        "rate: u32"
    );
    server.diagnostics("textDocument/didChange",json!({"textDocument":{"uri":lib,"version":2},
        "contentChanges":[{"text":"export function order(items: u32[], tax: u32): u32 { return tax; }"}]}));
    let edited = hint(&mut server, uri, text, text);
    assert_eq!(
        edited["signatures"][0]["parameters"][1]["label"],
        "tax: u32"
    );
}

#[test]
fn signature_help_keeps_callback_and_generic_parameters_together() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///cart.blasto";
    let text = r#"function useRate<T>(fn: (x: u32, y: u32) => u32, item: Result<T, string>, fee: u32): u32 { return fee; }
function main(): void {
    useRate<Tea>((a, b) => a + b, make<Tea, string>({ name: "tea", cost: 100 }), 50);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    let result = hint(&mut server, uri, text, "100 }), ");
    assert_eq!(result["activeParameter"], 2, "{result}");
    assert_eq!(
        result["signatures"][0]["parameters"],
        json!([
            {"label":"fn: (x: u32, y: u32) => u32"},
            {"label":"item: Result<T, string>"},
            {"label":"fee: u32"}
        ])
    );
}

#[test]
fn signature_help_skips_hidden_unknown_and_non_call_sites() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///checks.blasto";
    let text = r#"function rate(amount: u32): u32 { return amount; }
function sale(rate: (n: u32) => u32): void { rate(1); }
test(rate(2) === 2);
function main(): void {
    // rate(3
    console.log("rate(4");
    item.rate(5);
    missing(6);
    rate(7, 8);
    const rate = (x: u32) => x;
    rate(9);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    for before in [
        "rate(1",
        "rate(3",
        "rate(4",
        "rate(5",
        "missing(6",
        "rate(7,",
        "rate(9",
    ] {
        assert_eq!(
            hint(&mut server, uri, text, before),
            Value::Null,
            "{before}"
        );
    }
    assert_eq!(hint(&mut server, uri, text, "rate(2")["activeParameter"], 0);
}

#[test]
fn signature_help_uses_the_receiver_and_returns_from_nested_methods() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///guests.blasto";
    let text = r#"function change(names: string[], name: string): string[] {
    return names.with(-1, name.replace("🍵,", "Tea"));
}
function main(): void {}"#;
    open_program(&mut server, uri, text);
    for (before, index) in [("names.with(", 0), ("with(-1,", 1), (r#""Tea")"#, 1)] {
        let result = hint(&mut server, uri, text, before);
        assert_eq!(
            result["signatures"][0],
            json!({"label":"with(i64, string): string[]",
            "parameters":[{"label":"i64"},{"label":"string"}]})
        );
        assert_eq!(result["activeParameter"], index);
    }
    let inner = hint(&mut server, uri, text, r#""🍵,","#);
    assert_eq!(inner["activeParameter"], 1);
    assert_eq!(
        inner["signatures"][0]["label"],
        "replace(string, string): string"
    );
}

#[test]
fn signature_help_preserves_collection_types_and_unsaved_inputs() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///orders.blasto";
    let text = r#"function main(): void {
    const counts = new Map<string, u32>();
    counts.set("tea", 2);
    const seats = new Set<u8>();
    seats.union(seats);
    seats.clear();
    const items = counts.values();
    items.reduce((total, item) => total + item, "#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    for (before, label, index) in [
        (r#"counts.set("tea","#, "set(string, u32): void", 1),
        ("seats.union(", "union(Set<u8>): Set<u8>", 0),
        ("seats.clear(", "clear(): void", 0),
        ("+ item,", "reduce((total: U, item: u32) => U, U): U", 1),
    ] {
        let result = hint(&mut server, uri, text, before);
        assert_eq!(result["signatures"][0]["label"], label, "{before}");
        assert_eq!(result["activeParameter"], index);
    }
    let reduce = hint(&mut server, uri, text, "items.reduce(");
    assert_eq!(
        reduce["signatures"][0]["parameters"],
        json!([
            {"label":"(total: U, item: u32) => U"}, {"label":"U"}
        ])
    );
}

#[test]
fn signature_help_tracks_nested_trait_calls_before_the_last_input_is_typed() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///sign.blasto";
    let text = r#"trait Sign {
    price(): Result<Option<u32>, string>;
    show(price: Result<Option<u32>, string>, title: string): string;
}
function display<T extends Sign>(sign: T): string {
    return sign.show(
        sign.price(), /* 🍵, */ "#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    let inner = hint(&mut server, uri, text, "sign.price(");
    assert_eq!(
        inner["signatures"][0],
        json!({"label":"price(): Result<Option<u32>, string>", "parameters":[]})
    );
    for (before, index) in [("sign.show(", 0), ("sign.price()", 0), (text, 1)] {
        let result = hint(&mut server, uri, text, before);
        assert_eq!(result["activeParameter"], index, "{before}");
        assert_eq!(
            result["signatures"][0],
            json!({"label":"show(price: Result<Option<u32>, string>, title: string): string",
            "parameters":[{"label":"price: Result<Option<u32>, string>"},{"label":"title: string"}]})
        );
    }
}

#[test]
fn signature_help_requires_one_visible_trait_method_and_a_direct_call() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///shipping.blasto";
    let text = r#"trait Rates { quote(n: u32): u32; }
trait Rates { quote(n: u32): u32; }
trait Shop {
    fee(n: u32): u32;
    fee(name: string): u32;
    count(n: u32): u32;
}
function bill<T extends Rates>(rate: T): u32 { return rate.quote(1); }
function show<T extends Shop>(shop: T): u32 {
    shop.fee(1);
    shop.missing(1);
    shop.count(1, 2);
    const copy = shop;
    copy.count(1);
    return order.shop.count(1);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    for before in [
        "rate.quote(",
        "shop.fee(",
        "shop.missing(",
        "shop.count(1,",
        "copy.count(",
        "order.shop.count(",
    ] {
        assert_eq!(
            hint(&mut server, uri, text, before),
            Value::Null,
            "{before}"
        );
    }
}

#[test]
fn signature_help_skips_unsupported_and_hidden_methods() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///orders.blasto";
    let text = r#"function rates.get(): u32 { return 1; }
function get(): u32 { return 2; }
function list(rates: Map<string, u32>, counts: Map<string, u32>, ids: u32[]): void {
    rates.get();
    counts.get("tea");
    counts.set("tea", 2);
    counts.clear();
    counts.size();
    counts.entries();
    missing.get();
    order.counts.get();
    ids.join(",");
    ids.with(0, 1, 2);
    ids.with<u32>(0, 2);
    if (true) {
        const ids = 1;
        ids.at(0);
    }
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    for before in [
        "    rates.get(",
        "counts.set(",
        "counts.clear(",
        "counts.size(",
        "counts.entries(",
        "missing.get(",
        "order.counts.get(",
        "ids.join(",
        "ids.with(0, 1,",
        "ids.with<u32>(",
        "ids.at(",
    ] {
        assert_eq!(
            hint(&mut server, uri, text, before),
            Value::Null,
            "{before}"
        );
    }
    let read = hint(&mut server, uri, text, "counts.get(");
    assert_eq!(read["signatures"][0]["label"], "get(string): u32");
}

#[test]
fn signature_help_recognizes_exported_async_helpers_only() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///C:/shop/main.blasto";
    let lib = "file:///C:/shop/count.blasto";
    let source = r#"/// Add one.
export async function next(n: u8): Promise<u8> { return n + 1; }
async function hidden(n: u8): Promise<u8> { return n; }"#;
    open_program(&mut server, lib, source);
    let text = r#"import { next } from "./count.blasto";
async function main(): Promise<void> {
    console.log(await next(2));
}"#;
    open_program(&mut server, uri, text);
    let result = hint(&mut server, uri, text, "await next(");
    assert_eq!(
        result["signatures"][0]["label"],
        "async function next(n: u8): Promise<u8>"
    );
    assert_eq!(result["signatures"][0]["parameters"][0]["label"], "n: u8");
    let hover = server.request(4, "textDocument/hover", on(uri, text, "next(2"));
    assert!(hover["contents"]["value"]
        .as_str()
        .unwrap()
        .ends_with("Add one."));
    let private = text.replace("next", "hidden");
    server.diagnostics(
        "textDocument/didChange",
        json!({"textDocument":{"uri":uri,"version":2},
        "contentChanges":[{"text":private}]}),
    );
    assert_eq!(
        hint(&mut server, uri, &private, "await hidden("),
        Value::Null
    );
}

#[test]
fn signature_help_uses_the_imported_library_name_and_alias() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///menu.blasto";
    let text = r#"import { extension, join as menuPath } from "blasto:path";
function main(): void {
    console.log(extension(menuPath("🍵, café", "menu.txt")));
}"#;
    open_program(&mut server, uri, text);
    let inner = hint(&mut server, uri, text, r#""🍵, café", "#);
    assert_eq!(
        inner,
        json!({
            "activeSignature":0, "activeParameter":1, "signatures":[{
                "label":"menuPath(base: string, child: string): string",
                "parameters":[{"label":"base: string"},{"label":"child: string"}]
            }]
        })
    );
    let outer = hint(&mut server, uri, text, r#""menu.txt")"#);
    assert_eq!(outer["activeParameter"], 0);
    assert_eq!(
        outer["signatures"][0]["label"],
        "extension(path: string): string"
    );
    let unfinished = text.split_once(r#""menu.txt""#).unwrap().0;
    server.diagnostics(
        "textDocument/didChange",
        json!({"textDocument":{"uri":uri,"version":2},
        "contentChanges":[{"text":unfinished}]}),
    );
    assert_eq!(hint(&mut server, uri, unfinished, unfinished), inner);
}

#[test]
fn signature_help_distinguishes_omitted_library_values_from_options() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///orders.blasto";
    let text = r#"import { command } from "blasto:redis";
function main(): void {
    console.log(command("HVALS", ["bakery"]));
    console.log(command("PING", { base64: true }));
    console.log(command("GETRANGE", ["a", 0, 99], { base64: true }));
}"#;
    open_program(&mut server, uri, text);
    let normal = hint(&mut server, uri, text, r#""HVALS", "#);
    assert_eq!(
        normal["signatures"][0]["label"],
        "command(name: string, values?: list | string): string"
    );
    assert_eq!(
        normal["signatures"][0]["parameters"][1]["label"],
        "values?: list | string"
    );
    for (marker, index) in [(r#""PING", { "#, 1), ("99], { ", 2)] {
        let result = hint(&mut server, uri, text, marker);
        assert_eq!(result["activeParameter"], index, "{marker}");
        assert_eq!(
            result["signatures"][0]["parameters"][index]["label"],
            "{ options }"
        );
    }
}

#[test]
fn signature_help_rejects_unavailable_library_calls_and_out_of_range_inputs() {
    let mut server = Server::start();
    server.request(1, "initialize", json!({}));
    let uri = "file:///lookup.blasto";
    let text = r#"import { join as build } from "blasto:path";
import { version } from "blasto:memcached";
function show(build: (n: u32) => u32): void { build(1); }
function main(): void {
    version();
    join("a", "b");
    items.build("c");
    build("a", "b", "c");
    build("a", "b", { other: 1 });
    build("a", { other: 2 });
    const build = (n: u32) => n;
    build(3);
}"#;
    server.diagnostics(
        "textDocument/didOpen",
        json!({"textDocument":{"uri":uri,"text":text,"version":1}}),
    );
    let empty = hint(&mut server, uri, text, "version(");
    assert_eq!(empty["signatures"][0]["label"], "version(): string");
    assert_eq!(empty["signatures"][0]["parameters"], json!([]));
    for site in [
        "build(1",
        "join(",
        "items.build(",
        r#""b", "c"#,
        "other: 1",
        "other: 2",
        "build(3",
    ] {
        assert_eq!(hint(&mut server, uri, text, site), Value::Null, "{site}");
    }
}
