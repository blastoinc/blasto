//! Build a local Worker from parsed HTTP routes. The JS host handles HTTP, while
//! a single WASI command dispatches to the same typed helpers as the native server.
use crate::backend::{self, Failure, Scratch};
use crate::frontend::Translation;
use crate::stdlib::{self, Host, Module};
use crate::web::{QueryKind, Route};
use crate::Options;
use std::fs;
use std::path::PathBuf;

const ADAPTER: &str = include_str!("worker.mjs.template");
const MODULE_TYPES: &str = include_str!("module.d.mts.template");
const CONNECT_TYPES: &str = include_str!("connect.d.mts.template");
const CONFIG: &str = r#"{
  "name": "blasto-local-example",
  "main": "worker.mjs",
  "compatibility_date": "2025-09-01",
  "workers_dev": false,
  "preview_urls": false,
  "dev": { "ip": "127.0.0.1", "port": 8844 }
}
"#;

// The first argument identifies the route in declaration order. Parse and
// check the bounds again in WASI, even when running the module without JS.
fn dispatch(code: &mut Translation, routes: &[Route]) {
    if routes.iter().any(Route::has_text_query) {
        crate::web::add_query_text(code);
    }
    // The host closes what a visit leaves open, but only the program can tell
    // Kafka that it is gone. That comes before the result, which ends the visit.
    let kafka = |usage: &stdlib::Usage| usage.modules.iter().any(|m| m.name == "kafka");
    let leave = if code.stdlib.as_ref().is_some_and(kafka) {
        "let _kafka = BlastoKafkaVisit; "
    } else {
        ""
    };
    // With a standard module, saved replies follow the route's own arguments
    // and "=" separates a result from a request for the next reply.
    let (rest, prefix) = if code.stdlib.is_some() {
        (r#"is_some_and(|arg| arg != "--std")"#, "=")
    } else {
        ("is_some()", "")
    };
    code.emit(1, "fn main() {");
    code.emit(1, "let mut args = std::env::args().skip(1);");
    code.emit(1, "match args.next().as_deref() {");
    for (index, route) in routes.iter().enumerate() {
        let line = route.line;
        code.emit(line, &format!(r#"Some("{index}") => {{"#));
        let mut args = Vec::new();
        for (i, param) in route.params.iter().enumerate() {
            if param.kind == QueryKind::Boolean {
                code.emit(line, &format!(
                    "let p{i} = args.next().and_then(|s| s.parse::<bool>().ok()).unwrap_or_else(|| std::process::exit(2));"
                ));
                args.push(format!("p{i}"));
                continue;
            }
            if param.kind == QueryKind::Text {
                // The host prefixes raw text so a value cannot be confused with
                // the marker separating host replies from route arguments.
                code.emit(line, &format!(
                    r#"let Some(p{i}) = args.next().and_then(|s| blasto_query_text(s.strip_prefix('?')?, {}).ok()) else {{ println!("{prefix}0"); return; }};"#,
                    param.max
                ));
                args.push(format!("p{i}.as_str().into()"));
                continue;
            }
            code.emit(line, &format!(
                "let p{i} = args.next().and_then(|s| s.parse::<u32>().ok()).filter(|v| ({}..={}).contains(v)).unwrap_or_else(|| std::process::exit(2));",
                param.min, param.max
            ));
            // Route::add_param ensures the checked bound fits the helper's argument type.
            args.push(format!("p{i}.try_into().unwrap()"));
        }
        if let Some(body) = &route.body {
            code.emit(line, &format!(
                r#"let Some(body) = args.next().and_then(|s| blasto_try_record::<Record_{}>(s).ok()) else {{ println!("{prefix}0"); return; }};"#,
                body.ty
            ));
            args.push("&body".into());
        }
        code.emit(
            line,
            &format!("if args.next().{rest} {{ std::process::exit(2); }}"),
        );
        if route.websocket {
            code.emit(
                line,
                "let visitor = blasto_websocket_welcome(BlastoWebsocketSource);",
            );
            args.insert(0, "visitor.as_str().into()".into());
            let call = format!("{{ {leave}f_{}({}); }}", route.helper, args.join(", "));
            code.emit(line, &call);
            code.emit(line, "},");
            continue;
        }
        let mut call = format!("f_{}({})", route.helper, args.join(", "));
        if route.result_schema.is_some() {
            call = format!("blasto_json_encode({call})");
        }
        // For bodies and text queries the leading digit distinguishes a failed
        // decode from any successful return, including the literal string "0".
        let tag = if route.body.is_some() || route.has_text_query() {
            "1"
        } else {
            ""
        };
        code.emit(
            line,
            &format!(r#"println!("{prefix}{tag}{{}}", {{ {leave}{call} }});"#),
        );
        code.emit(line, "},");
    }
    code.emit(1, "_ => std::process::exit(2),");
    code.emit(1, "}");
    code.emit(1, "}");
}

fn routes_json(routes: &[Route]) -> String {
    format!(
        "[{}]",
        routes.iter().map(Route::json).collect::<Vec<_>>().join(",")
    )
}

// A visitor can stay for a long time, so the program pauses while it waits. A
// request for one reply starts the program again instead.
fn host(routes: &[Route]) -> Host {
    if routes.iter().any(|route| route.websocket) {
        Host::WorkerModule
    } else {
        Host::Worker
    }
}

// Body streams and standard modules need an async handler. Only standard
// modules need the Worker's environment. Other handlers stay synchronous.
fn adapter(modules: &[&Module], routes: &[Route], origins: &str) -> String {
    let mut wasi = include_str!("wasi.mjs.template").to_owned();
    let (handler, call) = if modules.is_empty() {
        (
            "function handle(request)",
            "invoke(program, [String(index), ...args])",
        )
    } else {
        wasi.push('\n');
        wasi.push_str(&stdlib::worker_hosts(modules, host(routes)));
        (
            "async function handle(request, env)",
            "await invokeWithHosts(program, [String(index), ...args], env)",
        )
    };
    let (visits, visit, handler, call) = if routes.iter().any(|route| route.websocket) {
        (
            include_str!("visit.mjs.template").to_owned() + "\n",
            "\n  if (routes[index].websocket) return visit(request, env, ctx, index, args)",
            "async function handle(request, env, ctx)",
            "(await run(program, [String(index), ...args], env, { maxBytes: Infinity })).slice(1)",
        )
    } else {
        (String::new(), "", handler, call)
    };
    let (handler, body) = if routes.iter().any(|r| r.body.is_some()) {
        wasi.push_str(include_str!("worker_body.mjs.template"));
        let handler = if modules.is_empty() {
            "async function handle(request)"
        } else {
            handler
        };
        (
            handler,
            r#"if (routes[index].body) {
    const input = await readJsonBody(request, routes[index].body.maxBytes)
    if (typeof input !== 'string') return reply(input, {
      error: input === 413 ? 'body_too_large' : input === 415 ? 'unsupported_media_type' : 'invalid_request',
    })
    args.push(input)
  }"#,
        )
    } else {
        (handler, "")
    };
    ADAPTER
        .replace("__BLASTO_CORS__", origins)
        .replace("__BLASTO_READ_BODY__", body)
        .replace("__BLASTO_WASI__", &wasi)
        .replace("__BLASTO_VISITS__", &visits)
        .replace("__BLASTO_VISIT__", visit)
        .replace("__BLASTO_HANDLER__", handler)
        .replace("__BLASTO_CALL__", call)
}

pub fn doctor(opt: &Options) -> Result<std::process::ExitCode, Failure> {
    let source = fs::read_to_string(&opt.source)?;
    let project = crate::modules::Project::load(&opt.source, source)?;
    let mut code =
        crate::frontend::translate_project(&project, crate::frontend::Mode::Server, false)?;
    crate::web::check_paths(&code, &opt.expected_routes)?;
    let routes = std::mem::take(&mut code.routes);
    if routes.is_empty() {
        return Err(Failure::new(
            "route",
            r#"no @GET routes found. Add @GET("/") above a pure helper."#,
        ));
    }
    stdlib::link(&mut code, host(&routes));
    dispatch(&mut code, &routes);
    let scratch = Scratch::new(&std::env::temp_dir())?;
    backend::worker_tools(&scratch, opt)?;
    // Type-check the same dispatch as a real build. Never execute input code.
    backend::compile(&scratch, &code, opt, true)?;
    if opt.json {
        println!(
            r#"{{"ok":true,"schema":"blasto.doctor.v1","target":"cloudflare-workers","rust_target":"wasm32-wasip1","file":{},"routes":{}}}"#,
            backend::quoted(&opt.source.to_string_lossy()),
            routes_json(&routes)
        );
    } else {
        println!("Cloudflare Workers check passed. Rust and wasm32-wasip1 are ready.");
        for route in routes {
            println!("{} {} calls {}", route.label(), route.path, route.helper);
        }
        println!("Use blasto build with --emit=worker --release to build the Worker.");
    }
    Ok(std::process::ExitCode::SUCCESS)
}

pub fn compile(
    scratch: &Scratch,
    mut code: Translation,
    opt: &Options,
) -> Result<PathBuf, Failure> {
    let routes = std::mem::take(&mut code.routes);
    let modules = stdlib::link(&mut code, host(&routes));
    dispatch(&mut code, &routes);
    let program = backend::compile(scratch, &code, opt, false)?;
    let metadata = routes_json(&routes);
    let directory = scratch.0.join("worker");
    fs::create_dir(&directory)?;
    fs::rename(program, directory.join("program.wasm"))?;
    fs::write(
        directory.join("worker.mjs"),
        adapter(
            &modules,
            &routes,
            &serde_json::to_string(&opt.cors_origins).unwrap(),
        )
        .replace("__BLASTO_ROUTES__", &metadata),
    )?;
    fs::write(directory.join("routes.json"), metadata + "\n")?;
    fs::write(directory.join("wrangler.jsonc"), CONFIG)?;
    Ok(directory)
}

/// Keep the program's own `main` and add the JavaScript that makes its calls.
/// An existing Worker imports both files and decides when to run the program.
pub fn compile_module(
    scratch: &Scratch,
    mut code: Translation,
    opt: &Options,
) -> Result<PathBuf, Failure> {
    stdlib::check_target(&code, opt)?;
    if code.reads_stdin {
        return Err(Failure::new(
            "target",
            "@stdin does not support Cloudflare Workers. Use an ordinary input and pass the text to run",
        ));
    }
    let modules = stdlib::link(&mut code, Host::WorkerModule);
    let program = backend::compile(scratch, &code, opt, false)?;
    let directory = scratch.0.join("worker-module");
    fs::create_dir(&directory)?;
    fs::rename(program, directory.join("program.wasm"))?;
    let host = include_str!("wasi.mjs.template").to_owned()
        + "\n"
        + &stdlib::worker_hosts(&modules, Host::WorkerModule);
    let mut types = MODULE_TYPES.to_owned();
    if host.contains("export function useConnect") {
        types.push_str(CONNECT_TYPES);
        fs::write(directory.join("node.mjs"), stdlib::NODE_JS)?;
        fs::write(directory.join("node.d.mts"), stdlib::NODE_TYPES)?;
    }
    fs::write(directory.join("host.mjs"), host)?;
    fs::write(directory.join("host.d.mts"), types)?;
    Ok(directory)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn worker_entry_uses_parsed_routes_even_when_main_is_first() {
        let source = r#"
            function main(n: u16): void { console.log(n); }
            @GET("/hi", "message")
            function greeting(): string { return "Hello"; }
            @GET("/items", "items", count >= 1 && count <= 5)
            function items(count: u8): u8 { return count; }
        "#;
        let mut code = crate::frontend::translate_server(source).unwrap();
        let routes = std::mem::take(&mut code.routes);
        dispatch(&mut code, &routes);
        assert_eq!(ADAPTER.matches("__BLASTO_ROUTES__").count(), 1);
        assert_eq!(code.rust.matches("fn main()").count(), 1);
        let entry = code.rust.split_once("fn main()").unwrap().1;
        assert!(entry.contains("f_greeting()"));
        assert!(entry.contains("f_items(p0.try_into().unwrap())"));
        assert!(entry.contains("(1..=5).contains(v)"));
        assert_eq!(code.rust.lines().count(), code.lines.len());

        let plain = adapter(&[], &[], "[]");
        assert!(plain.contains("export function handle(request) {"));
        assert!(plain.contains("const value = invoke(program, [String(index), ...args])"));
        assert!(!plain.contains("fetch(") && !plain.contains("async "));
        assert_eq!(plain.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn every_kind_of_visit_leaves_its_kafka_groups() {
        let source = r#"import { next } from "blasto:kafka";
            import { send } from "blasto:websocket";
            @GET("/read")
            function read(): string { return next("1") ?? ""; }
            @WEBSOCKET("/orders")
            function orders(visitor: string): void { send(visitor, next("1") ?? ""); }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        stdlib::link(&mut code, host(&routes));
        dispatch(&mut code, &routes);
        let entry = code.rust.split_once("fn main()").unwrap().1;
        for call in ["f_read()", "f_orders(visitor.as_str().into())"] {
            let visit = format!("{{ let _kafka = BlastoKafkaVisit; {call}");
            assert!(entry.contains(&visit), "{entry}");
        }
    }

    #[test]
    fn a_worker_answers_http_calls_outside_the_wasi_program() {
        let source = r#"import { get } from "blasto:http";
            @GET("/menu", "menu", day <= 7)
            function menu(day: u8): string {
                return get(`https://example.com/${day}`, { bearerEnv: "MENU_TOKEN" }) ?? "";
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(!code.rust.contains("reqwest"));
        assert!(!code.rust.contains("std::env::var"));
        let entry = code.rust.split_once("fn main()").unwrap().1;
        assert!(entry.contains(r#"is_some_and(|arg| arg != "--std")"#));
        assert!(entry.contains(r#"println!("={}", { f_menu("#));

        let script = adapter(&modules, &[], "[]");
        assert!(script.contains("export async function handle(request, env) {"));
        assert!(script.contains("await invokeWithHosts(program, "));
        assert!(script.contains("const hosts = { http: host_http }"));
        assert!(script.contains("redirect: 'manual'"));
        assert!(script.contains("env?.[key]"));
        assert_eq!(script.matches("await fetch(").count(), 1);
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn a_worker_answers_sql_calls_with_a_d1_binding() {
        let source = r#"import { query } from "blasto:sql";
            @GET("/menu", "menu", price <= 100)
            function menu(price: u8): string {
                const sql = "SELECT name FROM menu WHERE price <= ?";
                return query(sql, JSON.stringify([price]), { binding: "MENU_DB" }) ?? "[]";
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(code.rust.contains("Some(\"MENU_DB\")"));
        for native in ["sqlx::", "tokio::", "std::env::var("] {
            assert!(!code.rust.contains(native), "{native}");
        }

        let script = adapter(&modules, &[], "[]");
        assert!(script.contains("const hosts = { sql: host_sql }"));
        assert!(script.contains("env?.[request.binding]"));
        assert!(script.contains("database.prepare(request.sql).bind(...inputs)"));
        for call in ["statement.all()", "statement.first()", "statement.run()"] {
            assert_eq!(script.matches(call).count(), 1, "{call}");
        }
        assert!(!script.contains("fetch("));
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn a_worker_answers_redis_calls_with_a_kv_binding() {
        let source = r#"import { get, set } from "blasto:redis";
            @GET("/menu", "menu", day <= 7)
            function menu(day: u8): string {
                const saved = set(`menu-${day}`, "Tea", { ttlSeconds: 60 }) ?? "";
                return get(`menu-${day}`, { binding: "MENU_KV" }) ?? saved;
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(code.rust.contains("Some(\"MENU_KV\")"));
        for native in ["redis::", "rustls::", "std::env::var("] {
            assert!(!code.rust.contains(native), "{native}");
        }

        let script = adapter(&modules, &[], "[]");
        assert!(script.contains("const hosts = { redis: host_redis }"));
        assert!(script.contains("request.binding || 'CACHE'"));
        assert!(script.contains("env?.[binding]"));
        for call in [
            "store.get(key, 'arrayBuffer')",
            "store.get(key, 'stream')",
            "store.put(key, value, ttl ? { expirationTtl: ttl } : {})",
            "store.delete(key)",
        ] {
            assert_eq!(script.matches(call).count(), 1, "{call}");
        }
        assert!(!script.contains("fetch("));
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn a_worker_answers_file_calls_with_fetch() {
        for (module, call, options, parts) in [
            (
                "bunny",
                "getFile",
                "accessKeyEnv: \"CAFE_NAME\"",
                &[
                    "AccessKey: secret",
                    "https://${site}storage.bunnycdn.com/${name}/${path}",
                ][..],
            ),
            (
                "dropbox",
                "download",
                "tokenEnv: \"CAFE_NAME\"",
                &[
                    "Authorization: `Bearer ${secret}`",
                    "https://content.dropboxapi.com/2/files/download",
                    "https://content.dropboxapi.com/2/files/upload",
                    "https://api.dropboxapi.com/2/files/${route}",
                ][..],
            ),
            (
                "gdrive",
                "download",
                "tokenEnv: \"CAFE_NAME\"",
                &[
                    "Authorization: `Bearer ${secret}`",
                    "&pageToken=${encodeURIComponent(page.nextPageToken)}",
                ][..],
            ),
        ] {
            let source = format!(
                "import {{ {call} }} from \"blasto:{module}\";\n\
                 @GET(\"/menu\") function menu(): string {{\n\
                 return {call}(\"/today\", {{ {options} }}) ?? \"Tea\"; }}\n\
                 function main(): void {{}}"
            );
            let path = std::path::Path::new("main.blasto");
            let project =
                crate::modules::Project::load_with(path, source, |_| unreachable!()).unwrap();
            let mode = crate::frontend::Mode::Server;
            let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
            let routes = std::mem::take(&mut code.routes);
            let modules = stdlib::link(&mut code, Host::Worker);
            dispatch(&mut code, &routes);
            assert_eq!(code.rust.lines().count(), code.lines.len());
            assert!(code.rust.contains("Some(\"CAFE_NAME\")"));
            for native in ["reqwest::", "dropbox_sdk::", "std::env::var("] {
                assert!(!code.rust.contains(native), "{native}");
            }

            let script = adapter(&modules, &[], "[]");
            let hosts = format!("const hosts = {{ rest: host_rest, {module}: host_{module} }}");
            assert!(script.contains(&hosts));
            for part in parts {
                assert!(script.contains(part), "{part}");
            }
            assert_eq!(script.matches("await fetch(").count(), 3);
            assert!(script.contains("redirect: 'manual'"));
            assert_eq!(script.matches("__BLASTO").count(), 1);
        }
    }

    #[test]
    fn a_worker_answers_cloudflare_calls_with_bindings_and_fetch() {
        let source = r#"import { r2Get, kvPut, apiGet } from "blasto:cloudflare";
            @GET("/menu", "menu", day <= 7)
            function menu(day: u8): string {
                const saved = kvPut(`menu-${day}`, "Tea", { binding: "MENU_KV" }) ?? "";
                const zones = apiGet("/zones", { tokenEnv: "CAFE_TOKEN" }) ?? saved;
                return r2Get(`menu-${day}`) ?? zones;
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(code.rust.contains("Some(\"MENU_KV\")"));
        assert!(code.rust.contains("Some(\"CAFE_TOKEN\")"));
        assert!(!code.rust.contains("network is off"));
        for native in ["aws_sdk_s3::", "reqwest::", "tokio::", "std::env::var("] {
            assert!(!code.rust.contains(native), "{native}");
        }

        let script = adapter(&modules, &[], "[]");
        assert!(script.contains("const hosts = { rest: host_rest, cloudflare: host_cloudflare }"));
        for call in [
            "bucket.get(target)",
            "blastoRestStore(bucket, target, body, ",
            "bucket.delete(target)",
            "store.get(target, 'arrayBuffer')",
            "store.put(target, blastoRestSent(body))",
            "store.delete(target)",
            "fetch(base.replace(/\\/+$/, '') + target",
            "env?.[token]",
        ] {
            assert_eq!(script.matches(call).count(), 1, "{call}");
        }
        assert_eq!(script.matches("redirect: 'manual'").count(), 3);
        assert_eq!(script.matches("env?.[binding]").count(), 2);
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn a_worker_answers_core_calls_with_its_own_tools() {
        let source = r#"import { get } from "blasto:env";
            import { join } from "blasto:path";
            import { formatUtc, nowUnixMs } from "blasto:time";
            import { pretty } from "blasto:json";
            import { replaceAll } from "blasto:regex";
            import { parse } from "blasto:url";
            import { gunzip } from "blasto:compress";
            @GET("/menu")
            function menu(): string {
                const name = get("CAFE_NAME") ?? join("cafe", "menu");
                const day = formatUtc(nowUnixMs(), "%A") ?? "";
                const site = parse("https://example.com") ?? pretty("[]");
                return replaceAll("a", name, day) ?? gunzip(site);
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        for native in ["std::env::var(", "std::path::Path", "SystemTime", "sleep("] {
            assert!(!code.rust.contains(native), "{native}");
        }

        let script = adapter(&modules, &[], "[]");
        for module in &modules {
            let name = module.name;
            let host = format!("async function host_{name}(");
            assert_eq!(script.matches(&host).count(), 1, "{name}");
            assert!(script.contains(&format!("{name}: host_{name}")), "{name}");
        }
        for call in [
            "env?.[name]",
            "new Date().toISOString()",
            "Date.parse(text)",
            "JSON.parse(json)",
            "new RegExp(pattern, 'gu')",
            "new URL(relative, new URL(url))",
            "new CompressionStream('gzip')",
            "new DecompressionStream('gzip')",
        ] {
            assert_eq!(script.matches(call).count(), 1, "{call}");
        }
        assert!(!script.contains("fetch("));
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }

    #[test]
    fn a_worker_answers_crypto_calls_with_web_crypto() {
        let source = r#"import { decrypt, encrypt, randomUuid } from "blasto:crypto";
            @GET("/ticket")
            function ticket(): string {
                const sealed = encrypt(randomUuid(), { keyEnv: "TICKET_KEY" }) ?? "";
                return decrypt(sealed, { keyEnv: "TICKET_KEY" }) ?? "";
            }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        let routes = std::mem::take(&mut code.routes);
        let modules = stdlib::link(&mut code, Host::Worker);
        dispatch(&mut code, &routes);
        assert_eq!(code.rust.lines().count(), code.lines.len());
        assert!(code.rust.contains("Some(\"TICKET_KEY\")"));
        for native in ["aes_gcm::", "argon2::", "rand::", "std::env::var("] {
            assert!(!code.rust.contains(native), "{native}");
        }

        let script = adapter(&modules, &[], "[]");
        assert!(script.contains("const hosts = { crypto: host_crypto }"));
        assert!(script.contains("env?.[keyEnv]"));
        for call in [
            "crypto.subtle.digest('SHA-256', data)",
            "crypto.subtle.digest('SHA-512', data)",
            "crypto.subtle.sign('HMAC', await macKey('sign'), data)",
            "crypto.subtle.sign('HMAC', await macKey('sign', 'SHA-1'), data)",
            "crypto.subtle.verify('HMAC', ",
            "crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ",
            "crypto.subtle.decrypt({ name: 'AES-GCM', iv }, ",
            "crypto.getRandomValues(new Uint8Array(12))",
            "crypto.randomUUID()",
        ] {
            assert_eq!(script.matches(call).count(), 1, "{call}");
        }
        assert!(!script.contains("fetch("));
        assert_eq!(script.matches("__BLASTO").count(), 1);
    }
}
