//! Layout and optional checks for unused names. Never write a source file or read an import.
use crate::{frontend, modules};
use std::{path::Path, process::ExitCode};

#[derive(Default)]
struct Layout {
    // Closing delimiters. A dollar marks an interpolation inside a template.
    stack: Vec<u8>,
    in_template: bool,
}

impl Layout {
    fn scan(&mut self, line: &str) -> Result<(), &'static str> {
        let mut bytes = line.as_bytes();
        let mut quote = None;
        while let Some((&ch, rest)) = bytes.split_first() {
            bytes = rest;
            if let Some(end) = quote {
                if ch == end {
                    quote = None;
                } else if ch == b'\\' {
                    bytes = bytes.get(1..).ok_or("unfinished escape")?;
                }
                continue;
            }
            if self.in_template {
                match ch {
                    b'\\' => bytes = bytes.get(1..).ok_or("unfinished escape")?,
                    b'`' => self.in_template = false,
                    b'$' if rest.starts_with(b"{") => {
                        self.stack.push(b'$');
                        self.in_template = false;
                        bytes = &rest[1..];
                    }
                    _ => {}
                }
                continue;
            }
            match ch {
                b'/' if rest.starts_with(b"/") => break,
                b'/' if rest.starts_with(b"*") => return Err("block comment"),
                b'"' | b'\'' => quote = Some(ch),
                b'`' => self.in_template = true,
                b'{' => self.stack.push(b'}'),
                b'(' => self.stack.push(b')'),
                b'[' => self.stack.push(b']'),
                b'}' | b')' | b']' => match self.stack.pop() {
                    Some(b'$') if ch == b'}' => self.in_template = true,
                    Some(end) if ch == end => {}
                    _ => return Err("unmatched delimiter"),
                },
                _ if ch.is_ascii_alphanumeric() || ch == b'_' => {
                    let len = rest
                        .iter()
                        .take_while(|c| c.is_ascii_alphanumeric() || **c == b'_')
                        .count();
                    if ch == b'r' && &rest[..len] == b"ust" {
                        return Err("inline Rust");
                    }
                    bytes = &rest[len..];
                }
                _ => {}
            }
            if self.stack.len() > 128 {
                return Err("nesting limit exceeded");
            }
        }
        if quote.is_some() {
            return Err("unfinished string");
        }
        Ok(())
    }
}

pub(crate) fn format(source: &str, indent: &str) -> Result<String, &'static str> {
    if source.len() > crate::modules::MAX_FILE as usize {
        return Err("file exceeds 1 MiB");
    }
    let mut out = String::new();
    let mut layout = Layout::default();
    for line in source.split_inclusive('\n') {
        let body = line.trim_end_matches(['\r', '\n']);
        if body.contains('\r') || line.ends_with('\r') {
            return Err("expected LF or CRLF");
        }
        let text = body.trim_matches([' ', '\t']);
        let closing = text
            .bytes()
            .take_while(|c| matches!(c, b'}' | b')' | b']'))
            .count();
        let depth = layout.stack.len().saturating_sub(closing);
        let protected = layout.in_template || layout.stack.contains(&b'$');
        layout.scan(body)?;
        if protected || layout.in_template || layout.stack.contains(&b'$') {
            // Keep even the spaces at a literal line ending.
            out.push_str(line);
        } else {
            if !text.is_empty() {
                for _ in 0..depth {
                    out.push_str(indent);
                }
                out.push_str(text);
            }
            out.push_str(&line[body.len()..]);
        }
        if out.len() > crate::modules::MAX_FILE as usize {
            return Err("formatted file exceeds 1 MiB");
        }
    }
    if !layout.stack.is_empty() || layout.in_template {
        return Err("unfinished template or delimiter");
    }
    Ok(out)
}

/// Follow the parser's binding decisions even when two names look alike.
fn report_unused(file: &str, source: String) -> Result<bool, String> {
    use frontend::LocalRole;
    let project = modules::Project::load_with(Path::new(file), source, |_| {
        Err(crate::backend::Failure::new(
            "import",
            "--unused checks one file without local imports",
        ))
    })
    .map_err(|err| format!("{file}: {}", err.message()))?;
    let code = frontend::translate_map(&project)
        .map_err(|err| format!("{file}:{}:{}: {}", err.line, err.column, err.message))?;
    let mut used = code.template_uses;
    let mut declared = Vec::new();
    for site in code.local_sites {
        match site.role {
            LocalRole::Variable => declared.push(site),
            LocalRole::Shorthand | LocalRole::Reference => {
                used.insert(site.declaration);
            }
            LocalRole::OtherBinding => {}
        }
    }
    // Initializers can declare callback inputs before their enclosing const.
    declared.retain(|site| !used.contains(&site.at));
    declared.sort_unstable_by_key(|site| site.at);
    let (mut previous, mut line, mut column) = (0, 1, 1);
    for site in &declared {
        for ch in project.source[previous..site.at].chars() {
            if ch == '\n' {
                line += 1;
                column = 1;
            } else {
                column += 1;
            }
        }
        previous = site.at;
        let name = &project.source[site.at..site.at + site.len];
        eprintln!("{file}:{line}:{column}: unused name `{name}`");
    }
    Ok(!declared.is_empty())
}

pub(crate) fn run(command: &str, args: Vec<String>) -> Result<ExitCode, String> {
    let (file, check, unused) = match args.as_slice() {
        [file] => (file, command == "lint", false),
        [file, flag] if command == "fmt" && flag == "--check" => (file, true, false),
        [file, flag] if command == "lint" && flag == "--unused" => (file, true, true),
        _ => {
            return Err(
                "use blasto fmt file.blasto [--check] or blasto lint file.blasto [--unused]".into(),
            )
        }
    };
    let path = Path::new(file);
    if path.extension().is_none_or(|ext| ext != "blasto") || file.starts_with('-') {
        return Err("expected a .blasto file".into());
    }
    let parent = path
        .parent()
        .unwrap()
        .join(".")
        .canonicalize()
        .map_err(|e| e.to_string())?;
    let source = crate::modules::read_module(&parent, Path::new(path.file_name().unwrap()))
        .map_err(|e| format!("{file}: {e}"))?;
    let formatted = format(&source, "    ").map_err(|e| format!("{file}: cannot format: {e}"))?;
    if !check {
        print!("{formatted}");
    } else if source != formatted {
        let mut lines = formatted.lines();
        for (i, before) in source.lines().enumerate() {
            let after = lines.next().unwrap_or_default();
            if before != after {
                let reason = if before.ends_with([' ', '\t']) {
                    "remove trailing whitespace"
                } else {
                    "use four spaces per indentation level"
                };
                eprintln!("{file}:{}: {reason}", i + 1);
            }
        }
    }
    let layout_issue = check && source != formatted;
    let unused_issue = unused && report_unused(file, source)?;
    Ok(if layout_issue || unused_issue {
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_templates_escapes_and_newlines() {
        let raw = "function main(): void {\r\n\tconsole.log(\"} // \\\" \");  \r\n// }\r\nconst ticket = `x  \r\n  \x24{`nested`}\r\n     y`;\r\n}  \r\n";
        let expected = "function main(): void {\r\n    console.log(\"} // \\\" \");\r\n    // }\r\nconst ticket = `x  \r\n  \x24{`nested`}\r\n     y`;\r\n}\r\n";
        assert_eq!(format(raw, "    ").unwrap(), expected);
        assert_eq!(format(expected, "    ").unwrap(), expected);
    }

    #[test]
    fn keeps_unsupported_or_broken_inputs_out_of_edits() {
        for text in [
            "rust { fn example() {} }",
            "`open",
            "function main(",
            "}",
            "[)",
            "'bad",
            "/* { */",
        ] {
            assert!(format(text, "  ").is_err(), "{text}");
        }
    }
}
