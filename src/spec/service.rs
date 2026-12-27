//! Service specs (version 5). spec/contracts.mjs is the reference for these rules.
//! It also compares services and finds breaking changes. This checks one file.
use super::data::{is_service, Result};
use serde_json::{json, Value};
use std::collections::BTreeSet;

type Fields = &'static [(&'static str, Rule)];

enum Rule {
    /// Any JSON value, such as the default for a request field.
    Any,
    Text,
    Flag,
    OneOf(&'static [&'static str]),
    /// A test and the hint to show when it fails.
    Is(fn(&Value) -> bool, &'static str),
    /// Each item's rule, the fewest items allowed and the name that cannot repeat.
    List(&'static Rule, usize, fn(&Value) -> Option<String>),
    /// An object with free names, such as request fields.
    Map(&'static Rule),
    /// Required fields, then optional fields.
    Shape(Fields, Fields),
}
use Rule::*;

fn filled(value: &Value) -> bool {
    value
        .as_str()
        .is_some_and(|text| text.chars().any(|c| !c.is_whitespace() && c != '\u{feff}'))
}

/// A lowercase letter, then up to `max - 1` lowercase letters, digits or `extra`.
fn slug(value: &Value, max: usize, extra: &str) -> bool {
    value.as_str().is_some_and(|s| {
        s.len() <= max
            && s.starts_with(|c: char| c.is_ascii_lowercase())
            && s.chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || extra.contains(c))
    })
}

fn repo(value: &Value) -> bool {
    let part = |s: &str| {
        !s.is_empty()
            && s.chars()
                .all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c))
    };
    value
        .as_str()
        .and_then(|s| s.split_once('/'))
        .is_some_and(|(owner, name)| part(owner) && part(name))
}

fn free(_: &Value) -> Option<String> {
    None
}
fn itself(value: &Value) -> Option<String> {
    value.as_str().map(str::to_owned)
}
fn by_id(value: &Value) -> Option<String> {
    itself(&value["id"])
}
fn by_endpoint(value: &Value) -> Option<String> {
    Some(format!(
        "{} {}",
        value["method"].as_str()?,
        value["path"].as_str()?
    ))
}

const TEXTS: Rule = List(&Text, 0, free);
const SERVICE_ID: Rule = Is(
    |v| slug(v, 48, "_-"),
    "must match /^[a-z][a-z0-9_-]{0,47}$/",
);
const INTERFACE_ID: Rule = Is(
    |v| slug(v, 64, "_.-"),
    "must match /^[a-z][a-z0-9_.-]{0,63}$/",
);
const ROUTE: Rule = Is(
    |v| v.as_str().is_some_and(|s| s.starts_with('/')),
    "start with \"/\"",
);
const METHOD: Rule = OneOf(&["GET", "POST", "PUT", "PATCH", "DELETE", "WS"]);
const FIELDS: Rule = Map(&Shape(
    &[("type", Text)],
    &[("required", Flag), ("default", Any), ("description", Text)],
));

const PROVIDED: Rule = Shape(
    &[
        ("id", INTERFACE_ID),
        ("api_version", Text),
        ("capabilities", List(&Text, 0, itself)),
        (
            "envelope",
            Shape(
                &[
                    ("success_fields", TEXTS),
                    ("error_fields", TEXTS),
                    ("content_type", Text),
                ],
                &[],
            ),
        ),
        (
            "compatibility",
            Shape(
                &[
                    ("additive_only", Flag),
                    ("defaults_for_missing_fields", Flag),
                ],
                &[("min_supported_version", Text)],
            ),
        ),
        ("endpoints", List(&ENDPOINT, 0, by_endpoint)),
    ],
    &[("discovery_endpoint", ROUTE)],
);
const ENDPOINT: Rule = Shape(
    &[
        ("method", METHOD),
        ("path", ROUTE),
        (
            "auth",
            OneOf(&[
                "none",
                "bearer",
                "session",
                "bearer_or_session",
                "worker_token",
            ]),
        ),
    ],
    &[
        ("request_fields", FIELDS),
        ("response_fields", FIELDS),
        ("notes", Text),
    ],
);

const CONSUMED: Rule = Shape(
    &[
        ("service", SERVICE_ID),
        ("interface", INTERFACE_ID),
        ("api_version", Text),
        ("required_capabilities", TEXTS),
        (
            "required_endpoints",
            List(
                &Shape(
                    &[("method", METHOD), ("path", ROUTE)],
                    &[
                        ("required_request_fields", TEXTS),
                        ("required_response_fields", TEXTS),
                    ],
                ),
                0,
                free,
            ),
        ),
        ("fallback_behavior", Text),
    ],
    &[],
);

const ARCHITECTURE: Rule = Shape(
    &[],
    &[
        ("boundaries", TEXTS),
        (
            "storage",
            Shape(
                &[
                    ("durable_backends", TEXTS),
                    ("blob_backends", TEXTS),
                    ("worker_local_rules", TEXTS),
                ],
                &[],
            ),
        ),
        (
            "auth",
            Shape(
                &[
                    ("mechanisms", TEXTS),
                    ("rbac_scopes", TEXTS),
                    ("mfa_methods", TEXTS),
                    ("invariants", TEXTS),
                ],
                &[],
            ),
        ),
        ("vcs_providers", TEXTS),
        (
            "client_parity",
            Shape(&[("rules", TEXTS)], &[("counterpart_repo", Text)]),
        ),
    ],
);

const SERVICE: Rule = Shape(
    &[
        ("version", Any),
        ("kind", OneOf(&["service"])),
        ("service", SERVICE_ID),
        (
            "repo",
            Is(repo, "must match /^[a-zA-Z0-9_.-]+\\/[a-zA-Z0-9_.-]+$/"),
        ),
        (
            "revision",
            Is(
                // JavaScript's safe whole numbers, in any spelling such as 1.0.
                |v| {
                    v.as_f64()
                        .is_some_and(|n| n.fract() == 0.0 && (1.0..2f64.powi(53)).contains(&n))
                },
                "use a positive whole number",
            ),
        ),
        (
            "purpose",
            Is(
                |v| filled(v) && itself(v).is_some_and(|s| s.encode_utf16().count() <= 400),
                "use 1 to 400 characters",
            ),
        ),
        ("runtime", List(&Text, 1, free)),
        (
            "compatibility",
            Shape(
                &[
                    (
                        "policy",
                        OneOf(&["additive-only", "strict-semver", "rolling"]),
                    ),
                    ("min_client_api_version", Text),
                    ("supports_unupdated_clients", Flag),
                    ("rules", TEXTS),
                ],
                &[],
            ),
        ),
        (
            "invariants",
            List(
                &Shape(
                    &[
                        ("id", Text),
                        ("rule", Text),
                        ("severity", OneOf(&["must", "should"])),
                    ],
                    &[],
                ),
                0,
                by_id,
            ),
        ),
        ("provides", List(&PROVIDED, 0, by_id)),
        ("consumes", List(&CONSUMED, 0, free)),
    ],
    &[("architecture", ARCHITECTURE)],
);

/// Stop at the first problem and name its place, such as `invariants[2].severity`.
fn check(rule: &Rule, value: &Value, at: &str) -> Result<()> {
    let fail = |hint: &str| Err(format!("{at}: {hint}"));
    let inside = |key: &str| {
        if at.is_empty() {
            key.to_owned()
        } else {
            format!("{at}.{key}")
        }
    };
    match rule {
        Any => {}
        Text if !filled(value) => return fail("use non-empty text"),
        Flag if !value.is_boolean() => return fail("use true or false"),
        Text | Flag => {}
        OneOf(names) => {
            if !value.as_str().is_some_and(|s| names.contains(&s)) {
                let names: Vec<_> = names.iter().map(|name| format!("\"{name}\"")).collect();
                return fail(&format!("use {}", names.join(" or ")));
            }
        }
        Is(test, hint) => {
            if !test(value) {
                return fail(hint);
            }
        }
        List(item, min, name) => {
            let Some(items) = value.as_array() else {
                return fail("use a list");
            };
            if items.len() < *min {
                return fail(&format!("add at least {min}"));
            }
            let mut seen = BTreeSet::new();
            for (i, entry) in items.iter().enumerate() {
                let place = format!("{at}[{i}]");
                check(item, entry, &place)?;
                if let Some(name) = name(entry) {
                    let shown = json!(name);
                    if !seen.insert(name) {
                        return Err(format!("{place}: repeats {shown}"));
                    }
                }
            }
        }
        Map(item) => {
            let Some(entries) = value.as_object() else {
                return fail("use an object");
            };
            for (key, entry) in entries {
                check(item, entry, &inside(key))?;
            }
        }
        Shape(required, optional) => {
            let Some(entries) = value.as_object() else {
                return fail("use an object");
            };
            for (key, _) in *required {
                if !entries.contains_key(*key) {
                    return Err(format!("{}: required", inside(key)));
                }
            }
            for (key, entry) in entries {
                let known = required
                    .iter()
                    .chain(*optional)
                    .find(|(name, _)| name == key);
                let Some((_, rule)) = known else {
                    return Err(format!("{}: unknown field", inside(key)));
                };
                check(rule, entry, &inside(key))?;
            }
        }
    }
    Ok(())
}

/// Expects a version 5 spec. Other versions have their own checks.
pub(super) fn validate(spec: &Value) -> Result<()> {
    debug_assert!(is_service(spec));
    check(&SERVICE, spec, "")
}

/// The same reply as spec/contracts.mjs. Expects a valid spec.
pub(super) fn summary(spec: &Value) -> Value {
    let count = |key: &str| spec[key].as_array().map_or(0, Vec::len);
    json!({
        "state":"valid", "service":spec["service"], "provides":count("provides"),
        "consumes":count("consumes"), "invariants":count("invariants")
    })
}
