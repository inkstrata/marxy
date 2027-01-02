//! Lockdown: the reader's setting (`lockdown = true` in config.toml) that keeps Marxy to the file it shows. While it is
//! on, every command that would reach beyond the file refuses here, in the process, whatever the page asks or believes:
//! `Reach` names them, and each asks `Lockdown::check` before it does anything else.
//!
//! What it is worth: Marxy does not choose to reach out. It is not a sandbox. A flaw in one of Marxy's own readers that
//! let a file run code would run it with the reader's rights.
//!
//! **It only ever turns on.** The state is read from config.toml once, before there is a window, and held for as long as
//! the process lives. `lock_down` turns it on at once; no command turns it off. Off is written to config.toml, which the
//! next start reads.
//!
//! **A setting that cannot be read is on.** A config.toml that is there and cannot be read (not TOML, not UTF-8, no
//! permission, a link that leads nowhere), or a `lockdown` that is neither true nor false, may have said yes. No
//! config.toml at all is a Marxy nobody has set anything in, and is off.

use std::io::ErrorKind;
use std::path::Path;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::Arc;

use serde::Serialize;
use tauri::{Manager, Runtime, State};

use crate::error::ShellError;

/// Why Lockdown is on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    /// The reader turned it on.
    Set,
    /// config.toml could not be read when Marxy started.
    Unreadable,
}

/// A way out of the file: what Lockdown refuses, and the words it is refused with.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reach {
    /// `open_external`: an address handed to the browser or the mail app.
    Link,
    /// `fetch_remote_image`: a request to a server.
    Image,
    /// `open_with_system`, but for showing a file in its folder.
    OtherApp,
    /// `reveal_in_editor`: the program `external_editor` names, or the system's own editor.
    Editor,
    /// `run_command`: a `[[command]]` of config.toml.
    Command,
    /// `history_log`, `history_read`: git, which reads the repository's settings.
    History,
    /// `run_page`: an HTML page's own scripts. One that runs when Lockdown comes on is answered nothing more.
    Page,
    /// `mark_opened` and `allow_asset_scope`, for a file or folder on another computer (`\\server\share`) from which
    /// nothing has been opened: looking the name up signs in to that server as the reader (`scope::on_a_new_share`).
    /// `save_dialog` asks the same and is not refused: it starts with the file's name alone.
    Share,
}

impl Reach {
    fn words(self) -> &'static str {
        match self {
            Reach::Link => "links are not opened",
            Reach::Image => "images are not fetched from the network",
            Reach::OtherApp => "files are not opened in other apps",
            Reach::Editor => "the external editor is not started",
            Reach::Command => "your own commands are not run",
            Reach::History => "git is not started, so History is not read",
            Reach::Page => "a page's scripts are not run",
            Reach::Share => "a file on another computer is not opened from here",
        }
    }
}

/// A command refused because Lockdown is on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Locked(Reach);

impl std::fmt::Display for Locked {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "Lockdown is on: {}", self.0.words())
    }
}

/// `unsupported`, as every call is that the shell's record says no to (`ShellCan`).
impl From<Locked> for ShellError {
    fn from(locked: Locked) -> Self {
        ShellError {
            code: "unsupported".into(),
            message: locked.to_string(),
            path: None,
        }
    }
}

const OFF: u8 = 0;
const SET: u8 = 1;
const UNREADABLE: u8 = 2;

/// Whether Lockdown is on, for the life of the process. The app holds one, and a clone is the same one.
#[derive(Debug, Clone)]
pub struct Lockdown(Arc<AtomicU8>);

impl Lockdown {
    fn starting(why: Option<Why>) -> Self {
        Self(Arc::new(AtomicU8::new(match why {
            None => OFF,
            Some(Why::Set) => SET,
            Some(Why::Unreadable) => UNREADABLE,
        })))
    }

    /// Off, for a test of something else.
    #[cfg(test)]
    pub fn off() -> Self {
        Self::starting(None)
    }

    /// As config.toml at `config` says.
    fn from_config(config: &Path) -> Self {
        Self::starting(read_at_start(config))
    }

    /// Why it is on, or None while it is off.
    pub fn why(&self) -> Option<Why> {
        match self.0.load(Ordering::SeqCst) {
            OFF => None,
            UNREADABLE => Some(Why::Unreadable),
            _ => Some(Why::Set),
        }
    }

    pub fn on(&self) -> bool {
        self.why().is_some()
    }

    /// Whether it is on and `raw` is on a server the page is the first to name: for a command that goes on without the
    /// path, where `check` with `Reach::Share` refuses.
    pub fn keeps_from(&self, raw: &str) -> bool {
        self.on() && crate::scope::on_a_new_share(crate::scope::opened(), raw)
    }

    /// On from now until the process ends.
    fn lock(&self) {
        self.0.store(SET, Ordering::SeqCst);
    }

    /// Asked first by every command that reaches beyond the file.
    pub fn check(&self, reach: Reach) -> Result<(), Locked> {
        if self.on() {
            Err(Locked(reach))
        } else {
            Ok(())
        }
    }
}

/// What config.toml says as Marxy starts (the module's head says what one that cannot be read means).
fn read_at_start(config: &Path) -> Option<Why> {
    let text = match std::fs::read_to_string(config) {
        Ok(text) => text,
        Err(e) if e.kind() == ErrorKind::NotFound => {
            // A link that leads nowhere is not found either, and it was put there to say something.
            let nothing_there =
                std::fs::symlink_metadata(config).is_err_and(|e| e.kind() == ErrorKind::NotFound);
            return (!nothing_there).then_some(Why::Unreadable);
        }
        Err(_) => return Some(Why::Unreadable),
    };
    let Ok(table) = toml::from_str::<toml::Table>(&text) else {
        return Some(Why::Unreadable);
    };
    match table.get("lockdown") {
        None | Some(toml::Value::Boolean(false)) => None,
        Some(toml::Value::Boolean(true)) => Some(Why::Set),
        Some(_) => Some(Why::Unreadable),
    }
}

/// Reads the setting and holds it in the app. A plugin's setup runs before the first window is made, so no page can ask
/// for anything while the answer is not known; a command that finds none held is refused by Tauri itself.
pub fn held_from_the_start<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("marxy-lockdown")
        .setup(|app, _| {
            let lockdown = match crate::data_dir::config_dir(app) {
                Ok(dir) => Lockdown::from_config(&dir.join("config.toml")),
                Err(_) => Lockdown::starting(Some(Why::Unreadable)),
            };
            app.manage(lockdown);
            Ok(())
        })
        .build()
}

/// Why Lockdown is on (`set`, `unreadable`), or null while it is off: what the page's record is made from.
#[tauri::command]
pub fn lockdown_state(lockdown: State<'_, Lockdown>) -> Option<Why> {
    lockdown.why()
}

/// Turns Lockdown on at once. That it stays on after a restart is config.toml's to say, which the page writes.
#[tauri::command]
pub fn lock_down(lockdown: State<'_, Lockdown>) {
    lockdown.lock();
}

#[cfg(test)]
#[path = "lockdown_tests.rs"]
mod tests;
