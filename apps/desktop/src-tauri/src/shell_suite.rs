//! The app's own shell held to what every shell promises. The cases are the page's, in TypeScript
//! (`apps/desktop/test/support/shell-promises.ts`), and so is the half of the shell that asks (`shell/tauri.ts`), so this
//! test runs them in Node over the real commands and real files: Node sends each `invoke` as a frame on its stdout, it is
//! answered through Tauri's own IPC on a window with no webview behind it, and what a watch sees, sent to the page's
//! channel, goes back as a frame of its own. Everything but the webview is what ships: the argument names, the headers,
//! the check of who asks, the scope, the disk.
//!
//! What a window or the system answers (dialogs, the clipboard, the menu, full screen, the network) is not asked here, but
//! for what Lockdown refuses, which is asked for once it is on.
//!
//! A frame is its header's length and the header (JSON), then its body's length and the body, both little-endian u32.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};

use serde_json::{json, Value};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, INVOKE_KEY};
use tauri::webview::InvokeRequest;
use tauri::WebviewWindowBuilder;

const MAX_PART: usize = 64 << 20;

type Out = Arc<Mutex<Box<dyn Write + Send>>>;

fn read_part(from: &mut impl Read) -> std::io::Result<Vec<u8>> {
    let mut len = [0u8; 4];
    from.read_exact(&mut len)?;
    let len = u32::from_le_bytes(len) as usize;
    // Anything else written to Node's stdout reads as a length: said at once, not waited for.
    assert!(len <= MAX_PART, "not a frame: {len} bytes");
    let mut part = vec![0u8; len];
    from.read_exact(&mut part)?;
    Ok(part)
}

fn send(out: &Out, header: &Value, body: &[u8]) {
    let header = header.to_string();
    let mut frame = Vec::with_capacity(8 + header.len() + body.len());
    frame.extend((header.len() as u32).to_le_bytes());
    frame.extend(header.as_bytes());
    frame.extend((body.len() as u32).to_le_bytes());
    frame.extend(body);
    let mut out = out.lock().unwrap();
    // Node may have gone, its cases done, while a watch still had something to say.
    let _ = out.write_all(&frame).and_then(|()| out.flush());
}

/// `marxy-file://`, which the webview fetches and Tauri's IPC does not carry.
fn served(url: &str, range: Option<&str>) -> (u16, Vec<u8>) {
    let mut request = tauri::http::Request::builder().uri(url);
    if let Some(range) = range {
        request = request.header("Range", range);
    }
    let request = request.body(Vec::new()).unwrap();
    let answer = crate::file_scheme::respond(&request, crate::scope::opened(), None);
    (answer.status().as_u16(), answer.into_body())
}

fn request(header: &Value, body: Vec<u8>) -> InvokeRequest {
    let mut headers = tauri::http::HeaderMap::new();
    for (name, value) in header["headers"].as_object().into_iter().flatten() {
        headers.insert(
            tauri::http::HeaderName::from_bytes(name.as_bytes()).unwrap(),
            value.as_str().unwrap().parse().unwrap(),
        );
    }
    InvokeRequest {
        cmd: header["cmd"].as_str().unwrap().into(),
        callback: CallbackFn(0),
        error: CallbackFn(1),
        url: if cfg!(windows) {
            "http://tauri.localhost"
        } else {
            "tauri://localhost"
        }
        .parse()
        .unwrap(),
        body: if header["raw"] == true {
            InvokeBody::Raw(body)
        } else {
            InvokeBody::Json(header["args"].clone())
        },
        headers,
        invoke_key: INVOKE_KEY.to_string(),
    }
}

/// A folder of the test's own, canonical, removed when the test ends.
struct Scratch(PathBuf);

impl Scratch {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("marxy-shell-suite-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("own")).unwrap();
        std::fs::create_dir(dir.join("cases")).unwrap();
        Self(dunce::canonicalize(&dir).unwrap())
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[test]
fn the_app_s_shell_keeps_every_promise_a_shell_makes() {
    // Where a channel's message goes, once Node is there to take it: the mock webview would drop the script.
    let heard: Arc<OnceLock<Out>> = Arc::default();
    let hears = heard.clone();
    let app = mock_builder()
        .manage(crate::commands::lockdown::Lockdown::off())
        .manage(crate::run_page::Running::default())
        .channel_interceptor(move |_, callback, index, body| {
            if let (Some(out), InvokeResponseBody::Json(json)) = (hears.get(), body) {
                let message: Value = serde_json::from_str(json).unwrap();
                let header = json!({ "channel": callback.0, "index": index, "message": message });
                send(out, &header, &[]);
            }
            true
        })
        .invoke_handler(crate::own_address::answer_only_the_app(
            tauri::generate_handler![
                crate::events::listen_event,
                crate::events::unlisten_event,
                crate::read_file,
                crate::read_head,
                crate::write_file_atomic,
                crate::write_file_new,
                crate::watch_root,
                crate::watch_ignore,
                crate::unwatch_root,
                crate::commands::fs::image_size,
                crate::commands::image::image_facts,
                crate::commands::fs::allow_asset_scope,
                crate::scope::mark_opened,
                crate::scope::forget_root,
                crate::commands::fs::read_dir,
                crate::commands::fs::stat_file,
                crate::commands::fs::real_path,
                crate::commands::origin::file_origin,
                crate::commands::browse::mark_browsed,
                crate::commands::browse::browse_dir,
                crate::commands::browse::read_rest,
                crate::commands::archive::list_archive,
                crate::commands::archive::read_archive_entry,
                crate::commands::archive::read_archive_heads,
                crate::commands::search::search_content,
                crate::commands::search::cancel_content_search,
                crate::commands::os::open_external,
                crate::commands::os::reveal_in_editor,
                crate::commands::os::open_with_system,
                crate::commands::run::run_command,
                crate::remote::fetch_remote_image,
                crate::run_page::run_page,
                crate::run_page::stop_page,
                crate::commands::history::history_log,
                crate::commands::history::history_read,
                crate::commands::lockdown::lockdown_state,
                crate::commands::lockdown::lock_down,
            ],
        ))
        .build(mock_context(noop_assets()))
        .unwrap();
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();

    let scratch = Scratch::new();
    let own = scratch.0.join("own");
    crate::scope::open_app_folder(crate::scope::opened(), &own);

    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../scripts/shell-suite-rust.mjs");
    let mut node = Command::new("node")
        .args(["--experimental-strip-types", "--no-warnings"])
        .arg(&script)
        .arg(scratch.0.join("cases"))
        .arg(&own)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("node, which the page's half of the shell runs in");
    let out: Out = Arc::new(Mutex::new(Box::new(node.stdin.take().unwrap())));
    let mut said = node.stderr.take().unwrap();
    let report = std::thread::spawn(move || {
        let mut text = String::new();
        let _ = said.read_to_string(&mut text);
        text
    });

    assert!(heard.set(out.clone()).is_ok());

    let mut asks = node.stdout.take().unwrap();
    // Ends when Node closes its end: its cases are done, or it is gone.
    while let Ok(header) = read_part(&mut asks) {
        let header: Value = serde_json::from_slice(&header).unwrap();
        let body = read_part(&mut asks).unwrap();
        let (window, out) = (window.clone(), out.clone());
        // Each on a thread of its own: the page sends a command without waiting for the one before.
        std::thread::spawn(move || {
            let id = &header["id"];
            if let Some(url) = header["fetch"].as_str() {
                let (status, body) = served(url, header["range"].as_str());
                return send(&out, &json!({ "id": id, "status": status }), &body);
            }
            match get_ipc_response(&window, request(&header, body)) {
                Ok(InvokeResponseBody::Raw(bytes)) => {
                    send(&out, &json!({ "id": id, "raw": true }), &bytes)
                }
                Ok(InvokeResponseBody::Json(text)) => {
                    let value: Value = serde_json::from_str(&text).unwrap();
                    send(&out, &json!({ "id": id, "value": value }), &[]);
                }
                Err(error) => send(&out, &json!({ "id": id, "error": error }), &[]),
            }
        });
    }
    let ended = node.wait().unwrap();
    let report = report.join().unwrap();
    println!("{report}");
    assert!(ended.success(), "{report}");
    assert!(report.contains(" promises kept"), "{report}");
}
