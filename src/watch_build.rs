//! Watch a bounded local import graph. The bytes compared here are the exact
//! bytes translated, even if the editor saves again during compilation.
use crate::backend::{compile, Failure, Scratch};
use crate::modules::{read_module, Project};
use crate::{frontend, Options};
use std::io::{self, BufRead};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::mpsc;
use std::time::Duration;

fn project(entry: &Path) -> Result<Project, Failure> {
    let root = entry.parent().unwrap();
    let read = |path: &Path| {
        let relative = path
            .strip_prefix(root)
            .map_err(|_| Failure::new("watch", "expected a local file"))?;
        read_module(root, relative).map_err(|err| {
            Failure::new(
                "watch",
                format!("cannot load {}: {err}", relative.display()),
            )
            .at_file(path)
        })
    };
    Project::load_with(entry, read(entry)?, read)
}

fn build(program: &Project, scratch: &Scratch, options: &Options) -> Result<PathBuf, Failure> {
    if let Some(file) = program
        .files
        .iter()
        .find(|unit| !unit.rust_imports.is_empty())
    {
        return Err(Failure::new("watch", "use blasto build for Rust imports").at_file(&file.path));
    }
    let mut code = frontend::translate_project(program, frontend::Mode::Program, false)?;
    if code.interop.block_at.is_some() {
        return Err(Failure::new("watch", "use blasto build for inline Rust"));
    }
    if code.stdlib.is_some() {
        return crate::stdlib::compile(scratch, &mut code, options);
    }
    compile(scratch, &code, options, false)
}

pub(crate) fn run(args: Vec<String>) -> Result<ExitCode, String> {
    let usage = "usage: blasto watch <file.blasto> [--target wasm32-wasip1]";
    let (file, target) = match args.as_slice() {
        [file] => (file, None),
        [file, flag, target] if flag == "--target" && target == "wasm32-wasip1" => {
            (file, Some(target.clone()))
        }
        [flag, target, file] if flag == "--target" && target == "wasm32-wasip1" => {
            (file, Some(target.clone()))
        }
        _ => return Err(usage.into()),
    };
    let file = Path::new(file);
    if file.extension().is_none_or(|ext| ext != "blasto") || file.to_string_lossy().starts_with('-')
    {
        return Err(usage.into());
    }
    let root = file
        .parent()
        .unwrap()
        .join(".")
        .canonicalize()
        .map_err(|e| e.to_string())?;
    let entry = root.join(file.file_name().unwrap());
    let options = Options {
        source: entry.clone(),
        target,
        incremental: true,
        ..Options::default()
    };
    let scratch = Scratch::new(&std::env::temp_dir()).map_err(|e| e.to_string())?;
    let (stop, wait) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = io::stdin().lock().skip_until(b'\n');
        let _ = stop.send(());
    });
    println!("Watching {}. Press Enter to stop.", entry.display());
    let mut previous: Option<Project> = None;
    let mut last_error = String::new();
    let mut status = ExitCode::FAILURE;
    loop {
        match project(&entry) {
            Err(error) => {
                previous = None;
                status = ExitCode::FAILURE;
                let message = error.display(&entry);
                if last_error != message {
                    eprintln!("{message}");
                    last_error = message;
                }
            }
            Ok(program)
                if !previous.as_ref().is_some_and(|last| {
                    let files = |unit: &crate::modules::Unit| (unit.start, unit.end);
                    last.source == program.source
                        && last
                            .files
                            .iter()
                            .map(files)
                            .eq(program.files.iter().map(files))
                }) =>
            {
                last_error.clear();
                match build(&program, &scratch, &options) {
                    Ok(binary) => {
                        println!("Built {}", binary.display());
                        status = ExitCode::SUCCESS;
                    }
                    Err(error) => {
                        eprintln!("{}", error.display(&entry));
                        status = ExitCode::FAILURE;
                    }
                }
                previous = Some(program);
            }
            Ok(_) => {}
        }
        if !matches!(
            wait.recv_timeout(Duration::from_millis(250)),
            Err(mpsc::RecvTimeoutError::Timeout)
        ) {
            return Ok(status);
        }
    }
}
