//! Record local sites only when building a source map. The parser already
//! enters and leaves these scopes when resolving callbacks and dotted calls.
use std::collections::{HashMap, HashSet};
use std::ops::Deref;

#[derive(Debug)]
pub(crate) enum LocalRole {
    Variable,
    OtherBinding,
    Shorthand,
    Reference,
}

#[derive(Debug)]
pub(crate) struct LocalSite {
    pub role: LocalRole,
    pub declaration: usize,
    pub at: usize,
    pub len: usize,
}

struct Index<'a> {
    source: &'a str,
    active: HashMap<&'a str, Vec<usize>>,
    sites: Vec<LocalSite>,
    unmapped_template_uses: HashSet<usize>,
}

// A name must be a slice of this exact string, even when the parser
// consumed more tokens before deciding what the name meant.
fn offset(source: &str, name: &str) -> Option<usize> {
    let at = (name.as_ptr() as usize).checked_sub(source.as_ptr() as usize)?;
    (source.get(at..at.checked_add(name.len())?) == Some(name)).then_some(at)
}

#[derive(Default)]
pub(super) struct Bindings<'a> {
    names: Vec<&'a str>,
    index: Option<Index<'a>>,
}

impl<'a> Deref for Bindings<'a> {
    type Target = [&'a str];

    fn deref(&self) -> &Self::Target {
        &self.names
    }
}

impl<'a> Bindings<'a> {
    pub(super) fn track(&mut self, source: &'a str) {
        self.index = Some(Index {
            source,
            active: HashMap::new(),
            sites: Vec::new(),
            unmapped_template_uses: HashSet::new(),
        });
    }

    pub(super) fn sites(self) -> (Vec<LocalSite>, HashSet<usize>) {
        self.index
            .map(|index| (index.sites, index.unmapped_template_uses))
            .unwrap_or_default()
    }

    pub(super) fn tracking(&self) -> bool {
        self.index.is_some()
    }

    // Template inputs are slices of the decoded string, in source order.
    // Every earlier escape or CRLF adds one byte to the source position.
    pub(super) fn template_inputs(
        &mut self,
        raw: &str,
        decoded: &str,
        escapes: &[usize],
        inputs: &[&str],
    ) {
        let Some(index) = &mut self.index else { return };
        for &name in inputs {
            let Some(&declaration) = index.active.get(name).and_then(|stack| stack.last()) else {
                continue;
            };
            let at = offset(decoded, name).and_then(|pos| {
                let start = pos + escapes.partition_point(|&at| at < pos);
                let token = raw.get(start..start + name.len()).filter(|&s| s == name)?;
                offset(index.source, token)
            });
            if let Some(at) = at {
                index.sites.push(LocalSite {
                    role: LocalRole::Reference,
                    declaration,
                    at,
                    len: name.len(),
                });
            } else {
                // Lint must count the read, but rename needs every source span.
                index.unmapped_template_uses.insert(declaration);
            }
        }
    }

    pub(super) fn push(&mut self, name: &'a str) {
        self.declare(name, LocalRole::OtherBinding);
    }

    pub(super) fn push_variable(&mut self, name: &'a str) {
        self.declare(name, LocalRole::Variable);
    }

    fn declare(&mut self, name: &'a str, role: LocalRole) {
        self.names.push(name);
        if let Some(index) = &mut self.index {
            if let Some(at) = offset(index.source, name) {
                index.active.entry(name).or_default().push(at);
                if name != "_" {
                    index.sites.push(LocalSite {
                        role,
                        declaration: at,
                        at,
                        len: name.len(),
                    });
                }
            }
        }
    }

    pub(super) fn extend(&mut self, names: impl IntoIterator<Item = &'a str>) {
        for name in names {
            self.push(name);
        }
    }

    pub(super) fn extend_variables(&mut self, names: impl IntoIterator<Item = &'a str>) {
        for name in names {
            self.push_variable(name);
        }
    }

    pub(super) fn truncate(&mut self, len: usize) {
        if let Some(index) = &mut self.index {
            for name in self.names.iter().skip(len).rev() {
                if let Some(stack) = index.active.get_mut(name) {
                    stack.pop();
                }
            }
        }
        self.names.truncate(len);
    }

    pub(super) fn clear(&mut self) {
        self.truncate(0);
    }

    pub(super) fn reference(&mut self, name: &str) {
        self.record(name, LocalRole::Reference);
    }

    pub(super) fn shorthand(&mut self, name: &str) {
        self.record(name, LocalRole::Shorthand);
    }

    fn record(&mut self, name: &str, role: LocalRole) {
        let Some(index) = &mut self.index else { return };
        if name == "_" {
            return;
        }
        if let Some(&declaration) = index.active.get(name).and_then(|stack| stack.last()) {
            if let Some(at) = offset(index.source, name) {
                index.sites.push(LocalSite {
                    role,
                    declaration,
                    at,
                    len: name.len(),
                });
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_unmapped_read_blocks_a_partial_template_rename() {
        let source = "fee {{ fee }} {{ tax }}";
        let mut bindings = Bindings::default();
        bindings.track(source);
        bindings.push_variable(&source[..3]);
        // Simulate a mismatch between the decoded template and the source.
        let decoded = "{{ fee }} {{ fee }}";
        bindings.template_inputs(
            &source[4..],
            decoded,
            &[],
            &[&decoded[3..6], &decoded[13..16]],
        );
        let (sites, unmapped) = bindings.sites();
        assert_eq!(sites.iter().map(|s| s.at).collect::<Vec<_>>(), [0, 7]);
        assert_eq!(unmapped, HashSet::from([0]));
    }
}
