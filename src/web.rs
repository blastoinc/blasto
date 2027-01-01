//! Typed HTTP handlers and WebSocket handlers. Only the standalone HTTP server needs Hyper and Tokio.
use crate::backend::{quoted, Failure, Scratch};
use crate::frontend::{Record, Translation};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

/// Source limits are read before the parameter type determines the default maximum.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bound {
    pub text: bool,
    pub min: u32,
    pub max: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum QueryKind {
    Integer,
    Text,
    Boolean,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QueryParam {
    pub kind: QueryKind,
    pub name: String,
    pub min: u32,
    pub max: u32,
}

impl QueryParam {
    fn decode(&self, index: usize) -> String {
        match self.kind {
            QueryKind::Boolean => format!("values[{index}].parse::<bool>().map_err(|_| 400u16)?"),
            QueryKind::Text => format!("blasto_query_text(values[{index}], {})?", self.max),
            QueryKind::Integer => format!(
                "crate::query_number(values[{index}], {}, {})?.try_into().map_err(|_| 400u16)?",
                self.min, self.max
            ),
        }
    }

    pub fn limits_json(&self) -> String {
        if self.kind == QueryKind::Boolean {
            r#""type":"boolean""#.into()
        } else if self.kind == QueryKind::Text {
            format!(r#""type":"string","maxBytes":{}"#, self.max)
        } else if self.min == 0 {
            format!(r#""max":{}"#, self.max)
        } else {
            format!(r#""min":{},"max":{}"#, self.min, self.max)
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JsonBody {
    name: String,
    pub ty: String,
    pub schema: String,
}

// Keep integers exactly representable in all hosts. Reject shapes outside
// this subset before emitting any generated code or an OpenAPI document.
fn record_schema(records: &[Record], ty: &str) -> Result<String, String> {
    // Count repeated fields, too. OpenAPI embeds every child at each use.
    object_schema(records, ty, &mut Vec::new(), &mut 128)
}

fn object_schema<'a>(
    records: &'a [Record],
    ty: &'a str,
    parents: &mut Vec<&'a str>,
    remaining: &mut usize,
) -> Result<String, String> {
    if parents.contains(&ty) {
        return Err(format!(
            "HTTP JSON cannot contain a recursive interface `{ty}`"
        ));
    }
    if parents.len() == 4 {
        return Err("use at most four levels of interfaces in HTTP JSON".into());
    }
    parents.push(ty);
    let record = records
        .iter()
        .find(|r| r.name == ty && r.params.is_empty())
        .ok_or_else(|| {
            format!("HTTP JSON needs an interface without type parameters, found `{ty}`")
        })?;
    *remaining = remaining
        .checked_sub(record.fields.len())
        .ok_or("use at most 128 fields after expanding nested HTTP JSON interfaces")?;
    let mut properties = Vec::new();
    let mut required = Vec::new();
    for (name, value) in &record.fields {
        let scalar = value.strip_suffix("[]").unwrap_or(value);
        let mut schema = match scalar {
            "string" | "boolean" => format!(r#"{{"type":"{scalar}"}}"#),
            "u8" | "u16" | "u32" | "i8" | "i16" | "i32" => {
                let bits = scalar[1..].parse::<u32>().unwrap();
                let (min, max) = if scalar.starts_with('i') {
                    (-(1i64 << (bits - 1)), (1i64 << (bits - 1)) - 1)
                } else {
                    (0, (1i64 << bits) - 1)
                };
                format!(r#"{{"type":"integer","minimum":{min},"maximum":{max}}}"#)
            }
            _ if records.iter().any(|r| r.name == scalar) => {
                object_schema(records, scalar, parents, remaining)?
            }
            _ => return Err(format!("unsupported HTTP JSON field `{ty}.{name}: {value}`. Use string, boolean, an 8, 16 or 32 bit integer, an interface or a list of these")),
        };
        if scalar != value {
            schema = format!(r#"{{"type":"array","maxItems":1024,"items":{schema}}}"#);
        }
        if record.nullable.contains(name) {
            schema = format!(r#"{{"anyOf":[{schema},{{"type":"null"}}]}}"#);
        }
        if !record.optional.contains(name) {
            required.push(quoted(name));
        }
        properties.push(format!("{}:{schema}", quoted(name)));
    }
    parents.pop();
    Ok(format!(
        r#"{{"type":"object","additionalProperties":false,"required":[{}],"properties":{{{}}}}}"#,
        required.join(","),
        properties.join(",")
    ))
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Route {
    pub method: &'static str,
    pub path: String,
    pub field: String,
    pub params: Vec<QueryParam>,
    pub body: Option<JsonBody>,
    pub result_schema: Option<String>,
    pub bounds: BTreeMap<String, Bound>,
    /// A visitor's connection stays open while the function runs.
    pub websocket: bool,
    pub protocol: Option<String>,
    visitor: bool,
    pub(crate) helper: String,
    result: String,
    pub(crate) line: usize,
}

// Use the same route rules when compiling source and handling requests.
#[allow(dead_code)]
mod query {
    include!("query.rs.template");
}
pub use query::valid_path;

/// The name of a WebSocket protocol, as in `Sec-WebSocket-Protocol`.
pub fn valid_protocol(name: &str) -> bool {
    let plain = |b: u8| b.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&b);
    !name.is_empty() && name.bytes().all(plain)
}

pub const HTTP_METHODS: &[&str] = &["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

// Compare the parsed routes before creating output or starting a listener.
// A reviewed GET path cannot authorize another method on that path.
pub fn check_paths(
    program: &Translation,
    expected: &std::collections::BTreeSet<(String, String)>,
) -> Result<(), Failure> {
    if expected.is_empty() {
        return Ok(());
    }
    let mut missing = expected.clone();
    for (i, route) in program.routes.iter().enumerate() {
        if !missing.remove(&(route.method.to_owned(), route.path.clone())) {
            let (line, column) = program.route_locations[i];
            return Err(Failure::new(
                "route",
                format!(
                    "unexpected public {} {}. Review this route before adding it to --expect-route",
                    route.label(),
                    route.path
                ),
            )
            .at_line(line)
            .at_column(column));
        }
    }
    if let Some((method, path)) = missing.first() {
        return Err(Failure::new(
            "route",
            format!("missing expected public {method} {path}"),
        ));
    }
    Ok(())
}

impl Route {
    pub fn new(path: &str) -> Self {
        Self {
            method: "GET",
            path: path.into(),
            field: "result".into(),
            params: Vec::new(),
            body: None,
            result_schema: None,
            bounds: BTreeMap::new(),
            websocket: false,
            protocol: None,
            visitor: false,
            helper: String::new(),
            result: String::new(),
            line: 0,
        }
    }

    pub fn label(&self) -> &'static str {
        if self.websocket {
            "WebSocket"
        } else {
            self.method
        }
    }

    fn integer_max(ty: &str) -> Option<u32> {
        match ty {
            "u8" => Some(u8::MAX as u32),
            "u16" => Some(u16::MAX as u32),
            "u32" => Some(u32::MAX),
            _ => None,
        }
    }

    pub fn result_max(&self) -> Option<u32> {
        Self::integer_max(&self.result)
    }

    pub fn add_param(&mut self, name: &str, ty: &str) -> Result<(), String> {
        if self.websocket && !self.visitor {
            // The first input stands for the open connection.
            if ty != "str" {
                return Err("start with an input for the visitor, such as visitor: string".into());
            }
            self.visitor = true;
            return Ok(());
        }
        if self.body.is_some() {
            return Err("use one HTTP JSON body as the last parameter".into());
        }
        if ty.as_bytes()[0].is_ascii_uppercase() {
            if !matches!(self.method, "POST" | "PUT" | "PATCH") {
                return Err("only POST, PUT and PATCH accept an HTTP JSON body".into());
            }
            self.body = Some(JsonBody {
                name: name.into(),
                ty: ty.into(),
                schema: String::new(),
            });
            return Ok(());
        }
        let get = self.method == "GET" && !self.websocket;
        let (kind, max) = match ty {
            "bool" if get => (QueryKind::Boolean, 0),
            "bool" => return Err("only GET accepts a boolean query parameter".into()),
            "str" if get && self.bounds.get(name).is_some_and(|b| b.text) => (QueryKind::Text, 4096),
            "str" if get => return Err(format!(
                "GET text query parameters need a byte limit, as in {name}.bytes() <= 120"
            )),
            _ => (QueryKind::Integer, Self::integer_max(ty).ok_or_else(|| {
                if get {
                    "GET query parameters must be u8, u16, u32, boolean or a string with a byte limit".to_owned()
                } else {
                    format!("{} query parameters must be u8, u16 or u32", self.method)
                }
            })?),
        };
        if self.params.iter().any(|param| param.name == name) {
            return Err(format!("duplicate {} query parameter", self.method));
        }
        self.params.push(QueryParam {
            kind,
            name: name.into(),
            min: 0,
            max,
        });
        Ok(())
    }

    pub fn finish(&mut self, name: &str, result: &str, line: usize) -> Result<(), String> {
        if self.websocket && !self.visitor {
            return Err("start with an input for the visitor, such as visitor: string".into());
        }
        if !self.websocket && result.as_bytes()[0].is_ascii_uppercase() && self.method != "HEAD" {
            self.result_schema = Some(String::new());
        } else if !self.websocket && result != "str" && Self::integer_max(result).is_none() {
            return Err(format!(
                "{} handlers must return u8, u16, u32 or string",
                self.method
            ));
        }
        for (key, bound) in &self.bounds {
            let Some(param) = self.params.iter_mut().find(|p| &p.name == key) else {
                return Err(format!("{} bound names an unknown parameter", self.method));
            };
            if param.kind == QueryKind::Boolean {
                return Err(format!(
                    "remove the limit on `{key}`. A boolean takes true or false"
                ));
            }
            if bound.text != (param.kind == QueryKind::Text) {
                return Err("use .bytes() only on a string query parameter".into());
            }
            let max = bound.max.unwrap_or(param.max);
            if max > param.max || bound.min > param.max {
                return Err(format!("{} bound exceeds the parameter type", self.method));
            }
            if bound.min > max {
                return Err(format!("{} minimum exceeds the maximum", self.method));
            }
            param.min = bound.min;
            param.max = max;
        }
        self.helper = name.into();
        self.result = if result == "str" { "string" } else { result }.into();
        self.line = line;
        Ok(())
    }

    pub fn check_records(&mut self, records: &[Record]) -> Result<(), String> {
        if let Some(body) = &mut self.body {
            body.schema = record_schema(records, &body.ty)?;
        }
        if let Some(schema) = &mut self.result_schema {
            *schema = record_schema(records, &self.result)?;
        }
        Ok(())
    }

    pub fn json(&self) -> String {
        let params = self
            .params
            .iter()
            .map(|p| format!(r#"{{"name":{},{}}}"#, quoted(&p.name), p.limits_json()))
            .collect::<Vec<_>>()
            .join(",");
        if self.websocket {
            let protocol = self.protocol.as_deref().map(quoted);
            let protocol = protocol.map_or(String::new(), |p| format!(r#""protocol":{p},"#));
            return format!(
                r#"{{"method":"GET","path":{},"websocket":true,{protocol}"params":[{params}]}}"#,
                quoted(&self.path)
            );
        }
        let mut extra = String::new();
        if let Some(body) = &self.body {
            extra += &format!(
                r#","body":{{"name":{},"type":{},"schema":{},"maxBytes":1048576}}"#,
                quoted(&body.name),
                quoted(&body.ty),
                body.schema
            );
        }
        if let Some(schema) = &self.result_schema {
            extra += &format!(r#","result_schema":{schema}"#);
        }
        format!(
            r#"{{"method":"{}","path":{},"field":{},"result":{},"params":[{params}]{extra}}}"#,
            self.method,
            quoted(&self.path),
            quoted(&self.field),
            quoted(&self.result)
        )
    }

    pub(crate) fn has_text_query(&self) -> bool {
        self.params.iter().any(|p| p.kind == QueryKind::Text)
    }

    fn query_fields(&self) -> String {
        let field = |p: &QueryParam| format!("{:?}", p.name);
        self.params.iter().map(field).collect::<Vec<_>>().join(",")
    }

    // Check the query before the connection opens. The rest runs afterwards.
    fn visit(&self) -> String {
        let mut inputs = String::new();
        let mut args = String::from("visitor.as_str().into()");
        for (i, param) in self.params.iter().enumerate() {
            inputs += &format!("let p{i} = {}; ", param.decode(i));
            args += &format!(", p{i}");
        }
        format!(
            "{:?} => {{ let values = crate::parse_query(query,[{}])?; {inputs}Ok(Box::new(move |visitor: String| f_{}({args}))) }},",
            self.path, self.query_fields(), self.helper
        )
    }

    // Generate statically typed calls, independent of the order of query fields.
    fn handler(&self) -> String {
        let fields = self.query_fields();
        // A helper may return a view of its input. Keep decoded strings alive
        // until the response has been encoded.
        let mut inputs = String::new();
        let mut args = Vec::new();
        for (i, param) in self.params.iter().enumerate() {
            inputs += &format!("let p{i} = {}; ", param.decode(i));
            args.push(if param.kind == QueryKind::Text {
                format!("p{i}.as_str().into()")
            } else {
                format!("p{i}")
            });
        }
        if let Some(body) = &self.body {
            args.push(format!(
                "&BlastoReader::new(body).record::<Record_{}>().map_err(|_| 400u16)?",
                body.ty
            ));
        }
        let args = args.join(",");
        let encode = if self.result_schema.is_some() {
            "blasto_json_encode(value)"
        } else if self.result == "string" {
            "crate::quoted(&value)"
        } else {
            "value.to_string()"
        };
        let prefix = format!("{{\"{}\":", self.field);
        format!("({:?}, {:?}) => {{ let values = crate::parse_query(query,[{fields}])?; {inputs}let value = f_{}({args}); Ok(String::from({prefix:?}) + &{encode} + \"}}\") }},",
            self.method, self.path, self.helper)
    }
}

// Each handler runs synchronously on one thread. A new request starts
// with a full budget even after the previous handler panicked.
fn fresh_start(program: &Translation) -> String {
    let mut reset = String::new();
    if program.uses_loop_budget {
        reset += "BLASTO_REMAINING.set(BLASTO_LIMIT); ";
    }
    // A handler can leave a reply, a message or a connection open.
    for (name, visit) in [
        ("http", "Http"),
        ("rabbitmq", "Rabbitmq"),
        ("websocket", "Websocket"),
        ("redis", "Redis"),
        ("kafka", "Kafka"),
        ("mongodb", "Mongodb"),
    ] {
        let uses = |usage: &crate::stdlib::Usage| usage.modules.iter().any(|m| m.name == name);
        if program.stdlib.as_ref().is_some_and(uses) {
            reset += &format!("let _{name} = Blasto{visit}Visit; ");
        }
    }
    reset
}

// The list comes only from checked annotations, in declaration order.
fn allow_methods(program: &mut Translation, opt: &crate::Options) {
    let origins = opt
        .cors_origins
        .iter()
        .map(|s| quoted(s))
        .collect::<Vec<_>>()
        .join(",");
    program.emit(1, &format!("const CORS_ORIGINS: &[&str] = &[{origins}];"));
    for line in include_str!("cors.rs.template").lines() {
        program.emit(1, line);
    }
    let mut paths = std::collections::BTreeMap::<String, Vec<&str>>::new();
    for route in &program.routes {
        paths
            .entry(route.path.clone())
            .or_default()
            .push(route.method);
    }
    program.emit(
        1,
        "fn allowed_methods(path: &str) -> &'static str { match path {",
    );
    for (path, methods) in paths {
        program.emit(1, &format!("{path:?} => {:?},", methods.join(", ")));
    }
    program.emit(1, r#"_ => "", } }"#);
    let arms = program
        .routes
        .iter()
        .filter(|route| route.body.is_some())
        .map(|route| format!("({:?},{:?}) => true,", route.method, route.path))
        .collect::<String>();
    program.emit(1, &format!("fn has_json_body(method: &str, path: &str) -> bool {{ match (method,path) {{ {arms} _ => false }} }}"));
}

pub(crate) fn add_query_text(program: &mut Translation) {
    for line in include_str!("query_text.rs.template").lines() {
        program.emit(1, line);
    }
}

fn dispatch(program: &mut Translation, signature: &str) {
    if program.routes.iter().any(Route::has_text_query) {
        add_query_text(program);
    }
    let reset = fresh_start(program);
    program.emit(
        1,
        &format!(
            "{signature}(method: &str, path: &str, query: &str, body: &str) -> Result<String, u16> {{ {reset}match (method, path) {{"
        ),
    );
    for route in std::mem::take(&mut program.routes) {
        if !route.websocket {
            program.emit(route.line, &route.handler());
        }
    }
    program.emit(1, "_ => Err(404), } }");
}

/// Add the functions that keep a visitor's connection open. The result is the
/// server code that lets visitors in.
fn visits(program: &mut Translation) -> &'static str {
    let routes: Vec<_> = program
        .routes
        .iter()
        .filter(|r| r.websocket)
        .cloned()
        .collect();
    if routes.is_empty() {
        return "fn blasto_visit(_: &mut Request<Incoming>) -> Option<Result<Response<Full<Bytes>>, u16>> { None }\n";
    }
    program.emit(
        1,
        "fn visit_route(path: &str) -> Option<(&'static str, Option<&'static str>)> { match path {",
    );
    for route in &routes {
        let line = format!(
            "{:?} => Some(({:?}, {:?})),",
            route.path, route.helper, route.protocol
        );
        program.emit(route.line, &line);
    }
    program.emit(1, "_ => None, } }");
    program.emit(1, "fn visit_handler(path: &str, query: &str) -> Result<Box<dyn FnOnce(String) + Send>, u16> { match path {");
    for route in &routes {
        program.emit(route.line, &route.visit());
    }
    program.emit(1, "_ => Err(404), } }");
    let reset = fresh_start(program);
    program.emit(
        1,
        &format!(
            "fn visit_run(handler: Box<dyn FnOnce(String) + Send>, visitor: String) {{ {reset}\
        let run = std::panic::AssertUnwindSafe(|| handler(visitor.clone())); \
        let done = std::panic::catch_unwind(run).is_ok(); \
        blasto_websocket_goodbye(&visitor, done); }}"
        ),
    );
    include_str!("visit.rs.template")
}

pub fn add_cgi(program: &mut Translation, opt: &crate::Options) {
    allow_methods(program, opt);
    dispatch(program, "fn dispatch");
    program.rust.push_str(include_str!("json.rs"));
    program.rust.push_str(include_str!("query.rs.template"));
    program.rust.push_str(include_str!("cgi.rs.template"));
}

pub fn compile(
    scratch: &Scratch,
    mut program: Translation,
    opt: &crate::Options,
    trial: Option<crate::hotfix::Trial>,
) -> Result<PathBuf, Failure> {
    let modules = crate::stdlib::link(&mut program, crate::stdlib::Host::Server);
    crate::stdlib::require_crates(&modules)?;
    allow_methods(&mut program, opt);
    // Resolve only known routes to static handler names for local monitoring.
    program.emit(
        1,
        "fn watch_handler(method: &str, path: &str) -> Option<&'static str> { match (method, path) {",
    );
    for route in &program.routes {
        program.rust.push_str(&format!(
            "({:?}, {:?}) => Some({:?}),",
            route.method, route.path, route.helper
        ));
    }
    program.emit(1, "_ => None, } }");
    program.emit(
        1,
        &format!("const LIVE_HOTFIX: bool = {};", trial.is_some()),
    );
    let visits = visits(&mut program);
    if let Some(mut trial) = trial {
        dispatch(&mut program, "fn original");
        dispatch(&mut trial.candidate, "pub(super) fn dispatch");
        program.rust.push_str(&format!(
            "mod candidate {{\n{}\n}}\nconst HOTFIX_PATH: &str = {:?};\nconst HOTFIX_DESCRIPTION: &str = {:?};\n",
            trial.candidate.rust, trial.path, trial.description
        ));
        program.rust.push_str(include_str!("hotfix.rs.template"));
    } else {
        dispatch(&mut program, "fn dispatch");
        program.emit(1, "fn start_hotfix() {}");
    }
    program.rust.push_str(include_str!("json.rs"));
    program.rust.push_str("mod watch {\n");
    program.rust.push_str(include_str!("watch.rs"));
    program.rust.push_str("}\n");
    program.rust.push_str(include_str!("query.rs.template"));
    let host = include_str!("http.rs.template").to_owned() + "\n" + visits;
    if program.interop.shares_top_level() {
        // Names from the program must not clash with the server's own imports.
        program
            .rust
            .push_str("mod blasto_server {\nuse super::*;\n");
        let host = host.replacen("fn main()", "pub(super) fn main()", 1);
        program.rust.push_str(&host);
        let entry = "}\nfn main() -> std::process::ExitCode { blasto_server::main() }\n";
        program.rust.push_str(entry);
    } else {
        program.rust.push_str(&host);
    }
    if cfg!(feature = "bundled-sdk") {
        return crate::backend::compile(scratch, &program, opt, false);
    }
    let dir = &scratch.0;
    fs::create_dir(dir.join("src"))?;
    fs::write(dir.join("src/main.rs"), &program.rust)?;
    let manifest = crate::stdlib::manifest(include_str!("http.toml.template"), &modules);
    let manifest = crate::interop::manifest(&manifest, &program.interop.crates);
    let link = crate::interop::link_args(&crate::interop::libraries(&program, opt)?);
    fs::write(dir.join("Cargo.toml"), manifest)?;
    fs::write(dir.join("Cargo.lock"), include_str!("http.lock.template"))?;

    // Add the module's crates and Rust crates to the reviewed lock instead of replacing it.
    let locked = !crate::stdlib::needs_crates(&modules) && !program.interop.needs_cargo();
    crate::backend::cargo_build(dir, "server", locked, opt, &link)
}

#[cfg(test)]
mod tests {
    use crate::frontend::{translate, translate_docs};

    #[test]
    fn http_json_limits_apply_to_each_expanded_shape() {
        let check = |fields: &str| {
            let source = format!(
                r#"{fields}
                @PUT("/box") function save(box: Box): Box {{ return box; }}
                function main(): void {{}}"#
            );
            translate(&source).map_err(|error| error.message)
        };
        for (fields, reason) in [
            ("interface Box { children: Box[]; }", "recursive interface"),
            ("interface A { n: u64; } interface Box { items: A[]; }", "A.n"),
            ("interface A { n: u8; } interface B { a: A; } interface C { b: B; } interface D { c: C; } interface Box { d: D; }", "four levels"),
        ] {
            let error = check(fields).unwrap_err();
            assert!(error.contains(reason), "{error}");
        }
        let child = "interface A { a: u8; b: u8; c: u8; d: u8; e: u8; f: u8; g: u8; }";
        let fields = (0..16).map(|i| format!("item{i}: A; ")).collect::<String>();
        check(&format!("{child} interface Box {{ {fields} }}")).unwrap();
        let wide = child.replace("g: u8;", "g: u8; h: u8;");
        let error = check(&format!("{wide} interface Box {{ {fields} }}")).unwrap_err();
        assert!(error.contains("128 fields"), "{error}");
    }

    #[test]
    fn route_descriptions_and_bounds_come_from_source() {
        let text = include_str!("../examples/web.blasto");
        let code = translate_docs(text).unwrap();
        assert_eq!(code.routes.len(), 2);
        let price = &code.declarations[1];
        assert!(price.description.starts_with("Round the discounted price"));
        let route = price.route.as_ref().unwrap();
        assert_eq!(
            route
                .params
                .iter()
                .map(|p| (p.name.as_str(), p.min, p.max))
                .collect::<Vec<_>>(),
            [("cents", 0, u32::MAX), ("pct", 0, 100)]
        );
        assert_eq!(route.field, "cents");
        assert_eq!(route.path, "/price");
        assert_eq!(price.line, 10);
    }

    #[test]
    fn editing_a_calculation_can_move_a_route_without_changing_its_contract() {
        let before = r#"@GET("/") function price(): u8 { return 2; } @GET("/menu") function menu(): u8 { return price(); } function main(): void {}"#;
        let after = before.replace("return 2;", "return 1 + 1;");
        let old = crate::frontend::translate_tests(before).unwrap();
        let new = crate::frontend::translate_server(&after).unwrap();
        assert_ne!(old.route_locations[1], new.route_locations[1]);
        assert_eq!(old.routes, new.routes);
        assert_ne!(
            old.routes,
            translate(&after.replace("/menu", "/other")).unwrap().routes
        );
    }

    #[test]
    fn get_flags_are_required_and_have_no_numeric_limits() {
        let source = r#"@GET("/soup", "name", cups >= 1, term.bytes() <= 12)
            function soup(hot: boolean, cups: u8, term: string, vegan: boolean): string { return term; }
            function main(): void {}"#;
        let code = translate_docs(source).unwrap();
        let route = &code.routes[0];
        assert_eq!(
            route
                .params
                .iter()
                .map(super::QueryParam::limits_json)
                .collect::<Vec<_>>(),
            [
                r#""type":"boolean""#,
                r#""min":1,"max":255"#,
                r#""type":"string","maxBytes":12"#,
                r#""type":"boolean""#
            ]
        );
        assert!(route.json().contains(r#"{"name":"hot","type":"boolean"}"#));
        let flag = r#"@GET("/soup") function soup(hot: boolean): u8 { return hot ? 1 : 0; }
            function main(): void {}"#;
        for verb in ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] {
            assert!(
                translate_docs(&flag.replace("GET", verb)).is_err(),
                "{verb}"
            );
        }
        let socket = r#"@WEBSOCKET("/soup") function chat(visitor: string, hot: boolean): void {}
            function main(): void {}"#;
        assert!(translate_docs(socket).is_err());
        for limit in ["hot <= 1", "hot >= 0", "hot.bytes() <= 20"] {
            let bounded = flag.replace(r#""/soup")"#, &format!(r#""/soup", "item", {limit})"#));
            assert!(translate_docs(&bounded).is_err(), "{limit}");
        }
    }

    #[test]
    fn only_get_accepts_one_explicitly_bounded_text_input() {
        let text = r#"@GET("/find", "result", term.bytes() <= 4096)
            function find(term: string, page: u8): string { return term; }
            function main(): void {}"#;
        let program = translate_docs(text).unwrap();
        let route = &program.routes[0];
        assert_eq!(
            route.params[0].limits_json(),
            r#""type":"string","maxBytes":4096"#
        );
        assert_eq!(route.params[1].limits_json(), r#""max":255"#);
        for (from, to) in [
            ("term.bytes() <= 4096", "term <= 30"),
            ("term.bytes() <= 4096", "term.bytes() >= 1"),
            ("term.bytes() <= 4096", "term.bytes() <= 16 && page <= 3"),
            ("term.bytes()", "term.chars()"),
            ("page: u8", "page: string"),
            ("@GET", "@HEAD"),
            ("@GET", "@DELETE"),
            ("@GET", "@WEBSOCKET"),
        ] {
            assert!(translate_docs(&text.replace(from, to)).is_err(), "{to}");
        }
    }

    #[test]
    fn multiple_limits_follow_parameters_instead_of_annotation_order() {
        let source = r#"@GET("/find", "label", size <= 20, term.bytes() <= 8, page <= 3 && page >= 1)
            function find(page: u16, term: string, sort: u8, size: u8): string { return term; }
            function main(): void {}"#;
        let route = &translate_docs(source).unwrap().routes[0];
        assert_eq!(
            route
                .params
                .iter()
                .map(super::QueryParam::limits_json)
                .collect::<Vec<_>>(),
            [
                r#""min":1,"max":3"#,
                r#""type":"string","maxBytes":8"#,
                r#""max":255"#,
                r#""max":20"#,
            ]
        );
        let reordered = source.replace(
            "size <= 20, term.bytes() <= 8",
            "term.bytes() <= 8, size <= 20",
        );
        assert_eq!(route, &translate_docs(&reordered).unwrap().routes[0]);

        for change in [
            "term.bytes() <= 8, page >= 1, page <= 3",
            "term.bytes() <= 8, term.bytes() <= 8",
            "term.bytes() <= 8, size <= 256",
            "term.bytes() <= 8, missing <= 1",
            "term.bytes() <= 8, page.bytes() <= 2",
            "term.bytes() <= 8,",
            "page <= 3, term <= 8",
        ] {
            let invalid = source.replace(
                "size <= 20, term.bytes() <= 8, page <= 3 && page >= 1",
                change,
            );
            assert!(translate_docs(&invalid).is_err(), "{change}");
        }
        let two_strings = source
            .replace("size <= 20", "size.bytes() <= 20")
            .replace("size: u8", "size: string");
        assert!(translate_docs(&two_strings).is_err());
    }

    #[test]
    fn query_limits_exclude_the_body() {
        let source = r#"interface Order { count: u8; }
            @POST("/orders", "cents", tax <= 20, extra <= 10)
            function quote(extra: u16, tax: u8, order: Order): u16 { return extra; }
            function main(): void {}"#;
        let route = &translate_docs(source).unwrap().routes[0];
        assert_eq!(route.params[0].max, 10);
        assert_eq!(route.params[1].max, 20);
        assert!(translate_docs(&source.replace("extra <= 10", "order <= 10")).is_err());
    }

    #[test]
    fn range_errors_point_to_the_annotation() {
        for (limits, diagnostic) in [
            ("x >= 7 && x <= 6", "minimum exceeds"),
            ("x >= 256", "parameter type"),
            ("x >= 4294967296", "unsigned GET bound"),
            ("x <= 5 && x <= 4", "at most one"),
            ("x >= 2 && y <= 5", "same parameter"),
            ("x >= 2, x <= 5", "one range"),
            ("x >= 2, y >= 5 && y <= 4", "minimum exceeds"),
            ("x >= 2, y <= 256", "parameter type"),
            ("x >= 2, z <= 5", "unknown parameter"),
            ("x >= 2 || x <= 5", "expected"),
            ("x >= -1", "unsigned GET bound"),
        ] {
            let source = format!(
                "// prices\n@GET(\"/items\", \"id\", {limits})\nfunction item(x: u8, y: u8): u8 {{ return x; }}\nfunction main(): void {{}}"
            );
            let error = translate(&source).unwrap_err();
            assert_eq!(error.line, 2, "{limits}");
            assert!(error.message.contains(diagnostic), "{error:?}");
        }
    }

    #[test]
    fn a_websocket_route_keeps_its_visitor_out_of_the_query() {
        let source = r#"import { send } from "blasto:websocket";
            @WEBSOCKET("/table", "tea.v1", seat >= 1 && seat <= 4)
            function table(visitor: string, seat: u8): void { send(visitor, "Tea"); }
            @WEBSOCKET("/day", day <= 7)
            function day(visitor: string, day: u8): void { send(visitor, "Tea"); }
            function main(): void {}"#;
        let path = std::path::Path::new("main.blasto");
        let project =
            crate::modules::Project::load_with(path, source.into(), |_| unreachable!()).unwrap();
        for (key, valid) in [("row", true), ("visitor", false)] {
            let multiple = source
                .replace("seat <= 4", &format!("seat <= 4, {key} <= 2"))
                .replace("seat: u8", "seat: u8, row: u8");
            let test =
                crate::modules::Project::load_with(path, multiple, |_| unreachable!()).unwrap();
            let trial =
                crate::frontend::translate_project(&test, crate::frontend::Mode::Server, false);
            assert_eq!(trial.is_ok(), valid, "{key}");
            if let Ok(program) = trial {
                assert_eq!(program.routes[0].params[1].max, 2);
            }
        }
        let mode = crate::frontend::Mode::Server;
        let mut code = crate::frontend::translate_project(&project, mode, false).unwrap();
        assert_eq!(
            code.routes
                .iter()
                .map(super::Route::json)
                .collect::<Vec<_>>(),
            [
                r#"{"method":"GET","path":"/table","websocket":true,"protocol":"tea.v1","params":[{"name":"seat","min":1,"max":4}]}"#,
                r#"{"method":"GET","path":"/day","websocket":true,"params":[{"name":"day","max":7}]}"#,
            ]
        );
        let expected = [("GET".to_owned(), "/day".to_owned())].into();
        let error = super::check_paths(&code, &expected).unwrap_err();
        assert!(format!("{error:?}").contains("unexpected public WebSocket /table"));
        assert!(super::visits(&mut code).contains("ORIGIN"));
        assert!(code.rust.contains(r#"parse_query(query,["seat"])"#));
        assert!(code.rust.contains("query_number(values[0], 1, 4)"));
        assert!(code.rust.contains("f_table(visitor.as_str().into(), p0)"));
        assert_eq!(code.rust.lines().count(), code.lines.len());
    }

    #[test]
    fn reject_ambiguous_or_unsupported_routes() {
        let helper = "function f(x:u8): u8 { return x; }";
        for prefix in [
            r#"@GET(" /a")"#,
            r#"@GET("/a/")"#,
            r#"@GET("//a")"#,
            r#"@GET("/a.b")"#,
            r#"@GET("/a?x")"#,
            r#"@GET("/a", "value", y <= 1)"#,
            r#"@GET("/a", "value", x <= 256)"#,
            r#"@GET("/a") function g():u8 { return 1; } @GET("/a")"#,
            r#"@TRACE("/a")"#,
        ] {
            assert!(
                translate(&format!("{prefix} {helper} function main(): void {{}}")).is_err(),
                "{prefix}"
            );
        }
        for bad in [
            "function f(x:u8): void { console.log(x); }",
            "function f(x:u8,x:u8):u8 { return x; }",
            "function f(x:string):string { return x; }",
            "function f():i8 { return 0; }",
            "function f(x:u64):u8 { return 0; }",
            "",
        ] {
            assert!(
                translate(&format!("@GET(\"/\") {bad} function main(): void {{}}")).is_err(),
                "{bad}"
            );
        }
    }
}
