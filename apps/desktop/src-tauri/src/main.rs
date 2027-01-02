//! marxy desktop shell. Everything privileged lives here behind the shell-api contract.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod archive;
mod atomic_write;
mod commands;
mod data_dir;
mod decode;
mod detect;
#[cfg(windows)]
mod drop_windows;
mod encoding;
mod error;
mod events;
mod facts;
mod file_scheme;
mod font;
mod history;
mod legacy_office;
#[cfg(target_os = "linux")]
mod media_linux;
mod outlook;
mod own_address;
mod pasteboard;
mod remote;
mod run_page;
mod scope;
#[cfg(test)]
mod shell_suite;
mod tables;
#[cfg(target_os = "macos")]
mod user_path;
mod watch;
#[path = "watch/spawn_notify.rs"]
mod watch_notify;
#[path = "watch/tree.rs"]
mod watch_tree;
#[cfg(all(feature = "window-check", target_os = "macos"))]
mod window_check;
mod window_state;

#[cfg(all(feature = "window-check", not(debug_assertions)))]
compile_error!(
    "`window-check` lets a program drive the window: build it with --debug, never for a release"
);

use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Manager, RunEvent, WindowEvent};

use crate::atomic_write::WriteErrorKind;
use crate::error::ShellError;

use commands::app::config_paths;

fn now_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as f64)
        .unwrap_or(0.0)
}

/// The launch arguments, with each document path made absolute and canonical the same way a second
/// launch's are (`document_paths_from_argv`): the watcher reports canonical paths, so a relative
/// `marxy README.md` or a path through `/tmp` → `/private/tmp` otherwise never matched its events,
/// and `dirname("README.md")` named the file itself as the directory to watch. `args_os`, so an
/// argument that is not UTF-8 is skipped rather than panicking the process.
#[tauri::command]
fn args() -> Vec<String> {
    let cwd = std::env::current_dir().unwrap_or_default();
    std::env::args_os()
        .skip(1)
        .filter_map(|a| a.into_string().ok())
        .map(|a| {
            if a.starts_with('-') {
                a
            } else {
                let path = absolute_document_path(&cwd, &a).unwrap_or(a);
                // The reader opened what they launched with.
                scope::open_file(scope::opened(), &path);
                path
            }
        })
        .collect()
}

fn absolute_document_path(base: &Path, arg: &str) -> Option<String> {
    let path = PathBuf::from(arg);
    let resolved = if path.is_absolute() {
        path
    } else {
        base.join(path)
    };
    dunce::canonicalize(&resolved)
        .unwrap_or(resolved)
        .to_str()
        .map(String::from)
}

#[tauri::command]
fn clipboard_write(
    app: tauri::AppHandle,
    text: String,
    html: Option<String>,
) -> Result<(), String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    match clipboard_payload(text, html) {
        ClipboardPayload::Text(text) => app.clipboard().write_text(text),
        // One write carrying both flavours: arboard's macOS `html()` clears the pasteboard first, so
        // a `write_text` followed by `write_html(_, None)` left only HTML and no plain text.
        ClipboardPayload::Html { html, alt } => app.clipboard().write_html(html, Some(alt)),
    }
    .map_err(|e| e.to_string())
}

/// What one `clipboard_write` puts on the pasteboard, decided apart from the real clipboard.
#[derive(Debug, PartialEq, Eq)]
enum ClipboardPayload {
    Text(String),
    Html { html: String, alt: String },
}

fn clipboard_payload(text: String, html: Option<String>) -> ClipboardPayload {
    match html {
        Some(html) => ClipboardPayload::Html { html, alt: text },
        None => ClipboardPayload::Text(text),
    }
}

/// The document's bytes exactly as they are on disk: no decoding, no line-ending or byte-order-mark
/// handling, because everything above this reads what the reader's file actually contains. A symlink is
/// followed; a target that is not a regular file, or is above 256 MB, is refused before it is read.
///
/// Returned as a raw IPC body, which the webview receives as an `ArrayBuffer`. A `Vec<u8>` would be
/// serialised as a JSON array of numbers: about 3.7 bytes of JSON per byte of document, built here
/// and parsed there, on the cold-start path.
#[tauri::command]
async fn read_file(path: String) -> Result<tauri::ipc::Response, ShellError> {
    let shown = path.clone();
    // Reading puts nothing in scope: `mark_opened` and the launch, drop and picker routes do (src/scope.rs).
    commands::fs::off_main(move || commands::fs::read_file_in(scope::opened(), &path))
        .await
        .map_err(|e| ShellError::io(&shown, e))?
        .map(tauri::ipc::Response::new)
}

/// The first `max_bytes` of a regular file, at most 256 KB, as a raw IPC body. A narrower
/// form of `read_file`: a symlink or anything that is not a regular file is refused before it is opened. The index reads
/// heads through it; that never makes a file one the reader opened. With `tail`, the last `max_bytes` instead.
#[tauri::command]
async fn read_head(
    path: String,
    max_bytes: u64,
    tail: Option<bool>,
) -> Result<tauri::ipc::Response, ShellError> {
    let shown = path.clone();
    commands::fs::off_main(move || {
        if tail.unwrap_or(false) {
            commands::fs::read_tail_in(scope::opened(), &path, max_bytes)
        } else {
            commands::fs::read_head_in(scope::opened(), &path, max_bytes)
        }
    })
    .await
    .map_err(|e| ShellError::io(&shown, e))?
    .map(tauri::ipc::Response::new)
}

/// The header `write_file_atomic` reads its destination from, percent-encoded by the webview.
const WRITE_PATH_HEADER: &str = "x-marxy-path";

/// The header holding what the webview last read at the destination (`atomic_write::Expected` in hex); a save
/// without it has no precondition.
const WRITE_EXPECT_HEADER: &str = "x-marxy-expect";

/// The destination and the bytes of a write request: the raw body is the document, the path rides in
/// `x-marxy-path`. `command` names the caller in a refusal.
fn write_request<'a>(
    command: &str,
    request: &'a tauri::ipc::Request<'_>,
) -> Result<(String, &'a [u8]), ShellError> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(ShellError::invalid(
            "",
            format!("{command}: expected the document's bytes as a raw body"),
        ));
    };
    let encoded = request
        .headers()
        .get(WRITE_PATH_HEADER)
        .ok_or_else(|| ShellError::invalid("", format!("{command}: missing {WRITE_PATH_HEADER}")))?
        .to_str()
        .map_err(|e| ShellError::invalid("", format!("{command}: {WRITE_PATH_HEADER}: {e}")))?;
    let path = percent_decode(encoded).map_err(|e| ShellError::invalid("", e))?;
    Ok((path, bytes))
}

fn write_error(path: &str, e: atomic_write::WriteError) -> ShellError {
    match e.kind {
        WriteErrorKind::Permission => ShellError::permission(path, e.message),
        WriteErrorKind::Io => ShellError::io(path, e.message),
        WriteErrorKind::Exists => ShellError::exists(path, e.message),
        WriteErrorKind::Changed => ShellError::changed(path, e.message),
    }
}

/// Saves exactly the request's raw body and nothing else about the file; see `atomic_write` for the
/// guarantees and the cases it refuses. The bytes arrive as a raw body, not a JSON array of numbers,
/// and the path in `x-marxy-path`. With `x-marxy-expect`, the save is refused (`changed`) when the file
/// is no longer what was read, checked on the open file just before it is replaced. Checked end to end
/// over the corpus by `pnpm gate:fidelity`.
#[tauri::command]
async fn write_file_atomic(request: tauri::ipc::Request<'_>) -> Result<(), ShellError> {
    let (path, bytes) = write_request("write_file_atomic", &request)?;
    let expected = match request.headers().get(WRITE_EXPECT_HEADER) {
        None => None,
        Some(value) => Some(
            value
                .to_str()
                .ok()
                .and_then(atomic_write::Expected::from_hex)
                .ok_or_else(|| {
                    ShellError::invalid(
                        &path,
                        format!("write_file_atomic: {WRITE_EXPECT_HEADER} is not a length and SHA-256 in hex"),
                    )
                })?,
        ),
    };
    // The blocking pool needs owned bytes; `Request` only lends its body.
    let bytes = bytes.to_vec();
    let target = path.clone();
    commands::fs::off_main(move || {
        scope::make_own_folder(scope::opened(), &target)?;
        let at = scope::admit(&target, scope::Need::Write)?;
        let _held = scope::hold_parent(scope::opened(), &at, scope::Need::Write)?;
        atomic_write::write_atomic_unless_changed(&at, &bytes, expected.as_ref())
            .map_err(|e| write_error(&target, e))
    })
    .await
    .map_err(|e| ShellError::io(&path, e))?
}

/// Creates a file at the request's path with the request's raw body, only if nothing is at that name:
/// a file, a folder, a link or a dangling one, and it never follows a link. Fails `exists` and writes
/// nothing otherwise. The same request shape as `write_file_atomic`; the guarantees
/// are in `atomic_write::write_new`. Never replaces, so it is the write for anything made beside a
/// reader's file rather than over it.
#[tauri::command]
async fn write_file_new(request: tauri::ipc::Request<'_>) -> Result<(), ShellError> {
    let (path, bytes) = write_request("write_file_new", &request)?;
    let bytes = bytes.to_vec();
    let target = path.clone();
    commands::fs::off_main(move || {
        scope::make_own_folder(scope::opened(), &target)?;
        let at = scope::admit(&target, scope::Need::Create)?;
        let _held = scope::hold_parent(scope::opened(), &at, scope::Need::Create)?;
        atomic_write::write_new(&at, &bytes).map_err(|e| write_error(&target, e))
    })
    .await
    .map_err(|e| ShellError::io(&path, e))?
}

#[tauri::command]
fn set_title(app: tauri::AppHandle, title: String) -> Result<(), ShellError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| ShellError::invalid("", "no main window"))?;
    window
        .set_title(&title)
        .map_err(|e| ShellError::io("", e.to_string()))
}

#[tauri::command]
fn set_fullscreen(app: tauri::AppHandle, on: bool) -> Result<(), ShellError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| ShellError::invalid("", "no main window"))?;
    window
        .set_fullscreen(on)
        .map_err(|e| ShellError::io("", e.to_string()))
}

#[tauri::command]
fn is_fullscreen(app: tauri::AppHandle) -> Result<bool, ShellError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| ShellError::invalid("", "no main window"))?;
    window
        .is_fullscreen()
        .map_err(|e| ShellError::io("", e.to_string()))
}

/// A save dialog's starting point from the webview's `defaultPath`: a bare name is only a file name, as
/// it always was; a path with a folder in it starts the dialog in that folder (*New file here*),
/// and only when the folder exists, since a name in a folder that is not there would start nowhere.
/// Nothing is created or written: this only says where the dialog opens. With `name_only` the folder is not looked up
/// and only the name is kept, which may be empty.
fn save_dialog_start(default_path: &str, name_only: bool) -> (Option<PathBuf>, String) {
    let path = Path::new(default_path);
    if name_only {
        let name = path.file_name().unwrap_or_default();
        return (None, name.to_string_lossy().into_owned());
    }
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| default_path.to_string());
    match path.parent().filter(|d| d.is_absolute() && d.is_dir()) {
        Some(dir) => (Some(dir.to_path_buf()), name),
        None => (None, name),
    }
}

#[tauri::command]
async fn save_dialog(
    app: tauri::AppHandle,
    lockdown: tauri::State<'_, commands::lockdown::Lockdown>,
    default_path: Option<String>,
) -> Result<Option<String>, ShellError> {
    use tauri_plugin_dialog::DialogExt;
    // The folder is the page's to name, and the dialog opens in it before the reader has chosen anything.
    let name_only = default_path
        .as_deref()
        .is_some_and(|path| lockdown.keeps_from(path));
    let path = tauri::async_runtime::spawn_blocking(move || {
        let mut picker = app.dialog().file();
        if let Some(path) = default_path {
            let (dir, name) = save_dialog_start(&path, name_only);
            if let Some(dir) = dir {
                picker = picker.set_directory(dir);
            }
            picker = picker.set_file_name(&name);
        }
        picker.blocking_save_file()
    })
    .await
    .map_err(|e| ShellError::io("", e.to_string()))?;
    let path = path.map(|p| p.to_string());
    // The name the reader chose is theirs to write, whether or not a file is there yet.
    if let Some(p) = &path {
        scope::open_file(scope::opened(), p);
    }
    Ok(path)
}

/// The webview's own picker (Open file…, Add a folder…): what the reader chose, canonical the way a second
/// launch's paths are, or nothing when they cancelled. Nothing is opened or read here.
#[tauri::command]
async fn open_dialog(
    app: tauri::AppHandle,
    directory: Option<bool>,
    multiple: Option<bool>,
) -> Result<Vec<String>, ShellError> {
    use tauri_plugin_dialog::DialogExt;
    let directory = directory.unwrap_or(false);
    let multiple = multiple.unwrap_or(false);
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let picker = app.dialog().file();
        if directory {
            return picker
                .blocking_pick_folder()
                .into_iter()
                .collect::<Vec<_>>();
        }
        // "All files" first: Marxy reads any file, so the picker starts by showing them all.
        let picker = picker
            .add_filter("All files", &["*"])
            .add_filter("Markdown", DOCUMENT_EXTENSIONS);
        if multiple {
            picker.blocking_pick_files().unwrap_or_default()
        } else {
            picker.blocking_pick_file().into_iter().collect()
        }
    })
    .await
    .map_err(|e| ShellError::io("", e.to_string()))?;
    let picked: Vec<String> = picked
        .into_iter()
        .filter_map(|p| p.into_path().ok())
        .filter_map(|p| {
            p.to_str()
                .and_then(|s| absolute_document_path(Path::new("/"), s))
        })
        .collect();
    // What the reader picked is in scope: a file as opened, a folder as a place for the index.
    for p in &picked {
        if directory {
            let _ = scope::open_picked_folder(scope::opened(), p);
        } else {
            scope::open_file(scope::opened(), p);
        }
    }
    Ok(picked)
}

#[tauri::command]
fn close_confirmed(app: tauri::AppHandle) -> Result<(), ShellError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| ShellError::invalid("", "no main window"))?;
    save_window_state(&app);
    // The reader has answered: the app exits with this last window, and that exit is not asked about again.
    EXIT_APPROVED.store(true, std::sync::atomic::Ordering::SeqCst);
    // `destroy`, not `close`: `close` raises CloseRequested again, the run handler prevents it and asks
    // the webview again, and confirm -> close -> ask never ends. `destroy` is Tauri's forced
    // close; it skips CloseRequested, and the last window going ends the app.
    window
        .destroy()
        .map_err(|e| ShellError::io("", e.to_string()))
}

/// Decodes `encodeURIComponent` output: `%XX` escapes back to bytes, then UTF-8.
fn percent_decode(encoded: &str) -> Result<String, String> {
    let bytes = encoded.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = encoded
                .get(i + 1..i + 3)
                .ok_or_else(|| format!("bad escape in {encoded}"))?;
            out.push(u8::from_str_radix(hex, 16).map_err(|_| format!("bad escape in {encoded}"))?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|e| format!("path is not UTF-8: {e}"))
}

/// Prints `MARK <name> <epoch ms>` and, only when there is any, a trailing detail field.
/// The startup measurement parses these lines, so the two-field form must stay exact.
fn mark(name: &str, t: f64, data: Option<String>) {
    let detail = data.unwrap_or_default();
    let ms = t as i64;
    let mut out = std::io::stdout().lock();
    let _ = if detail.is_empty() {
        writeln!(out, "MARK {} {}", name, ms)
    } else {
        writeln!(out, "MARK {} {} {}", name, ms, detail)
    };
    let _ = out.flush();
}

/// Prints a mark and, in harness mode, runs the paint deadline off the marks themselves: `render` arms
/// it, and any mark that reports an outcome disarms it. Doing it here rather than from two extra
/// commands keeps the webview's measured path — script start to `first_text` — free of added IPC.
#[tauri::command]
fn mark_from_webview(app: tauri::AppHandle, name: String, t: f64, data: Option<String>) {
    mark(&name, t, data);
    if !quit_after_paint() {
        return;
    }
    match name.as_str() {
        "render" => arm_paint_deadline(app, begin_render()),
        // `no_paint` is also emitted from the webview when `#doc` is not visible: that is not a
        // paint, and it must disarm the deadline the same way a real paint does.
        "painted" | "no_text" | "error" | "no_paint" => settle_render(),
        _ => {}
    }
}

/// True when a harness launched us: the startup measurement sets the variable, and `--quit-after-paint`
/// is the same request made by hand.
fn quit_after_paint() -> bool {
    matches!(
        std::env::var("MARXY_QUIT_AFTER_PAINT").as_deref(),
        Ok("1") | Ok("true")
    ) || std::env::args_os().any(|a| a == "--quit-after-paint")
}

#[tauri::command]
fn startup_marks() -> serde_json::Value {
    serde_json::json!({ "quit_after_paint": quit_after_paint() })
}

struct WatchEntry {
    running: watch::RunningWatch,
    refs: u32,
    /// Which watch this is, among those that ever held its key. Everything that acts on an entry on
    /// behalf of one watch (its refusal, its handle's close) names this, so a watch that has ended
    /// and been replaced by a newer one of the same tree cannot remove, stop or release the newer one.
    id: u64,
}

fn next_watch_id() -> u64 {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    NEXT.fetch_add(1, Ordering::Relaxed)
}

/// What `watch_root` returns: the key the watch's `fs-watch` payloads carry, the folder as the events
/// name it (links followed: one watch may serve askers who spell it differently, so each puts its own
/// spelling back), and the id its `unwatch_root` names.
#[derive(serde::Serialize)]
struct WatchHandle {
    key: String,
    folder: String,
    id: u64,
}

fn watch_table() -> &'static Mutex<HashMap<String, WatchEntry>> {
    static TABLE: OnceLock<Mutex<HashMap<String, WatchEntry>>> = OnceLock::new();
    TABLE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Every raw root string a `watch_root` call has used, mapped to the canonical key it resolved to
/// at that time. `unwatch_root` consults this when the root no longer canonicalises (deleted or
/// renamed since), so it can still find the table entry that was actually stored under the old
/// canonical path instead of a fresh, non-matching fallback string.
///
/// Lock order: the watch table, then this. A recording is added and dropped with the table lock held,
/// in the same step as the entry it belongs to, so a watch registered while an older one for the same
/// key is still stopping keeps its recording.
fn raw_watch_roots() -> &'static Mutex<HashMap<String, String>> {
    static TABLE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    TABLE.get_or_init(|| Mutex::new(HashMap::new()))
}

type WatchTable = Mutex<HashMap<String, WatchEntry>>;
type RawRoots = Mutex<HashMap<String, String>>;

/// Share the running watch under `key` if there is one: one more reference, and `raw_key` recorded.
/// Returns that watch's id.
fn share_watch(
    table: &WatchTable,
    raw_roots: &RawRoots,
    raw_key: &str,
    key: &str,
) -> Result<Option<u64>, String> {
    let mut table = table.lock().map_err(|e| e.to_string())?;
    let Some(entry) = table.get_mut(key) else {
        return Ok(None);
    };
    entry.refs += 1;
    raw_roots
        .lock()
        .map_err(|e| e.to_string())?
        .insert(raw_key.to_string(), key.to_string());
    Ok(Some(entry.id))
}

/// Install a watch that was started without the table locked. When another call installed one for
/// `key` meanwhile, theirs is shared and `running` is handed back to be stopped. Returns the spare
/// (if any) and the id of the watch now under `key`: `id` when `running` was installed.
fn install_watch(
    table: &WatchTable,
    raw_roots: &RawRoots,
    raw_key: &str,
    key: &str,
    id: u64,
    running: watch::RunningWatch,
) -> Result<(Option<watch::RunningWatch>, u64), String> {
    let mut table = table.lock().map_err(|e| e.to_string())?;
    let (spare, id) = match table.get_mut(key) {
        Some(entry) => {
            entry.refs += 1;
            (Some(running), entry.id)
        }
        None => {
            table.insert(
                key.to_string(),
                WatchEntry {
                    running,
                    refs: 1,
                    id,
                },
            );
            (None, id)
        }
    };
    raw_roots
        .lock()
        .map_err(|e| e.to_string())?
        .insert(raw_key.to_string(), key.to_string());
    Ok((spare, id))
}

/// Let go of one reference to the watch under `key`, when it is still the watch `id` (a handle whose
/// watch ended and was replaced finds "not watching", and the replacement keeps its references). The
/// last one removes the entry and every recording that points at it, both under the table lock, then
/// hands the entry to `stop` with no lock held (stopping joins a thread). Dropping the recordings
/// after the stop instead would also drop one made by a watch registered in between. `id` is `None`
/// only from a caller that does not know which watch it holds.
fn release_watch(
    table: &WatchTable,
    raw_roots: &RawRoots,
    key: &str,
    id: Option<u64>,
    what: &str,
    stop: impl FnOnce(WatchEntry),
) -> Result<(), String> {
    let entry = {
        let mut table = table.lock().map_err(|e| e.to_string())?;
        let entry = table
            .get_mut(key)
            .filter(|entry| id.is_none_or(|id| entry.id == id))
            .ok_or_else(|| format!("{NOT_WATCHING} {what}"))?;
        entry.refs -= 1;
        if entry.refs > 0 {
            return Ok(());
        }
        let entry = table.remove(key).expect("entry");
        if let Ok(mut raw_roots) = raw_roots.lock() {
            raw_roots.retain(|_, v| v != key);
        }
        entry
    };
    stop(entry);
    Ok(())
}

/// What `unwatch_root` says for a watch that is not (or no longer) there; the webview matches it.
const NOT_WATCHING: &str = "not watching";

/// A watch that ended itself (a tree past its limit): take its entry and recordings out, so a later
/// `watch_root` of the same tree starts a fresh watch rather than sharing one that never fires. The
/// thread is already leaving, so nothing is joined; a later `unwatch_root` of it finds no entry.
/// Only the watch `id` is forgotten: when a newer watch of the same tree already holds the key, the
/// late cleanup of the old one leaves it alone.
fn forget_watch(table: &WatchTable, raw_roots: &RawRoots, key: &str, id: u64) {
    if let Ok(mut table) = table.lock() {
        if table.get(key).is_none_or(|entry| entry.id != id) {
            return;
        }
        table.remove(key);
        if let Ok(mut raw_roots) = raw_roots.lock() {
            raw_roots.retain(|_, v| v != key);
        }
    }
}

/// What a tree watch does when it ends itself past its limit: forget its own entry, then tell the
/// webview (in that order, so a webview that reacts by watching again finds no stale entry to share).
fn on_tree_refused(
    table: &WatchTable,
    raw_roots: &RawRoots,
    key: &str,
    id: u64,
    reason: &str,
    emit: impl FnOnce(serde_json::Value),
) {
    forget_watch(table, raw_roots, key, id);
    emit(fs_watch_refusal_payload(key, reason));
}

fn canonical_watch_root(root: &str) -> Result<String, String> {
    let path = PathBuf::from(root);
    let canon = dunce::canonicalize(&path).map_err(|e| format!("{root}: {e}"))?;
    Ok(canon.to_string_lossy().into_owned())
}

/// Appended to a tree watch's table key, so a tree watch and a folder watch of the same directory
/// never share a thread. A NUL cannot occur in a path, so no folder key ever ends this way.
const TREE_KEY_SUFFIX: &str = "\u{0}tree";

/// The table key for a watch of `canonical`: the path itself for a folder, the path and the suffix
/// for a tree. Also the key of the `raw_watch_roots` recording for a raw root string.
fn watch_table_key(canonical: &str, recursive: bool) -> String {
    if recursive {
        format!("{canonical}{TREE_KEY_SUFFIX}")
    } else {
        canonical.to_string()
    }
}

/// The watch-table key for `root`: its current canonical form, or, when it no longer canonicalises,
/// whatever canonical key a previous `watch_root(root)` call recorded for that exact raw string.
#[cfg(test)]
fn resolve_watch_key(raw_roots: &HashMap<String, String>, root: &str) -> String {
    resolve_table_key(raw_roots, root, false)
}

/// `resolve_watch_key` for a folder or a tree watch: the same resolution, under that kind's key.
/// A root on a server nothing is open from is not looked up, since that signs in to it: a watch there was let in when
/// something was, and its recording answers. Nor is one that is not absolute, which no watch was ever let in for.
fn resolve_table_key(raw_roots: &HashMap<String, String>, root: &str, recursive: bool) -> String {
    let canonical =
        if !Path::new(root).is_absolute() || scope::on_a_new_share(scope::opened(), root) {
            None
        } else {
            canonical_watch_root(root).ok()
        };
    match canonical {
        Some(canonical) => watch_table_key(&canonical, recursive),
        None => raw_roots
            .get(&watch_table_key(root, recursive))
            .cloned()
            .unwrap_or_else(|| watch_table_key(root, recursive)),
    }
}

/// `resolve_table_key` for a root the webview names in `unwatch_root`. A path holds no NUL, so one
/// that does is refused: `X\0tree` would otherwise find the recording of a tree watch of `X` and
/// release it from a call that named a folder.
fn unwatch_key(
    raw_roots: &HashMap<String, String>,
    root: &str,
    recursive: bool,
) -> Result<String, String> {
    if root.contains('\u{0}') {
        return Err("not a path: contains a NUL".to_string());
    }
    Ok(resolve_table_key(raw_roots, root, recursive))
}

/// One `fs-watch` payload: the table key of the watch that saw the batch, and its events. Every
/// watcher in the webview listens on the one channel and keeps only its own key's.
fn fs_watch_payload(key: &str, events: &[watch::WatchEvent]) -> serde_json::Value {
    let events: Vec<serde_json::Value> = events
        .iter()
        .map(|event| {
            let mut value = serde_json::json!({
                "kind": watch::watch_kind_name(event.kind),
                "path": event.path.to_string_lossy(),
            });
            if let Some(to) = &event.to {
                value["to"] = serde_json::Value::String(to.to_string_lossy().into_owned());
            }
            value
        })
        .collect();
    serde_json::json!({ "key": key, "events": events })
}

/// The `fs-watch` payload of a tree watch that ended after it opened (it outgrew its limit): no
/// events, and the reason. The webview treats the watch as refused.
fn fs_watch_refusal_payload(key: &str, reason: &str) -> serde_json::Value {
    serde_json::json!({ "key": key, "events": [], "refused": reason })
}

fn emit_fs_watch(key: &str, batch: Vec<watch::WatchEvent>) {
    events::tell(events::FS_WATCH, fs_watch_payload(key, &batch));
}

/// Starts (or shares) one `notify` thread per table key and returns the key; events go to
/// `fs-watch` tagged with it. A folder watch (the default) sees the folder's own files; a
/// `recursive` watch sees the tree. Registering watches, scanning a tree and joining a stopping
/// thread run on the blocking pool; the table is not locked while a tree is scanned.
#[tauri::command]
async fn watch_root(
    root: String,
    recursive: Option<bool>,
    ignore: Option<Vec<String>>,
) -> Result<WatchHandle, String> {
    let recursive_watch = recursive.unwrap_or(false);
    // A tree is watched only inside a place the reader chose; a folder's own files also in the folder of an opened file.
    let need = if recursive_watch {
        scope::Need::Read
    } else {
        scope::Need::Folder
    };
    on_blocking_pool(move || {
        let canonical = scope::admit(&root, need).map_err(|e| e.message)?;
        // A folder held only because the reader browsed it is watched on this computer's own disks, never on a share:
        // watching one polls it.
        if !recursive_watch
            && scope::browsed_only(scope::opened(), &canonical, need)
            && commands::browse::on_network(&canonical)
        {
            return Err(format!(
                "{root}: a folder on a network volume is not watched"
            ));
        }
        start_watch(
            watch_table(),
            raw_watch_roots(),
            &root,
            recursive.unwrap_or(false),
            ignore
                .unwrap_or_default()
                .into_iter()
                .map(PathBuf::from)
                .collect(),
            |key, events| emit_fs_watch(&key, events),
            |payload| events::tell(events::FS_WATCH, payload),
            watch_notify::spawn_tree_thread_ignoring,
        )
    })
    .await
}

/// Runs a watch command's body on the blocking pool: an async command's body runs on a runtime worker, and a tree
/// scan of 200,000 files or a join of a stopping thread would hold that worker, and every command queued behind it.
async fn on_blocking_pool<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    commands::fs::off_main(work).await?
}

/// The body of `watch_root`: share the running watch of `root` if there is one, else start one (the
/// tree through `spawn_tree`, so a test can start a small-limit tree) and install it. `emit_events` is
/// handed the table key and each batch; `emit_payload` the refusal of a tree that outgrew its limit.
/// Lifted out of the command so a test drives the id through the same path the webview does.
// Each argument is a seam a test replaces (the emitters, the spawn), so they are not bundled.
#[allow(clippy::too_many_arguments)]
fn start_watch(
    table: &'static WatchTable,
    raw_roots: &'static RawRoots,
    root: &str,
    recursive: bool,
    ignore: Vec<PathBuf>,
    emit_events: impl Fn(String, Vec<watch::WatchEvent>) + Send + Sync + 'static,
    emit_payload: impl FnOnce(serde_json::Value) + Send + 'static,
    spawn_tree: impl FnOnce(
        PathBuf,
        Vec<PathBuf>,
        Box<dyn FnMut(Vec<watch::WatchEvent>) + Send>,
        Box<dyn FnOnce(String) + Send>,
    ) -> Result<watch::RunningWatch, String>,
) -> Result<WatchHandle, String> {
    let canonical = canonical_watch_root(root)?;
    let key = watch_table_key(&canonical, recursive);
    let raw_key = watch_table_key(root, recursive);
    if let Some(id) = share_watch(table, raw_roots, &raw_key, &key)? {
        return Ok(WatchHandle {
            key,
            folder: canonical,
            id,
        });
    }
    let id = next_watch_id();
    let emit_key = key.clone();
    let emit = move |events| emit_events(emit_key.clone(), events);
    let running = if recursive {
        let refuse_key = key.clone();
        let refuse = move |reason: String| {
            on_tree_refused(table, raw_roots, &refuse_key, id, &reason, emit_payload);
        };
        spawn_tree(
            PathBuf::from(&canonical),
            ignore,
            Box::new(emit),
            Box::new(refuse),
        )?
    } else {
        watch_notify::spawn_poll_thread(PathBuf::from(&canonical), emit)?
    };
    // Another call may have started the same watch while this one scanned: share theirs.
    let (spare, id) = install_watch(table, raw_roots, &raw_key, &key, id, running)?;
    if let Some(mut spare) = spare {
        spare.stop();
    }
    Ok(WatchHandle {
        key,
        folder: canonical,
        id,
    })
}

/// Tells the running tree watch the handle `id` holds which folders to leave out from now on, and has it read the tree
/// again where a folder is no longer left out. Only folders inside the watched root count; the watch drops the rest.
#[tauri::command]
async fn watch_ignore(root: String, id: u64, ignore: Vec<String>) -> Result<(), String> {
    on_blocking_pool(move || set_watch_ignore(watch_table(), raw_watch_roots(), &root, id, ignore))
        .await
}

/// The body of `watch_ignore`.
fn set_watch_ignore(
    table: &WatchTable,
    raw_roots: &RawRoots,
    root: &str,
    id: u64,
    ignore: Vec<String>,
) -> Result<(), String> {
    let key = {
        let raw = raw_roots.lock().map_err(|e| e.to_string())?;
        unwatch_key(&raw, root, true)?
    };
    let table = table.lock().map_err(|e| e.to_string())?;
    let entry = table
        .get(&key)
        .filter(|entry| entry.id == id)
        .ok_or_else(|| format!("{NOT_WATCHING} {root}"))?;
    entry
        .running
        .set_ignore(ignore.into_iter().map(PathBuf::from).collect());
    Ok(())
}

#[tauri::command]
async fn unwatch_root(
    root: String,
    recursive: Option<bool>,
    id: Option<u64>,
) -> Result<(), String> {
    on_blocking_pool(move || {
        stop_watch(
            watch_table(),
            raw_watch_roots(),
            &root,
            recursive.unwrap_or(false),
            id,
        )
    })
    .await
}

/// The body of `unwatch_root`: let go of one reference to the watch the handle `id` holds.
fn stop_watch(
    table: &WatchTable,
    raw_roots: &RawRoots,
    root: &str,
    recursive: bool,
    id: Option<u64>,
) -> Result<(), String> {
    let key = {
        let raw = raw_roots.lock().map_err(|e| e.to_string())?;
        unwatch_key(&raw, root, recursive)?
    };
    release_watch(table, raw_roots, &key, id, root, |mut entry| {
        entry.running.stop()
    })
}

/// Ends the process the one sanctioned way: Tauri's own teardown, then `exit(code)`.
/// `AppHandle::exit` is not enough — it ends the process with status 0 and never returns to
/// `main` — so the code is applied here. The `quit` command and the native menu's Quit and Close
/// Window items (a closed window leaves nothing to open into, since Marxy is
/// single-window) all call this, so there is exactly one exit path.
///
/// A harness launch (`quit_after_paint`) prints `MARK quit code=<n>` first, so a launch that stalls
/// on the way out says whether it stalled before asking to quit or after, and then leaves through
/// `harness_exit`.
fn quit_now(app: &tauri::AppHandle, code: i32) {
    EXIT_APPROVED.store(true, std::sync::atomic::Ordering::SeqCst);
    let harness = quit_after_paint();
    if harness {
        mark("quit", now_ms(), Some(format!("code={code}")));
    }
    save_window_state(app);
    app.cleanup_before_exit();
    if harness {
        harness_exit(code);
    }
    std::process::exit(code);
}

/// How a harness launch ends once its code is decided and printed: `_exit(2)`, which skips the C
/// `atexit` handlers that `exit(3)` runs. Those belong to GTK, WebKitGTK, GLib and Mesa, not to Marxy,
/// and they are the one part of the way out that this program does not control; a smoke launch on
/// Linux once painted, reported, and then never exited (CI run 37040073668). Nothing is lost: every
/// mark is flushed as it is written, persistence was flushed by the webview before it asked to quit,
/// and Tauri's own teardown has already run. A reader's quit keeps the ordinary `exit(3)`.
fn harness_exit(code: i32) -> ! {
    #[cfg(unix)]
    {
        extern "C" {
            fn _exit(status: i32) -> !;
        }
        // SAFETY: `_exit` takes any status and never returns; nothing is left to run in this process.
        unsafe { _exit(code) }
    }
    #[cfg(not(unix))]
    std::process::exit(code)
}

/// Exits with `code`: 0 for a launch that rendered, non-zero for one that failed, so a harness
/// waiting on the process learns the difference instead of only timing out.
#[tauri::command]
fn quit(app: tauri::AppHandle, code: Option<i32>) {
    quit_now(&app, code.unwrap_or(0));
}

/// How long a harness launch may wait for a paint. Generous next to the 20-50 ms a real paint takes on
/// both platforms, and short enough that a machine which cannot paint at all is not a hang.
const PAINT_DEADLINE_MS: u64 = 2500;

/// Renders counted so far, and the one still owed a paint (0 when none is). Numbering the renders rather
/// than keeping a single reported flag is what makes a second document in the same process safe: without
/// it the flag left over from the first document silences the second document's deadline for good, and
/// with a flag merely reset per render the first document's thread, still sleeping, would wake up and end
/// the process on the second document's behalf. Neither failure shows up until something renders twice.
static RENDERS: AtomicU64 = AtomicU64::new(0);
static AWAITING_PAINT: AtomicU64 = AtomicU64::new(0);

/// A document has begun rendering; returns the render a deadline should be armed for.
fn begin_render() -> u64 {
    let render = RENDERS.fetch_add(1, Ordering::SeqCst) + 1;
    AWAITING_PAINT.store(render, Ordering::SeqCst);
    render
}

/// The render in flight reported its outcome, so nothing is owed a paint.
fn settle_render() {
    AWAITING_PAINT.store(0, Ordering::SeqCst);
}

/// True while `render` is the one still waiting: an outcome or a newer render both retire a deadline.
fn deadline_is_current(render: u64) -> bool {
    AWAITING_PAINT.load(Ordering::SeqCst) == render
}

/// Bounds a harness launch's wait for a paint from outside the webview, because inside it there is no
/// such thing as a deadline: WebKit aligns timers in a window that cannot paint to about 15 s, which is
/// the very state this guards against (a display asleep or in dark wake delivers no animation frames).
/// This thread is not throttled. Only a harness arms it; a reader keeps waiting and gets the document
/// when the display wakes.
fn arm_paint_deadline(app: tauri::AppHandle, render: u64) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(PAINT_DEADLINE_MS));
        if deadline_is_current(render) {
            // No `first_text`: nothing was painted, so there is no cold start to report.
            mark(
                "no_paint",
                now_ms(),
                Some(format!("deadline_ms={PAINT_DEADLINE_MS}")),
            );
            app.cleanup_before_exit();
            harness_exit(1);
        }
    });
}

/// Absolute paths for `onOpenFiles`: skip flags and the macOS `-psn_…` launcher token.
fn document_paths_from_argv(argv: &[String], cwd: &str) -> Vec<String> {
    let base = Path::new(cwd);
    argv.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .filter_map(|a| absolute_document_path(base, a))
        .collect()
}

/// The files of a drop onto the window, for `onOpenFiles`: existing regular files only, made absolute
/// and canonical the way a second launch's paths are. A folder or a path that is gone opens nothing.
fn document_paths_from_drop(paths: &[PathBuf]) -> Vec<String> {
    paths
        .iter()
        .filter(|p| p.is_file())
        .filter_map(|p| p.to_str())
        .filter_map(|p| absolute_document_path(Path::new("/"), p))
        .collect()
}

/// The reader window never navigates away from the app: a link in a document is not a way to load a
/// remote page (or a relative path) into the window that shows it. Links are the app's to follow.
fn navigation_guard<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("marxy-navigation")
        .on_navigation(|webview, url| {
            navigation_allowed(url, cfg!(debug_assertions)) || run_page::may_load(webview, url)
        })
        .build()
}

/// The app's own address only (own_address.rs), and one more (a page that runs is run_page.rs's to let through):
///
/// On macOS the guard is also asked about every frame inside the page: WebKit puts a frame's navigation to it as it
/// does the window's, by the address alone. The HTML and mail viewers draw a page into a frame from its own text
/// (`srcdoc`, `viewers/sandbox.ts`), whose address is `about:srcdoc`; refused, that frame stays empty. The address
/// loads nothing from anywhere, only the text the app gave the frame, so it is let through, and only it.
fn navigation_allowed(url: &tauri::Url, debug: bool) -> bool {
    url.as_str() == "about:srcdoc" || own_address::is_own(url, debug)
}

/// A harness launch saves nothing: the startup measurement may run on the reader's own data folder.
fn save_window_state(app: &tauri::AppHandle) {
    if quit_after_paint() {
        return;
    }
    if let (Some(window), Ok(dir)) = (app.get_webview_window("main"), data_dir::data_dir(app)) {
        window_state::save(&window, &window_state::state_path(&dir));
    }
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn pending_opens_table() -> &'static Mutex<Vec<Vec<String>>> {
    static TABLE: OnceLock<Mutex<Vec<Vec<String>>>> = OnceLock::new();
    TABLE.get_or_init(|| Mutex::new(Vec::new()))
}

/// After the webview drains with `take_pending_opens`, later opens emit live; until then they queue.
static OPENS_LISTENER_READY: AtomicBool = AtomicBool::new(false);

fn enqueue_open_files(paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    if let Ok(mut pending) = pending_opens_table().lock() {
        pending.push(paths);
    }
}

fn deliver_open_files(app: &tauri::AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
        return;
    }
    // A second launch, a drop, Open with or the jump list: the reader opened these.
    for p in &paths {
        scope::open_file(scope::opened(), p);
    }
    focus_main_window(app);
    if OPENS_LISTENER_READY.load(Ordering::SeqCst) {
        events::tell(events::OPEN_FILES, paths);
    } else {
        enqueue_open_files(paths);
    }
}

/// Returns every open batch queued before the page listened, then clears the queue.
#[tauri::command]
fn take_pending_opens() -> Vec<Vec<String>> {
    OPENS_LISTENER_READY.store(true, Ordering::SeqCst);
    pending_opens_table()
        .lock()
        .map(|mut pending| std::mem::take(&mut *pending))
        .unwrap_or_default()
}

/// The deadline's state machine, checkable from outside: `marxy --paint-deadline-selftest` runs these
/// cases and exits 0 or 1. It lives in the binary rather than in a `#[cfg(test)]` module because
/// compiling a test harness for the Tauri dependency tree cost CI minutes for four assertions, while
/// this costs the launch of an already-built binary.
fn paint_deadline_selftest() -> i32 {
    let mut failed: Vec<&str> = Vec::new();
    let first = begin_render();
    if !deadline_is_current(first) {
        failed.push("a render that has not reported yet is still owed a paint");
    }
    settle_render();
    if deadline_is_current(first) {
        failed.push("a render that reported its paint is owed nothing");
    }
    // Fails if a render does not start a new wait: the first document's outcome would still be on
    // record, the second document's deadline would never fire, and a launch that cannot paint would
    // hang again — silently, because only a second render reveals it.
    let second = begin_render();
    if !deadline_is_current(second) {
        failed.push("a second document must get a deadline of its own");
    }
    // Fails if that reset is a plain flag: the first document's thread is still sleeping, and waking to
    // find "not reported" it would end the process over a paint that already happened.
    if deadline_is_current(first) {
        failed.push("a retired deadline must not fire against a later render");
    }
    for case in &failed {
        println!("paint-deadline selftest failed: {case}");
    }
    if failed.is_empty() {
        println!("paint-deadline selftest ok: 4 cases");
        0
    } else {
        1
    }
}

/// The extensions "Open File…" offers, matching the documents `marxy` already knows how to open:
/// the markdown kinds `packages/core/src/index-model/kinds.ts` recognises, plus `txt` (the other extension
/// `apps/desktop/src/source/default-mode.ts` defaults to Rendered mode).
const DOCUMENT_EXTENSIONS: &[&str] = &["md", "markdown", "mdown", "mkd", "mdx", "txt"];

/// The native menu: the menus a Mac reader expects, cut to the commands Marxy has. An item is
/// either one of the shell's own (Quit, Open File…, Close Window, the two palette doors) or a registry command
/// (`Cmd`), which shows the key the registry gives it and runs through the registry in the webview, as its key or
/// its palette row would. The menu never lists documents, tabs or windows. `MENU` is the
/// whole menu as data: `build_app_menu` builds exactly what it lists and `action_for` is the only way a click
/// turns into work, so the tests below check the menu a reader gets, not a copy.
#[cfg(target_os = "macos")]
mod app_menu {
    /// An item the OS implements itself (AppKit responder selectors), so it carries no marxy id.
    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub enum Native {
        About,
        Services,
        Hide,
        HideOthers,
        ShowAll,
        Undo,
        Redo,
        Cut,
        Copy,
        Paste,
        SelectAll,
        Minimize,
        Zoom,
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub enum Entry {
        /// One of the shell's own items: id, label, accelerator (empty for none).
        Own(&'static str, &'static str, &'static str),
        /// A registry command: its id in `apps/desktop/src/commands`, label, accelerator (the registry's own key
        /// on a Mac, or empty where the command has none). The menu id is `cmd:` and the registry id.
        Cmd(&'static str, &'static str, &'static str),
        Native(Native),
        Separator,
    }

    impl Entry {
        /// The id a click on this item carries, or None for the OS's own items and separators.
        pub fn menu_id(&self) -> Option<String> {
            match self {
                Entry::Own(id, _, _) => Some((*id).to_string()),
                Entry::Cmd(id, _, _) => Some(format!("{COMMAND_PREFIX}{id}")),
                _ => None,
            }
        }

        pub fn accelerator(&self) -> Option<&'static str> {
            match self {
                Entry::Own(_, _, a) | Entry::Cmd(_, _, a) if !a.is_empty() => Some(a),
                _ => None,
            }
        }
    }

    /// What a click on one of marxy's own items does.
    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub enum Action {
        Quit,
        CloseWindow,
        OpenFile,
        /// A command the webview implements; the click only carries the menu id to it (`marxy:menu`), so the key
        /// and the menu cannot disagree.
        ToWebview,
    }

    impl Action {
        /// Quit and Close Window both ask the webview first, so a dirty document gets its notice
        /// only the webview's confirmation ends the window.
        pub fn asks_the_webview_first(self) -> bool {
            matches!(self, Action::Quit | Action::CloseWindow)
        }
    }

    pub const COMMAND_PREFIX: &str = "cmd:";
    pub const QUIT: &str = "marxy-quit";
    pub const OPEN_FILE: &str = "marxy-open-file";
    pub const CLOSE_WINDOW: &str = "marxy-close-window";
    pub const OPEN_QUICKLY: &str = "marxy-open-quickly";
    pub const KEYBOARD_SHORTCUTS: &str = "marxy-keyboard-shortcuts";

    use Entry::{Cmd, Native as N, Own, Separator};
    use Native::*;

    pub const MENU: &[(&str, &[Entry])] = &[
        (
            "Marxy",
            &[
                N(About),
                Separator,
                // Settings: a registry command with its own key, as the macOS convention puts it, under the app's name.
                Cmd("view.settings", "Settings…", "CmdOrCtrl+,"),
                Separator,
                N(Services),
                Separator,
                N(Hide),
                N(HideOthers),
                N(ShowAll),
                Separator,
                Own(QUIT, "Quit Marxy", "CmdOrCtrl+Q"),
            ],
        ),
        (
            "File",
            &[
                Cmd("document.new", "New File", "CmdOrCtrl+N"),
                Cmd("document.fork", "Fork This File", "CmdOrCtrl+Shift+N"),
                Separator,
                Own(OPEN_FILE, "Open File…", "CmdOrCtrl+O"),
                Cmd(
                    "collection.add-folder",
                    "Add This Folder to the Collection",
                    "",
                ),
                Separator,
                Cmd("document.save", "Save", "CmdOrCtrl+S"),
                Cmd("document.save-as", "Save As…", "CmdOrCtrl+Shift+S"),
                Cmd("document.export", "Export…", ""),
                Separator,
                // Not the predefined close_window: Marxy is single-window, so closing the one
                // window leaves nothing to open into and is the same as quitting (see `quit_now`).
                // Cmd+W stays Close Window until tabs have their own close.
                Own(CLOSE_WINDOW, "Close Window", "CmdOrCtrl+W"),
            ],
        ),
        (
            "Edit",
            &[
                N(Undo),
                N(Redo),
                Separator,
                N(Cut),
                N(Copy),
                N(Paste),
                N(SelectAll),
                Separator,
                Cmd("view.find", "Find…", "CmdOrCtrl+F"),
                Cmd("view.replace", "Replace…", "CmdOrCtrl+Alt+F"),
                Separator,
                Cmd("copy-as.menu", "Copy As…", "CmdOrCtrl+Shift+C"),
                Cmd("transform.open", "Transform…", ""),
            ],
        ),
        (
            "Format",
            &[
                Cmd("source.format-bold", "Bold", "CmdOrCtrl+B"),
                Cmd("source.format-italic", "Italic", "CmdOrCtrl+I"),
                Cmd("source.format-code", "Inline Code", "Ctrl+`"),
                Cmd("source.format-strike", "Strikethrough", ""),
                Cmd("source.format-link", "Link", ""),
                Separator,
                Cmd("source.insert-table", "Insert Table", ""),
                Cmd("source.insert-fence", "Insert Code Block", ""),
                Cmd("source.insert-rule", "Insert Horizontal Rule", ""),
                Cmd("source.insert-details", "Insert Details Block", ""),
                Cmd("source.insert-footnote", "Insert Footnote", ""),
            ],
        ),
        (
            "View",
            &[
                Cmd("view.mode-read", "Read", "CmdOrCtrl+1"),
                Cmd("view.mode-split", "Split", "CmdOrCtrl+2"),
                Cmd("view.mode-source", "Source", "CmdOrCtrl+3"),
                Cmd(
                    "view.toggle-mode",
                    "Toggle Rendered / Source",
                    "CmdOrCtrl+E",
                ),
                Separator,
                Cmd("view.toggle-drawer", "Drawer", ""),
                Cmd("view.toggle-panel", "Panel", "CmdOrCtrl+Alt+B"),
                Cmd("view.toggle-workspace", "The Page Alone", "CmdOrCtrl+\\"),
                Separator,
                Cmd("view.toggle-show-whitespace", "Show Whitespace", ""),
                Cmd("view.toggle-line-numbers", "Line Numbers", ""),
                Cmd("view.toggle-column-guide", "Column Guide", ""),
            ],
        ),
        (
            "Go",
            &[
                Cmd("nav.back", "Back", "CmdOrCtrl+["),
                Cmd("nav.forward", "Forward", "CmdOrCtrl+]"),
                Separator,
                Own(OPEN_QUICKLY, "Open Quickly…", "CmdOrCtrl+P"),
            ],
        ),
        ("Window", &[N(Minimize), N(Zoom)]),
        ("Help", &[Own(KEYBOARD_SHORTCUTS, "Keyboard Shortcuts", "")]),
    ];

    /// Every item of marxy's own, in menu order.
    pub fn items() -> impl Iterator<Item = &'static Entry> {
        MENU.iter()
            .flat_map(|(_, entries)| entries.iter())
            .filter(|entry| entry.menu_id().is_some())
    }

    pub fn action_for(id: &str) -> Option<Action> {
        match id {
            QUIT => Some(Action::Quit),
            CLOSE_WINDOW => Some(Action::CloseWindow),
            OPEN_FILE => Some(Action::OpenFile),
            OPEN_QUICKLY | KEYBOARD_SHORTCUTS => Some(Action::ToWebview),
            _ => {
                let known = items().any(|entry| entry.menu_id().as_deref() == Some(id));
                (known && id.starts_with(COMMAND_PREFIX)).then_some(Action::ToWebview)
            }
        }
    }
}

/// Builds the macOS app menu from `app_menu::MENU`, item for item.
#[cfg(target_os = "macos")]
fn build_app_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use app_menu::{Entry, Native};
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};

    let menu = Menu::new(app)?;
    for (title, entries) in app_menu::MENU {
        let submenu = Submenu::new(app, *title, true)?;
        for entry in *entries {
            match *entry {
                Entry::Own(..) | Entry::Cmd(..) => {
                    let (Some(id), Entry::Own(_, label, _) | Entry::Cmd(_, label, _)) =
                        (entry.menu_id(), entry)
                    else {
                        continue;
                    };
                    submenu.append(&MenuItem::with_id(
                        app,
                        id,
                        label,
                        true,
                        entry.accelerator(),
                    )?)?
                }
                Entry::Separator => submenu.append(&PredefinedMenuItem::separator(app)?)?,
                Entry::Native(native) => submenu.append(&match native {
                    Native::About => PredefinedMenuItem::about(app, None, None)?,
                    Native::Services => PredefinedMenuItem::services(app, None)?,
                    Native::Hide => PredefinedMenuItem::hide(app, None)?,
                    Native::HideOthers => PredefinedMenuItem::hide_others(app, None)?,
                    Native::ShowAll => PredefinedMenuItem::show_all(app, None)?,
                    Native::Undo => PredefinedMenuItem::undo(app, None)?,
                    Native::Redo => PredefinedMenuItem::redo(app, None)?,
                    Native::Cut => PredefinedMenuItem::cut(app, None)?,
                    Native::Copy => PredefinedMenuItem::copy(app, None)?,
                    Native::Paste => PredefinedMenuItem::paste(app, None)?,
                    Native::SelectAll => PredefinedMenuItem::select_all(app, None)?,
                    Native::Minimize => PredefinedMenuItem::minimize(app, None)?,
                    Native::Zoom => PredefinedMenuItem::maximize(app, None)?,
                })?,
            }
        }
        match *title {
            "Window" => submenu.set_as_windows_menu_for_nsapp()?,
            "Help" => submenu.set_as_help_menu_for_nsapp()?,
            _ => {}
        }
        menu.append(&submenu)?;
    }
    Ok(menu)
}

/// Enables or disables the menu's registry-command items: `states` maps a registry command id to whether it can run
/// now (disabled, never hidden). An id the menu does not carry is ignored. Off a Mac there is no menu.
#[tauri::command]
fn set_menu_enabled(
    app: tauri::AppHandle,
    states: std::collections::HashMap<String, bool>,
) -> Result<(), ShellError> {
    #[cfg(target_os = "macos")]
    {
        use tauri::menu::MenuItemKind;
        let Some(menu) = app.menu() else {
            return Ok(());
        };
        let items = menu
            .items()
            .map_err(|e| ShellError::io("", e.to_string()))?;
        for top in items {
            let MenuItemKind::Submenu(submenu) = top else {
                continue;
            };
            let children = submenu
                .items()
                .map_err(|e| ShellError::io("", e.to_string()))?;
            for child in children {
                let MenuItemKind::MenuItem(item) = child else {
                    continue;
                };
                let Some(rid) = item.id().as_ref().strip_prefix(app_menu::COMMAND_PREFIX) else {
                    continue;
                };
                if let Some(enabled) = states.get(rid) {
                    item.set_enabled(*enabled)
                        .map_err(|e| ShellError::io("", e.to_string()))?;
                }
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, states);
    Ok(())
}

/// "Open File…": the native picker, filtered to the documents `marxy` opens. Non-blocking
/// (`pick_file`'s callback runs off the main thread's event loop turn), so the menu action returns
/// immediately and the chosen path arrives through the same `marxy:open-files` event a second
/// launch or a Finder "Open With" would emit (`emit_open_files`).
#[cfg(target_os = "macos")]
fn open_file_via_dialog(app: tauri::AppHandle) {
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .file()
        .add_filter("Markdown", DOCUMENT_EXTENSIONS)
        .pick_file(move |file| {
            let Some(file) = file else { return };
            let Some(path) = file
                .into_path()
                .ok()
                .and_then(|p| p.to_str().map(String::from))
            else {
                return;
            };
            deliver_open_files(&app, vec![path]);
        });
}

/// Two close requests this close together are the reader asking twice (a double Cmd+Q, a second
/// click on the close button). The webview treats the second as "discard" when it is listening; when
/// it is not (crashed, hung, not yet loaded) nothing else could end the app, so the shell does.
const REPEATED_CLOSE_MS: u64 = 1500;

/// What a close request does: ask the webview, or, when it repeats one still fresh, quit.
#[derive(Debug, PartialEq, Eq)]
enum CloseRequest {
    AskWebview,
    QuitNow,
}

/// Pure decision: `previous_ms` is when the last request arrived, `now_ms` when this one did.
fn close_request_decision(previous_ms: Option<u64>, now_ms: u64) -> CloseRequest {
    match previous_ms {
        Some(previous) if now_ms.saturating_sub(previous) <= REPEATED_CLOSE_MS => {
            CloseRequest::QuitNow
        }
        _ => CloseRequest::AskWebview,
    }
}

/// Set once an exit is decided (the reader answered the prompt, or the app's own `quit_now`), so the
/// `ExitRequested` that Tauri raises when the last window goes is let through instead of asked about again.
static EXIT_APPROVED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// What an `ExitRequested` event does. A quit that does not come from the menu (Dock Quit, Log Out,
/// an Apple-event quit) raises it with no code and must go through the same prompt as the close box.
#[derive(Debug, PartialEq, Eq)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
enum ExitRequest {
    Allow,
    AskWebview,
}

/// Pure decision: an exit with a code is the app's own and always proceeds, as does one the reader
/// already approved or one with no main window to ask.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn exit_request_decision(code: Option<i32>, approved: bool, has_main_window: bool) -> ExitRequest {
    if code.is_some() || approved || !has_main_window {
        ExitRequest::Allow
    } else {
        ExitRequest::AskWebview
    }
}

static LAST_CLOSE_REQUEST_MS: Mutex<Option<u64>> = Mutex::new(None);

/// The one path every close request takes (window close box, Cmd+W, Cmd+Q): the webview decides
/// whether a dirty document must be answered first, unless the request repeats one still fresh.
fn request_close_of_main(app: &tauri::AppHandle) {
    let now = now_ms() as u64;
    let previous = LAST_CLOSE_REQUEST_MS
        .lock()
        .map(|mut last| last.replace(now))
        .unwrap_or(None);
    match (
        close_request_decision(previous, now),
        app.get_webview_window("main"),
    ) {
        (CloseRequest::AskWebview, Some(_)) => events::tell(events::CLOSE_REQUESTED, ()),
        // A repeat, or no window to ask: the reader has asked twice, or there is nothing to protect.
        _ => quit_now(app, 0),
    }
}

/// The menu's Quit and Close Window go through the same request a click on the window's close button
/// makes.
#[cfg(target_os = "macos")]
fn request_close(app: &tauri::AppHandle) {
    request_close_of_main(app);
}

#[cfg(target_os = "macos")]
fn on_app_menu_event(app: &tauri::AppHandle, event: tauri::menu::MenuEvent) {
    match app_menu::action_for(event.id().as_ref()) {
        Some(action) if action.asks_the_webview_first() => request_close(app),
        Some(app_menu::Action::OpenFile) => open_file_via_dialog(app.clone()),
        Some(app_menu::Action::ToWebview) => {
            events::tell(events::MENU, event.id().as_ref());
        }
        _ => {}
    }
}

fn main() {
    if std::env::args_os().any(|a| a == "--paint-deadline-selftest") {
        std::process::exit(paint_deadline_selftest());
    }
    mark("main_start", now_ms(), None);
    let mut context = tauri::generate_context!();
    #[cfg(windows)]
    commands::recent::set_app_user_model_id(&context.config().identifier);
    let own_data_dir = data_dir::data_dir_override();
    if let Some(dir) = &own_data_dir {
        let config = context.config_mut();
        config.identifier = data_dir::identifier_for(&config.identifier, dir);
        // Built in `setup` instead, where the webview's profile can be put in the data folder too.
        for window in &mut config.app.windows {
            window.create = false;
        }
    }
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(commands::lockdown::held_from_the_start())
        .plugin(navigation_guard())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // A bare relaunch (Start menu, taskbar) carries no file, so deliver_open_files would not raise the window.
            if argv.len() <= 1 {
                focus_main_window(app);
            }
            deliver_open_files(app, document_paths_from_argv(&argv, &cwd));
        }))
        .register_asynchronous_uri_scheme_protocol(file_scheme::SCHEME, file_scheme::handle)
        // An image from the network the reader asked for, served from memory: the webview never fetches one.
        .register_asynchronous_uri_scheme_protocol(remote::SCHEME, remote::handle)
        // An HTML page whose scripts the reader allowed, for a sandboxed frame.
        .manage(run_page::Running::default())
        .register_asynchronous_uri_scheme_protocol(run_page::SCHEME, run_page::handle);
    // The webview never calls the dialog plugin: its pickers go through the app's own `save_dialog` and
    // `open_dialog`, so no `dialog:*` capability is granted.
    #[cfg(target_os = "macos")]
    {
        builder = builder.on_menu_event(on_app_menu_event);
    }
    builder
        .setup(move |_app| {
            // It starts the reader's login shell, to learn where their programs are. Under Lockdown none is started.
            #[cfg(target_os = "macos")]
            if !_app.state::<commands::lockdown::Lockdown>().on() {
                user_path::warm();
            }
            if let Some(dir) = &own_data_dir {
                for window in _app.config().app.windows.clone() {
                    tauri::WebviewWindowBuilder::from_config(_app.handle(), &window)?
                        .data_directory(dir.clone())
                        .build()?;
                }
            }
            if !quit_after_paint() {
                data_dir::sweep_indexes_later(_app.handle());
            }
            // Marxy's own folders are always in the path commands' scope (settings, history, versions, notes).
            for dir in [
                data_dir::config_dir(_app.handle()),
                data_dir::data_dir(_app.handle()),
            ]
            .into_iter()
            .flatten()
            {
                let _ = std::fs::create_dir_all(&dir);
                scope::open_app_folder(scope::opened(), &dir);
            }
            if let Some(main) = _app.get_webview_window("main") {
                let state = data_dir::data_dir(_app.handle())
                    .ok()
                    .map(|dir| window_state::state_path(&dir));
                window_state::restore_and_show(&main, state.as_deref());
                #[cfg(windows)]
                drop_windows::listen(&main);
                #[cfg(target_os = "linux")]
                media_linux::answer(&main);
            }
            if _app.webview_windows().values().next().is_some() {
                mark("window_shown", now_ms(), None);
            }
            #[cfg(target_os = "macos")]
            _app.set_menu(build_app_menu(_app.handle())?)?;
            #[cfg(all(feature = "window-check", target_os = "macos"))]
            window_check::listen(_app.handle().clone());
            Ok(())
        })
        .channel_interceptor(events::send_as_script)
        // Every command goes through here, so none can be added that another page could call.
        .invoke_handler(own_address::answer_only_the_app(tauri::generate_handler![
            events::listen_event,
            events::unlisten_event,
            args,
            read_file,
            write_file_atomic,
            write_file_new,
            set_title,
            set_fullscreen,
            is_fullscreen,
            set_menu_enabled,
            save_dialog,
            open_dialog,
            close_confirmed,
            mark_from_webview,
            startup_marks,
            quit,
            watch_root,
            watch_ignore,
            unwatch_root,
            commands::fs::image_size,
            commands::image::image_facts,
            commands::fs::allow_asset_scope,
            scope::mark_opened,
            scope::forget_root,
            config_paths,
            commands::fs::read_dir,
            commands::fs::stat_file,
            commands::fs::real_path,
            commands::origin::file_origin,
            read_head,
            commands::browse::mark_browsed,
            commands::browse::browse_dir,
            commands::computer::computer,
            commands::browse::read_rest,
            clipboard_write,
            pasteboard::pasteboard_types,
            pasteboard::pasteboard_read,
            pasteboard::pasteboard_write,
            take_pending_opens,
            commands::os::open_external,
            commands::os::reveal_in_editor,
            commands::search::search_content,
            commands::search::cancel_content_search,
            commands::chars::char_name,
            commands::run::run_command,
            detect::detect_files,
            commands::os::open_with_system,
            commands::recent::note_recent,
            commands::lockdown::lockdown_state,
            commands::lockdown::lock_down,
            commands::archive::list_archive,
            commands::archive::read_archive_entry,
            commands::archive::read_archive_heads,
            commands::tables::tables_open,
            commands::tables::tables_rows,
            commands::tables::tables_blob,
            remote::fetch_remote_image,
            run_page::run_page,
            run_page::stop_page,
            commands::font::font_facts,
            commands::font::font_glyph,
            commands::history::history_log,
            commands::history::history_read,
            commands::media::media_facts,
            commands::media::media_envelope,
            commands::media::media_choose,
            encoding::commands::decode_text,
            encoding::commands::encode_text,
            encoding::commands::encoding_readings,
            outlook::commands::mail_from_msg,
            legacy_office::office_from_ole,
        ]))
        .build(context)
        .expect("error while building marxy")
        .run(|app, event| {
            if let RunEvent::WindowEvent {
                label,
                event: WindowEvent::CloseRequested { api, .. },
                ..
            } = &event
            {
                api.prevent_close();
                if label == "main" {
                    request_close_of_main(app);
                }
            }
            // A quit from outside the app (Dock Quit, Log Out, Apple event) asks like the close box does.
            #[cfg(target_os = "macos")]
            if let RunEvent::ExitRequested { code, api, .. } = &event {
                let has_window = app.get_webview_window("main").is_some();
                let approved = EXIT_APPROVED.load(std::sync::atomic::Ordering::SeqCst);
                if exit_request_decision(*code, approved, has_window) == ExitRequest::AskWebview {
                    api.prevent_exit();
                    request_close_of_main(app);
                }
            }
            // A file dropped on the window opens the way Finder or a second launch opens it. On Windows
            // dragDropEnabled is off so the tabs' HTML5 drag works, and drops arrive through drop_windows instead.
            if let RunEvent::WindowEvent {
                event: WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }),
                ..
            } = &event
            {
                deliver_open_files(app, document_paths_from_drop(paths));
            }
            #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
            if let RunEvent::Opened { urls } = event {
                let paths: Vec<String> = urls
                    .iter()
                    .filter(|url| url.scheme() == "file")
                    .filter_map(|url| url.to_file_path().ok())
                    .filter_map(|p| {
                        p.to_str()
                            .and_then(|s| absolute_document_path(Path::new("/"), s))
                    })
                    .collect();
                deliver_open_files(app, paths);
            }
            #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android")))]
            let _ = (app, event);
        });
}

#[cfg(test)]
mod tests {
    use super::ClipboardPayload;
    use super::{
        absolute_document_path, clipboard_payload, document_paths_from_drop, enqueue_open_files,
        navigation_allowed, percent_decode, resolve_watch_key, save_dialog_start,
        take_pending_opens, OPENS_LISTENER_READY,
    };
    use std::collections::HashMap;
    use std::sync::atomic::Ordering;

    #[test]
    fn a_repeated_close_request_quits_and_a_first_or_stale_one_asks_the_webview() {
        use super::{close_request_decision, CloseRequest, REPEATED_CLOSE_MS};
        assert_eq!(
            close_request_decision(None, 10_000),
            CloseRequest::AskWebview
        );
        assert_eq!(
            close_request_decision(Some(10_000), 10_000 + REPEATED_CLOSE_MS),
            CloseRequest::QuitNow,
            "a second Cmd+Q right behind the first ends the app"
        );
        assert_eq!(
            close_request_decision(Some(10_000), 10_000 + REPEATED_CLOSE_MS + 1),
            CloseRequest::AskWebview,
            "a request long after the last one is a new question, not a repeat"
        );
    }

    #[test]
    fn an_outside_quit_asks_but_the_apps_own_and_an_approved_exit_proceed() {
        use super::{exit_request_decision, ExitRequest};
        assert_eq!(
            exit_request_decision(None, false, true),
            ExitRequest::AskWebview,
            "Dock Quit, Log Out and Apple-event quits carry no code and must ask"
        );
        assert_eq!(
            exit_request_decision(Some(0), false, true),
            ExitRequest::Allow
        );
        assert_eq!(
            exit_request_decision(None, true, true),
            ExitRequest::Allow,
            "the exit after an answered prompt is not asked again"
        );
        assert_eq!(
            exit_request_decision(None, false, false),
            ExitRequest::Allow,
            "no window, nothing to ask"
        );
    }

    fn reset_pending_opens_for_test() {
        OPENS_LISTENER_READY.store(false, Ordering::SeqCst);
        let _ = take_pending_opens();
        OPENS_LISTENER_READY.store(false, Ordering::SeqCst);
    }

    #[test]
    fn a_save_dialog_starts_in_the_folder_the_default_path_names_and_only_if_it_exists() {
        let dir = std::env::temp_dir().join(format!("marxy-save-start-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let there = dir.join("Untitled.md");
        let (start, name) = save_dialog_start(there.to_str().unwrap(), false);
        assert_eq!(start.as_deref(), Some(dir.as_path()));
        assert_eq!(name, "Untitled.md");
        // A bare name is only a name, as before.
        assert_eq!(
            save_dialog_start("Untitled.md", false),
            (None, "Untitled.md".to_string())
        );
        // A folder that is not there starts nowhere in particular; the name is kept.
        let missing = dir.join("gone").join("Untitled.md");
        assert_eq!(
            save_dialog_start(missing.to_str().unwrap(), false),
            (None, "Untitled.md".to_string())
        );
        // A folder that is not absolute is there (this crate's own) and is nobody's place.
        assert!(std::path::Path::new("src").is_dir());
        assert_eq!(
            save_dialog_start("src/Untitled.md", false),
            (None, "Untitled.md".to_string())
        );
        // Lockdown, and a server nothing was opened from: the folder is there, and is not looked for.
        assert_eq!(
            save_dialog_start(there.to_str().unwrap(), true),
            (None, "Untitled.md".to_string())
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// This computer's own share, which is there to be looked up: the key would be its canonical form if it were.
    #[cfg(windows)]
    #[test]
    fn a_watch_let_go_of_on_a_server_nothing_is_open_from_is_not_looked_up() {
        use super::resolve_table_key;
        let none = HashMap::new();
        for share in [
            r"\\localhost\C$\Windows",
            r"\\.\UNC\localhost\C$\Windows",
            r"\??\UNC\localhost\C$\Windows",
        ] {
            assert_eq!(resolve_table_key(&none, share, false), share);
            let recorded = HashMap::from([(share.to_string(), "recorded".to_string())]);
            assert_eq!(resolve_table_key(&recorded, share, false), "recorded");
        }
    }

    #[test]
    fn a_watch_let_go_of_by_a_path_that_is_not_absolute_is_not_looked_up() {
        assert!(std::path::Path::new("src").is_dir());
        assert_eq!(resolve_watch_key(&HashMap::new(), "src"), "src");
    }

    #[test]
    fn copy_with_html_is_one_write_that_keeps_the_plain_text() {
        assert_eq!(
            clipboard_payload("plain".into(), Some("<b>plain</b>".into())),
            ClipboardPayload::Html {
                html: "<b>plain</b>".into(),
                alt: "plain".into()
            }
        );
        assert_eq!(
            clipboard_payload("plain".into(), None),
            ClipboardPayload::Text("plain".into())
        );
    }

    #[test]
    fn an_open_before_the_webview_listens_is_queued_once() {
        reset_pending_opens_for_test();
        enqueue_open_files(vec!["/tmp/a.md".into()]);
        let first = take_pending_opens();
        assert_eq!(first, vec![vec!["/tmp/a.md".to_string()]]);
        assert!(take_pending_opens().is_empty());
    }

    #[test]
    fn resolve_watch_key_falls_back_to_the_recorded_canonical_key_when_the_root_is_gone() {
        let mut raw_roots = HashMap::new();
        raw_roots.insert(
            "/no/such/deleted-marxy-root".to_string(),
            "/real/canonical/path".to_string(),
        );
        // Without a recording, an unresolvable root used to fall back to the raw string itself,
        // which is not the key `watch_root` actually stored the entry under.
        assert_eq!(
            resolve_watch_key(&raw_roots, "/no/such/deleted-marxy-root"),
            "/real/canonical/path",
        );
    }

    #[test]
    fn a_tree_watch_and_a_folder_watch_of_one_directory_have_different_keys() {
        use super::{resolve_table_key, watch_table_key};
        let dir = std::env::temp_dir();
        let raw_roots = HashMap::new();
        let folder = resolve_table_key(&raw_roots, &dir.to_string_lossy(), false);
        let tree = resolve_table_key(&raw_roots, &dir.to_string_lossy(), true);
        assert_ne!(folder, tree);
        assert_eq!(tree, watch_table_key(&folder, true));
        assert_eq!(
            folder,
            resolve_watch_key(&raw_roots, &dir.to_string_lossy())
        );
        let mut raw_roots = HashMap::new();
        raw_roots.insert(
            watch_table_key("/no/such/deleted-marxy-tree", true),
            watch_table_key("/real/tree", true),
        );
        assert_eq!(
            resolve_table_key(&raw_roots, "/no/such/deleted-marxy-tree", true),
            watch_table_key("/real/tree", true),
        );
        assert_eq!(
            resolve_table_key(&raw_roots, "/no/such/deleted-marxy-tree", false),
            "/no/such/deleted-marxy-tree",
            "a gone tree's recording does not resolve a folder watch",
        );
    }

    /// The watch commands' bodies run where blocking is allowed: a body that blocks on the runtime there works, where
    /// the same body awaited on a runtime worker panics (the negative control).
    #[test]
    fn the_watch_commands_run_their_bodies_off_the_runtime_workers() {
        let probe =
            || std::panic::catch_unwind(|| tauri::async_runtime::block_on(async {})).is_ok();
        let off = tauri::async_runtime::block_on(async move {
            super::on_blocking_pool(move || Ok(probe())).await
        });
        assert_eq!(off, Ok(true), "the body ran on a runtime worker");
        let on = tauri::async_runtime::block_on(async move {
            tauri::async_runtime::spawn(async move { probe() })
                .await
                .unwrap()
        });
        assert!(!on, "the control: blocking on a worker is refused");
    }

    fn idle_watch_entry(refs: u32) -> super::WatchEntry {
        use std::sync::atomic::AtomicBool;
        use std::sync::Arc;
        super::WatchEntry {
            running: crate::watch::RunningWatch::new(
                Arc::new(AtomicBool::new(false)),
                std::thread::spawn(|| {}),
            ),
            refs,
            id: 0,
        }
    }

    #[test]
    fn unwatch_refuses_a_root_with_a_nul_so_it_cannot_name_a_tree_watchs_key() {
        use super::{unwatch_key, watch_table_key};
        let mut raw_roots = HashMap::new();
        raw_roots.insert(
            watch_table_key("/no/such/deleted-marxy-tree", true),
            watch_table_key("/real/tree", true),
        );
        // The tree watch's own raw root resolves to its key...
        assert_eq!(
            unwatch_key(&raw_roots, "/no/such/deleted-marxy-tree", true),
            Ok(watch_table_key("/real/tree", true)),
        );
        // ...and the same string with the suffix typed out by hand, as a folder, does not.
        let forged = format!("/no/such/deleted-marxy-tree{}", super::TREE_KEY_SUFFIX);
        assert!(unwatch_key(&raw_roots, &forged, false).is_err());
        assert!(unwatch_key(&raw_roots, &forged, true).is_err());
        assert!(unwatch_key(&raw_roots, "/a\0b", false).is_err());
    }

    #[test]
    fn the_last_unwatch_drops_its_recordings_before_the_stop_so_a_new_watch_keeps_its_own() {
        use super::{install_watch, release_watch, share_watch};
        use std::sync::Mutex;
        let table = Mutex::new(HashMap::new());
        let raw_roots = Mutex::new(HashMap::new());
        let running = idle_watch_entry(1).running;
        assert!(
            install_watch(&table, &raw_roots, "/link/tree", "/real/tree", 1, running)
                .expect("install")
                .0
                .is_none()
        );
        assert!(share_watch(&table, &raw_roots, "/other/tree", "/real/tree")
            .expect("share")
            .is_some());
        release_watch(&table, &raw_roots, "/real/tree", Some(1), "x", |_| {
            panic!("one still holds it")
        })
        .expect("first release");
        assert_eq!(
            raw_roots.lock().unwrap().len(),
            2,
            "still held, still recorded"
        );
        let mut stopped = 0;
        release_watch(
            &table,
            &raw_roots,
            "/real/tree",
            Some(1),
            "x",
            |mut entry| {
                // While the old thread stops, the same tree is watched again.
                let running = idle_watch_entry(1).running;
                assert!(
                    install_watch(&table, &raw_roots, "/link/tree", "/real/tree", 2, running)
                        .expect("install again")
                        .0
                        .is_none()
                );
                entry.running.stop();
                stopped += 1;
            },
        )
        .expect("last release");
        assert_eq!(stopped, 1);
        assert_eq!(
            raw_roots
                .lock()
                .unwrap()
                .get("/link/tree")
                .map(String::as_str),
            Some("/real/tree"),
            "the new watch's recording survived the old one's stop",
        );
        assert!(
            !raw_roots.lock().unwrap().contains_key("/other/tree"),
            "the old watch's other recording went with it",
        );
        assert!(table.lock().unwrap().contains_key("/real/tree"));
    }

    #[test]
    fn a_watch_that_ended_itself_leaves_no_entry_for_a_later_call_to_share() {
        use super::{forget_watch, install_watch, share_watch};
        use std::sync::Mutex;
        let table = Mutex::new(HashMap::new());
        let raw_roots = Mutex::new(HashMap::new());
        let running = idle_watch_entry(1).running;
        install_watch(&table, &raw_roots, "/t", "/t\u{0}tree", 7, running).expect("install");
        forget_watch(&table, &raw_roots, "/t\u{0}tree", 7);
        assert!(share_watch(&table, &raw_roots, "/t", "/t\u{0}tree")
            .expect("share")
            .is_none());
        assert!(raw_roots.lock().unwrap().is_empty());
    }

    /// The refused watch A is forgotten and watched again as B; A's late cleanup (the webview closes
    /// A's handle, or A's own forget runs late) must neither drop B's entry nor release B's reference.
    #[test]
    fn a_refused_watchs_late_cleanup_leaves_a_newer_watch_of_the_same_tree_alone() {
        use super::{forget_watch, install_watch, release_watch};
        use std::sync::Mutex;
        let table = Mutex::new(HashMap::new());
        let raw_roots = Mutex::new(HashMap::new());
        let key = "/t\u{0}tree";
        install_watch(
            &table,
            &raw_roots,
            "/t",
            key,
            1,
            idle_watch_entry(1).running,
        )
        .expect("A");
        forget_watch(&table, &raw_roots, key, 1);
        install_watch(
            &table,
            &raw_roots,
            "/t",
            key,
            2,
            idle_watch_entry(1).running,
        )
        .expect("B");

        forget_watch(&table, &raw_roots, key, 1);
        assert!(
            table.lock().unwrap().contains_key(key),
            "B's entry survives A's late forget"
        );
        assert_eq!(
            raw_roots.lock().unwrap().get("/t").map(String::as_str),
            Some(key)
        );

        let err = release_watch(&table, &raw_roots, key, Some(1), "/t", |_| {
            panic!("A's close must not stop B")
        })
        .expect_err("A's close finds nothing of A");
        assert!(err.starts_with(super::NOT_WATCHING));
        assert_eq!(table.lock().unwrap().get(key).map(|e| e.refs), Some(1));

        let mut stopped = false;
        release_watch(&table, &raw_roots, key, Some(2), "/t", |mut entry| {
            entry.running.stop();
            stopped = true;
        })
        .expect("B's own close");
        assert!(stopped);
    }

    /// The closure `watch_root` hands a tree watch: a refusal forgets the watch's entry and tells the
    /// webview, in that order.
    #[test]
    fn a_tree_watchs_refusal_forgets_its_entry_before_it_tells_the_webview() {
        use super::{install_watch, on_tree_refused};
        use std::sync::Mutex;
        let table = Mutex::new(HashMap::new());
        let raw_roots = Mutex::new(HashMap::new());
        let key = "/t\u{0}tree";
        install_watch(
            &table,
            &raw_roots,
            "/t",
            key,
            3,
            idle_watch_entry(1).running,
        )
        .expect("install");
        let mut emitted = None;
        on_tree_refused(&table, &raw_roots, key, 3, "too many files", |payload| {
            assert!(
                table.lock().unwrap().is_empty() && raw_roots.lock().unwrap().is_empty(),
                "forgotten before the webview hears"
            );
            emitted = Some(payload);
        });
        assert_eq!(
            emitted,
            Some(serde_json::json!({ "key": key, "events": [], "refused": "too many files" })),
        );
    }

    /// The path the webview takes through the commands: watch a tree, have it outgrow its limit and
    /// refuse, watch it again, then close the first handle by its id. The second watch stays held. Runs
    /// the real tree thread with a small limit, through `start_watch` and `stop_watch` (the bodies of
    /// `watch_root` and `unwatch_root`).
    #[test]
    fn closing_a_refused_trees_handle_leaves_the_watch_that_replaced_it_held() {
        use super::{start_watch, stop_watch, NOT_WATCHING};
        use std::sync::mpsc;
        use std::sync::Mutex;
        use std::time::Duration;

        let table: &'static super::WatchTable = Box::leak(Box::new(Mutex::new(HashMap::new())));
        let raw_roots: &'static super::RawRoots = Box::leak(Box::new(Mutex::new(HashMap::new())));
        let dir = std::env::temp_dir().join(format!("marxy-watch-id-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("dir");
        std::fs::write(dir.join("open.md"), b"# open\n").expect("seed");
        let root = std::fs::canonicalize(&dir).expect("canon");
        let root = root.to_string_lossy().into_owned();

        let (refused_tx, refused_rx) = mpsc::channel();
        let first = start_watch(
            table,
            raw_roots,
            &root,
            true,
            Vec::new(),
            |_, _| {},
            move |payload| {
                let _ = refused_tx.send(payload);
            },
            |path, _ignore, emit, refuse| {
                crate::watch_notify::spawn_tree_thread_with(path, emit, refuse, 3, || {})
            },
        )
        .expect("first watch");
        std::thread::sleep(Duration::from_millis(70));
        for name in ["a.md", "b.md", "c.md", "d.md"] {
            std::fs::write(dir.join(name), b"x").expect("write");
        }
        let payload = refused_rx
            .recv_timeout(Duration::from_secs(5))
            .expect("the first tree refuses");
        assert_eq!(payload["key"], serde_json::json!(first.key));
        assert!(
            table.lock().unwrap().is_empty() && raw_roots.lock().unwrap().is_empty(),
            "a refused tree forgets its own entry"
        );

        let second = start_watch(
            table,
            raw_roots,
            &root,
            true,
            Vec::new(),
            |_, _| {},
            |_| {},
            |path, _ignore, emit, refuse| {
                crate::watch_notify::spawn_tree_thread_with(path, emit, refuse, 1000, || {})
            },
        )
        .expect("second watch");
        assert_eq!(second.key, first.key);
        assert_ne!(
            second.id, first.id,
            "a fresh watch, not the dead one shared"
        );

        let err = stop_watch(table, raw_roots, &root, true, Some(first.id))
            .expect_err("the first handle's late close finds nothing of its own");
        assert!(err.starts_with(NOT_WATCHING));
        assert_eq!(
            table
                .lock()
                .unwrap()
                .get(&second.key)
                .map(|e| (e.refs, e.id)),
            Some((1, second.id)),
            "the second watch is still held"
        );

        stop_watch(table, raw_roots, &root, true, Some(second.id)).expect("the second's own close");
        assert!(table.lock().unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_refusal_payload_carries_the_key_the_reason_and_no_events() {
        assert_eq!(
            super::fs_watch_refusal_payload("/r\u{0}tree", "too many files"),
            serde_json::json!({ "key": "/r\u{0}tree", "events": [], "refused": "too many files" }),
        );
    }

    #[test]
    fn an_fs_watch_payload_carries_the_watch_key_and_its_events() {
        use super::fs_watch_payload;
        use crate::watch::{WatchEvent, WatchKind};
        use std::path::PathBuf;
        let events = [
            WatchEvent {
                kind: WatchKind::Created,
                path: PathBuf::from("/r/a/b.md"),
                to: None,
            },
            WatchEvent {
                kind: WatchKind::Renamed,
                path: PathBuf::from("/r/x.md"),
                to: Some(PathBuf::from("/r/y.md")),
            },
        ];
        assert_eq!(
            fs_watch_payload("/r\u{0}tree", &events),
            serde_json::json!({
                "key": "/r\u{0}tree",
                "events": [
                    { "kind": "created", "path": "/r/a/b.md" },
                    { "kind": "renamed", "path": "/r/x.md", "to": "/r/y.md" },
                ],
            })
        );
    }

    #[test]
    fn resolve_watch_key_with_no_recording_falls_back_to_the_raw_root() {
        let raw_roots = HashMap::new();
        assert_eq!(
            resolve_watch_key(&raw_roots, "/no/such/never-watched-marxy-root"),
            "/no/such/never-watched-marxy-root",
        );
    }

    #[test]
    fn the_window_navigates_only_within_the_app() {
        for ok in [
            "tauri://localhost/index.html",
            "http://tauri.localhost/",
            "https://tauri.localhost/",
        ] {
            assert!(navigation_allowed(&ok.parse().unwrap(), false), "{ok}");
            assert!(navigation_allowed(&ok.parse().unwrap(), true), "{ok}");
        }
        for no in [
            "https://example.org/",
            "http://evil.localhost.example/",
            "http://tauri.localhost:8080/",
            "tauri://example.org/",
            "file:///etc/passwd",
        ] {
            assert!(!navigation_allowed(&no.parse().unwrap(), false), "{no}");
            assert!(!navigation_allowed(&no.parse().unwrap(), true), "{no}");
        }
    }

    #[test]
    fn a_frame_drawn_from_its_own_text_loads_and_no_other_about_address_does() {
        for debug in [false, true] {
            assert!(navigation_allowed(&"about:srcdoc".parse().unwrap(), debug));
            for no in [
                "about:blank",
                "about:srcdoc?x",
                "about:srcdoc#top",
                "about:config",
                "about:",
            ] {
                assert!(!navigation_allowed(&no.parse().unwrap(), debug), "{no}");
            }
        }
    }

    #[test]
    fn a_release_build_refuses_a_local_server_that_a_debug_build_loads_from() {
        for local in [
            "http://localhost:1234/",
            "http://localhost:1420/",
            "http://localhost/",
            "https://localhost:8443/",
            "http://127.0.0.1:1420/",
            "http://127.0.0.1/",
        ] {
            assert!(
                !navigation_allowed(&local.parse().unwrap(), false),
                "{local}"
            );
            assert!(navigation_allowed(&local.parse().unwrap(), true), "{local}");
        }
    }

    #[test]
    fn a_relative_document_path_is_made_absolute_against_the_launch_directory() {
        let dir = dunce::canonicalize(std::env::temp_dir()).unwrap();
        let file = dir.join(format!("marxy-args-{}.md", std::process::id()));
        std::fs::write(&file, b"# x\n").unwrap();
        let name = file.file_name().unwrap().to_str().unwrap();
        assert_eq!(absolute_document_path(&dir, name).as_deref(), file.to_str());
        let _ = std::fs::remove_file(&file);
    }

    #[test]
    fn a_drop_keeps_files_and_drops_folders_and_missing_paths() {
        let dir = dunce::canonicalize(std::env::temp_dir())
            .unwrap()
            .join(format!("marxy-drop-{}", std::process::id()));
        let folder = dir.join("a folder");
        std::fs::create_dir_all(&folder).unwrap();
        let file = dir.join("read me.md");
        std::fs::write(&file, b"# x\n").unwrap();
        let missing = dir.join("gone.md");
        let kept = document_paths_from_drop(&[folder.clone(), file.clone(), missing]);
        assert_eq!(kept, vec![file.to_str().unwrap().to_string()]);
        assert!(document_paths_from_drop(&[folder]).is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn percent_decode_undoes_encode_uri_component() {
        // encodeURIComponent("/Users/a b/résumé #1.md")
        assert_eq!(
            percent_decode("%2FUsers%2Fa%20b%2Fr%C3%A9sum%C3%A9%20%231.md").unwrap(),
            "/Users/a b/résumé #1.md"
        );
        assert!(percent_decode("%zz").is_err());
        assert!(percent_decode("%2").is_err());
        assert!(
            percent_decode("%FF").is_err(),
            "a path that is not UTF-8 is refused, not guessed at"
        );
    }

    /// A real `Menu` needs a running app on the main thread, so this walks `app_menu::MENU`, the table
    /// `build_app_menu` builds from item for item. Every item of ours resolves to an
    /// action, ids and accelerators are unique, and the menu lists no document, tab or window.
    #[cfg(target_os = "macos")]
    #[test]
    fn every_menu_item_resolves_to_an_action_and_no_two_share_a_key() {
        use super::app_menu::{
            action_for, items, Action, Entry, CLOSE_WINDOW, COMMAND_PREFIX, MENU, OPEN_FILE,
            OPEN_QUICKLY, QUIT,
        };
        use std::collections::HashSet;

        let titles: Vec<&str> = MENU.iter().map(|(title, _)| *title).collect();
        assert_eq!(
            titles,
            ["Marxy", "File", "Edit", "Format", "View", "Go", "Window", "Help"]
        );

        let mut ids = HashSet::new();
        let mut accelerators = HashSet::new();
        let mut count = 0;
        for entry in items() {
            count += 1;
            let id = entry.menu_id().unwrap();
            assert!(ids.insert(id.clone()), "two items share the id {id}");
            assert!(action_for(&id).is_some(), "{id} resolves to no action");
            if let Some(accelerator) = entry.accelerator() {
                assert!(
                    accelerators.insert(accelerator),
                    "two items share the accelerator {accelerator}"
                );
            }
            if let Entry::Cmd(rid, _, _) = entry {
                assert!(id.starts_with(COMMAND_PREFIX) && id.ends_with(rid));
                assert_eq!(action_for(&id), Some(Action::ToWebview));
            }
        }
        assert!(
            count >= 35,
            "the menu carries the registry's commands, not seven items"
        );
        assert_eq!(action_for("marxy-save"), None);
        assert_eq!(action_for("cmd:no.such-command"), None);
        assert_eq!(action_for(QUIT), Some(Action::Quit));
        assert_eq!(action_for(CLOSE_WINDOW), Some(Action::CloseWindow));
        assert_eq!(action_for(OPEN_FILE), Some(Action::OpenFile));
        assert_eq!(action_for(OPEN_QUICKLY), Some(Action::ToWebview));
        assert!(
            action_for(QUIT).unwrap().asks_the_webview_first()
                && action_for(CLOSE_WINDOW).unwrap().asks_the_webview_first(),
            "Cmd+Q and Cmd+W go through the close guard, never straight to exit"
        );
        assert!(!Action::ToWebview.asks_the_webview_first());
        assert_eq!(
            MENU.iter()
                .flat_map(|(_, e)| e.iter())
                .find_map(|e| match e {
                    Entry::Own(id, _, a) if *id == CLOSE_WINDOW => Some(*a),
                    _ => None,
                }),
            Some("CmdOrCtrl+W"),
            "Close Window keeps Cmd+W"
        );
    }

    /// *Settings…* is the second item of the Marxy menu, after About, runs the registry command `view.settings`, and
    /// carries the macOS key for it. The key table (`keys-table.test.mjs`) holds the key against the registry's own.
    #[cfg(target_os = "macos")]
    #[test]
    fn settings_is_in_the_marxy_menu_and_runs_its_registry_command() {
        use super::app_menu::{action_for, Action, Entry, COMMAND_PREFIX, MENU};
        let (title, entries) = MENU[0];
        assert_eq!(title, "Marxy");
        let at = entries
            .iter()
            .position(|e| matches!(e, Entry::Cmd(id, _, _) if *id == "view.settings"))
            .expect("Settings… is in the Marxy menu");
        let Entry::Cmd(_, label, accelerator) = entries[at] else {
            unreachable!("found as a Cmd")
        };
        assert_eq!((label, accelerator), ("Settings…", "CmdOrCtrl+,"));
        assert!(
            matches!(entries[at - 1], Entry::Separator),
            "set apart from About"
        );
        assert_eq!(
            action_for(&format!("{COMMAND_PREFIX}view.settings")),
            Some(Action::ToWebview)
        );
    }

    /// The menu never carries a list of documents, tabs or windows, and no Open Recent, Export or Share.
    #[cfg(target_os = "macos")]
    #[test]
    fn the_menu_lists_no_documents_tabs_or_windows() {
        use super::app_menu::{Entry, MENU};
        for (_, entries) in MENU {
            for entry in *entries {
                if let Entry::Own(_, label, _) | Entry::Cmd(_, label, _) = entry {
                    let label = label.to_lowercase();
                    for word in label.split_whitespace() {
                        assert!(
                            !["recent", "export", "share", "tab", "tabs", "windows"]
                                .contains(&word),
                            "{label} is not a menu item"
                        );
                    }
                }
                if let Entry::Cmd(rid, _, _) = entry {
                    assert!(
                        !rid.starts_with("tab.") && !rid.starts_with("library."),
                        "{rid} lists documents or tabs"
                    );
                }
            }
        }
    }
}
