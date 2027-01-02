//! The refusals, asked for as the page asks: the real commands, through Tauri's own IPC, on a window with no webview
//! behind it.

use super::{read_at_start, Lockdown, Why};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::path::PathBuf;
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{
    get_ipc_response, mock_builder, mock_context, noop_assets, MockRuntime, INVOKE_KEY,
};
use tauri::webview::InvokeRequest;
use tauri::{WebviewWindow, WebviewWindowBuilder};

const LOCKED: &str = "Lockdown is on";

/// Every command that Lockdown refuses, with a call of it that does no harm where it is not refused: an address no
/// opener takes, a file that is not there, a command config.toml does not name.
fn refused() -> Vec<(&'static str, Value)> {
    let gone = std::env::temp_dir()
        .join("marxy-lockdown-not-there.md")
        .to_string_lossy()
        .into_owned();
    vec![
        ("open_external", json!({ "url": "not an address" })),
        (
            "fetch_remote_image",
            json!({ "url": "https://localhost/a.png" }),
        ),
        ("open_with_system", json!({ "path": gone, "reveal": false })),
        ("reveal_in_editor", json!({ "path": gone, "line": 1 })),
        ("run_command", Value::Null),
        ("run_page", Value::Null),
        ("history_log", json!({ "path": gone })),
        (
            "history_read",
            json!({ "path": gone, "commit": "0".repeat(40) }),
        ),
    ]
}

/// Every other command, which Lockdown leaves alone. A new command is put here, or refused above: this file does not pass
/// until it is one or the other.
const LEFT_ALONE: &[&str] = &[
    // The window, the app itself, and what it was started with.
    "listen_event",
    "unlisten_event",
    "args",
    "set_title",
    "set_fullscreen",
    "is_fullscreen",
    "set_menu_enabled",
    "close_confirmed",
    "mark_from_webview",
    "startup_marks",
    "quit",
    "take_pending_opens",
    "config_paths",
    "lockdown_state",
    "lock_down",
    // The system's own pickers: the reader chooses, and what they choose is theirs. `save_dialog` does not start in a
    // folder on a server the page is the first to name.
    "save_dialog",
    "open_dialog",
    // Files the reader opened, and the folders they chose. `mark_opened` and `allow_asset_scope` refuse a server's name
    // the page is the first to say (`a_share_is_the_reader_s_to_name_and_not_a_link_s`); `mark_browsed` refuses any. The
    // rest judge a path by its spelling before they look it up, and `forget_root` never looks one up.
    "read_file",
    "write_file_atomic",
    "write_file_new",
    "watch_root",
    "watch_ignore",
    "unwatch_root",
    "allow_asset_scope",
    "mark_opened",
    "forget_root",
    "read_dir",
    "stat_file",
    "real_path",
    "file_origin",
    "read_head",
    "mark_browsed",
    "browse_dir",
    "computer",
    "read_rest",
    "search_content",
    "cancel_content_search",
    "detect_files",
    // Marxy's own readers, in its own process.
    "image_size",
    "image_facts",
    "char_name",
    "list_archive",
    "read_archive_entry",
    "read_archive_heads",
    "tables_open",
    "tables_rows",
    "tables_blob",
    "font_facts",
    "font_glyph",
    // Lets go of a page that runs.
    "stop_page",
    "media_facts",
    "media_envelope",
    // Linux's player is handed the one shown file, judged as `marxy-file://` judges it.
    "media_choose",
    "decode_text",
    "encode_text",
    "encoding_readings",
    "mail_from_msg",
    "office_from_ole",
    // The clipboard, on the reader's copy or paste.
    "clipboard_write",
    "pasteboard_types",
    "pasteboard_read",
    "pasteboard_write",
    // Windows' Recent list is told the name of a file the reader opened, and a path they did not is not looked up. Nothing
    // is started and nothing is sent.
    "note_recent",
];

fn window(lockdown: Lockdown) -> (tauri::App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let app = mock_builder()
        .manage(lockdown)
        .manage(crate::run_page::Running::default())
        .invoke_handler(tauri::generate_handler![
            crate::scope::mark_opened,
            crate::commands::fs::allow_asset_scope,
            crate::commands::os::open_external,
            crate::commands::os::reveal_in_editor,
            crate::commands::os::open_with_system,
            crate::commands::run::run_command,
            crate::remote::fetch_remote_image,
            crate::run_page::run_page,
            crate::commands::history::history_log,
            crate::commands::history::history_read,
            super::lockdown_state,
            super::lock_down,
        ])
        .build(mock_context(noop_assets()))
        .unwrap();
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    (app, window)
}

fn ask(window: &WebviewWindow<MockRuntime>, cmd: &str, args: Value) -> Result<Value, Value> {
    let mut headers = tauri::http::HeaderMap::new();
    let body = if cmd == "run_command" {
        // {"id":"no command is called this","cwd":null}
        let request = "%7B%22id%22%3A%22no%20command%20is%20called%20this%22%2C%22cwd%22%3Anull%7D";
        headers.insert("x-marxy-run", request.parse().unwrap());
        InvokeBody::Raw(Vec::new())
    } else {
        InvokeBody::Json(args)
    };
    get_ipc_response(
        window,
        InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: if cfg!(windows) {
                "http://tauri.localhost"
            } else {
                "tauri://localhost"
            }
            .parse()
            .unwrap(),
            body,
            headers,
            invoke_key: INVOKE_KEY.to_string(),
        },
    )
    .map(|answer| match answer {
        InvokeResponseBody::Json(text) => serde_json::from_str(&text).unwrap(),
        InvokeResponseBody::Raw(bytes) => json!(bytes.len()),
    })
}

/// Whether the answer is Lockdown's own refusal.
fn is_locked(answer: &Result<Value, Value>) -> bool {
    answer.as_ref().is_err_and(|e| {
        e["code"] == "unsupported" && e["message"].as_str().is_some_and(|m| m.starts_with(LOCKED))
    })
}

#[test]
fn every_command_that_reaches_beyond_the_file_refuses_while_lockdown_is_on() {
    let (_app, held) = window(Lockdown::starting(Some(Why::Set)));
    let (_other, free) = window(Lockdown::off());
    for (cmd, args) in refused() {
        let answer = ask(&held, cmd, args.clone());
        assert!(is_locked(&answer), "{cmd}, with Lockdown on: {answer:?}");
        let answer = ask(&free, cmd, args);
        assert!(!is_locked(&answer), "{cmd}, with it off: {answer:?}");
    }
}

#[test]
fn it_refuses_from_the_moment_it_is_turned_on_and_nothing_the_page_can_ask_turns_it_off() {
    let (_app, window) = window(Lockdown::off());
    assert_eq!(ask(&window, "lockdown_state", json!({})), Ok(Value::Null));
    assert_eq!(ask(&window, "lock_down", json!({})), Ok(Value::Null));
    assert_eq!(ask(&window, "lockdown_state", json!({})), Ok(json!("set")));
    // Whatever is sent along.
    let _ = ask(&window, "lock_down", json!({ "on": false }));
    for (cmd, args) in refused() {
        let answer = ask(&window, cmd, args);
        assert!(is_locked(&answer), "{cmd}: {answer:?}");
    }
}

#[test]
fn a_file_is_still_shown_in_its_folder() {
    let (_app, held) = window(Lockdown::starting(Some(Why::Set)));
    let answer = ask(
        &held,
        "open_with_system",
        json!({ "path": std::env::temp_dir().join("marxy-not-opened.md"), "reveal": true }),
    );
    // Refused as it always is, for a file nobody opened, and not by Lockdown.
    assert_eq!(answer.unwrap_err()["code"], "refused");
}

#[test]
fn every_command_the_app_has_is_refused_or_left_alone_on_purpose() {
    let build = include_str!("../../build.rs");
    let list = build
        .split_once("const COMMANDS")
        .unwrap()
        .1
        .split_once("];")
        .unwrap()
        .0;
    let commands: BTreeSet<&str> = list
        .lines()
        .filter_map(|l| l.trim().strip_prefix('"')?.strip_suffix("\","))
        .collect();
    assert!(commands.len() > 60, "the list was not read: {commands:?}");
    let judged: Vec<&str> = refused()
        .iter()
        .map(|(cmd, _)| *cmd)
        .chain(LEFT_ALONE.iter().copied())
        .collect();
    let once: BTreeSet<&str> = judged.iter().copied().collect();
    assert_eq!(once.len(), judged.len(), "a command is named twice");
    assert_eq!(once, commands);
}

/// A document can link to `\\server\share\a.md`, and looking that up signs in to the server as the reader.
#[cfg(windows)]
#[test]
fn a_share_is_the_reader_s_to_name_and_not_a_link_s() {
    let (_app, held) = window(Lockdown::starting(Some(Why::Set)));
    // No such server is asked for: each is refused by its spelling.
    for path in [
        r"\\marxy-lockdown.invalid\share\a.md",
        "//marxy-lockdown.invalid/share/a.md",
        r"\\?\UNC\marxy-lockdown.invalid\share\a.md",
        // The same share by the names the system also takes.
        r"\\?\unc\marxy-lockdown.invalid\share\a.md",
        "//?/unc/marxy-lockdown.invalid/share/a.md",
        r"\\.\UNC\marxy-lockdown.invalid\share\a.md",
        "//./UNC/marxy-lockdown.invalid/share/a.md",
        r"\\?\GLOBALROOT\Device\Mup\marxy-lockdown.invalid\share\a.md",
        r"\\.\GLOBALROOT\Device\Mup\marxy-lockdown.invalid\share\a.md",
    ] {
        for how in [
            json!({ "path": path }),
            json!({ "path": path, "root": true }),
            json!({ "path": path, "indexed": true }),
        ] {
            let answer = ask(&held, "mark_opened", how);
            assert!(is_locked(&answer), "{path}: {answer:?}");
        }
        // Where a save dialog starts.
        assert!(
            Lockdown::starting(Some(Why::Set)).keeps_from(path),
            "{path}"
        );
        assert!(!Lockdown::off().keeps_from(path), "{path}, with it off");
        let answer = ask(&held, "allow_asset_scope", json!({ "dir": path }));
        assert!(is_locked(&answer), "{path}, for its images: {answer:?}");
    }
    // Opened from outside the page, a file brings its share: what lies beside it is on a server already signed in to.
    let set = std::sync::RwLock::new(crate::scope::OpenedSet::default());
    let new = |path: &str| crate::scope::on_a_new_share(&set, path);
    assert!(new(r"\\marxy-lockdown.invalid\share\notes\b.md"));
    // As `open_file` records it, without asking the server for it.
    set.write()
        .unwrap()
        .add_file_spelling(PathBuf::from(r"\\marxy-lockdown.invalid\share\a.md"));
    assert!(!new(r"\\Marxy-Lockdown.invalid\share\notes\b.md"));
    assert!(new(r"\\marxy-lockdown.invalid\other\b.md"));
    assert!(new(r"\\another.invalid\share\a.md"));
    assert!(!new(r"\\?\UNC\marxy-lockdown.invalid\share\notes\b.md"));
    // A name `spelling` has no answer for is never one already opened from.
    assert!(new(r"\\.\UNC\marxy-lockdown.invalid\share\notes\b.md"));
    // Not absolute to Rust, so a command that opens refuses it as no path; where a save dialog starts has only this to ask.
    for nt in [
        r"\??\UNC\marxy-lockdown.invalid\share\a.md",
        "/??/UNC/marxy-lockdown.invalid/share/a.md",
    ] {
        assert!(new(nt), "{nt}");
        assert!(Lockdown::starting(Some(Why::Set)).keeps_from(nt), "{nt}");
        let answer = ask(&held, "mark_opened", json!({ "path": nt }));
        assert_eq!(answer.unwrap_err()["code"], "invalid", "{nt}");
        let answer = ask(&held, "allow_asset_scope", json!({ "dir": nt }));
        assert_eq!(
            answer.unwrap_err()["code"],
            "invalid",
            "{nt}, for its images"
        );
    }
    for here in [
        r"C:\notes\a.md",
        "C:/notes/a.md",
        r"\\?\C:\notes\a.md",
        r"C:\notes\..\a.md",
    ] {
        assert!(!new(here), "{here}");
    }
    let here = std::env::temp_dir().join("marxy-lockdown-local.md");
    assert!(ask(&held, "mark_opened", json!({ "path": here })).is_ok());
}

struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let dir =
            std::env::temp_dir().join(format!("marxy-lockdown-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }

    fn saying(&self, config: &[u8]) -> Option<Why> {
        let path = self.0.join("config.toml");
        std::fs::write(&path, config).unwrap();
        read_at_start(&path)
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[test]
fn the_setting_is_read_from_the_top_of_config_toml() {
    let dir = Folder::new("read");
    assert_eq!(
        read_at_start(&dir.0.join("config.toml")),
        None,
        "no config.toml: nobody has set anything"
    );
    assert_eq!(dir.saying(b""), None);
    assert_eq!(dir.saying(b"theme = \"ink\"\n"), None);
    assert_eq!(dir.saying(b"lockdown = false\n"), None);
    assert_eq!(dir.saying(b"lockdown = true\r\n"), Some(Why::Set));
    assert_eq!(
        dir.saying(b"\xef\xbb\xbflockdown = true # on\n[syntax]\n"),
        Some(Why::Set),
        "a byte-order mark is no fault"
    );
    assert_eq!(dir.saying(b"\xef\xbb\xbftheme = \"ink\"\n"), None);
}

#[test]
fn a_config_that_cannot_be_read_never_means_off() {
    let dir = Folder::new("broken");
    for broken in [
        &b"lockdown = \"true\"\n"[..],
        b"lockdown = 0\n",
        b"lockdown = yes\n",
        b"lockdown = false\nlockdown = true\n",
        b"theme = \"ink\n",
        b"lockdown = false\n[[command]\n",
        b"\xff\xfel\0o\0c\0k\0",
        b"\0\0\0\0\0\0\0\0",
    ] {
        assert_eq!(
            dir.saying(broken),
            Some(Why::Unreadable),
            "{}",
            String::from_utf8_lossy(broken)
        );
    }
    let path = dir.0.join("config.toml");
    std::fs::remove_file(&path).unwrap();
    std::fs::create_dir(&path).unwrap();
    assert_eq!(read_at_start(&path), Some(Why::Unreadable), "a folder");
}

#[cfg(unix)]
#[test]
fn a_config_that_is_a_link_to_nothing_never_means_off() {
    let dir = Folder::new("link");
    let path = dir.0.join("config.toml");
    std::os::unix::fs::symlink(dir.0.join("dotfiles/marxy.toml"), &path).unwrap();
    assert_eq!(read_at_start(&path), Some(Why::Unreadable));
}

#[test]
fn turning_it_on_says_so_whatever_it_was_on_for() {
    let lockdown = Lockdown::starting(Some(Why::Unreadable));
    let same = lockdown.clone();
    lockdown.lock();
    assert_eq!(same.why(), Some(Why::Set));
}
