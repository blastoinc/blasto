//! Read-only layout and binding checks. Only lint --project follows imports.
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
fn report_unused(project: &modules::Project) -> Result<bool, String> {
    use frontend::LocalRole;
    let code = frontend::translate_lint(project).map_err(|err| {
        let unit = &project.files[project.files.partition_point(|u| u.line <= err.line) - 1];
        format!(
            "{}:{}:{}: {}",
            unit.path.display(),
            err.line - unit.line + 1,
            err.column,
            err.message
        )
    })?;
    let mut used = code.unmapped_template_uses;
    let mut declared = Vec::new();
    for site in code.local_sites {
        match site.role {
            LocalRole::Variable => declared.push(site),
            LocalRole::Shorthand | LocalRole::Reference => {
                used.insert(site.declaration);
            }
            LocalRole::TemplateItem | LocalRole::OtherBinding => {}
        }
    }
    // Initializers can declare callback inputs before their enclosing const.
    declared.retain(|site| !used.contains(&site.at));
    declared.sort_unstable_by_key(|site| site.at);
    let mut issue = false;
    let mut sites = declared.into_iter().peekable();
    for unit in &project.files {
        let (mut previous, mut line, mut column) = (unit.start, 1, 1);
        while let Some(site) = sites.next_if(|site| site.at < unit.end) {
            if unit.root != project.files[0].root {
                continue;
            }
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
            eprintln!(
                "{}:{line}:{column}: unused name `{name}`",
                unit.path.display()
            );
            issue = true;
        }
    }
    Ok(issue)
}

pub(crate) fn run(command: &str, args: Vec<String>) -> Result<ExitCode, String> {
    let (file, option) = match args.as_slice() {
        [file] => (file, ""),
        [file, flag] if command == "fmt" && flag == "--check" => (file, flag.as_str()),
        [file, flag] if command == "lint" && matches!(flag.as_str(), "--unused" | "--project") => (file, flag.as_str()),
        _ => {
            return Err(
                "use blasto fmt file.blasto [--check] or blasto lint file.blasto [--unused | --project]".into(),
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
    let mut issue = layout(file, &source, command == "lint" || option == "--check")?;
    if option == "--project" {
        let packages = crate::packages::Session::open(path).map_err(|err| err.display(path))?;
        let project = modules::Project::load_from_disk(path, source, &mut packages.cached_only())
            .map_err(|err| err.display(path))?;
        // Dependencies supply declarations, but their style is up to their authors.
        for unit in &project.files[1..] {
            if unit.root == project.files[0].root {
                issue |= layout(
                    &unit.path.to_string_lossy(),
                    &project.source[unit.start..unit.end],
                    true,
                )?;
            }
        }
        issue |= report_unused(&project)?;
    } else if option == "--unused" {
        let project = modules::Project::load_with(path, source, |_| {
            Err(crate::backend::Failure::new(
                "import",
                "--unused checks one file without local imports",
            ))
        })
        .map_err(|err| format!("{file}: {}", err.message()))?;
        issue |= report_unused(&project)?;
    }
    Ok(if issue {
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    })
}

fn layout(file: &str, source: &str, check: bool) -> Result<bool, String> {
    let formatted = format(source, "    ").map_err(|e| format!("{file}: cannot format: {e}"))?;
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
    Ok(check && source != formatted)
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
