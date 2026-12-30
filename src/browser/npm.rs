//! A private, local npm package for the same typed browser API.
use std::{fs, io, path::Path};

pub(crate) fn valid_name(name: &str) -> bool {
    // A conservative subset of npm names. Never interpret names as paths.
    let valid = |part: &str| {
        part.starts_with(|c: char| c.is_ascii_lowercase() || c.is_ascii_digit())
            && part
                .bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || b"._-".contains(&c))
            && !matches!(part, "node_modules" | "favicon.ico")
    };
    name.len() <= 214
        && match name.strip_prefix('@') {
            Some(scoped) => scoped
                .split_once('/')
                .is_some_and(|(scope, part)| valid(scope) && valid(part)),
            None => valid(name),
        }
}

pub(super) fn write(directory: &Path, name: &str) -> io::Result<()> {
    // Conditional exports resolve in order. A sorted JSON map would
    // put "default" before "node" and hide the Node loader.
    let manifest = include_str!("package.json.template")
        .replace("__BLASTO_PACKAGE__", &crate::backend::quoted(name));
    fs::write(directory.join("package.json"), manifest)?;
    fs::write(
        directory.join("node.mjs"),
        include_str!("node.mjs.template"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keep_npm_names_local_and_unambiguous() {
        for name in ["seats", "@bus/seat.count", "shop-v2", &"a".repeat(214)] {
            assert!(valid_name(name), "{name}");
        }
        for name in [
            "",
            ".",
            "@",
            "../shop",
            "a/b",
            "@a/b/c",
            "@/shop",
            "@a/",
            ".bin",
            "_x",
            "A",
            "x@1",
            "node_modules",
            "favicon.ico",
            "--help",
            &"a".repeat(215),
        ] {
            assert!(!valid_name(name), "{name}");
        }
    }
}
