//! `computer`: what this computer holds, for the explorer's first column: the reader's home folder, then each volume
//! with its label, kind and how full it is. Windows by drive letter; macOS `/` and what `/Volumes` holds; Linux `/` and
//! the mounts under `/media`, `/run/media` and `/mnt`. It reads the system's own list of volumes and nothing inside
//! them, so it asks no scope; a volume's root is browsed when the reader chooses it (src/scope.rs).

use serde::Serialize;

use crate::commands::fs::off_main_shell;
use crate::error::ShellError;

/// One volume. `kind` is `local`, `removable`, `network` or `disc`; `total` and `free` are bytes, 0 when the system
/// would not say (an empty disc drive).
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Volume {
    pub path: String,
    pub label: String,
    pub kind: &'static str,
    pub total: u64,
    pub free: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Computer {
    /// The reader's home folder, when the system names one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub home: Option<String>,
    pub volumes: Vec<Volume>,
}

fn home() -> Option<String> {
    let var = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(var)
        .filter(|v| !v.is_empty())
        .map(|v| std::path::PathBuf::from(v).to_string_lossy().into_owned())
}

/// The drive letters a `GetLogicalDrives` mask holds, as roots (`C:\`).
#[allow(dead_code)]
fn drive_roots(mask: u32) -> Vec<String> {
    (0..26u8)
        .filter(|bit| mask & (1 << bit) != 0)
        .map(|bit| format!("{}:\\", (b'A' + bit) as char))
        .collect()
}

/// A Windows drive type (`GetDriveType`) as a kind; a drive of no type or no root is not a volume.
#[allow(dead_code)]
fn windows_kind(drive_type: u32) -> Option<&'static str> {
    match drive_type {
        2 | 6 => Some("removable"),
        3 => Some("local"),
        4 => Some("network"),
        5 => Some("disc"),
        _ => None,
    }
}

/// The mount points of a `/proc/self/mounts` listing with their file system types, in listing order. A space, tab,
/// newline or backslash in a path is written as an octal escape there.
#[allow(dead_code)]
fn mount_lines(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let mut f = line.split(' ');
            let _device = f.next()?;
            let at = unescape_mount(f.next()?);
            let fs = f.next()?.to_string();
            Some((at, fs))
        })
        .collect()
}

#[allow(dead_code)]
fn unescape_mount(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let octal = b
            .get(i + 1..i + 4)
            .filter(|d| d.iter().all(|c| (b'0'..=b'7').contains(c)));
        match (b[i], octal) {
            (b'\\', Some(d)) => {
                out.push(
                    (u32::from(d[0] - b'0') * 64
                        + u32::from(d[1] - b'0') * 8
                        + u32::from(d[2] - b'0')) as u8,
                );
                i += 4;
            }
            (c, _) => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// One mount per place, the last: a later mount over the same place hides the earlier, and the list keeps the order of
/// those that show.
#[allow(dead_code)]
fn last_mounts(mounts: Vec<(String, String)>) -> Vec<(String, String)> {
    let mut seen = std::collections::HashSet::new();
    let mut kept: Vec<(String, String)> = mounts
        .into_iter()
        .rev()
        .filter(|(at, _)| seen.insert(at.clone()))
        .collect();
    kept.reverse();
    kept
}

/// Whether a Linux mount belongs in the list: the root, or a mount the reader would call a drive.
#[allow(dead_code)]
fn linux_listed(at: &str) -> bool {
    at == "/"
        || ["/media/", "/run/media/", "/mnt/"]
            .iter()
            .any(|p| at.starts_with(p) && at.len() > p.len())
}

/// A Linux mount's kind from its file system type and where it is mounted.
#[allow(dead_code)]
fn linux_kind(at: &str, fs: &str) -> &'static str {
    match fs {
        "nfs" | "nfs4" | "cifs" | "smb3" | "smbfs" | "afs" | "ncpfs" | "9p" | "fuse.sshfs"
        | "davfs" => "network",
        "iso9660" | "udf" => "disc",
        _ if at.starts_with("/media/") || at.starts_with("/run/media/") => "removable",
        _ => "local",
    }
}

/// A label for a mount: the folder's own name, and "System" for the root.
#[allow(dead_code)]
fn mount_label(at: &str) -> String {
    match at.trim_end_matches('/').rsplit('/').next() {
        Some(name) if !name.is_empty() => name.to_string(),
        _ => "System".to_string(),
    }
}

/// How long a volume may take to say its size before it is listed without one. A mapped drive that is gone or a dead
/// network mount can stall the system call for minutes; the rest of the list must not wait on it.
const SIZE_DEADLINE: std::time::Duration = std::time::Duration::from_secs(2);

/// Runs each job on a thread of its own, all at once, and gives each result back in order, `None` for a job still
/// running when `limit` has passed since the start. A job that never returns is left behind on its thread.
fn within_all<T: Send + 'static>(
    jobs: Vec<Box<dyn FnOnce() -> T + Send>>,
    limit: std::time::Duration,
) -> Vec<Option<T>> {
    let start = std::time::Instant::now();
    let waiting: Vec<_> = jobs
        .into_iter()
        .map(|job| {
            let (tx, rx) = std::sync::mpsc::channel();
            let spawned = std::thread::Builder::new().spawn(move || {
                let _ = tx.send(job());
            });
            (spawned.is_ok(), rx)
        })
        .collect();
    waiting
        .into_iter()
        .map(|(spawned, rx)| {
            if !spawned {
                return None;
            }
            rx.recv_timeout(limit.saturating_sub(start.elapsed())).ok()
        })
        .collect()
}

#[cfg(windows)]
fn volumes() -> Vec<Volume> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetLogicalDrives() -> u32;
        fn GetDriveTypeW(root: *const u16) -> u32;
        fn SetThreadErrorMode(mode: u32, old: *mut u32) -> i32;
        fn GetDiskFreeSpaceExW(
            root: *const u16,
            avail: *mut u64,
            total: *mut u64,
            free: *mut u64,
        ) -> i32;
        fn GetVolumeInformationW(
            root: *const u16,
            name: *mut u16,
            name_len: u32,
            serial: *mut u32,
            max_component: *mut u32,
            flags: *mut u32,
            fs_name: *mut u16,
            fs_name_len: u32,
        ) -> i32;
    }
    const SEM_FAILCRITICALERRORS: u32 = 1;
    // SAFETY: no arguments.
    let mask = unsafe { GetLogicalDrives() };
    let mut out = Vec::new();
    let mut roots = Vec::new();
    for root in drive_roots(mask) {
        let wide: Vec<u16> = std::ffi::OsStr::new(&root)
            .encode_wide()
            .chain([0])
            .collect();
        // SAFETY: `wide` is NUL-terminated and lives through the call.
        let drive_type = unsafe { GetDriveTypeW(wide.as_ptr()) };
        let Some(kind) = windows_kind(drive_type) else {
            continue;
        };
        roots.push((root, kind, wide));
    }
    type DriveJob = Box<dyn FnOnce() -> (bool, u64, u64, String) + Send>;
    let jobs: Vec<DriveJob> = roots
        .iter()
        .map(|(_, _, wide)| {
            let wide = wide.clone();
            Box::new(move || {
                // Fail a missing disk or share quietly instead of raising the system's "no disk in drive" dialog; the
                // mode is this thread's own.
                // SAFETY: a plain call; the old mode is not wanted, so the pointer is null.
                unsafe { SetThreadErrorMode(SEM_FAILCRITICALERRORS, std::ptr::null_mut()) };
                let (mut avail, mut total, mut free) = (0u64, 0u64, 0u64);
                // SAFETY: `wide` is NUL-terminated and lives through the calls; each out parameter is a live local, and
                // the name buffer's length is passed as its capacity.
                let sized = unsafe {
                    GetDiskFreeSpaceExW(wide.as_ptr(), &mut avail, &mut total, &mut free)
                } != 0;
                let mut name = [0u16; 261];
                let named = unsafe {
                    GetVolumeInformationW(
                        wide.as_ptr(),
                        name.as_mut_ptr(),
                        name.len() as u32,
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        0,
                    )
                } != 0;
                let end = name.iter().position(|&c| c == 0).unwrap_or(0);
                let given = if named {
                    String::from_utf16_lossy(&name[..end])
                } else {
                    String::new()
                };
                (sized, total, avail, given)
            }) as Box<dyn FnOnce() -> (bool, u64, u64, String) + Send>
        })
        .collect();
    let answers = within_all(jobs, SIZE_DEADLINE);
    for ((root, kind, _), answer) in roots.into_iter().zip(answers) {
        let (sized, total, avail, given) = answer.unwrap_or((false, 0, 0, String::new()));
        let letter = &root[..2];
        out.push(Volume {
            label: if given.is_empty() {
                letter.to_string()
            } else {
                format!("{given} ({letter})")
            },
            path: root,
            kind,
            total: if sized { total } else { 0 },
            free: if sized { avail } else { 0 },
        });
    }
    out
}

/// A volume's size and free bytes (what a reader may use, not the root's reserve).
#[cfg(unix)]
fn sizes(at: &str) -> (u64, u64) {
    let Ok(c) = std::ffi::CString::new(at) else {
        return (0, 0);
    };
    // SAFETY: `st` is written by statvfs only; `c` is NUL-terminated and lives through the call.
    let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
        return (0, 0);
    }
    let unit = st.f_frsize as u64;
    (
        (st.f_blocks as u64).saturating_mul(unit),
        (st.f_bavail as u64).saturating_mul(unit),
    )
}

/// The sizes of several volumes at once, (0, 0) for one that would not answer in time.
#[cfg(target_os = "linux")]
fn sized_all(places: Vec<String>) -> Vec<(u64, u64)> {
    let jobs: Vec<Box<dyn FnOnce() -> (u64, u64) + Send>> = places
        .into_iter()
        .map(|at| Box::new(move || sizes(&at)) as Box<dyn FnOnce() -> (u64, u64) + Send>)
        .collect();
    within_all(jobs, SIZE_DEADLINE)
        .into_iter()
        .map(|r| r.unwrap_or((0, 0)))
        .collect()
}

#[cfg(target_os = "linux")]
fn volumes() -> Vec<Volume> {
    let text = std::fs::read("/proc/self/mounts")
        .map(|b| String::from_utf8_lossy(&b).into_owned())
        .unwrap_or_default();
    let listed: Vec<(String, String)> = last_mounts(mount_lines(&text))
        .into_iter()
        .filter(|(at, _)| linux_listed(at))
        .collect();
    let answers = sized_all(listed.iter().map(|(at, _)| at.clone()).collect());
    let mut out = Vec::new();
    for ((at, fs), (total, free)) in listed.into_iter().zip(answers) {
        out.push(Volume {
            label: mount_label(&at),
            kind: linux_kind(&at, &fs),
            path: at,
            total,
            free,
        });
    }
    out
}

/// What one entry of macOS's `/Volumes` turned out to be.
#[allow(dead_code)]
#[derive(Debug, PartialEq, Eq)]
enum Seen {
    /// The startup volume's link to `/`: the root's name, not another volume.
    RootLink,
    /// A folder on the root's own device, a stale mount point left after an eject.
    Stale,
    /// A volume, with its kind and sizes.
    Volume(&'static str, u64, u64),
}

/// Looks at each place with `probe` on a thread of its own, within `limit` in all. Every look at a mount (its link,
/// its device, its size) can stall on a dead network mount, so none is made on the calling thread. A place that does
/// not answer in time is a network volume of no size: only a network mount stalls, and a removable or local one must
/// not be named for it.
#[allow(dead_code)]
fn seen_within(
    places: Vec<String>,
    probe: std::sync::Arc<dyn Fn(&str) -> Seen + Send + Sync>,
    limit: std::time::Duration,
) -> Vec<Seen> {
    let jobs: Vec<Box<dyn FnOnce() -> Seen + Send>> = places
        .into_iter()
        .map(|at| {
            let probe = probe.clone();
            Box::new(move || probe(&at)) as Box<dyn FnOnce() -> Seen + Send>
        })
        .collect();
    within_all(jobs, limit)
        .into_iter()
        .map(|r| r.unwrap_or(Seen::Volume("network", 0, 0)))
        .collect()
}

#[cfg(target_os = "macos")]
fn volumes() -> Vec<Volume> {
    use std::ffi::CStr;
    use std::path::Path;
    // The kind of the volume at `at`: its file system says a disc or a network mount; anything else is local.
    fn kind_at(at: &str) -> &'static str {
        let Ok(c) = std::ffi::CString::new(at) else {
            return "local";
        };
        // SAFETY: `st` is written by statfs only; `c` is NUL-terminated and lives through the call.
        let mut st: libc::statfs = unsafe { std::mem::zeroed() };
        if unsafe { libc::statfs(c.as_ptr(), &mut st) } != 0 {
            return "local";
        }
        // SAFETY: the kernel NUL-terminates `f_fstypename`.
        let fs = unsafe { CStr::from_ptr(st.f_fstypename.as_ptr()) }
            .to_string_lossy()
            .into_owned();
        match fs.as_str() {
            "cd9660" | "udf" => "disc",
            "nfs" | "smbfs" | "afpfs" | "webdav" | "ftp" => "network",
            _ if (st.f_flags as u64) & (libc::MNT_LOCAL as u64) == 0 => "network",
            _ => "local",
        }
    }
    fn same_device(a: &str, b: &str) -> bool {
        use std::os::unix::fs::MetadataExt;
        match (std::fs::metadata(a), std::fs::metadata(b)) {
            (Ok(x), Ok(y)) => x.dev() == y.dev(),
            _ => false,
        }
    }
    let probe = |at: &str| -> Seen {
        // The startup volume appears in `/Volumes` as a link to `/`.
        if at != "/" && std::fs::canonicalize(at).is_ok_and(|c| c == Path::new("/")) {
            return Seen::RootLink;
        }
        if at != "/" && (!std::fs::metadata(at).is_ok_and(|m| m.is_dir()) || same_device(at, "/")) {
            return Seen::Stale;
        }
        let (total, free) = sizes(at);
        Seen::Volume(kind_at(at), total, free)
    };
    let mut names = Vec::new();
    if let Ok(entries) = std::fs::read_dir("/Volumes") {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !name.starts_with('.') {
                names.push(name);
            }
        }
    }
    names.sort();
    let mut places = vec!["/".to_string()];
    places.extend(names.iter().map(|n| format!("/Volumes/{n}")));
    let mut seen = seen_within(places, std::sync::Arc::new(probe), SIZE_DEADLINE).into_iter();
    let mut root_label = String::from("Macintosh HD");
    let mut out = Vec::new();
    let (root_kind, total, free) = match seen.next() {
        Some(Seen::Volume(k, t, f)) => (k, t, f),
        _ => ("local", 0, 0),
    };
    out.push(Volume {
        path: "/".into(),
        label: String::new(),
        kind: root_kind,
        total,
        free,
    });
    for (name, what) in names.into_iter().zip(seen) {
        match what {
            Seen::RootLink => root_label = name,
            Seen::Stale => {}
            Seen::Volume(kind, total, free) => out.push(Volume {
                path: format!("/Volumes/{name}"),
                label: name,
                kind: if kind == "local" { "removable" } else { kind },
                total,
                free,
            }),
        }
    }
    out[0].label = root_label;
    out
}

#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
fn volumes() -> Vec<Volume> {
    Vec::new()
}

pub fn computer_now() -> Computer {
    Computer {
        home: home(),
        volumes: volumes(),
    }
}

/// Home and the volumes of this computer, for the explorer's first column.
#[tauri::command]
pub async fn computer() -> Result<Computer, ShellError> {
    off_main_shell("computer", move || Ok(computer_now())).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drive_letters_come_out_of_the_mask_in_order() {
        assert_eq!(drive_roots(0b101), ["A:\\", "C:\\"]);
        assert_eq!(drive_roots(1 << 25), ["Z:\\"]);
        assert!(drive_roots(0).is_empty());
    }

    #[test]
    fn a_windows_drive_type_is_a_kind_or_not_a_volume() {
        assert_eq!(windows_kind(3), Some("local"));
        assert_eq!(windows_kind(2), Some("removable"));
        assert_eq!(windows_kind(4), Some("network"));
        assert_eq!(windows_kind(5), Some("disc"));
        assert_eq!(windows_kind(1), None, "no root");
        assert_eq!(windows_kind(0), None, "unknown");
    }

    #[test]
    fn linux_lists_the_root_and_the_mounts_a_reader_would_call_drives() {
        let text =
            "sysfs /sys sysfs rw 0 0\n/dev/nvme0n1p2 / ext4 ro 0 0\ntmpfs /run tmpfs rw 0 0\n\
                    /dev/mmcblk0p1 /run/media/deck/SD\\040card ext4 rw 0 0\n\
                    nas:/share /mnt/nas nfs4 rw 0 0\n/dev/sr0 /media/me/DISC iso9660 ro 0 0\n\
                    /dev/sdb1 /media/me/stick vfat rw 0 0\n/dev/sdc1 /mnt ext4 rw 0 0\n";
        let listed: Vec<(String, &str)> = mount_lines(text)
            .into_iter()
            .filter(|(at, _)| linux_listed(at))
            .map(|(at, fs)| {
                let kind = linux_kind(&at, &fs);
                (at, kind)
            })
            .collect();
        assert_eq!(
            listed,
            [
                ("/".to_string(), "local"),
                ("/run/media/deck/SD card".to_string(), "removable"),
                ("/mnt/nas".to_string(), "network"),
                ("/media/me/DISC".to_string(), "disc"),
                ("/media/me/stick".to_string(), "removable"),
            ]
        );
    }

    #[test]
    fn a_later_mount_over_the_same_place_replaces_the_earlier() {
        let m = |a: &str, f: &str| (a.to_string(), f.to_string());
        let kept = last_mounts(vec![
            m("/", "ext4"),
            m("/mnt/x", "ext4"),
            m("/mnt/x", "nfs4"),
            m("/media/a", "vfat"),
        ]);
        assert_eq!(
            kept,
            [m("/", "ext4"), m("/mnt/x", "nfs4"), m("/media/a", "vfat")]
        );
    }

    #[test]
    fn a_mount_is_labelled_by_its_folder_and_the_root_as_the_system() {
        assert_eq!(mount_label("/run/media/deck/SD card"), "SD card");
        assert_eq!(mount_label("/"), "System");
    }

    #[test]
    fn octal_escapes_in_a_mount_path_are_undone() {
        assert_eq!(unescape_mount("/mnt/a\\040b\\134c"), "/mnt/a b\\c");
        assert_eq!(unescape_mount("/mnt/plain"), "/mnt/plain");
        assert_eq!(unescape_mount("/mnt/x\\9"), "/mnt/x\\9", "not an escape");
    }

    #[test]
    fn a_volume_that_never_answers_does_not_hold_the_others() {
        let (stop, gate) = std::sync::mpsc::channel::<()>();
        let jobs: Vec<Box<dyn FnOnce() -> u32 + Send>> = vec![
            Box::new(|| 1),
            Box::new(move || {
                let _ = gate.recv();
                2
            }),
            Box::new(|| 3),
        ];
        let start = std::time::Instant::now();
        let got = within_all(jobs, std::time::Duration::from_millis(300));
        assert_eq!(got, [Some(1), None, Some(3)]);
        assert!(start.elapsed() < std::time::Duration::from_secs(2));
        drop(stop);
    }

    #[test]
    fn a_mount_that_stalls_on_any_look_is_a_network_volume_of_no_size() {
        let (stop, gate) = std::sync::mpsc::channel::<()>();
        let gate = std::sync::Mutex::new(gate);
        let probe = move |at: &str| {
            if at == "/dead" {
                let _ = gate.lock().unwrap().recv();
            }
            Seen::Volume("local", 5, 1)
        };
        let start = std::time::Instant::now();
        let got = seen_within(
            vec!["/a".into(), "/dead".into(), "/b".into()],
            std::sync::Arc::new(probe),
            std::time::Duration::from_millis(300),
        );
        assert_eq!(
            got,
            [
                Seen::Volume("local", 5, 1),
                Seen::Volume("network", 0, 0),
                Seen::Volume("local", 5, 1)
            ]
        );
        assert!(start.elapsed() < std::time::Duration::from_secs(2));
        drop(stop);
    }

    #[test]
    fn this_computer_has_a_home_and_at_least_one_volume() {
        let c = computer_now();
        assert!(c.home.is_some());
        assert!(!c.volumes.is_empty());
        // Not the first: a Windows machine may list an empty card reader first, which has no size.
        assert!(
            c.volumes.iter().any(|v| v.total > 0 && v.free <= v.total),
            "{:?}",
            c.volumes
        );
    }
}
