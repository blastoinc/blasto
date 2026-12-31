#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod navigation;

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            // The configured window has create=false so the policy is in place before it opens.
            let window = &app.config().app.windows[0];
            tauri::WebviewWindowBuilder::from_config(app.handle(), window)?
                .on_navigation(|url| navigation::allowed(url.as_str(), cfg!(windows)))
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start Stemline");
}
