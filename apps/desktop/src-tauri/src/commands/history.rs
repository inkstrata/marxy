//! `history_log` and `history_read`: a file's commits, and its bytes as a commit had them. Read-only, and only for a
//! file the page has opened, judged as `font_facts` judges one. What runs is in `src/history`: three reads of git, in an
//! environment built from nothing.

use crate::commands::lockdown::{Lockdown, Reach};
use crate::error::ShellError;
use crate::history::{self, HistoryLog, HistoryRead, Refusal};
use crate::scope::served::open_judged;
use crate::scope::{self, OpenedSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::RwLock;

/// Counts the log reads begun: a read that finds a later one begun stops its git calls and answers `Superseded`, so a
/// file the reader stepped past does not keep two git calls (each up to 20 seconds) running behind the file now shown.
static LOGS_BEGUN: AtomicU64 = AtomicU64::new(0);

fn judged(set: &RwLock<OpenedSet>, raw: &str) -> Result<std::path::PathBuf, ShellError> {
    let (_file, path) = open_judged(set, raw)?;
    Ok(dunce::simplified(&path).to_path_buf())
}

#[tauri::command]
pub async fn history_log(
    lockdown: tauri::State<'_, Lockdown>,
    path: String,
) -> Result<HistoryLog, ShellError> {
    lockdown.check(Reach::History)?;
    let lockdown = lockdown.inner().clone();
    let shown = path.clone();
    let mine = LOGS_BEGUN.fetch_add(1, Ordering::SeqCst) + 1;
    crate::commands::fs::off_main(move || {
        let file = judged(scope::opened(), &path)?;
        Ok(history::log_of(&file, &|| {
            // Turned on meanwhile, it stops the git already running as well.
            LOGS_BEGUN.load(Ordering::SeqCst) != mine || lockdown.on()
        }))
    })
    .await
    .map_err(|e| ShellError::io(&shown, e))?
}

/// The bytes; or an error whose `code` says why not: `not-found` (the commit does not hold the file), `unsupported`
/// (no git here, or the version is not on this computer), `refused` (too large, or a repository git will not read).
#[tauri::command]
pub async fn history_read(
    lockdown: tauri::State<'_, Lockdown>,
    path: String,
    commit: String,
) -> Result<tauri::ipc::Response, ShellError> {
    lockdown.check(Reach::History)?;
    let shown = path.clone();
    crate::commands::fs::off_main(move || {
        let file = judged(scope::opened(), &path)?;
        into_bytes(&path, history::read_of(&file, &commit))
    })
    .await
    .map_err(|e| ShellError::io(&shown, e))?
    .map(tauri::ipc::Response::new)
}

fn into_bytes(path: &str, read: HistoryRead) -> Result<Vec<u8>, ShellError> {
    match read {
        HistoryRead::Bytes(b) => Ok(b),
        HistoryRead::NotThere => Err(ShellError::not_found(
            path,
            "that commit does not hold this file",
        )),
        HistoryRead::NotHere => Err(ShellError::unsupported(path, "not-here")),
        HistoryRead::TooLarge(n) => Err(ShellError::refused(path, format!("too-large:{n}"))),
        HistoryRead::NoGit => Err(ShellError::unsupported(path, "no-git")),
        HistoryRead::Refused { why, detail } => Err(ShellError::refused(
            path,
            match why {
                Refusal::Ownership => "ownership".to_string(),
                Refusal::Unc => "unc".to_string(),
                Refusal::Gitfile => "gitfile".to_string(),
                Refusal::Includes => "includes".to_string(),
                Refusal::Grafts => "grafts".to_string(),
                Refusal::Unreadable => format!("unreadable:{detail}"),
            },
        )),
    }
}
