//! What the shell tells the page without being asked: a change on disk, files to open, a menu item, a close request.
//! The page listens through a command of Marxy's rather than Tauri's own event plugin, so that listening is refused to
//! a page that is not the app's as every other command is (own_address.rs).

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::ipc::{Channel, InvokeResponseBody};

use crate::error::ShellError;

pub const FS_WATCH: &str = "fs-watch";
pub const OPEN_FILES: &str = "marxy:open-files";
pub const CLOSE_REQUESTED: &str = "marxy:close-requested";
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const MENU: &str = "marxy:menu";
const EVENTS: [&str; 4] = [FS_WATCH, OPEN_FILES, CLOSE_REQUESTED, MENU];

struct Listener {
    id: u32,
    event: String,
    heard: Channel,
}

static LISTENERS: Mutex<Vec<Listener>> = Mutex::new(Vec::new());
static NEXT_ID: AtomicU32 = AtomicU32::new(1);

/// Sends each `event` from now on to `heard`; the answer names the listener for `unlisten_event`.
#[tauri::command]
pub fn listen_event(event: String, heard: Channel) -> Result<u32, ShellError> {
    listen_in(&LISTENERS, event, heard)
}

#[tauri::command]
pub fn unlisten_event(id: u32) {
    unlisten_in(&LISTENERS, id);
}

/// Tells the page. Nobody listening is not an error: a watch ends while its last change is on the way.
pub fn tell(event: &str, payload: impl Serialize) {
    tell_in(&LISTENERS, event, payload);
}

fn listen_in(
    listeners: &Mutex<Vec<Listener>>,
    event: String,
    heard: Channel,
) -> Result<u32, ShellError> {
    if !EVENTS.contains(&event.as_str()) {
        return Err(ShellError::invalid("", "no such event"));
    }
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let mut listeners = listeners.lock().unwrap_or_else(|e| e.into_inner());
    listeners.push(Listener { id, event, heard });
    Ok(id)
}

fn unlisten_in(listeners: &Mutex<Vec<Listener>>, id: u32) {
    let gone = {
        let mut listeners = listeners.lock().unwrap_or_else(|e| e.into_inner());
        let at = listeners.iter().position(|l| l.id == id);
        at.map(|i| listeners.remove(i))
    };
    // Dropped with the lock let go: a channel's end is itself sent to the page.
    drop(gone);
}

fn tell_in(listeners: &Mutex<Vec<Listener>>, event: &str, payload: impl Serialize) {
    let Ok(json) = serde_json::to_string(&payload) else {
        return;
    };
    // Sent with the lock let go, so a listener added or removed while the page is told never waits on it.
    let hearing: Vec<Channel> = listeners
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .iter()
        .filter(|l| l.event == event)
        .map(|l| l.heard.clone())
        .collect();
    for heard in hearing {
        let _ = heard.send(InvokeResponseBody::Json(json.clone()));
    }
}

#[cfg(test)]
mod tests {
    use super::{listen_in, tell_in, unlisten_in, Listener, CLOSE_REQUESTED, FS_WATCH, OPEN_FILES};
    use std::sync::{Arc, Mutex};
    use tauri::ipc::{Channel, InvokeResponseBody};

    fn heard() -> (Channel, Arc<Mutex<Vec<String>>>) {
        let said = Arc::new(Mutex::new(Vec::new()));
        let into = said.clone();
        let channel = Channel::new(move |body| {
            if let InvokeResponseBody::Json(json) = body {
                into.lock().unwrap().push(json);
            }
            Ok(())
        });
        (channel, said)
    }

    #[test]
    fn a_listener_hears_its_own_event_until_it_stops() {
        let listeners: Mutex<Vec<Listener>> = Mutex::new(Vec::new());
        let (opens, opened) = heard();
        let (closes, closed) = heard();
        let id = listen_in(&listeners, OPEN_FILES.into(), opens).unwrap();
        listen_in(&listeners, CLOSE_REQUESTED.into(), closes).unwrap();
        tell_in(&listeners, OPEN_FILES, vec!["/r/a.md"]);
        tell_in(&listeners, CLOSE_REQUESTED, ());
        tell_in(&listeners, FS_WATCH, "nobody hears this");
        unlisten_in(&listeners, id);
        tell_in(&listeners, OPEN_FILES, vec!["/r/b.md"]);
        assert_eq!(*opened.lock().unwrap(), [r#"["/r/a.md"]"#]);
        assert_eq!(*closed.lock().unwrap(), ["null"]);
    }

    #[test]
    fn an_event_the_shell_never_sends_cannot_be_listened_for() {
        let listeners: Mutex<Vec<Listener>> = Mutex::new(Vec::new());
        assert!(listen_in(&listeners, "tauri://move".into(), heard().0).is_err());
        assert!(listeners.lock().unwrap().is_empty());
    }
}
