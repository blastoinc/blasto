//! Use the compiler's binding decisions. A field, variable, local arrow and
//! free function can all have the same spelling in one file.
use super::{file_path, file_uri, open_project, range, symbols, Server};
use crate::{builtins, frontend, modules};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::PathBuf;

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
        let project = open_project(&path, text, &server.documents, true).ok()?;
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

    fn rename(
        &self,
        server: &Server,
        uri: &str,
        decl: &frontend::Declaration,
        new: &str,
    ) -> Result<Value, &'static str> {
        if new.len() > 128
            || !new.starts_with(|c: char| c == '_' || c.is_ascii_alphabetic())
            || !new.bytes().all(|c| c == b'_' || c.is_ascii_alphanumeric())
            || frontend::reserved(new)
            || builtins::is_namespace(new)
            || builtins::static_function(new).is_some()
        {
            return Err("Choose a plain Blasto function name");
        }
        let text = &self.project.source[..self.project.files[0].end];
        if new == decl.name {
            return Ok(json!({ "changes": {} }));
        }
        if symbols::name_taken(text, new) {
            return Err("That name already occurs in this file");
        }

        let mut sites = vec![decl.name_offset];
        sites.extend(
            self.sites()
                .filter_map(|(n, at)| (n == decl.name).then_some(at)),
        );
        sites.sort_unstable();
        sites.dedup();
        let mut edited = String::new();
        let mut expected = Vec::with_capacity(sites.len());
        let mut cursor = 0;
        for &at in &sites {
            edited.push_str(&text[cursor..at]);
            expected.push(edited.len());
            edited.push_str(new);
            cursor = at + decl.name.len();
        }
        edited.push_str(&text[cursor..]);
        // Check every changed site again. A contextual name can turn a call
        // into a statement or change how a callback argument is parsed.
        let valid = Self::read(server, uri, &edited).is_some_and(|index| {
            let Some(target) = index
                .code
                .declarations
                .iter()
                .find(|d| d.name == new && index.may_rename(d))
            else {
                return false;
            };
            let mut actual = vec![target.name_offset];
            actual.extend(
                index
                    .sites()
                    .filter_map(|(name, at)| (name == new).then_some(at)),
            );
            actual.sort_unstable();
            actual == expected
        });
        if !valid {
            return Err("This rename would change how the program is parsed");
        }
        let edits: Vec<_> = ranges(text, sites, decl.name.len())
            .map(|span| json!({"range":span,"newText":new}))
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
        let Some((decl, start)) = index.select(at) else {
            return Ok(Value::Null);
        };
        match method {
            "textDocument/references" => Ok(index.references(self, uri, decl, include)),
            _ if !index.may_rename(decl) => Ok(Value::Null),
            "textDocument/prepareRename" => {
                Ok(json!({"range":range(text,start,start+decl.name.len()),"placeholder":decl.name}))
            }
            _ => index.rename(
                self,
                uri,
                decl,
                params["newName"].as_str().ok_or("Missing new name")?,
            ),
        }
    }
}
