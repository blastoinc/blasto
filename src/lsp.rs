//! A synchronous stdio server. Only the framing writer owns stdout.
mod references;
mod symbols;

use crate::{frontend, modules, spec};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

fn read_frame(reader: &mut impl BufRead) -> io::Result<Option<Vec<u8>>> {
    let mut length = None;
    let mut header = String::new();
    loop {
        header.clear();
        if reader.read_line(&mut header)? == 0 {
            return Ok(None);
        }
        if header == "\r\n" || header == "\n" {
            break;
        }
        if let Some((key, value)) = header.split_once(':') {
            if key.eq_ignore_ascii_case("Content-Length") {
                length = value.trim().parse::<usize>().ok();
            }
        }
    }
    let size = length
        .filter(|n| *n <= 32 * 1024 * 1024)
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "invalid Content-Length"))?;
    let mut body = vec![0; size];
    reader.read_exact(&mut body)?;
    Ok(Some(body))
}

fn send(out: &mut impl Write, message: Value) -> io::Result<()> {
    let body = message.to_string();
    write!(out, "Content-Length: {}\r\n\r\n{body}", body.len())?;
    out.flush()
}

fn error(id: &Value, code: i32, message: &str) -> Value {
    json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":message}})
}

fn file_path(uri: &str) -> Option<PathBuf> {
    let raw = uri.strip_prefix("file://")?;
    let raw = raw
        .strip_prefix("localhost/")
        .or_else(|| raw.strip_prefix('/'))?;
    let mut bytes = Vec::new();
    #[cfg(not(windows))]
    bytes.push(b'/');
    let mut chars = raw.bytes();
    while let Some(c) = chars.next() {
        bytes.push(if c == b'%' {
            let hex = [chars.next()?, chars.next()?];
            u8::from_str_radix(std::str::from_utf8(&hex).ok()?, 16).ok()?
        } else {
            c
        });
    }
    let path = PathBuf::from(String::from_utf8(bytes).ok()?);
    path.is_absolute().then_some(path)
}

fn file_uri(path: &Path) -> String {
    let mut uri = String::from("file://");
    #[cfg(windows)]
    uri.push('/');
    for c in path.to_string_lossy().bytes() {
        match c {
            #[cfg(windows)]
            b'\\' => uri.push('/'),
            b'/' | b'-' | b'.' | b'_' | b'~' | b':' => uri.push(c as char),
            _ if c.is_ascii_alphanumeric() => uri.push(c as char),
            _ => uri.push_str(&format!("%{c:02X}")),
        }
    }
    uri
}

fn same_open_path(left: &Path, right: &Path) -> bool {
    let mut left = left.iter();
    let mut right = right.iter();
    loop {
        match (left.next(), right.next()) {
            (Some(a), Some(b)) if a.eq_ignore_ascii_case(b) => {}
            (None, None) => return true,
            _ => return false,
        }
    }
}

// Match the ASCII case folding used by open_document, even for missing files
// that cannot be canonicalized. Keep the original paths for reads and errors.
fn import_key(path: &Path) -> PathBuf {
    PathBuf::from(path.as_os_str().to_ascii_lowercase())
}

fn open_document<'a>(
    documents: &'a HashMap<String, String>,
    candidate: &Path,
) -> Option<&'a String> {
    if let Some(text) = documents.get(&file_uri(candidate)) {
        return Some(text);
    }
    documents.iter().find_map(|(uri, text)| {
        let path = file_path(uri)?;
        same_open_path(&path, candidate).then_some(text)
    })
}

fn line_at(source: &str, line: usize) -> Option<(usize, &str)> {
    let start = if line == 0 {
        0
    } else {
        source.match_indices('\n').nth(line - 1)?.0 + 1
    };
    Some((start, source[start..].split(['\r', '\n']).next()?))
}

fn offset(source: &str, pos: &Value) -> Option<usize> {
    let (start, line) = line_at(source, pos["line"].as_u64()? as usize)?;
    let mut units = pos["character"].as_u64()? as usize;
    for (i, c) in line.char_indices() {
        if units < c.len_utf16() {
            return Some(start + i);
        }
        units -= c.len_utf16();
    }
    Some(start + line.len())
}

// Convert sorted source offsets to UTF-16 positions in one pass.
fn forward_position(source: &str) -> impl FnMut(usize) -> Value + '_ {
    let (mut previous, mut line, mut character) = (0, 0, 0);
    move |at: usize| {
        for c in source[previous..at].chars() {
            if c == '\n' {
                line += 1;
                character = 0;
            } else {
                character += c.len_utf16();
            }
        }
        previous = at;
        json!({"line":line,"character":character})
    }
}

fn range(source: &str, start: usize, end: usize) -> Value {
    let position = |i| {
        let prefix = &source[..i];
        let line = prefix.bytes().filter(|b| *b == b'\n').count();
        let character = prefix.rsplit('\n').next().unwrap().encode_utf16().count();
        json!({"line":line,"character":character})
    };
    json!({"start":position(start),"end":position(end)})
}

// Use the whole document for delimiter and template context. Layout never
// changes line breaks, so we can take the same lines from both versions.
fn selected_edit(source: &str, formatted: &str, selection: &Value) -> Option<Value> {
    let start = offset(source, &selection["start"])?;
    let end = offset(source, &selection["end"])?;
    if start >= end {
        return None;
    }
    let first = selection["start"]["line"].as_u64()? as usize;
    let mut last = selection["end"]["line"].as_u64()? as usize;
    // An exclusive end at column zero leaves that line alone.
    if source.as_bytes()[end - 1] == b'\n' {
        last = last.checked_sub(1)?;
    }
    let lines = |text: &str| {
        let (begin, _) = line_at(text, first)?;
        let (finish, body) = line_at(text, last)?;
        Some(begin..finish + body.len())
    };
    let original = lines(source)?;
    let replacement = formatted.get(lines(formatted)?)?;
    if source.get(original.clone())? == replacement {
        return None;
    }
    Some(json!({"range":range(source, original.start, original.end),"newText":replacement}))
}

fn open_project(
    path: &Path,
    source: &str,
    documents: &HashMap<String, String>,
    cached_only: bool,
    mut track: impl FnMut(&Path),
) -> Result<modules::Project, crate::backend::Failure> {
    let packages = crate::packages::Session::open(path)?;
    let mut packages = if cached_only {
        packages.cached_only()
    } else {
        packages
    };
    let root = path.parent().unwrap_or(Path::new(""));
    let read = |candidate: &Path| {
        // Opening a missing helper can repair an incomplete project.
        track(candidate);
        if let Some(text) = open_document(documents, candidate) {
            return Ok(text.clone());
        }
        let relative = candidate
            .strip_prefix(root)
            .map_err(|_| crate::backend::Failure::io("invalid module path"))?;
        // read_module requires a canonical root. Windows canonicalize adds a
        // \\?\ prefix, so the URI path cannot be passed through unchanged.
        let disk_root = root.canonicalize().unwrap_or_else(|_| root.to_owned());
        modules::read_module(&disk_root, relative).map_err(|e| {
            crate::backend::Failure::new(
                "import",
                format!("cannot load {}: {e}", relative.display()),
            )
        })
    };
    modules::Project::load_open(
        path,
        source.to_owned(),
        &mut packages,
        read,
        |error, import| {
            let Some(file) = error.file() else {
                return error;
            };
            let message = dependency_message(
                path,
                file,
                error.line().unwrap_or(1),
                error.column().unwrap_or(1),
                error.message(),
            );
            crate::backend::Failure::new("import", message)
                .at_line(import.line)
                .at_column(import.column)
        },
    )
}

fn dependency_message(
    entry: &Path,
    file: &Path,
    line: usize,
    column: usize,
    message: &str,
) -> String {
    let relative = file
        .strip_prefix(entry.parent().unwrap_or(Path::new("")))
        .unwrap_or(file);
    format!("{}:{line}:{column}: {message}", relative.display())
}

fn diagnostics(
    uri: &str,
    source: &str,
    documents: &HashMap<String, String>,
    cached_only: bool,
    check: &mut Check,
) -> Vec<Value> {
    let is_spec = uri.ends_with(".blastospec");
    let (line, col, message) = if is_spec {
        match spec::check_buffer(source) {
            Ok(()) => return vec![],
            Err(e) => e,
        }
    } else {
        let path = file_path(uri).unwrap_or_default();
        match open_project(&path, source, documents, cached_only, |file| {
            check.imports.push(import_key(file))
        }) {
            Err(e) => (
                e.line().unwrap_or(1),
                e.column().unwrap_or(1),
                e.message().to_owned(),
            ),
            Ok(project) => {
                // Map mode checks both entry points and standalone exported libraries.
                let mapped = frontend::translate_map(&project);
                if mapped
                    .as_ref()
                    .err()
                    .is_none_or(|e| matches!(e.hint, crate::error_help::Hint::Main))
                {
                    if let Some(diagnostic) = symbols::literal_mismatch(source) {
                        return vec![diagnostic];
                    }
                }
                let e = match mapped {
                    Ok(code) => {
                        let Some((diagnostic, name)) =
                            symbols::field_spelling(source, &code, &project.files[0].imports)
                        else {
                            return vec![];
                        };
                        check.field_fix = Some(name);
                        return vec![diagnostic];
                    }
                    Err(e) => e,
                };
                let unit = project
                    .files
                    .iter()
                    .rev()
                    .find(|u| u.line <= e.line)
                    .unwrap();
                if let Some(index) = unit.entry_import {
                    let import = &project.files[0].imports[index];
                    (
                        import.line,
                        import.column,
                        dependency_message(
                            &path,
                            &unit.path,
                            e.line - unit.line + 1,
                            e.column,
                            &e.message,
                        ),
                    )
                } else {
                    (e.line, e.column, e.message)
                }
            }
        }
    };
    let (base, text) = line_at(source, line.saturating_sub(1)).unwrap_or((source.len(), ""));
    let index = col.saturating_sub(1);
    // serde_json counts bytes. The frontend counts Unicode scalars.
    let i = if is_spec {
        let mut i = index.min(text.len());
        while !text.is_char_boundary(i) {
            i -= 1;
        }
        i
    } else {
        text.char_indices().nth(index).map_or(text.len(), |p| p.0)
    };
    let end = i + text[i..].chars().next().map_or(0, char::len_utf8);
    vec![json!({"range":range(source,base+i,base+end),"severity":1,
        "source":if is_spec {"BlastoSpec"} else {"Blasto"},"message":message})]
}

#[derive(Default)]
struct Check {
    field_fix: Option<String>,
    imports: Vec<PathBuf>,
    items: Vec<Value>,
}

#[derive(Default)]
struct Server {
    documents: HashMap<String, String>,
    checks: BTreeMap<String, Check>,
    pending: Vec<String>,
    versions: HashMap<String, i64>,
    document_changes: bool,
    quick_fixes: bool,
    hierarchical_symbols: bool,
    initialized: bool,
    shutdown: bool,
}

impl Server {
    fn publish(&mut self, uri: &str, refresh: bool) -> Option<Value> {
        let items = if let Some(text) = self.documents.get(uri) {
            // A background recheck must not fetch packages or create a lockfile.
            let mut check = Check::default();
            let items = diagnostics(uri, text, &self.documents, refresh, &mut check);
            check.items = items.clone();
            let previous = self.checks.insert(uri.to_owned(), check);
            if refresh && previous.is_some_and(|old| old.items == items) {
                return None;
            }
            items
        } else {
            self.checks.remove(uri);
            Vec::new()
        };
        Some(
            json!({"jsonrpc":"2.0","method":"textDocument/publishDiagnostics","params":{"uri":uri,"diagnostics":items}}),
        )
    }

    // Offer only the correction from our latest check. A client can filter
    // diagnostics, but its message and data never supply replacement text.
    fn field_action(&self, params: &Value) -> Option<Value> {
        let uri = params["textDocument"]["uri"].as_str()?;
        if !self.quick_fixes || !uri.ends_with(".blasto") {
            return None;
        }
        let version = self.versions.get(uri)?;
        let check = self.checks.get(uri)?;
        let name = check.field_fix.as_ref()?;
        let diagnostic = check.items.first()?;
        let span = &diagnostic["range"];
        let context = &params["context"];
        if let Some(only) = context.get("only") {
            if !only.as_array()?.iter().any(|kind| kind == "quickfix") {
                return None;
            }
        }
        if !context["diagnostics"].as_array()?.iter().any(|d| {
            d["source"] == diagnostic["source"]
                && d["message"] == diagnostic["message"]
                && d["range"] == *span
        }) {
            return None;
        }
        // A cursor can sit at either end. A nonempty selection must
        // actually overlap the field, not just touch the next character.
        let position = |p: &Value| Some((p["line"].as_u64()?, p["character"].as_u64()?));
        let start = position(&params["range"]["start"])?;
        let end = position(&params["range"]["end"])?;
        let first = position(&span["start"])?;
        let last = position(&span["end"])?;
        if start > end
            || start > last
            || end < first
            || (start != end && (start == last || end == first))
        {
            return None;
        }
        Some(json!({
            "title":format!("Change field to `{name}`"), "kind":"quickfix",
            "diagnostics":[diagnostic],
            "edit":{"documentChanges":[{
                "textDocument":{"uri":uri,"version":version},
                "edits":[{"range":span,"newText":name}]
            }]}
        }))
    }

    fn queue_importers(&mut self, changed: &HashSet<PathBuf>, skip: Option<&str>) {
        // Checks include failed and transitive reads. Queue each open importer
        // once in URI order, even when a save generates several file events.
        self.pending = self
            .checks
            .iter()
            .filter(|(uri, check)| {
                Some(uri.as_str()) != skip
                    && check.imports.iter().any(|file| changed.contains(file))
            })
            .map(|(uri, _)| uri.clone())
            .collect();
    }

    fn sync(&mut self, method: &str, params: &Value) -> Option<Value> {
        if method == "workspace/didChangeWatchedFiles" {
            let changed: HashSet<_> = params["changes"]
                .as_array()?
                .iter()
                .filter(|event| matches!(event["type"].as_u64(), Some(1..=3)))
                .filter_map(|event| file_path(event["uri"].as_str()?))
                .map(|path| import_key(&path))
                .collect();
            if !changed.is_empty() {
                self.queue_importers(&changed, None);
            }
            return None;
        }
        let doc = &params["textDocument"];
        let uri = doc["uri"].as_str()?;
        match method {
            "textDocument/didOpen" => {
                self.documents
                    .insert(uri.into(), doc["text"].as_str()?.into());
            }
            "textDocument/didChange" => {
                let change = params["contentChanges"].as_array()?.last()?;
                *self.documents.get_mut(uri)? = change["text"].as_str()?.into();
            }
            "textDocument/didSave" => {
                if let Some(text) = params["text"].as_str() {
                    self.documents.insert(uri.into(), text.into());
                }
            }
            "textDocument/didClose" => {
                self.documents.remove(uri);
            }
            _ => return None,
        }
        if method != "textDocument/didSave" {
            if let Some(version) = doc["version"]
                .as_i64()
                .filter(|_| method != "textDocument/didClose")
            {
                self.versions.insert(uri.into(), version);
            } else {
                self.versions.remove(uri);
            }
        }
        let reply = self.publish(uri, false);
        if let Some(path) = file_path(uri) {
            self.queue_importers(&HashSet::from([import_key(&path)]), Some(uri));
        }
        reply
    }

    fn handle(&mut self, msg: Value) -> Option<Value> {
        let id = &msg["id"];
        let params = &msg["params"];
        let method = msg["method"].as_str().unwrap_or_default();
        if msg["jsonrpc"] != "2.0" || method.is_empty() {
            return Some(error(id, -32600, "Invalid request"));
        }
        if msg.get("id").is_none() {
            if !self.initialized || self.shutdown || method == "initialized" {
                return None;
            }
            return self.sync(method, params);
        }
        let result = match method {
            "initialize" if !self.initialized => {
                self.initialized = true;
                self.document_changes =
                    params["capabilities"]["workspace"]["workspaceEdit"]["documentChanges"] == true;
                self.quick_fixes = self.document_changes
                    && params["capabilities"]["textDocument"]["codeAction"]
                        ["codeActionLiteralSupport"]
                        .is_object();
                self.hierarchical_symbols = params["capabilities"]["textDocument"]
                    ["documentSymbol"]["hierarchicalDocumentSymbolSupport"]
                    == true;
                let rename =
                    if params["capabilities"]["textDocument"]["rename"]["prepareSupport"] == true {
                        json!({"prepareProvider":true})
                    } else {
                        json!(true)
                    };
                json!({"capabilities":{
                    "textDocumentSync":{"openClose":true,"change":1,"save":{"includeText":true}},
                    "hoverProvider":true,"definitionProvider":true,"documentFormattingProvider":true,
                    "documentRangeFormattingProvider":true, "codeActionProvider":self.quick_fixes,
                    "implementationProvider":true,"referencesProvider":true,"renameProvider":rename,"documentSymbolProvider":true,
                    "signatureHelpProvider":{"triggerCharacters":["(",","]},
                    "completionProvider":{"triggerCharacters":[".",":","\"","{",","]}
                }})
            }
            _ if !self.initialized => return Some(error(id, -32002, "Server not initialized")),
            _ if self.shutdown || method == "initialize" => {
                return Some(error(id, -32600, "Invalid request"))
            }
            "shutdown" => {
                self.shutdown = true;
                Value::Null
            }
            "textDocument/codeAction" => {
                Value::Array(self.field_action(params).into_iter().collect())
            }
            "textDocument/documentSymbol" => {
                let Some(uri) = params["textDocument"]["uri"].as_str() else {
                    return Some(error(id, -32602, "Missing document URI"));
                };
                let Some(text) = self.documents.get(uri) else {
                    return Some(error(id, -32602, "Document is not open"));
                };
                if uri.ends_with(".blasto") {
                    symbols::outline(uri, text, self.hierarchical_symbols)
                } else {
                    json!([])
                }
            }
            "textDocument/formatting" | "textDocument/rangeFormatting" => {
                let uri = params["textDocument"]["uri"].as_str().unwrap_or("");
                let Some(text) = self.documents.get(uri) else {
                    return Some(error(id, -32602, "Document is not open"));
                };
                let indent = if params["options"]["insertSpaces"] == false {
                    "\t".to_owned()
                } else {
                    " ".repeat(
                        params["options"]["tabSize"]
                            .as_u64()
                            .unwrap_or(4)
                            .clamp(1, 8) as usize,
                    )
                };
                match crate::style::format(text, &indent) {
                    Ok(updated) if uri.ends_with(".blasto") && &updated != text => {
                        if method == "textDocument/rangeFormatting" {
                            match selected_edit(text, &updated, &params["range"]) {
                                Some(edit) => json!([edit]),
                                None => json!([]),
                            }
                        } else {
                            json!([{"range":range(text, 0, text.len()),"newText":updated}])
                        }
                    }
                    _ => json!([]),
                }
            }
            "textDocument/completion"
            | "textDocument/signatureHelp"
            | "textDocument/hover"
            | "textDocument/definition"
            | "textDocument/implementation"
            | "textDocument/references"
            | "textDocument/prepareRename"
            | "textDocument/rename" => {
                let Some(uri) = params["textDocument"]["uri"].as_str() else {
                    return Some(error(id, -32602, "Missing document URI"));
                };
                let Some(text) = self.documents.get(uri) else {
                    return Some(error(id, -32602, "Document is not open"));
                };
                let Some(at) = offset(text, &params["position"]) else {
                    return Some(error(id, -32602, "Invalid position"));
                };
                if uri.ends_with(".blastospec") {
                    Value::Null
                } else if matches!(
                    method,
                    "textDocument/definition"
                        | "textDocument/implementation"
                        | "textDocument/references"
                        | "textDocument/prepareRename"
                        | "textDocument/rename"
                ) {
                    match self.binding_request(method, uri, text, at, params) {
                        Ok(Value::Null) if method == "textDocument/definition" => {
                            symbols::request(method, uri, text, at, &self.documents)
                        }
                        Ok(result) => result,
                        Err(reason) => return Some(error(id, -32803, reason)),
                    }
                } else {
                    symbols::request(method, uri, text, at, &self.documents)
                }
            }
            _ => return Some(error(id, -32601, "Method not found")),
        };
        Some(json!({"jsonrpc":"2.0","id":id,"result":result}))
    }
}

pub(crate) fn run() -> io::Result<ExitCode> {
    let mut server = Server::default();
    let mut input = io::stdin().lock();
    let mut out = io::stdout().lock();
    while let Some(body) = read_frame(&mut input)? {
        let Ok(msg) = serde_json::from_slice::<Value>(&body) else {
            send(&mut out, error(&Value::Null, -32700, "Parse error"))?;
            continue;
        };
        if msg["method"] == "exit" {
            return Ok(if server.shutdown {
                ExitCode::SUCCESS
            } else {
                ExitCode::FAILURE
            });
        }
        if let Some(reply) = server.handle(msg) {
            send(&mut out, reply)?;
        }
        for uri in std::mem::take(&mut server.pending) {
            if let Some(update) = server.publish(&uri, true) {
                send(&mut out, update)?;
            }
        }
    }
    Ok(ExitCode::FAILURE)
}
