// Compiled directly into the temporary native program by debug.py.
use std::cell::RefCell;
use std::collections::BTreeSet;
use std::fmt::Debug;
use std::io::{self, Write};

const SOURCE: &str = include_str!("snapshot.blasto");
thread_local! {
    static SESSION: RefCell<(bool, BTreeSet<usize>)> = RefCell::new((true, BTreeSet::new()));
}

fn show(line: usize) {
    eprintln!(
        "{line:>3} | {}",
        SOURCE.lines().nth(line - 1).unwrap_or_default().trim()
    );
}

pub fn stop(line: usize, locals: &[(&str, &dyn Debug)]) {
    SESSION.with(|session| {
        let (step, points) = &mut *session.borrow_mut();
        if !*step && !points.contains(&line) {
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
                    *step = true;
                    return;
                }
                ["c" | "continue"] => {
                    *step = false;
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
                    "step | continue | break N | clear N | list | print NAME | locals | quit"
                ),
            }
        }
    });
}
