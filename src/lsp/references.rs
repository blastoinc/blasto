//! Use the compiler's binding decisions. A field, variable, local arrow and
//! free function can all have the same spelling in one file.
use super::{file_path, file_uri, open_project, range, symbols, Server};
use crate::{builtins, frontend, modules};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::PathBuf;

// A shorthand field stands for both the field key and its local value.
// Keep the key when a rename gives the value a different spelling.
struct Target<'a> {
    name: &'a str,
    selected: usize,
    local: bool,
    sites: Vec<usize>,
    shorthand: HashSet<usize>,
}

impl Target<'_> {
    fn replacement(&self, at: usize, new: &str) -> String {
        if self.shorthand.contains(&at) {
            format!("{}: {new}", self.name)
        } else {
            new.to_owned()
        }
    }
}

enum TraitQuery {
    Uses,
    UsesAndDeclarations,
    Implementations,
}

struct Index {
    project: modules::Project,
    code: frontend::Translation,
}

impl Index {
    fn read(server: &Server, uri: &str, text: &str) -> Option<Self> {
        let path = file_path(uri)?;
        if !uri.ends_with(".blasto") || text.len() > modules::MAX_FILE as usize {
            return None;
        }
        let project = open_project(&path, text, &server.documents, true, |_| {}).ok()?;
        let code = frontend::translate_map(&project).ok()?;
        // Never offer an edit at a synthetic or stale source location.
        let spelled = |name: &str, at: usize| project.source.get(at..at + name.len()) == Some(name);
        if !code
            .declarations
            .iter()
            .all(|d| spelled(&d.name, d.name_offset))
            || !code.helper_refs.iter().all(|(name, at)| spelled(name, *at))
        {
            return None;
        }
        Some(Self { project, code })
    }

    // A binding cannot cross a file boundary. The open buffer is the
    // first unit of the project and starts at byte zero.
    fn local(
        &self,
        uri: &str,
        text: &str,
        at: usize,
        definition: bool,
        include: bool,
    ) -> Option<Value> {
        let sites = &self.code.local_sites;
        let selected = sites
            .iter()
            .find(|site| (site.at..site.at + site.len).contains(&at))?;
        let start = selected.declaration;
        let len = selected.len;
        if definition {
            return Some(json!({"uri":uri,"range":range(text, start, start + len)}));
        }
        let offsets = sites
            .iter()
            .filter(|site| site.declaration == start && (include || site.at != start))
            .map(|site| site.at)
            .collect();
        let locations = ranges(text, offsets, len).map(|span| json!({"uri":uri,"range":span}));
        Some(Value::Array(locations.collect()))
    }

    // A trait and its implementations are private to the entry file. Selecting
    // the method links them. The qualifier still selects one dotted helper.
    fn trait_locations(
        &self,
        uri: &str,
        text: &str,
        at: usize,
        query: TraitQuery,
    ) -> Option<Value> {
        if self.code.traits.is_empty() {
            return None;
        }
        let implementation = self.select(at).and_then(|(decl, start)| {
            let (record, member) = decl.name.split_once('.')?;
            // A qualified helper names one concrete function. Only a trait
            // signature or a bound call can dispatch to several implementations.
            if matches!(query, TraitQuery::Implementations) || at <= start + record.len() {
                return None;
            }
            let interface = self.code.records.iter().find(|r| r.name == record)?;
            Some((interface.implements.as_deref()?, member))
        });
        for contract in &self.code.traits {
            let len = contract.name.len();
            let selected = |start: usize| (start..start + len).contains(&at);
            if selected(contract.name_offset) || contract.uses.iter().copied().any(selected) {
                if matches!(query, TraitQuery::Implementations) {
                    // The parser visits each implementing interface once in source order.
                    let mut position = super::forward_position(text);
                    let targets = contract.implementations.iter().map(|span| {
                        json!({"uri":uri,"range":{"start":position(span.start),"end":position(span.end)}})
                    });
                    return Some(Value::Array(targets.collect()));
                }
                let mut sites = contract.uses.clone();
                if matches!(query, TraitQuery::UsesAndDeclarations) {
                    sites.push(contract.name_offset);
                }
                let locations =
                    ranges(text, sites, len).map(|span| json!({"uri":uri,"range":span}));
                return Some(Value::Array(locations.collect()));
            }
            for method in &contract.methods {
                let len = method.name.len();
                let selected = |start: usize| (start..start + len).contains(&at);
                if implementation != Some((&contract.name, &method.name))
                    && !selected(method.name_offset)
                    && !method.calls.iter().copied().any(selected)
                {
                    continue;
                }

                let helpers: HashSet<_> = self
                    .code
                    .records
                    .iter()
                    .filter(|r| r.implements.as_ref() == Some(&contract.name))
                    .map(|r| format!("{}.{}", r.name, method.name))
                    .collect();
                let mut sites = Vec::new();
                if !matches!(query, TraitQuery::Implementations) {
                    sites.extend_from_slice(&method.calls);
                    for (name, start) in self.sites() {
                        if helpers.contains(name) {
                            sites.push(start + name.len() - len);
                        }
                    }
                }
                if matches!(query, TraitQuery::UsesAndDeclarations) {
                    sites.push(method.name_offset);
                }
                if !matches!(query, TraitQuery::Uses) {
                    for decl in &self.code.declarations {
                        if helpers.contains(&decl.name) {
                            sites.push(decl.name_offset + decl.name.len() - len);
                        }
                    }
                }
                let locations =
                    ranges(text, sites, len).map(|span| json!({"uri":uri,"range":span}));
                return Some(Value::Array(locations.collect()));
            }
        }
        None
    }

    fn owner(&self, decl: &frontend::Declaration) -> &modules::Unit {
        let files = &self.project.files;
        &files[files.partition_point(|file| file.start <= decl.name_offset) - 1]
    }

    // Successfully mapped modules have unique function names, with every
    // cross-file call checked against the importing file's explicit imports.
    fn sites(&self) -> impl Iterator<Item = (&str, usize)> {
        self.sites_in(&self.project.files[0])
    }

    // Import offsets start at the file. Helper offsets start at the project.
    // Return offsets relative to this file for UTF-16 conversion.
    fn sites_in<'a>(&'a self, file: &'a modules::Unit) -> impl Iterator<Item = (&'a str, usize)> {
        let imports = file.imports.iter().flat_map(|import| {
            import
                .names
                .iter()
                .zip(&import.name_offsets)
                .map(|(name, &at)| (name.as_str(), at))
        });
        let calls = self
            .code
            .helper_refs
            .iter()
            .filter(move |(_, at)| (file.start..file.end).contains(at))
            .map(move |(name, at)| (name.as_str(), *at - file.start));
        imports.chain(calls)
    }

    fn select(&self, at: usize) -> Option<(&frontend::Declaration, usize)> {
        let declarations = self
            .code
            .declarations
            .iter()
            .filter(|d| self.code.in_entry(d.line))
            .map(|d| (d.name.as_str(), d.name_offset));
        let (name, start) = declarations
            .chain(self.sites())
            .find(|(name, start)| (*start..*start + name.len()).contains(&at))?;
        let decl = self
            .code
            .declarations
            .iter()
            .find(|d| d.name == name && name != "main")?;
        Some((decl, start))
    }

    fn locations(
        &self,
        server: &Server,
        decl: &frontend::Declaration,
        include: bool,
        seen: &mut HashSet<PathBuf>,
        result: &mut Vec<Value>,
    ) {
        for file in &self.project.files {
            if !seen.insert(file.path.clone()) {
                continue;
            }
            let mut sites: Vec<_> = self
                .sites_in(file)
                .filter_map(|(name, at)| (name == decl.name).then_some(at))
                .collect();
            if include && (file.start..file.end).contains(&decl.name_offset) {
                sites.push(decl.name_offset - file.start);
            }
            if sites.is_empty() {
                continue;
            }
            let uri = server
                .documents
                .keys()
                .find(|uri| file_path(uri).as_ref() == Some(&file.path))
                .cloned()
                .unwrap_or_else(|| file_uri(&file.path));
            let text = &self.project.source[file.start..file.end];
            for span in ranges(text, sites, decl.name.len()) {
                result.push(json!({"uri":uri,"range":span}));
            }
        }
    }

    fn references(
        &self,
        server: &Server,
        uri: &str,
        decl: &frontend::Declaration,
        include: bool,
    ) -> Value {
        let mut result = Vec::new();
        let mut seen = HashSet::new();
        self.locations(server, decl, include, &mut seen, &mut result);
        if decl.exported {
            let owner = self.owner(decl);
            // An open entry can reach the export through another file even
            // when its own source never mentions the name. Follow explicit
            // imports only, and visit shared dependencies once per request.
            let mut open: Vec<_> = server.documents.iter().collect();
            open.sort_by_key(|(uri, _)| *uri);
            for (other, text) in open {
                if other == uri || !text.contains("import") {
                    continue;
                }
                let Some(index) = Self::read(server, other, text) else {
                    continue;
                };
                if let Some(target) = index.code.declarations.iter().find(|d| {
                    d.exported && d.name == decl.name && index.owner(d).path == owner.path
                }) {
                    index.locations(server, target, include, &mut seen, &mut result);
                }
            }
        }
        Value::Array(result)
    }

    fn may_rename(&self, decl: &frontend::Declaration) -> bool {
        self.code.in_entry(decl.line)
            && !decl.exported
            && decl.route.is_none()
            && !decl.name.contains('.')
            && decl.doc_examples.is_empty()
            && self.code.declarations.iter().any(|d| d.name == "main")
            && !self.code.interop.shares_top_level()
            && self.code.interop.block_at.is_none()
    }

    fn target(&self, at: usize) -> Option<Target<'_>> {
        let text = &self.project.source[..self.project.files[0].end];
        let mut target = if let Some(selected) = self
            .code
            .local_sites
            .iter()
            .find(|site| (site.at..site.at + site.len).contains(&at))
        {
            if self
                .code
                .unmapped_template_uses
                .contains(&selected.declaration)
                || self.code.interop.shares_top_level()
                || self.code.interop.block_at.is_some()
            {
                return None;
            }
            let mut variable = false;
            let mut sites = Vec::new();
            let mut shorthand = HashSet::new();
            for site in self
                .code
                .local_sites
                .iter()
                .filter(|site| site.declaration == selected.declaration)
            {
                match site.role {
                    frontend::LocalRole::Variable | frontend::LocalRole::TemplateItem => {
                        variable = true
                    }
                    frontend::LocalRole::Shorthand => {
                        shorthand.insert(site.at);
                    }
                    _ => {}
                }
                sites.push(site.at);
            }
            if !variable {
                return None;
            }
            Target {
                name: text.get(selected.at..selected.at + selected.len)?,
                selected: selected.at,
                local: true,
                sites,
                shorthand,
            }
        } else {
            let (decl, selected) = self.select(at)?;
            if !self.may_rename(decl) {
                return None;
            }
            let mut sites = vec![decl.name_offset];
            sites.extend(
                self.sites()
                    .filter_map(|(n, at)| (n == decl.name).then_some(at)),
            );
            Target {
                name: &decl.name,
                selected,
                local: false,
                sites,
                shorthand: HashSet::new(),
            }
        };
        target.sites.sort_unstable();
        target.sites.dedup();
        Some(target)
    }

    fn rename(
        &self,
        server: &Server,
        uri: &str,
        target: Target<'_>,
        new: &str,
    ) -> Result<Value, &'static str> {
        if new.len() > 128
            || new == "_"
            || !new.starts_with(|c: char| c == '_' || c.is_ascii_alphabetic())
            || !new.bytes().all(|c| c == b'_' || c.is_ascii_alphanumeric())
            || frontend::reserved(new)
            || builtins::is_namespace(new)
            || builtins::static_function(new).is_some()
        {
            return Err("Choose a plain Blasto name");
        }
        let text = &self.project.source[..self.project.files[0].end];
        if new == target.name {
            return Ok(json!({ "changes": {} }));
        }
        if symbols::name_taken(text, new) {
            return Err("That name already occurs in this file");
        }

        let mut edited = String::new();
        let mut expected = Vec::with_capacity(target.sites.len());
        let mut cursor = 0;
        for &at in &target.sites {
            edited.push_str(&text[cursor..at]);
            edited.push_str(&target.replacement(at, new));
            if edited.len() > modules::MAX_FILE as usize {
                return Err("This edit would exceed the file size limit");
            }
            expected.push(edited.len() - new.len());
            cursor = at + target.name.len();
        }
        edited.push_str(&text[cursor..]);
        // Check every changed site again. A contextual name can turn a call
        // into a statement or change how a callback argument is parsed.
        // A template loop could also hide a read under the new name.
        let valid = Self::read(server, uri, &edited).is_some_and(|index| {
            index.target(expected[0]).is_some_and(|actual| {
                actual.name == new && actual.local == target.local && actual.sites == expected
            })
        });
        if !valid {
            return Err("This rename would change how the program is parsed");
        }
        let mut position = super::forward_position(text);
        let edits: Vec<_> = target
            .sites
            .iter()
            .map(|&at| {
                let span = json!({"start":position(at),"end":position(at + target.name.len())});
                json!({"range":span,"newText":target.replacement(at,new)})
            })
            .collect();
        if server.document_changes {
            Ok(
                json!({"documentChanges":[{"textDocument":{"uri":uri,"version":server.versions.get(uri)},"edits":edits}]}),
            )
        } else {
            Ok(json!({"changes":{(uri):edits}}))
        }
    }
}

// Walk forward once, even for thousands of references on the same line.
// Blasto helper identifiers are ASCII, so their byte and UTF-16 lengths agree.
fn ranges(text: &str, mut sites: Vec<usize>, len: usize) -> impl Iterator<Item = Value> + '_ {
    sites.sort_unstable();
    sites.dedup();
    let mut position = super::forward_position(text);
    sites
        .into_iter()
        .map(move |at| json!({"start":position(at),"end":position(at+len)}))
}

impl Server {
    pub(super) fn binding_request(
        &self,
        method: &str,
        uri: &str,
        text: &str,
        at: usize,
        params: &Value,
    ) -> Result<Value, &'static str> {
        let Some(index) = Index::read(self, uri, text) else {
            return Ok(Value::Null);
        };
        let definition = method == "textDocument/definition";
        let include = params["context"]["includeDeclaration"] == true;
        if definition || method == "textDocument/references" {
            if let Some(local) = index.local(uri, text, at, definition, include) {
                return Ok(local);
            }
        }
        if definition {
            return Ok(Value::Null);
        }
        if method == "textDocument/implementation" {
            return Ok(index
                .trait_locations(uri, text, at, TraitQuery::Implementations)
                .unwrap_or(Value::Null));
        }
        if method == "textDocument/references" {
            let query = if include {
                TraitQuery::UsesAndDeclarations
            } else {
                TraitQuery::Uses
            };
            if let Some(sites) = index.trait_locations(uri, text, at, query) {
                return Ok(sites);
            }
            return Ok(index.select(at).map_or(Value::Null, |(decl, _)| {
                index.references(self, uri, decl, include)
            }));
        }
        let Some(target) = index.target(at) else {
            return Ok(Value::Null);
        };
        if method == "textDocument/prepareRename" {
            let start = target.selected;
            return Ok(
                json!({"range":range(text,start,start+target.name.len()),"placeholder":target.name}),
            );
        }
        index.rename(
            self,
            uri,
            target,
            params["newName"].as_str().ok_or("Missing new name")?,
        )
    }
}
