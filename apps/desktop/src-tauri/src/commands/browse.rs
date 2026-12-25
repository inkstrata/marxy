//! The explorer's own commands: `mark_browsed` (a folder the reader went to), `browse_dir` (its listing, links and hidden
//! names kept and flagged) and `read_rest` (the first bytes of a file directly in it). `read_dir` beside them serves
//! places, search and the index, and leaves links and unreadable entries out on purpose; the explorer shows everything
//! a folder holds, so it lists for itself. The scope's rule for a browsed folder is in src/scope.rs (`Need::Rest` and
//! `browse`).

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::RwLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;

use crate::commands::fs::{denied_name, off_main_shell};
use crate::error::ShellError;
use crate::scope::{self, Need, OpenedSet};

/// The most entries one listing returns; `total` still counts every one.
pub const MAX_BROWSE_ENTRIES: usize = 100_000;

/// The most one read on rest returns, whatever the caller asks for.
pub const MAX_REST_BYTES: u64 = 2 * 1024 * 1024;

/// Where a link leads, as the link itself says (made absolute against its folder), and what is there.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LinkTo {
    pub to: String,
    /// `file`, `folder`, `nowhere` (nothing is there), or `share` (a network share's name, never looked up: the lookup
    /// would answer with the reader's credentials).
    pub leads: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowseEntry {
    pub path: String,
    pub name: String,
    /// A folder, or a link that leads to one.
    pub is_dir: bool,
    pub size: u64,
    pub mtime_ms: u64,
    /// A name that starts with a dot, or one the system marks hidden (the hidden or system attribute on Windows, the
    /// hidden flag on macOS).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub link: Option<LinkTo>,
    /// Why search leaves this folder out: `denied` (a folder of tools and builds, `node_modules`, `target`) or `dot`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub left_out: Option<&'static str>,
    /// Listed by the folder, but the system would not say what it is.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub no_access: bool,
    /// A file kept online: its bytes are in the cloud and reading them would download them (see `kept_online`).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub online_only: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Browsed {
    /// At most `MAX_BROWSE_ENTRIES`, in path order.
    pub entries: Vec<BrowseEntry>,
    /// Every entry the folder holds, kept or not.
    pub total: usize,
    /// The folder's own time of change as it was before the listing (`stamp_of`), to ask `browse_again_in` with.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stamp: Option<String>,
    /// The folder is on a network volume (`on_network`): it is listed again only when the reader asks.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub network: bool,
}

fn mtime_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Whether the system marks the entry hidden; `meta` is the entry's own, not what a link leads to.
fn system_hidden(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const HIDDEN: u32 = 0x2;
        const SYSTEM: u32 = 0x4;
        meta.file_attributes() & (HIDDEN | SYSTEM) != 0
    }
    #[cfg(target_os = "macos")]
    {
        use std::os::macos::fs::MetadataExt;
        const UF_HIDDEN: u32 = 0x8000;
        meta.st_flags() & UF_HIDDEN != 0
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = meta;
        false
    }
}

/// Windows attributes that mean a file's bytes are not on the disk: offline, recall on open, recall on data access.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn windows_kept_online(attributes: u32) -> bool {
    const OFFLINE: u32 = 0x1000;
    const RECALL_ON_OPEN: u32 = 0x4_0000;
    const RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;
    attributes & (OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS) != 0
}

/// The macOS dataless flag (`SF_DATALESS`): the file is a placeholder whose bytes live in the cloud.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub(crate) fn macos_dataless(flags: u32) -> bool {
    const SF_DATALESS: u32 = 0x4000_0000;
    flags & SF_DATALESS != 0
}

/// Whether the regular file `meta` describes is kept online, so reading it would download it. Asked from the metadata
/// alone, never by opening. Linux has no such mark. A folder is never flagged.
pub(crate) fn kept_online(meta: &fs::Metadata) -> bool {
    if !meta.is_file() {
        return false;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        windows_kept_online(meta.file_attributes())
    }
    #[cfg(target_os = "macos")]
    {
        use std::os::macos::fs::MetadataExt;
        macos_dataless(meta.st_flags())
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        false
    }
}

/// What decides whether a regular file's metadata says it is kept online: `kept_online`, or a test's own.
pub(crate) type Online = fn(&fs::Metadata) -> bool;

/// Opens `path` for a read on rest. On Windows the open carries `FILE_FLAG_OPEN_NO_RECALL`, so a placeholder is not
/// recalled by the open itself, even one that became a placeholder after it was last looked at.
fn open_rest(path: &Path) -> std::io::Result<fs::File> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_FLAG_OPEN_NO_RECALL: u32 = 0x0010_0000;
        // Also what `scope::open_unblocked` does on Windows (no extra flag there), plus the one above.
        fs::File::options()
            .read(true)
            .custom_flags(FILE_FLAG_OPEN_NO_RECALL)
            .open(path)
    }
    #[cfg(not(windows))]
    {
        scope::open_unblocked(path)
    }
}

/// Where the link at `child` (in `folder`) leads and what is there, with the metadata to list it by when that is known.
fn link_of(folder: &Path, child: &Path) -> (LinkTo, Option<fs::Metadata>) {
    let said = fs::read_link(child).unwrap_or_default();
    let to = scope::plain(&if said.is_absolute() {
        said
    } else {
        folder.join(said)
    });
    let shown = to.to_string_lossy().into_owned();
    if scope::names_a_share(&to) {
        return (
            LinkTo {
                to: shown,
                leads: "share",
            },
            None,
        );
    }
    match fs::metadata(child) {
        Ok(m) => (
            LinkTo {
                to: shown,
                leads: if m.is_dir() { "folder" } else { "file" },
            },
            Some(m),
        ),
        Err(_) => (
            LinkTo {
                to: shown,
                leads: "nowhere",
            },
            None,
        ),
    }
}

/// One entry of a listing.
fn entry_of(folder: &Path, entry: &fs::DirEntry, online: Online) -> BrowseEntry {
    let name = entry.file_name().to_string_lossy().into_owned();
    let child = folder.join(entry.file_name());
    let path = child.to_string_lossy().into_owned();
    let dot = name.starts_with('.');
    let Ok(own) = entry.metadata() else {
        return BrowseEntry {
            path,
            hidden: dot,
            name,
            is_dir: false,
            size: 0,
            mtime_ms: 0,
            link: None,
            left_out: None,
            no_access: true,
            online_only: false,
        };
    };
    let hidden = dot || system_hidden(&own);
    if own.file_type().is_symlink() {
        let (link, followed) = link_of(folder, &child);
        let is_dir = link.leads == "folder";
        let online_only = followed.as_ref().is_some_and(online);
        let (size, mtime) = match &followed {
            Some(m) if m.is_file() => (m.len(), mtime_ms(m)),
            _ => (0, mtime_ms(&own)),
        };
        return BrowseEntry {
            path,
            name,
            is_dir,
            size,
            mtime_ms: mtime,
            hidden,
            link: Some(link),
            left_out: None,
            no_access: false,
            online_only,
        };
    }
    let is_dir = own.is_dir();
    let left_out = if !is_dir {
        None
    } else if denied_name(&name) {
        Some("denied")
    } else if dot {
        Some("dot")
    } else {
        None
    };
    BrowseEntry {
        path,
        name,
        is_dir,
        size: if is_dir { 0 } else { own.len() },
        mtime_ms: mtime_ms(&own),
        hidden,
        link: None,
        left_out,
        no_access: false,
        online_only: online(&own),
    }
}

/// The listing of `canonical`, a judged folder; `dir` is how the caller named it. `online` decides which files are kept
/// online (`kept_online`, or a test's own).
pub(crate) fn list_all_with(
    dir: &str,
    canonical: &Path,
    limit: usize,
    online: Online,
) -> Result<Browsed, ShellError> {
    let entries = fs::read_dir(canonical).map_err(|e| io_or_permission(dir, e))?;
    let mut out = Vec::new();
    let mut total = 0usize;
    // An entry that fails to come back at all has no name to show; one whose metadata fails is listed as no access.
    for entry in entries.flatten() {
        total += 1;
        if out.len() < limit {
            out.push(entry_of(canonical, &entry, online));
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(Browsed {
        entries: out,
        total,
        stamp: None,
        network: false,
    })
}

fn not_regular(path: &str) -> ShellError {
    ShellError::invalid(path, format!("{path}: not a regular file"))
}

fn io_or_permission(path: &str, e: std::io::Error) -> ShellError {
    match e.kind() {
        std::io::ErrorKind::NotFound => ShellError::not_found(path, format!("{path}: not found")),
        std::io::ErrorKind::PermissionDenied => {
            ShellError::permission(path, format!("{path}: no access ({e})"))
        }
        _ => ShellError::io(path, e.to_string()),
    }
}

/// `browse_dir`'s body: a folder held for `Folder` (browsed, a place, an opened file's folder), held open and its handle
/// judged while it is listed, as `read_dir` does.
pub fn browse_dir_in(set: &RwLock<OpenedSet>, dir: &str) -> Result<Browsed, ShellError> {
    browse_dir_with(set, dir, kept_online)
}

/// `browse_dir_in` with the decision on what is kept online given.
pub(crate) fn browse_dir_with(
    set: &RwLock<OpenedSet>,
    dir: &str,
    online: Online,
) -> Result<Browsed, ShellError> {
    let (canonical, folder) = held_folder(set, dir)?;
    list_held(dir, &canonical, folder, online)
}

/// The folder `dir` names, judged for `Folder` and held open.
fn held_folder(set: &RwLock<OpenedSet>, dir: &str) -> Result<(PathBuf, fs::File), ShellError> {
    let canonical = scope::check(set, dir, Need::Folder)?;
    let folder = scope::open_held(&canonical).map_err(|e| io_or_permission(dir, e))?;
    if !scope::handle_is(&folder, &canonical) {
        return Err(ShellError::outside(dir));
    }
    if !folder.metadata().is_ok_and(|m| m.is_dir()) {
        return Err(ShellError::invalid(dir, format!("{dir}: not a folder")));
    }
    Ok((canonical, folder))
}

/// The listing of a folder held open, with its stamp from before it was read; the folder is let go at the end.
fn list_held(
    dir: &str,
    canonical: &Path,
    folder: fs::File,
    online: Online,
) -> Result<Browsed, ShellError> {
    let stamp = stamp_of(&folder, SystemTime::now());
    let listed = list_all_with(dir, canonical, MAX_BROWSE_ENTRIES, online);
    drop(folder);
    Ok(Browsed {
        stamp,
        network: on_network(canonical),
        ..listed?
    })
}

/// How long a folder must have been still before its time of change is a stamp. Two changes inside one tick of the
/// disk's clock (15 ms on Windows, 1 s on HFS+) leave the same time, so a listing between them would never be put right.
const SETTLED: Duration = Duration::from_secs(2);

/// The folder's time of change, which moves when an entry in it is made, renamed or removed (not when a file in it is
/// written in place); none when it changed within `SETTLED` of `now`, the system gives no time, the folder's file system
/// does not keep it (`keeps_folder_times`), or nobody can say which file system that is.
fn stamp_of(folder: &fs::File, now: SystemTime) -> Option<String> {
    stamp_on(folder, now, file_system)
}

/// `stamp_of` with the file system's name given.
pub(crate) fn stamp_on(
    folder: &fs::File,
    now: SystemTime,
    system: fn(&fs::File) -> Option<String>,
) -> Option<String> {
    let changed = folder.metadata().ok()?.modified().ok()?;
    if now.duration_since(changed).ok()? < SETTLED
        || !system(folder).is_some_and(|name| keeps_folder_times(&name))
    {
        return None;
    }
    let since = changed.duration_since(UNIX_EPOCH).ok()?;
    Some(since.as_nanos().to_string())
}

/// Whether a folder's time of change moves with the names in it on the file system the system calls `name`. Not on FAT or
/// exFAT: Windows never moves it there, macOS not that of an exFAT disk's top folder, Linux not that of a FAT disk's.
/// `msdos` is what macOS calls FAT.
pub(crate) fn keeps_folder_times(name: &str) -> bool {
    !["FAT", "FAT32", "exFAT", "msdos"]
        .iter()
        .any(|fat| name.eq_ignore_ascii_case(fat))
}

/// The system's name for the file system `folder` is on, asked of the open folder: a drive given a second letter and a
/// volume mounted inside a folder answer for themselves. None when the system does not say, or cannot know.
#[cfg(windows)]
pub(crate) fn file_system(folder: &fs::File) -> Option<String> {
    use std::ffi::c_void;
    use std::os::windows::io::AsRawHandle;
    use std::ptr::null_mut;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetVolumeInformationByHandleW(
            file: *mut c_void,
            name: *mut u16,
            name_len: u32,
            serial: *mut u32,
            max_component: *mut u32,
            flags: *mut u32,
            fs_name: *mut u16,
            fs_name_len: u32,
        ) -> i32;
    }
    let mut name = [0u16; 32];
    // SAFETY: `name` is written within the length passed; everything else is null, so not asked for.
    let ok = unsafe {
        GetVolumeInformationByHandleW(
            folder.as_raw_handle(),
            null_mut(),
            0,
            null_mut(),
            null_mut(),
            null_mut(),
            name.as_mut_ptr(),
            name.len() as u32,
        )
    };
    let end = name.iter().position(|&c| c == 0)?;
    (ok != 0).then(|| String::from_utf16_lossy(&name[..end]))
}

#[cfg(target_os = "macos")]
pub(crate) fn file_system(folder: &fs::File) -> Option<String> {
    let st = statfs_of(folder)?;
    // SAFETY: the kernel NUL-terminates `f_fstypename`.
    let name = unsafe { std::ffi::CStr::from_ptr(st.f_fstypename.as_ptr()) };
    Some(name.to_string_lossy().into_owned())
}

/// Linux answers with a number; only the two that matter here have a name, and the rest are "other". A program that
/// serves files through FUSE hides what they are on (an exFAT stick among them), so there nobody can say.
#[cfg(all(unix, not(target_os = "macos")))]
pub(crate) fn file_system(folder: &fs::File) -> Option<String> {
    match (statfs_of(folder)?.f_type as u64) & 0xFFFF_FFFF {
        0x4D44 => Some("msdos".into()),
        0x2011_BAB0 => Some("exfat".into()),
        0x6573_5546 => None,
        _ => Some("other".into()),
    }
}

#[cfg(unix)]
fn statfs_of(folder: &fs::File) -> Option<libc::statfs> {
    use std::os::unix::io::AsRawFd;
    // SAFETY: `st` is written by fstatfs only, and `folder` stays open through the call.
    let mut st: libc::statfs = unsafe { std::mem::zeroed() };
    (unsafe { libc::fstatfs(folder.as_raw_fd(), &mut st) } == 0).then_some(st)
}

#[cfg(not(any(windows, unix)))]
pub(crate) fn file_system(_folder: &fs::File) -> Option<String> {
    None
}

/// `browse_dir`'s body when the page has a listing already: none when the folder's time of change is still `known`, so
/// nothing was made, renamed or removed in it since. The folder is then held for one look at it, not for a listing:
/// on Windows a folder that is open keeps every folder above it from being renamed, which is why it is not watched.
pub fn browse_again_in(
    set: &RwLock<OpenedSet>,
    dir: &str,
    known: &str,
) -> Result<Option<Browsed>, ShellError> {
    let (canonical, folder) = held_folder(set, dir)?;
    if stamp_of(&folder, SystemTime::now()).as_deref() == Some(known) {
        return Ok(None);
    }
    list_held(dir, &canonical, folder, kept_online).map(Some)
}

/// `read_rest`'s body: at most `max` bytes (never past `MAX_REST_BYTES`) from the start of a regular file held for
/// `Rest`. A link is judged by where it leads, and the handle opened must be on that very file and still held.
pub fn read_rest_in(set: &RwLock<OpenedSet>, path: &str, max: u64) -> Result<Vec<u8>, ShellError> {
    read_rest_with(set, path, max, kept_online)
}

/// `read_rest_in` with the decision on what is kept online given.
pub(crate) fn read_rest_with(
    set: &RwLock<OpenedSet>,
    path: &str,
    max: u64,
    online: Online,
) -> Result<Vec<u8>, ShellError> {
    let canonical = scope::check(set, path, Need::Rest)?;
    // Asked before the open too: Windows refuses to open a folder this way, and the answer should say what it is. A
    // file kept online is declined here too, from what the system already knows of it.
    let Ok(seen) = fs::metadata(&canonical) else {
        return Err(not_regular(path));
    };
    if !seen.is_file() {
        return Err(not_regular(path));
    }
    if online(&seen) {
        return Err(ShellError::online_only(path));
    }
    // The open itself must not recall one (Windows reports recall-on-open only to a listing, so the check above can miss it).
    let file = open_rest(&canonical).map_err(|e| io_or_permission(path, e))?;
    if !scope::handle_in(set, &file, &canonical, Need::Rest) {
        return Err(ShellError::outside(path));
    }
    let Ok(held) = file.metadata() else {
        return Err(not_regular(path));
    };
    if !held.is_file() {
        return Err(not_regular(path));
    }
    if online(&held) {
        return Err(ShellError::online_only(path));
    }
    let mut out = Vec::new();
    file.take(max.min(MAX_REST_BYTES))
        .read_to_end(&mut out)
        .map_err(|e| ShellError::io(path, e.to_string()))?;
    Ok(out)
}

/// Whether `path` (canonical) is on a network volume: a share, a drive Windows says is remote, a volume macOS does not
/// call local, or a Linux mount of a network file system. A browsed folder there is never watched: watching a share
/// polls it.
pub fn on_network(path: &Path) -> bool {
    if scope::names_a_share(path) {
        return true;
    }
    on_network_volume(path)
}

#[cfg(windows)]
fn on_network_volume(path: &Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetDriveTypeW(root: *const u16) -> u32;
    }
    const DRIVE_REMOTE: u32 = 4;
    let Some(std::path::Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    let mut root: Vec<u16> = prefix.as_os_str().encode_wide().collect();
    root.extend(['\\' as u16, 0]);
    // SAFETY: `root` is a NUL-terminated wide string that lives through the call.
    unsafe { GetDriveTypeW(root.as_ptr()) == DRIVE_REMOTE }
}

#[cfg(unix)]
fn on_network_volume(path: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    let Ok(c) = std::ffi::CString::new(path.as_os_str().as_bytes()) else {
        return false;
    };
    // SAFETY: `st` is written by statfs only; `c` is NUL-terminated and lives through the call.
    let mut st: libc::statfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statfs(c.as_ptr(), &mut st) } != 0 {
        return false;
    }
    remote_statfs(&st)
}

#[cfg(target_os = "macos")]
fn remote_statfs(st: &libc::statfs) -> bool {
    (st.f_flags as u64) & (libc::MNT_LOCAL as u64) == 0
}

#[cfg(all(unix, not(target_os = "macos")))]
fn remote_statfs(st: &libc::statfs) -> bool {
    // NFS, SMB, CIFS, SMB2, NCP, AFS, Coda: the file systems a mount reaches over the network by.
    const REMOTE: [u64; 7] = [
        0x6969,
        0x517B,
        0xFF53_4D42,
        0xFE53_4D42,
        0x564C,
        0x5346_414F,
        0x7375_7245,
    ];
    REMOTE.contains(&((st.f_type as u64) & 0xFFFF_FFFF))
}

#[cfg(not(any(windows, unix)))]
fn on_network_volume(_path: &Path) -> bool {
    false
}

/// The reader went into `dir` in the explorer: it is listed and its own files are read on rest from now on (src/scope.rs,
/// `browse`). Never kept on disk.
#[tauri::command]
pub async fn mark_browsed(dir: String) -> Result<String, ShellError> {
    off_main_shell(&dir.clone(), move || {
        scope::browse(scope::opened(), &dir).map(|c| c.to_string_lossy().into_owned())
    })
    .await
}

/// A folder's entries for the explorer: links (with where they lead), hidden names, the folders search leaves out and
/// entries the system will not describe, all flagged; at most `MAX_BROWSE_ENTRIES`, with the count of all. Null when the
/// folder is still as `known`, the stamp of an earlier listing, says.
#[tauri::command]
pub async fn browse_dir(dir: String, known: Option<String>) -> Result<Option<Browsed>, ShellError> {
    off_main_shell(&dir.clone(), move || match known {
        Some(known) => browse_again_in(scope::opened(), &dir, &known),
        None => browse_dir_in(scope::opened(), &dir).map(Some),
    })
    .await
}

/// The first `max` bytes (at most 2 MB) of a file directly in a browsed folder, or one otherwise held for reading, as a
/// raw IPC body.
#[tauri::command]
pub async fn read_rest(path: String, max: u64) -> Result<tauri::ipc::Response, ShellError> {
    off_main_shell(&path.clone(), move || {
        read_rest_in(scope::opened(), &path, max)
    })
    .await
    .map(tauri::ipc::Response::new)
}
