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
    template_uses: HashSet<usize>,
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
            template_uses: HashSet::new(),
        });
    }

    pub(super) fn sites(self) -> (Vec<LocalSite>, HashSet<usize>) {
        self.index
            .map(|index| (index.sites, index.template_uses))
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
            index.template_uses.insert(declaration);
            let Some(pos) = offset(decoded, name) else {
                continue;
            };
            let start = pos + escapes.partition_point(|&at| at < pos);
            let Some(token) = raw.get(start..start + name.len()).filter(|&s| s == name) else {
                continue;
            };
            if let Some(at) = offset(index.source, token) {
                index.sites.push(LocalSite {
                    role: LocalRole::Reference,
                    declaration,
                    at,
                    len: token.len(),
                });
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
