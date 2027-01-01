// Compiled directly into the temporary native program by debug.py.
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::fmt::Debug;
use std::io::{self, Write};

const SOURCE: &str = include_str!("snapshot.blasto");
const CONDITION_HELP: &str =
    "Use === or !== for integers, Booleans or double-quoted text. Integers also allow <, <=, > or >=. VALUE can be another visible name.";

struct Frame {
    id: u64,
    name: &'static str,
    line: Option<usize>,
}

struct Session {
    calls: Vec<Frame>,
    serial: u64,
    through: u64,
    points: BTreeMap<usize, Breakpoint>,
}

struct Breakpoint {
    temporary: bool,
    condition: Condition,
}

enum Condition {
    Always,
    When {
        name: String,
        operator: String,
        expected: String,
    },
}

impl Condition {
    fn matches(&self, locals: &[(&str, &dyn Debug)]) -> bool {
        match self {
            Self::Always => true,
            // Compare exactly what print would show. Never evaluate a command as code.
            Self::When {
                name,
                operator,
                expected,
            } => {
                let Some((_, value)) = locals.iter().find(|(key, _)| key == name) else {
                    return false;
                };
                let actual = format!("{value:?}");
                if let Some((_, other)) = locals.iter().find(|(key, _)| key == expected) {
                    // Read both names at this stop. Lists and other unsupported
                    // displays must not match, even when they look identical.
                    let right = format!("{other:?}");
                    valid_literal(operator, &right) && compare(&actual, operator, &right)
                } else {
                    compare(&actual, operator, expected)
                }
            }
        }
    }
}

// Use one exact range for both signed and unsigned Blasto integers.
fn integer(text: &str) -> Option<i128> {
    text.parse::<i128>()
        .ok()
        .filter(|n| (i64::MIN as i128..=u64::MAX as i128).contains(n) && n.to_string() == text)
}

// Read one string as printed by the debugger, including its escapes.
// Reprinting it rejects stray quotes, raw controls and noncanonical escapes.
fn displayed_text(literal: &str) -> Option<String> {
    let mut chars = literal.strip_prefix('"')?.strip_suffix('"')?.chars();
    let mut text = String::new();
    while let Some(ch) = chars.next() {
        if ch != '\\' {
            text.push(ch);
            continue;
        }
        text.push(match chars.next()? {
            c @ ('\\' | '"') => c,
            'n' => '\n',
            'r' => '\r',
            't' => '\t',
            '0' => '\0',
            'u' => {
                let (digits, rest) = chars.as_str().strip_prefix('{')?.split_once('}')?;
                chars = rest.chars();
                char::from_u32(u32::from_str_radix(digits, 16).ok()?)?
            }
            _ => return None,
        });
    }
    Some(format!("{text:?}"))
}

// Keep the entire value after "break N if NAME OP", including repeated spaces.
fn command_words(input: &str) -> Vec<&str> {
    let mut rest = input.trim();
    let mut words = Vec::new();
    while !rest.is_empty() {
        if matches!(words.as_slice(), ["b" | "break" | "tbreak", _, "if", _, _]) {
            words.push(rest);
            break;
        }
        let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
        words.push(&rest[..end]);
        rest = rest[end..].trim_start();
    }
    words
}

fn valid_literal(operator: &str, expected: &str) -> bool {
    match operator {
        "===" | "!==" if matches!(expected, "true" | "false") => true,
        "===" | "!==" if expected.starts_with('"') => {
            displayed_text(expected).as_deref() == Some(expected)
        }
        "===" | "!==" | "<" | "<=" | ">" | ">=" => integer(expected).is_some(),
        _ => false,
    }
}

fn compare(actual: &str, operator: &str, expected: &str) -> bool {
    if operator == "===" {
        return actual == expected;
    }
    // A different kind of value must not trigger an inequality breakpoint.
    if operator == "!==" && expected.starts_with('"') {
        return actual.starts_with('"') && actual != expected;
    }
    if operator == "!==" && matches!(expected, "true" | "false") {
        return matches!(actual, "true" | "false") && actual != expected;
    }
    let (Some(left), Some(right)) = (integer(actual), integer(expected)) else {
        return false;
    };
    match operator {
        "!==" => left != right,
        "<" => left < right,
        "<=" => left <= right,
        ">" => left > right,
        ">=" => left >= right,
        _ => false,
    }
}

thread_local! {
    static SESSION: RefCell<Session> = const { RefCell::new(Session {
        calls: Vec::new(),
        serial: 0,
        through: u64::MAX,
        points: BTreeMap::new(),
    }) };
}

pub struct Guard;

pub fn enter(name: &'static str) -> Guard {
    SESSION.with_borrow_mut(|session| {
        session.serial += 1;
        session.calls.push(Frame {
            id: session.serial,
            name,
            line: None,
        });
    });
    Guard
}

impl Drop for Guard {
    fn drop(&mut self) {
        SESSION.with_borrow_mut(|session| {
            session.calls.pop();
        });
    }
}

fn show(line: usize) {
    eprintln!(
        "{line:>3} | {}",
        SOURCE.lines().nth(line - 1).unwrap_or_default().trim()
    );
}

fn edit_breakpoint(
    points: &mut BTreeMap<usize, Breakpoint>,
    command: &str,
    at: &str,
    condition: &[&str],
) {
    let Ok(n) = at.parse::<usize>() else {
        eprintln!("Use a line number.");
        return;
    };
    let Some((_, names)) = STOPS.iter().find(|(number, _)| *number == n) else {
        eprintln!("No stop on line {n}. Use list to see available lines.");
        return;
    };
    let temporary = command == "tbreak";
    let label = if temporary {
        "Temporary breakpoint"
    } else {
        "Breakpoint"
    };
    let condition = match (command, condition) {
        ("clear", []) => {
            points.remove(&n);
            eprintln!("Cleared line {n}");
            return;
        }
        ("clear", _) => {
            eprintln!("Use clear N.");
            return;
        }
        (_, []) => {
            eprintln!("{label} on line {n}");
            Condition::Always
        }
        (_, ["if", name, operator @ ("===" | "!==" | "<" | "<=" | ">" | ">="), expected])
            if names.contains(expected) || valid_literal(operator, expected) =>
        {
            if !names.contains(name) {
                eprintln!("No visible value named {name} on line {n}");
                return;
            }
            eprintln!("{label} on line {n} if {name} {operator} {expected}");
            Condition::When {
                name: (*name).into(),
                operator: (*operator).into(),
                expected: (*expected).into(),
            }
        }
        _ => {
            let verb = if temporary { "tbreak" } else { "break" };
            eprintln!("Use {verb} N if NAME OP VALUE. {CONDITION_HELP}");
            return;
        }
    };
    points.insert(
        n,
        Breakpoint {
            temporary,
            condition,
        },
    );
}

pub fn stop(line: usize, locals: &[(&str, &dyn Debug)]) {
    SESSION.with_borrow_mut(|session| {
        let Session { calls, through, points, .. } = session;
        let frame = calls.last_mut().expect("stop inside a function");
        frame.line = Some(line);
        let id = frame.id;
        // A second call on the same source line can reuse the stack depth.
        // Only the original call and its callers have IDs at or below its ID.
        let stepping = id <= *through;
        // On a step only a temporary breakpoint needs its condition checked.
        // A false condition leaves it set even though the step pauses here.
        let hit = points.get(&line).filter(|point| {
            (!stepping || point.temporary) && point.condition.matches(locals)
        });
        if !stepping && hit.is_none() {
            return;
        }
        if hit.is_some_and(|point| point.temporary) {
            points.remove(&line);
        }
        let _ = io::stdout().flush();
        show(line);
        loop {
            eprint!("debug> ");
            let mut input = String::new();
            if !matches!(io::stdin().read_line(&mut input), Ok(n) if n > 0) {
                std::process::exit(0);
            }
            let words = command_words(&input);
            match words.as_slice() {
                ["s" | "step"] => {
                    *through = u64::MAX;
                    return;
                }
                ["n" | "next"] => {
                    *through = id;
                    return;
                }
                ["f" | "finish"] => {
                    *through = id - 1;
                    return;
                }
                ["c" | "continue"] => {
                    *through = 0;
                    return;
                }
                [cmd @ ("b" | "break" | "tbreak" | "clear"), at, condition @ ..] => {
                    edit_breakpoint(points, cmd, at, condition);
                }
                ["stack"] => {
                    for (index, call) in calls.iter().rev().enumerate() {
                        match call.line {
                            Some(n) => eprintln!("#{index} {} at line {n}", call.name),
                            None => eprintln!("#{index} {} (no stop yet)", call.name),
                        }
                    }
                }
                ["list"] => {
                    for (n, _) in STOPS {
                        let point = points.get(n);
                        let marker = match point {
                            Some(p) if p.temporary => "t",
                            Some(_) => "*",
                            None => " ",
                        };
                        eprint!("{}{marker}", if *n == line { ">" } else { " " });
                        show(*n);
                        if let Some(Condition::When { name, operator, expected }) = point.map(|p| &p.condition) {
                            eprintln!("        if {name} {operator} {expected}");
                        }
                    }
                }
                ["p" | "print", name] => {
                    if let Some((_, value)) = locals.iter().find(|(key, _)| key == name) {
                        eprintln!("{name} = {value:?}");
                    } else {
                        eprintln!("No visible value named {name}");
                    }
                }
                ["locals"] => {
                    for (name, value) in locals {
                        eprintln!("{name} = {value:?}");
                    }
                }
                ["q" | "quit"] => std::process::exit(0),
                _ => eprintln!(
                    "step | next | finish | stack | continue | break N [if NAME OP VALUE] | tbreak N [if NAME OP VALUE] (once) | clear N | list | print NAME | locals | quit\n{CONDITION_HELP}"
                ),
            }
        }
    });
}
