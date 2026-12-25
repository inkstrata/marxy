//! Sound and film on Linux. WebKitGTK plays media through GStreamer, which until WebKitGTK 2.54.5 fetches `http:`, `blob:`
//! and `file:` addresses and refuses every other scheme, `marxy-file://` among them. What it does play a part at a time,
//! at any size, is a blob over a file on the disk, and a page has one only for a file chosen in its file input.
//!
//! So the page makes a file input marked for one file, and asks for that file (`media_choose`). The file is judged by the
//! rule `marxy-file://` serves by, the input's picker is opened, and the signal WebKitGTK then sends, in place of which it
//! would show a dialog, is answered here with that file alone. The page is given no path and no scheme, and the web view is
//! allowed nothing more than before. Any other file input (one on a page the reader runs) has the system's dialog as ever.
//!
//! The file is judged when the page asks, not at each read as `marxy-file://` is: WebKit reads it by its path while it
//! plays, and refuses it once its date, in whole seconds, has changed.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, RwLock};

use tauri::WebviewWindow;
use webkit2gtk::{FileChooserRequestExt, WebViewExt};

use crate::error::ShellError;
use crate::scope::served::open_judged;
use crate::scope::OpenedSet;

/// What an input is marked with: a type in its `accept`, the one thing of it the signal carries. The mark is random and
/// known to Marxy's page alone, so an input of another page's is never answered with a file.
const TYPE: &str = "application/x-marxy-play-";

/// The files judged and not yet handed over, by their mark.
static JUDGED: Mutex<Option<HashMap<String, PathBuf>>> = Mutex::new(None);

fn judged<T>(f: impl FnOnce(&mut HashMap<String, PathBuf>) -> T) -> T {
    f(JUDGED
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get_or_insert_default())
}

/// Whether `mark` is one the page makes: hexadecimal, so it says nothing in a script or in a type.
fn is_mark(mark: &str) -> bool {
    mark.len() == 32 && mark.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Judges `raw` and keeps it for the input marked `mark`.
fn admit(set: &RwLock<OpenedSet>, raw: &str, mark: &str) -> Result<(), ShellError> {
    if !is_mark(mark) {
        return Err(ShellError::invalid(raw, "not a mark"));
    }
    let (_, path) = open_judged(set, raw)?;
    judged(|files| files.insert(mark.to_string(), path));
    Ok(())
}

/// The file kept for an input that accepts `types`, given once.
fn take(types: &[impl AsRef<str>]) -> Option<PathBuf> {
    let mark = types.iter().find_map(|t| t.as_ref().strip_prefix(TYPE))?;
    judged(|files| files.remove(mark))
}

/// `path` as `select_files` must have it to give that very file. WebKitGTK decodes percent escapes in what it is given, so a
/// file named `%2E%2E%2Fb.wav`, judged under its own name, would be read as the `b.wav` one folder up.
fn handed(path: &Path) -> Option<String> {
    Some(path.to_str()?.replace('%', "%25"))
}

/// Has the page's input marked `mark` be given `raw`. A picker opens only for the reader's own click or a script of the
/// host's, which is why the page does not open it itself.
pub fn choose(
    window: &WebviewWindow,
    set: &RwLock<OpenedSet>,
    raw: &str,
    mark: &str,
) -> Result<(), ShellError> {
    admit(set, raw, mark)?;
    window
        .eval(format!(
            "document.querySelector('input[accept=\"{TYPE}{mark}\"]')?.showPicker()"
        ))
        .map_err(|e| {
            judged(|files| files.remove(mark));
            ShellError::io(raw, e.to_string())
        })
}

/// Answers the pickers `choose` opens in `window`.
pub fn answer(window: &WebviewWindow) {
    let _ = window.with_webview(|webview| {
        webview
            .inner()
            .connect_run_file_chooser(|_, request| match take(&request.mime_types()) {
                Some(path) => {
                    match handed(&path) {
                        Some(path) => request.select_files(&[&path]),
                        None => request.cancel(),
                    }
                    true
                }
                None => false,
            });
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const MARK: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn an_input_is_given_the_one_file_judged_for_its_mark_and_no_other_input_is_given_any() {
        let dir = std::env::temp_dir().join(format!("marxy-media-linux-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let (inside, outside) = (dir.join("inside"), dir.join("outside"));
        fs::create_dir_all(inside.join(".hidden")).unwrap();
        fs::create_dir_all(&outside).unwrap();
        let dir = dunce::canonicalize(&dir).unwrap();
        let (inside, outside) = (dir.join("inside"), dir.join("outside"));
        for file in [
            inside.join("a.wav"),
            inside.join(".hidden/b.wav"),
            outside.join("c.wav"),
        ] {
            fs::write(file, b"RIFF").unwrap();
        }
        std::os::unix::fs::symlink(outside.join("c.wav"), inside.join("out.wav")).unwrap();
        let mut set = OpenedSet::default();
        set.add_folder(&inside, inside.clone());
        let set = RwLock::new(set);
        let spelt = |p: PathBuf| p.to_string_lossy().into_owned();
        let accepts = |mark: &str| [format!("{TYPE}{mark}")];

        // What marxy-file:// would refuse is refused here, and nothing is kept for the input.
        for refused in [
            outside.join("c.wav"),
            inside.join("../outside/c.wav"),
            inside.join("out.wav"),
            inside.join(".hidden/b.wav"),
            PathBuf::from("/etc/passwd"),
        ] {
            let error = admit(&set, &spelt(refused.clone()), MARK).unwrap_err();
            assert_eq!(error.code, "outside", "{refused:?}");
            assert_eq!(take(&accepts(MARK)), None, "{refused:?}");
        }
        assert_eq!(
            admit(&set, &spelt(inside.clone()), MARK).unwrap_err().code,
            "invalid"
        );

        // A mark goes into a script, so what could end the script's string is no mark.
        for bad in ["", "'", "\"]')", &MARK[1..], &format!("{}'", &MARK[1..])] {
            let error = admit(&set, &spelt(inside.join("a.wav")), bad).unwrap_err();
            assert_eq!(error.code, "invalid", "{bad:?}");
        }

        admit(&set, &spelt(inside.join("a.wav")), MARK).unwrap();
        assert_eq!(take(&[] as &[&str]), None, "an input that accepts anything");
        assert_eq!(take(&["audio/wav"]), None, "an input of another page's");
        assert_eq!(take(&accepts(&MARK.replace('0', "1"))), None);
        assert_eq!(take(&accepts(MARK)), Some(inside.join("a.wav")));
        assert_eq!(take(&accepts(MARK)), None, "given once");
        let _ = fs::remove_dir_all(&dir);
    }

    /// What WebKitGTK makes of a path it is given: each percent escape decoded, once.
    fn as_webkit_reads(given: &str) -> PathBuf {
        let bytes = given.as_bytes();
        let (mut out, mut at) = (Vec::new(), 0);
        while at < bytes.len() {
            let escape = given.get(at + 1..at + 3).filter(|_| bytes[at] == b'%');
            match escape.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                Some(byte) => {
                    out.push(byte);
                    at += 3;
                }
                None => {
                    out.push(bytes[at]);
                    at += 1;
                }
            }
        }
        PathBuf::from(String::from_utf8(out).unwrap())
    }

    #[test]
    fn the_file_read_is_the_file_judged_whatever_its_name_holds() {
        let dir = std::env::temp_dir().join(format!("marxy-media-names-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("inside")).unwrap();
        let dir = dunce::canonicalize(&dir).unwrap();
        let inside = dir.join("inside");
        // What the first two names would be read as, were they not escaped.
        fs::write(dir.join("private.wav"), "private").unwrap();
        fs::write(inside.join("a b.wav"), "its neighbour").unwrap();
        let mut set = OpenedSet::default();
        set.add_folder(&inside, inside.clone());
        let set = RwLock::new(set);
        for name in [
            "%2E%2E%2Fprivate.wav",
            "a%20b.wav",
            "a%2520b.wav",
            "100%.wav",
            "%zz.wav",
            "a#b?c.wav",
            "café 50%.wav",
        ] {
            fs::write(inside.join(name), name).unwrap();
            let raw = inside.join(name).to_string_lossy().into_owned();
            let mark = "fedcba9876543210fedcba9876543210";
            admit(&set, &raw, mark).unwrap();
            let given = handed(&take(&[format!("{TYPE}{mark}")]).unwrap()).unwrap();
            assert_eq!(
                fs::read_to_string(as_webkit_reads(&given)).unwrap(),
                name,
                "{given}"
            );
        }
        let _ = fs::remove_dir_all(&dir);
    }
}
