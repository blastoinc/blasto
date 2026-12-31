//! Use the compiler's binding decisions. A field, variable, local arrow and
//! free function can all have the same spelling in one file.
use super::{file_path, file_uri, open_project, range, symbols, Server};
use crate::{builtins, frontend, modules};
use serde_json::{json, Value};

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
        let project = open_project(&path, text, &server.documents).ok()?;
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

    fn owner(&self, decl: &frontend::Declaration) -> &modules::Unit {
        let files = &self.project.files;
        &files[files.partition_point(|file| file.start <= decl.name_offset) - 1]
    }

    // Successfully mapped modules have unique function names, with every
    // cross-file call checked against the importing file's explicit imports.
    fn sites(&self) -> impl Iterator<Item = (&str, usize)> {
        let imports = self.project.files[0].imports.iter().flat_map(|import| {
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
            .filter(|(_, at)| *at < self.project.files[0].end)
            .map(|(name, at)| (name.as_str(), *at));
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

    fn locations(&self, uri: &str, name: &str, include: bool, result: &mut Vec<Value>) {
        let Some(decl) = self.code.declarations.iter().find(|d| d.name == name) else {
            return;
        };
        let mut sites: Vec<_> = self
            .sites()
            .filter_map(|(n, i)| (n == name).then_some(i))
            .collect();
        if include && self.code.in_entry(decl.line) {
            sites.push(decl.name_offset);
        }
        for span in ranges(&self.project.source, sites, name.len()) {
            result.push(json!({"uri":uri,"range":span}));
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
        let owner = self.owner(decl);
        if include && owner.start != 0 {
            let start = decl.name_offset - owner.start;
            let text = &self.project.source[owner.start..owner.end];
            let uri = server
                .documents
                .keys()
                .find(|uri| file_path(uri).as_ref() == Some(&owner.path))
                .cloned()
                .unwrap_or_else(|| file_uri(&owner.path));
            result.push(json!({"uri":uri,"range":range(text,start,start+decl.name.len())}));
        }
        self.locations(uri, &decl.name, include, &mut result);
        if decl.exported {
            // Search only open callers of this exact export, never the entire
            // workspace. Ignore a broken buffer instead of guessing by name.
            let mut open: Vec<_> = server.documents.iter().collect();
            open.sort_by_key(|(uri, _)| *uri);
            for (other, text) in open {
                if other == uri || !text.contains(&decl.name) {
                    continue;
                }
                let Some(index) = Self::read(server, other, text) else {
                    continue;
                };
                if index
                    .code
                    .declarations
                    .iter()
                    .any(|d| d.exported && d.name == decl.name && index.owner(d).path == owner.path)
                {
                    index.locations(other, &decl.name, false, &mut result);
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
    let (mut previous, mut line, mut character) = (0, 0, 0);
    sites.into_iter().map(move |at| {
        for c in text[previous..at].chars() {
            if c == '\n' {
                line += 1;
                character = 0;
            } else {
                character += c.len_utf16();
            }
        }
        previous = at;
        json!({"start":{"line":line,"character":character},"end":{"line":line,"character":character+len}})
    })
}

impl Server {
    pub(super) fn helper_request(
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
        let Some((decl, start)) = index.select(at) else {
            return Ok(Value::Null);
        };
        match method {
            "textDocument/references" => Ok(index.references(
                self,
                uri,
                decl,
                params["context"]["includeDeclaration"] == true,
            )),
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
