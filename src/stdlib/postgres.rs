//! `blasto:postgres`: checked statements through sqlx, or a REST gateway on Workers.
use super::{Function, Input, Module, OptionField, OptionKind, WorkerHost};

pub(super) static MODULE: Module = Module {
    name: "postgres",
    uses_http: false,
    functions: &[
        Function {
            name: "query",
            rust: "blasto_postgres_query",
            inputs: &[Input::Text("sql"), Input::Optional("params", "[]")],
        },
        Function {
            name: "queryOne",
            rust: "blasto_postgres_query_one",
            inputs: &[Input::Text("sql"), Input::Optional("params", "[]")],
        },
        Function {
            name: "execute",
            rust: "blasto_postgres_execute",
            inputs: &[Input::Text("sql"), Input::Optional("params", "[]")],
        },
    ],
    options: &[
        OptionField {
            name: "urlEnv",
            rust: "url_env",
            kind: OptionKind::Env,
        },
        OptionField {
            name: "restEnv",
            rust: "rest_env",
            kind: OptionKind::Env,
        },
    ],
    options_type: "BlastoPostgresOptions",
    renamed: &[("all", "query"), ("first", "queryOne"), ("exec", "execute")],
    runtime: include_str!("postgres.rs.template"),
    offline: include_str!("postgres_offline.rs.template"),
    native: include_str!("postgres_native.rs.template"),
    crates: include_str!("postgres.crates.template"),
    worker: Some(WorkerHost {
        rust: include_str!("postgres_worker.rs.template"),
        javascript: include_str!("postgres_worker.mjs.template"),
    }),
};

#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json::quoted;

    include!("postgres.rs.template");
    include!("postgres_worker.rs.template");

    fn blasto_std_host(request: &str) -> Result<String, String> {
        if request.contains("missing") {
            return Err("HTTP 404".into());
        }
        Ok(request.to_owned())
    }

    fn message(result: Result<String, String>) -> serde_json::Value {
        serde_json::from_str(&result.unwrap()).unwrap()
    }

    #[test]
    fn values_travel_beside_the_statement() {
        let none = BlastoPostgresOptions::default();
        let data = message(blasto_postgres_query(
            "SELECT name FROM menu WHERE name = $1".into(),
            r#"["Tea"]"#.into(),
            none,
        ));
        assert_eq!(data["module"], "postgres");
        assert_eq!(data["action"], "query");
        assert_eq!(data["sql"], "SELECT name FROM menu WHERE name = $1");
    }

    #[test]
    fn placeholders_are_found_outside_quotes_and_comments() {
        for (sql, count, unused) in [
            ("SELECT 1", 0, false),
            ("SELECT 1", 1, true),
            ("SELECT $1, $2", 2, false),
            ("SELECT $01", 1, false),
            ("SELECT $10", 1, true),
            ("SELECT 9 /* $1 /* a */ $1 */ -- $1", 1, true),
            (
                "SELECT '$1', \"$1\", E'\\'$1', a$1, $$ $1 $$, $q$ $1 $$ $q$",
                1,
                true,
            ),
            (
                "SELECT 'it''s', E'\\\\', $$a$$, /* é * / */ b$, $1::text",
                1,
                false,
            ),
            ("SELECT E'foo''bar\\'' AS a, $1::int AS b", 1, false),
            ("SELECT E'foo''bar\\'$1' IS NULL", 1, true),
            ("SELECT E'foo'\n'bar\\'$1' IS NULL", 1, true),
            ("SELECT E'foo' -- a'\r\t-- b\n 'bar\\'$1' IS NULL", 1, true),
            ("SELECT E'foo'\n'bar\\'' AS a, $1::int AS b", 1, false),
            ("SELECT E'foo' AS a, 'bar\\', $1::int AS b", 1, false),
            ("SELECT 'foo'\n'bar\\', $1::int AS b", 1, false),
            ("SELECT 1 -- a\r, $1::int AS b", 1, false),
            ("SELECT 1 -- a $1\n", 1, true),
            ("SELECT '$1", 1, true),
            ("/* $1", 1, true),
        ] {
            assert_eq!(blasto_postgres_unused(sql, count), unused, "{sql}");
        }
    }

    #[test]
    fn mistakes_give_a_reason() {
        let none = BlastoPostgresOptions::default;
        assert!(blasto_postgres_query(" ".into(), "[]".into(), none()).is_err());
        assert!(blasto_postgres_query("SELECT 1".into(), "{}".into(), none()).is_err());
        let missing = blasto_postgres_query("SELECT missing".into(), "[]".into(), none());
        assert!(missing.unwrap_err().contains("nothing was found"));
    }
}
