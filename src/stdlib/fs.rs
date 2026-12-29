//! `blasto:fs`: files and folders through Rust's own `std::fs`.
use super::{Function, Input, Module};

const PATH: &[Input] = &[Input::Text("path")];
const BYTES: &[Input] = &[Input::Text("path"), Input::Bytes("content")];
const PATHS: &[Input] = &[Input::Text("path"), Input::Text("newPath")];
const CONTENT: &[Input] = &[Input::Text("path"), Input::Text("content")];

pub(super) static MODULE: Module = Module {
    name: "fs",
    uses_http: false,
    functions: &[
        Function {
            name: "readBytes",
            rust: "blasto_fs_read_bytes",
            inputs: PATH,
        },
        Function {
            name: "readText",
            rust: "blasto_fs_read_text",
            inputs: PATH,
        },
        Function {
            name: "writeText",
            rust: "blasto_fs_write_text",
            inputs: CONTENT,
        },
        Function {
            name: "appendText",
            rust: "blasto_fs_append_text",
            inputs: CONTENT,
        },
        Function {
            name: "writeBytes",
            rust: "blasto_fs_write_bytes",
            inputs: BYTES,
        },
        Function {
            name: "appendBytes",
            rust: "blasto_fs_append_bytes",
            inputs: BYTES,
        },
        Function {
            name: "readBase64",
            rust: "blasto_fs_read_base64",
            inputs: PATH,
        },
        Function {
            name: "writeBase64",
            rust: "blasto_fs_write_base64",
            inputs: CONTENT,
        },
        Function {
            name: "readPart",
            rust: "blasto_fs_read_part",
            inputs: &[
                Input::Text("path"),
                Input::Count("start"),
                Input::Count("size"),
            ],
        },
        Function {
            name: "exists",
            rust: "blasto_fs_exists",
            inputs: PATH,
        },
        Function {
            name: "fileInfo",
            rust: "blasto_fs_file_info",
            inputs: PATH,
        },
        Function {
            name: "copyFile",
            rust: "blasto_fs_copy_file",
            inputs: PATHS,
        },
        Function {
            name: "moveFile",
            rust: "blasto_fs_move_file",
            inputs: PATHS,
        },
        Function {
            name: "removeFile",
            rust: "blasto_fs_remove_file",
            inputs: PATH,
        },
        Function {
            name: "createDir",
            rust: "blasto_fs_create_dir",
            inputs: PATH,
        },
        Function {
            name: "removeDir",
            rust: "blasto_fs_remove_dir",
            inputs: PATH,
        },
        Function {
            name: "listDir",
            rust: "blasto_fs_list_dir",
            inputs: PATH,
        },
    ],
    options: &[],
    options_type: "",
    renamed: &[
        ("readFile", "readText"),
        ("read", "readText"),
        ("writeFile", "writeText"),
        ("write", "writeText"),
        ("appendFile", "appendText"),
        ("append", "appendText"),
        ("unlink", "removeFile"),
        ("remove", "removeFile"),
        ("mkdir", "createDir"),
        ("rmdir", "removeDir"),
        ("stat", "fileInfo"),
        ("rename", "moveFile"),
        ("copy", "copyFile"),
        ("move", "moveFile"),
        ("readdir", "listDir"),
        ("readDir", "listDir"),
    ],
    // The server adds its own copy of json.rs, so keep this one in a module.
    runtime: concat!(
        "mod blasto_fs_json {\n",
        include_str!("../json.rs"),
        "}\n",
        include_str!("fs.rs.template")
    ),
    offline: include_str!("fs_offline.rs.template"),
    native: include_str!("fs_native.rs.template"),
    crates: "",
    // A Worker has no disk.
    worker: None,
};

// Run the same code that goes into every native program.
#[cfg(test)]
#[allow(dead_code)]
mod runtime {
    use crate::json as blasto_fs_json;

    include!("fs.rs.template");
    include!("fs_native.rs.template");

    struct Folder(std::path::PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let name = format!("blasto fs {} {name}", std::process::id());
            let root = std::env::temp_dir().join(name);
            std::fs::create_dir(&root).unwrap();
            Self(root)
        }

        fn path(&self, name: &str) -> String {
            self.0.join(name).to_str().unwrap().to_owned()
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn a_file_can_be_saved_read_and_removed() {
        let folder = Folder::new("save");
        let menu = || folder.path("menu.txt");
        let done = || Ok("OK".to_owned());
        assert_eq!(blasto_fs_exists(menu()), Ok(false));
        assert_eq!(blasto_fs_write_text(menu(), "Tea\n".into()), done());
        assert_eq!(blasto_fs_append_text(menu(), "Cake\n".into()), done());
        assert_eq!(blasto_fs_read_text(menu()), Ok("Tea\nCake\n".into()));
        assert_eq!(blasto_fs_write_text(menu(), "Soup".into()), done());
        assert_eq!(blasto_fs_read_text(menu()), Ok("Soup".into()));
        assert_eq!(
            blasto_fs_append_text(folder.path("new"), "a".into()),
            done()
        );
        assert_eq!(blasto_fs_exists(menu()), Ok(true));
        assert_eq!(blasto_fs_remove_file(menu()), done());
        assert_eq!(blasto_fs_exists(menu()), Ok(false));
    }

    #[test]
    fn a_folder_lists_its_names_in_order() {
        let folder = Folder::new("list");
        for _ in 0..2 {
            let made = blasto_fs_create_dir(folder.path("cafe/menus"));
            assert_eq!(made, Ok("OK".into()));
        }
        for name in ["tea.txt", "cake.txt"] {
            blasto_fs_write_text(folder.path(name), String::new()).unwrap();
        }
        let names = blasto_fs_list_dir(folder.path(""));
        assert_eq!(names, Ok(r#"["cafe","cake.txt","tea.txt"]"#.into()));
        assert_eq!(
            blasto_fs_list_dir(folder.path("cafe/menus")),
            Ok("[]".into())
        );

        let names = blasto_fs_names(vec!["b\"\n".into(), "a\\".into()]);
        assert_eq!(names, Ok(r#"["a\\","b\"\n"]"#.into()));
    }

    #[test]
    fn raw_bytes_come_back_as_they_were_saved() {
        let folder = Folder::new("bytes");
        let photo = || folder.path("photo.png");
        let done = || Ok("OK".to_owned());
        let all: Vec<u8> = (0..=255).collect();
        assert_eq!(blasto_fs_write_bytes(photo(), all.clone()), done());
        assert_eq!(blasto_fs_append_bytes(photo(), all.clone()), done());
        assert_eq!(blasto_fs_read_bytes(photo()), Ok([&all[..], &all].concat()));
        let part = |start, size| blasto_fs_read_part(photo(), start, size);
        assert_eq!(part(254, 4), Ok(vec![254, 255, 0, 1]));
        assert_eq!(part(510, 9), Ok(vec![254, 255]));
        assert_eq!(part(512, 9), Ok(vec![]));
        assert_eq!(part(u32::MAX, 9), Ok(vec![]));
        for size in [0, BLASTO_FS_LIMIT as u32 + 1] {
            assert!(part(0, size).unwrap_err().contains("1 to 1048576"));
        }
        let large = vec![0; BLASTO_FS_LIMIT + 1];
        let reason = blasto_fs_write_bytes(photo(), large).unwrap_err();
        assert_eq!(reason, "the content exceeds 1 MiB");
        // Only a part of a large file comes into memory.
        blasto_fs_append_bytes(photo(), vec![7; BLASTO_FS_LIMIT]).unwrap();
        assert!(blasto_fs_read_bytes(photo()).is_err());
        assert_eq!(part(BLASTO_FS_LIMIT as u32, 2), Ok(vec![7, 7]));
    }

    #[test]
    fn a_large_file_travels_as_base64() {
        let folder = Folder::new("base64");
        let photo = || folder.path("photo.png");
        for (bytes, text) in [
            (&b""[..], ""),
            (b"T", "VA=="),
            (b"Te", "VGU="),
            (b"Tea", "VGVh"),
            (&[251, 255, 0], "+/8A"),
        ] {
            let saved = blasto_fs_write_base64(photo(), text.into());
            assert_eq!(saved, Ok("OK".into()));
            assert_eq!(blasto_fs_read_bytes(photo()), Ok(bytes.to_vec()));
            assert_eq!(blasto_fs_read_base64(photo()), Ok(text.into()));
        }
        // A mistake leaves the old file alone.
        for text in [
            "VGV",
            "VG=h",
            "V===",
            "====",
            "VGVh\n",
            "VGVh VGVh",
            "VG-_",
            "VB==",
        ] {
            let reason = blasto_fs_write_base64(photo(), text.into()).unwrap_err();
            assert_eq!(reason, "write the file as base64 text");
        }
        assert_eq!(blasto_fs_read_base64(photo()), Ok("+/8A".into()));

        let film: Vec<u8> = (0..BLASTO_FS_LARGE).map(|at| (at % 251) as u8).collect();
        std::fs::write(photo(), &film).unwrap();
        let text = blasto_fs_read_base64(photo()).unwrap();
        assert_eq!(
            blasto_fs_write_base64(folder.path("copy"), text),
            Ok("OK".into())
        );
        assert!(std::fs::read(folder.path("copy")).unwrap() == film);
        std::fs::write(photo(), vec![0; BLASTO_FS_LARGE + 1]).unwrap();
        let reason = blasto_fs_read_base64(photo()).unwrap_err();
        assert_eq!(reason, "the file exceeds 16 MiB");
        let text = "AAAA".repeat(BLASTO_FS_LARGE / 3 + 1);
        let reason = blasto_fs_write_base64(photo(), text).unwrap_err();
        assert_eq!(reason, "the content exceeds 16 MiB");
    }

    #[test]
    fn a_file_can_be_copied_moved_and_described() {
        let folder = Folder::new("move");
        let (menu, copy) = (|| folder.path("menu"), || folder.path("copy"));
        let done = || Ok("OK".to_owned());
        blasto_fs_write_text(menu(), "Tea".into()).unwrap();
        blasto_fs_write_text(copy(), "Old".into()).unwrap();
        assert_eq!(blasto_fs_copy_file(menu(), copy()), done());
        assert_eq!(blasto_fs_read_text(copy()), Ok("Tea".into()));
        // A copy onto itself would empty the file.
        for same in [menu(), folder.path("./menu")] {
            let reason = blasto_fs_copy_file(menu(), same).unwrap_err();
            assert_eq!(reason, "use two different paths");
        }
        #[cfg(unix)]
        {
            std::fs::hard_link(menu(), folder.path("twin")).unwrap();
            assert!(blasto_fs_copy_file(menu(), folder.path("twin")).is_err());
        }
        assert_eq!(blasto_fs_read_text(menu()), Ok("Tea".into()));
        assert_eq!(blasto_fs_move_file(menu(), folder.path("new")), done());
        assert_eq!(blasto_fs_exists(menu()), Ok(false));
        assert!(blasto_fs_move_file(menu(), copy()).is_err());
        assert_eq!(blasto_fs_read_text(copy()), Ok("Tea".into()));
        assert!(blasto_fs_copy_file(copy(), String::new()).is_err());

        let about = |path| -> serde_json::Value {
            serde_json::from_str(&blasto_fs_file_info(path).unwrap()).unwrap()
        };
        let file = about(copy());
        assert_eq!((&file["size"], &file["folder"]), (&3.into(), &false.into()));
        let changed = file["changed"].as_str().unwrap();
        assert!(changed.parse::<u64>().unwrap() > 1_700_000_000_000);
        assert_eq!(about(folder.path(""))["folder"], true);

        // Only an empty folder can go, so nothing inside is lost by mistake.
        blasto_fs_create_dir(folder.path("cafe/menus")).unwrap();
        let reason = blasto_fs_remove_dir(folder.path("cafe")).unwrap_err();
        assert_eq!(reason, "the folder is not empty");
        assert_eq!(blasto_fs_remove_dir(folder.path("cafe/menus")), done());
        assert_eq!(blasto_fs_remove_dir(folder.path("cafe")), done());
        assert!(blasto_fs_remove_dir(copy()).is_err());
        assert_eq!(blasto_fs_exists(copy()), Ok(true));
    }

    #[test]
    fn mistakes_and_large_text_give_a_reason() {
        let folder = Folder::new("reasons");
        let missing = Err("no file or folder has this path".to_owned());
        assert_eq!(blasto_fs_read_text(folder.path("none")), missing);
        assert_eq!(blasto_fs_list_dir(folder.path("none")), missing);
        assert_eq!(blasto_fs_remove_file(folder.path("none")), missing);
        for path in ["", "a\0b"] {
            assert!(blasto_fs_read_text(path.into()).is_err());
        }

        let large = "x".repeat(BLASTO_FS_LIMIT);
        let file = || folder.path("large");
        assert!(blasto_fs_write_text(file(), large.clone() + "x").is_err());
        assert_eq!(blasto_fs_exists(file()), Ok(false));
        assert!(blasto_fs_write_text(file(), large).is_ok());
        assert!(blasto_fs_read_text(file()).is_ok());
        assert!(blasto_fs_append_text(file(), "x".into()).is_ok());
        let reason = blasto_fs_read_text(file()).unwrap_err();
        assert_eq!(reason, "the file exceeds 1 MiB");
        for bytes in [vec![0xff], b"a\0b".to_vec()] {
            assert!(blasto_fs_text(bytes).unwrap_err().contains("UTF-8"));
        }
    }
}
