// Compiled directly into the temporary native program by debug.py.
use std::cell::RefCell;
use std::collections::BTreeSet;
use std::fmt::Debug;
use std::io::{self, Write};

const SOURCE: &str = include_str!("snapshot.blasto");
struct Frame {
    id: u64,
    name: &'static str,
    line: Option<usize>,
}

struct Session {
    calls: Vec<Frame>,
    serial: u64,
    through: u64,
    points: BTreeSet<usize>,
}

thread_local! {
    static SESSION: RefCell<Session> = const { RefCell::new(Session {
        calls: Vec::new(),
        serial: 0,
        through: u64::MAX,
        points: BTreeSet::new(),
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

pub fn stop(line: usize, locals: &[(&str, &dyn Debug)]) {
    SESSION.with_borrow_mut(|session| {
        let Session { calls, through, points, .. } = session;
        let frame = calls.last_mut().expect("stop inside a function");
        frame.line = Some(line);
        let id = frame.id;
        // A second call on the same source line can reuse the stack depth.
        // Only the original call and its callers have IDs at or below its ID.
        if id > *through && !points.contains(&line) {
            return;
        }
        let _ = io::stdout().flush();
        show(line);
        loop {
            eprint!("debug> ");
            let mut input = String::new();
            if !matches!(io::stdin().read_line(&mut input), Ok(n) if n > 0) {
                std::process::exit(0);
            }
            let words: Vec<_> = input.split_whitespace().collect();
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
                ["b" | "break" | "clear", at] => {
                    let Ok(n) = at.parse::<usize>() else {
                        eprintln!("Use a line number.");
                        continue;
                    };
                    if !STOPS.contains(&n) {
                        eprintln!("No stop on line {n}. Use list to see available lines.");
                    } else if words[0] == "clear" {
                        points.remove(&n);
                        eprintln!("Cleared line {n}");
                    } else {
                        points.insert(n);
                        eprintln!("Breakpoint on line {n}");
                    }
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
                    for n in STOPS {
                        eprint!(
                            "{}{}",
                            if *n == line { ">" } else { " " },
                            if points.contains(n) { "*" } else { " " }
                        );
                        show(*n);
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
                    "step | next | finish | stack | continue | break N | clear N | list | print NAME | locals | quit"
                ),
            }
        }
    });
}
