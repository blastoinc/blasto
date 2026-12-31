/// Windows WebView2 maps Tauri's custom protocol to a virtual HTTPS origin.
pub fn allowed(url: &str, windows: bool) -> bool {
    if windows {
        matches!(
            url,
            "https://tauri.localhost/" | "https://tauri.localhost/index.html"
        )
    } else {
        matches!(
            url,
            "tauri://localhost" | "tauri://localhost/" | "tauri://localhost/index.html"
        )
    }
}

#[cfg(test)]
mod tests {
    use super::allowed;

    #[test]
    fn only_the_worksheet_on_the_platform_origin() {
        for (url, windows) in [
            ("tauri://localhost", false),
            ("tauri://localhost/", false),
            ("tauri://localhost/index.html", false),
            ("https://tauri.localhost/", true),
            ("https://tauri.localhost/index.html", true),
        ] {
            assert!(allowed(url, windows));
            assert!(!allowed(url, !windows));
        }
    }

    #[test]
    fn reject_other_destinations() {
        for url in [
            "file:///index.html",
            "https://tauri.localhost.example.org/",
            "https://tauri.localhost@example.org/",
            "https://tauri.localhost:8080/",
            "http://tauri.localhost/",
            "tauri://localhost/kit/program.wasm",
            "tauri://localhost/?url=https://example.org",
        ] {
            assert!(!allowed(url, false) && !allowed(url, true));
        }
    }
}
