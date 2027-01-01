//! Which paths and handles the shell may touch, and for what: the one place that decides it. The opened set (src/scope/
//! set.rs) records what the reader opened or chose; this module judges it for the path commands by `Need`, and
//! src/scope/served.rs judges it for what a document may load (`marxy-file://` and the readers of a file the page
//! shows). Every handle opened after a judgement is judged again here (`handle_on`), whichever rule admitted it.
//!
//! The path commands: `read_file`, `read_head`, `read_dir`, `stat_file`, `real_path`, `image_size`, `detect_files`,
//! `search_content`, the watches, the two writes and the explorer's `browse_dir` and `read_rest`. A path is in scope when it is a file the reader opened, or lies in
//! a place the reader chose (a folder scoped for a document, an index root, a collection's folder, a folder picked in
//! the picker), or in Marxy's own data and config folders. Reading a file never puts it in scope: only `mark_opened`,
//! the launch arguments, a second launch, a drop and the pickers do, so what the index reads stays the index's and
//! `marxy-file://` never serves a file because it was indexed. Writing is narrower than reading: a file the reader
//! opened or named, a folder they picked, Marxy's own folders, and a new name beside an opened file; an index root, a
//! theme folder or a folder scoped for a document is read-only. A folder the reader browsed in the explorer (`browse`) is
//! flat and narrower still: it is listed, it and what lies directly in it give their facts, and a file directly in it is
//! read on rest (`Need::Rest`); nothing below it, nothing read whole, nothing written.
//!
//! Judged as the served rule judges: by spelling first, so a path outside never reaches the disk (a share's name would
//! be looked up with the reader's credentials); then canonical, so a `..`, a symlink or a junction that leads out is
//! refused. A write is judged again by its folder's handle, held open through the write (`hold_parent`): on Windows the
//! folder and those above it cannot be renamed or swapped for a junction while it is held. Every read judges the handle
//! it opened, not the name, and the handle must be open on the very path the check judged: `read_file`, `read_head`
//! (and `detect_files`, which reads through it), `image_size` and `stat_file` read from that handle, `read_dir` lists a
//! folder it holds open (on Unix the listing is by name once the handle is judged), and `real_path` answers with the
//! path the check judged rather than resolving it again. Content search judges each file it reads with `holds` before
//! opening it. A database's `-wal` and `-shm` are judged the same way before SQLite may read them (src/tables/sqlite.rs).
//! Paths compare by `spelling`: one separator, no verbatim prefix, and one case on Windows.
//!
//! The set is fed by the page, so it bounds what a document can make the page reach, not what a compromised page can.

use std::collections::HashSet;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::RwLock;

use crate::commands::lockdown::{Lockdown, Reach};
use crate::error::ShellError;

pub mod served;
mod set;

use set::held;
#[cfg(test)]
pub(crate) use set::LOOKUPS;
pub(crate) use set::{canonical, plain, push_folder, spelling, Folder};
pub use set::{opened, OpenedSet, Refusal};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Need {
    /// A file's bytes. Also a repository's `.git` marker in a folder above a held file or place, when no repository lies
    /// nearer, so the index can find the root of a document before that root is chosen.
    Read,
    /// One entry's metadata (`stat_file`, `real_path`): what `Read` holds, plus every folder above a held file or place
    /// (the breadcrumbs), and a browsed folder and what lies directly in it.
    List,
    /// A folder's listing (`read_dir`, `browse_dir`, a flat watch): inside a place, the folder of a file the reader
    /// opened, or a folder they browsed.
    Folder,
    /// Replace a file: one the reader opened or chose a name for, or one inside a folder they picked or Marxy's own.
    Write,
    /// Make a file that is not there: as `Write`, or a new name beside a file the reader opened (Fork). The name is
    /// judged, never what a link at it leads to.
    Create,
    /// The first bytes of a file for the explorer's read on rest (`read_rest`): what `Read` holds, plus a file directly in
    /// a folder the reader browsed. Only that command asks it, so a browsed folder never feeds the readers, search, a tree
    /// watch or a write.
    Rest,
}

/// Where the reader may read: every place.
fn read_places(set: &OpenedSet) -> impl Iterator<Item = &Folder> {
    set.folders
        .iter()
        .chain(&set.roots)
        .chain(&set.picked)
        .chain(&set.app)
}

/// Where the reader may write: a folder picked in the picker, and Marxy's own.
fn write_places(set: &OpenedSet) -> impl Iterator<Item = &Folder> {
    set.picked.iter().chain(&set.app)
}

/// The folder a repository probe asks about: `<dir>/.git` or `<dir>/.git/HEAD`.
fn git_probe(path: &Path) -> Option<&Path> {
    let name = path.file_name()?.to_str()?;
    let parent = path.parent()?;
    if name == ".git" {
        return Some(parent);
    }
    let in_git = parent.file_name().and_then(|n| n.to_str()) == Some(".git");
    (name.eq_ignore_ascii_case("head") && in_git).then(|| parent.parent())?
}

/// The held files and places, as keys, kept in step with the set so a check looks a path up instead of listing every
/// key again. A path is "under" a place when one of its ancestors (itself included) is a place key, and a folder is
/// "above" a held key when it is one of that key's ancestors: both are the answers `starts_with` gave, as one lookup per
/// ancestor. Keys are spelled (`spelling`), so they carry no `.`, no trailing separator and one case on Windows.
#[derive(Debug, Default)]
pub(crate) struct KeyIndex {
    files: HashSet<PathBuf>,
    /// The folder of each file key: a file's folder is listable and a new name beside the file is creatable.
    file_parents: HashSet<PathBuf>,
    above_files: HashSet<PathBuf>,
    read: HashSet<PathBuf>,
    above_read: HashSet<PathBuf>,
    write: HashSet<PathBuf>,
    /// Folders the reader browsed in the explorer (`mark_browsed`): flat, so only the folder itself and what lies
    /// directly in it, never below.
    browsed: HashSet<PathBuf>,
}

/// Every ancestor of `key`, itself included, into `into`. It stops at the first one already there: its own ancestors
/// were added with it.
fn add_ancestors(into: &mut HashSet<PathBuf>, key: &Path) {
    for a in key.ancestors() {
        if !into.insert(a.to_path_buf()) {
            break;
        }
    }
}

fn under(set: &HashSet<PathBuf>, path: &Path) -> bool {
    path.ancestors().any(|a| {
        probe();
        set.contains(a)
    })
}

impl KeyIndex {
    fn add_file(&mut self, key: PathBuf) {
        if let Some(parent) = key.parent() {
            self.file_parents.insert(parent.to_path_buf());
        }
        add_ancestors(&mut self.above_files, &key);
        self.files.insert(key);
    }

    fn set_places(&mut self, read: HashSet<PathBuf>, write: HashSet<PathBuf>) {
        self.above_read.clear();
        for key in &read {
            add_ancestors(&mut self.above_read, key);
        }
        self.read = read;
        self.write = write;
        #[cfg(test)]
        REBUILDS.with(|c| c.set(c.get() + 1));
    }

    fn has_file(&self, path: &Path) -> bool {
        probe();
        self.files.contains(path)
    }

    fn has_parent(&self, dir: &Path) -> bool {
        probe();
        self.file_parents.contains(dir)
    }

    fn above(&self, dir: &Path) -> bool {
        probe();
        self.above_files.contains(dir) || self.above_read.contains(dir)
    }

    fn add_browsed(&mut self, key: PathBuf) {
        self.browsed.insert(key);
    }

    fn is_browsed(&self, dir: &Path) -> bool {
        probe();
        self.browsed.contains(dir)
    }

    /// Whether `path` lies directly in a browsed folder: one level, never two.
    fn in_browsed(&self, path: &Path) -> bool {
        path.parent().is_some_and(|dir| self.is_browsed(dir))
    }
}

#[cfg(test)]
thread_local! {
    /// Hash lookups a judgement made, and place-key rebuilds: what the tests count instead of a clock.
    pub(crate) static PROBES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
    pub(crate) static REBUILDS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

#[inline]
fn probe() {
    #[cfg(test)]
    PROBES.with(|c| c.set(c.get() + 1));
}

#[derive(Debug, PartialEq, Eq)]
enum Judged {
    Held,
    /// Only as a repository probe of this folder (a key): held if no repository lies nearer (`nearest_repository`).
    Probe(PathBuf),
    Outside,
}

fn judge(path: &Path, k: &KeyIndex, need: Need) -> Judged {
    judge_with(path, k, need, true)
}

/// `judge`, with or without the folders the reader browsed. A browsed folder is listed (`Folder`), it and what lies
/// directly in it answer for their facts (`List`), and a file directly in it is read on rest (`Rest`); nothing else, and
/// never a write.
fn judge_with(path: &Path, k: &KeyIndex, need: Need, browse: bool) -> Judged {
    let is_file = k.has_file(path);
    let inside = is_file || under(&k.read, path);
    let beside = || path.parent().is_some_and(|dir| k.has_parent(dir));
    let held = match need {
        Need::Read => inside,
        Need::List => {
            inside || k.above(path) || (browse && (k.is_browsed(path) || k.in_browsed(path)))
        }
        Need::Folder => inside || k.has_parent(path) || (browse && k.is_browsed(path)),
        Need::Write => is_file || under(&k.write, path),
        Need::Create => is_file || under(&k.write, path) || beside(),
        Need::Rest => inside || (browse && k.in_browsed(path)),
    };
    if held {
        return Judged::Held;
    }
    match (need, git_probe(path)) {
        (Need::Read | Need::List, Some(dir)) if k.above(dir) => Judged::Probe(dir.to_path_buf()),
        _ => Judged::Outside,
    }
}

impl OpenedSet {
    /// Rebuilds the place keys after the folder lists changed; folders are few, so this is cheap.
    pub(crate) fn reindex_places(&mut self) {
        let spelled = |places: &mut dyn Iterator<Item = &Folder>| -> HashSet<PathBuf> {
            places.flat_map(|f| f.spellings.iter().cloned()).collect()
        };
        let canonical = |places: &mut dyn Iterator<Item = &Folder>| -> HashSet<PathBuf> {
            places.filter_map(|f| spelling(&f.canonical)).collect()
        };
        let (sr, sw) = (
            spelled(&mut read_places(self)),
            spelled(&mut write_places(self)),
        );
        let (cr, cw) = (
            canonical(&mut read_places(self)),
            canonical(&mut write_places(self)),
        );
        self.spelled.set_places(sr, sw);
        self.canonical.set_places(cr, cw);
    }

    /// A file the page opened, by the spelling it was named with: held by that spelling alone until it has a canonical
    /// form.
    pub(crate) fn add_file_spelling(&mut self, spelled: PathBuf) {
        if self.file_spellings.insert(spelled.clone()) {
            self.spelled.add_file(spelled);
        }
    }

    /// A file's canonical key, for `files` gaining `plain_canonical`.
    pub(crate) fn add_file_canonical(&mut self, plain_canonical: &Path) {
        if let Some(key) = spelling(plain_canonical) {
            self.canonical.add_file(key);
        }
    }

    fn judge_canonical(&self, canonical: &Path, need: Need) -> Judged {
        match spelling(canonical) {
            Some(key) => judge(&key, &self.canonical, need),
            None => Judged::Outside,
        }
    }

    fn holds_canonical(&self, canonical: &Path, need: Need) -> bool {
        self.judge_canonical(canonical, need) == Judged::Held
    }

    /// A folder the reader browsed, as they named it and canonical: judged by both, as a place is.
    pub(crate) fn add_browsed(&mut self, raw: &Path, canonical: &Path) {
        let plain_canonical = plain(canonical);
        for key in [spelling(raw), spelling(&plain_canonical)]
            .into_iter()
            .flatten()
        {
            self.spelled.add_browsed(key);
        }
        if let Some(key) = spelling(&plain_canonical) {
            self.canonical.add_browsed(key);
        }
    }

    /// Whether `canonical` is held for `need` only because a folder was browsed.
    fn browsed_only_canonical(&self, canonical: &Path, need: Need) -> bool {
        let Some(key) = spelling(&plain(canonical)) else {
            return false;
        };
        judge_with(&key, &self.canonical, need, true) == Judged::Held
            && judge_with(&key, &self.canonical, need, false) != Judged::Held
    }

    /// The canonical folders a probe may climb from: each held file's folder and each place.
    fn starts(&self) -> Vec<PathBuf> {
        let files = self
            .files
            .iter()
            .filter_map(|f| f.parent().map(Path::to_path_buf));
        files
            .chain(read_places(self).map(|f| f.canonical.clone()))
            .collect()
    }

    pub fn add_root(&mut self, raw: &Path, canonical: PathBuf) {
        push_folder(&mut self.roots, raw, canonical);
        self.reindex_places();
    }

    /// A root only the index holds: `drop_root` ends it.
    pub fn add_index_root(&mut self, raw: &Path, canonical: PathBuf) {
        push_folder(&mut self.roots, raw, canonical);
        self.reindex_places();
    }

    /// A root the reader chose for something besides the index: `drop_root` leaves it.
    pub fn keep_root(&mut self, canonical: &Path) {
        self.roots_kept.insert(canonical.to_path_buf());
    }

    pub fn add_app_folder(&mut self, raw: &Path, canonical: PathBuf) {
        push_folder(&mut self.app, raw, canonical);
        self.reindex_places();
    }

    pub fn add_picked_folder(&mut self, raw: &Path, canonical: PathBuf) {
        push_folder(&mut self.picked, raw, canonical);
        self.reindex_places();
    }
}

/// Whether `dir` (a key) is the nearest repository above some place the probe climbs from: no folder between holds a
/// `.git`. A probe stops at the first repository it meets, as the index's own search does, so nothing further up is read.
fn nearest_repository(starts: &[PathBuf], dir: &Path) -> bool {
    starts.iter().any(|start| {
        for folder in start.ancestors() {
            if spelling(folder).as_deref() == Some(dir) {
                return true;
            }
            if folder.join(".git").exists() {
                return false;
            }
        }
        false
    })
}

/// `raw`'s canonical form for `need`. A write may name a file that is not there yet: its folder is canonical and its
/// name kept. A create judges the name itself, so a link at it is never followed out of the place.
fn resolved(raw: &Path, need: Need) -> Result<PathBuf, Refusal> {
    let beside = || -> Result<PathBuf, Refusal> {
        let (Some(parent), Some(name)) = (raw.parent(), raw.file_name()) else {
            return Err(Refusal::Outside);
        };
        Ok(canonical(parent)?.join(name))
    };
    match need {
        Need::Read | Need::List | Need::Folder | Need::Rest => canonical(raw),
        Need::Create => beside(),
        Need::Write => match canonical(raw) {
            Err(Refusal::NotFound) => beside(),
            other => other,
        },
    }
}

/// The canonical path of `raw` when `set` holds it for `need`, else a typed refusal (`outside`); a path in scope that is
/// not there is `not-found`.
pub fn check(set: &RwLock<OpenedSet>, raw: &str, need: Need) -> Result<PathBuf, ShellError> {
    crate::commands::fs::absolute(raw)?;
    let path = Path::new(raw);
    let spelled = spelling(path).ok_or_else(|| ShellError::outside(raw))?;
    if !held(set, |s| {
        judge(&spelled, &s.spelled, need) != Judged::Outside
    }) {
        return Err(ShellError::outside(raw));
    }
    let canonical = match resolved(path, need) {
        Ok(c) => c,
        Err(Refusal::NotFound) => {
            return Err(ShellError::not_found(
                raw,
                format!("{raw}: no such file or folder"),
            ))
        }
        Err(Refusal::Io(e)) => return Err(ShellError::io(raw, e)),
        Err(Refusal::Outside) => return Err(ShellError::outside(raw)),
    };
    // `starts` is only the probe's input, so it is listed only for a probe, under the same lock as the judgement.
    let (judged, starts) = match set.read() {
        Ok(s) => {
            let judged = s.judge_canonical(&canonical, need);
            let starts = if matches!(judged, Judged::Probe(_)) {
                s.starts()
            } else {
                Vec::new()
            };
            (judged, starts)
        }
        Err(_) => (Judged::Outside, Vec::new()),
    };
    // The probe's disk look runs outside the lock: a stalled share must not hold it.
    match judged {
        Judged::Held => Ok(canonical),
        Judged::Probe(dir) if nearest_repository(&starts, &dir) => Ok(canonical),
        _ => Err(ShellError::outside(raw)),
    }
}

/// Makes the folder a write at `raw` goes into when it is missing and lies in one of Marxy's own (the reader's looks are
/// kept in a folder of the config folder that nothing made). Any other missing folder is left missing, and the write's own
/// check refuses it. Judged by spelling before the disk is asked, then by where the nearest folder that is there really is,
/// so a link out of Marxy's folder makes nothing on its far side.
pub fn make_own_folder(set: &RwLock<OpenedSet>, raw: &str) -> Result<(), ShellError> {
    let Some(folder) = Path::new(raw).parent() else {
        return Ok(());
    };
    let own = |path: &Path| {
        spelling(path).is_some_and(|key| {
            held(set, |s| {
                s.app.iter().any(|f| {
                    f.spellings.iter().any(|dir| key.starts_with(dir))
                        || spelling(&f.canonical).is_some_and(|dir| key.starts_with(dir))
                })
            })
        })
    };
    if !own(folder) || folder.is_dir() {
        return Ok(());
    }
    let there = folder.ancestors().find_map(|a| canonical(a).ok());
    if !there.is_some_and(|dir| own(&plain(&dir))) {
        return Ok(());
    }
    std::fs::create_dir_all(folder).map_err(|e| ShellError::io(raw, format!("{raw}: {e}")))
}

/// `check` against the session's set.
pub fn admit(raw: &str, need: Need) -> Result<PathBuf, ShellError> {
    check(opened(), raw, need)
}

/// Whether `canonical`, as the canonical judgement spells it, is held for `need`: no disk is asked. For a caller that
/// has already made sure what it opens is that very path, as content search does; a repository probe is not held.
pub fn holds(set: &RwLock<OpenedSet>, canonical: &Path, need: Need) -> bool {
    held(set, |s| s.holds_canonical(canonical, need))
}

/// Whether `canonical` (a path `check` admitted) is held for `need` only because the reader browsed a folder: the flat
/// watch asks it, since a browsed folder on a network volume is never watched.
pub fn browsed_only(set: &RwLock<OpenedSet>, canonical: &Path, need: Need) -> bool {
    held(set, |s| s.browsed_only_canonical(canonical, need))
}

/// Records a folder the reader went to in the explorer, for its listing, its entries' facts and the read on rest of a
/// file directly in it (`Need::Rest`). Flat, so going into `C:\` reaches no file below its own. A relative path is refused
/// and so is a share named by its server (`\\server\share`), refused by its spelling before any disk is asked, since
/// looking a share's name up answers with the reader's credentials; a drive's or a volume's root is browsable, though it may
/// never be a place. Kept in memory only: the page marks again what its restored tabs show.
pub fn browse(set: &RwLock<OpenedSet>, raw: &str) -> Result<PathBuf, ShellError> {
    crate::commands::fs::absolute(raw)?;
    let path = Path::new(raw);
    if spelling(path).is_none() || names_a_share(path) {
        return Err(ShellError::outside(raw));
    }
    let c = match canonical(path) {
        Ok(c) => c,
        Err(Refusal::NotFound) => {
            return Err(ShellError::not_found(raw, format!("{raw}: no such folder")))
        }
        Err(Refusal::Io(e)) => return Err(ShellError::io(raw, e)),
        Err(Refusal::Outside) => return Err(ShellError::outside(raw)),
    };
    if !c.is_dir() {
        return Err(ShellError::invalid(raw, format!("{raw}: not a folder")));
    }
    if let Ok(mut set) = set.write() {
        set.add_browsed(path, &c);
    }
    Ok(c)
}

/// Whether `path` is spelled through a network share's name (`\\server\share\...`, long form too). A mapped drive letter is
/// a volume of this computer, as the reader named it.
pub(crate) fn names_a_share(path: &Path) -> bool {
    use std::path::{Component, Prefix};
    matches!(
        path.components().next(),
        Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::UNC(..) | Prefix::VerbatimUNC(..))
    )
}

/// Whether `raw` lies on a share named by its server from which nothing has been opened yet. By spelling alone, so no
/// server is asked. A document's link can name any server, and looking its name up signs in to it as the reader, so under
/// Lockdown the page may not be the first to name one: the launch, a drop and the system's picker still may.
///
/// A share has more names than `\\server\share`: `\\.\UNC\...`, `\\?\unc\...` and `\\?\GLOBALROOT\Device\Mup\...` reach one
/// too, and so does `\??\UNC\...`, which Rust reads as no prefix at all and hands to Windows as it is. The list is the
/// system's, not ours. So on Windows a path is known to be this computer's only by a drive letter, and any other that
/// `spelling` has no answer for counts as a new share.
pub(crate) fn on_a_new_share(set: &RwLock<OpenedSet>, raw: &str) -> bool {
    use std::path::{Component, Prefix};
    let path = Path::new(raw);
    let Some(key) = spelling(path) else {
        let on_a_drive = matches!(
            path.components().next(),
            Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
        );
        return cfg!(windows) && !on_a_drive;
    };
    if !names_a_share(&key) {
        return false;
    }
    let share = key.ancestors().last().unwrap_or(&key);
    !held(set, |s| s.spelled.above(share))
}

/// Where `file`, opened from the canonical path `path`, is open, asked of the handle: on Windows the handle names its
/// own path; on Unix the path is resolved again and must be the file the handle is open on, by device and inode. None
/// when the handle cannot say. Every handle judgement starts here.
fn handle_on(file: &File, path: &Path) -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let _ = path;
        final_path(file)
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        let opened = file.metadata().ok()?;
        let again = dunce::canonicalize(path).ok()?;
        let named = std::fs::metadata(&again).ok()?;
        (named.dev() == opened.dev() && named.ino() == opened.ino()).then_some(again)
    }
    #[cfg(not(any(windows, unix)))]
    {
        let _ = file;
        Some(path.to_path_buf())
    }
}

/// Whether two paths name one place, compared as the set compares keys. A path with no spelling (not UTF-8, say) is the
/// same as nothing, itself included: the set could never have held it.
fn same_place(a: &Path, b: &Path) -> bool {
    let key = |p: &Path| spelling(&plain(p));
    key(a).is_some_and(|k| key(b).as_ref() == Some(&k))
}

/// Whether `file` is open on `canonical`, the path a judgement admitted, and the set still admits where it is open by
/// `judge`.
pub(crate) fn handle_judged(
    set: &RwLock<OpenedSet>,
    file: &File,
    canonical: &Path,
    judge: impl FnOnce(&OpenedSet, &Path) -> bool,
) -> bool {
    handle_on(file, canonical)
        .is_some_and(|on| same_place(&on, canonical) && held(set, |s| judge(s, &on)))
}

/// Whether `file`, opened from `canonical` (the path `check` judged), is open on that very file and the set still admits
/// it for `need`: a link swapped in between the check and the open would have led the open elsewhere, and a place let go
/// of meanwhile no longer answers. A repository probe still admits it: the handle is on the very probe `check` walked to
/// the nearest repository, and only the place it probes from must still be held.
pub fn handle_in(set: &RwLock<OpenedSet>, file: &File, canonical: &Path, need: Need) -> bool {
    handle_judged(set, file, canonical, |s, on| {
        s.judge_canonical(on, need) != Judged::Outside
    })
}

/// Whether `file` is open on `canonical`, the path `check` judged: a link swapped in at the path, or onto a folder above
/// it, between the check and the open would have led the open elsewhere. It asks nothing of the set, so it also holds for
/// a repository probe, which `check` admits by more than the set, and for a database's companions beside a held file.
pub fn handle_is(file: &File, canonical: &Path) -> bool {
    handle_on(file, canonical).is_some_and(|on| same_place(&on, canonical))
}

/// Opens a file or folder for reading so that, on Windows, it cannot be renamed, deleted or replaced while the handle is
/// open (no delete sharing), and neither can a folder above it: what `handle_is` judged of it stays true until it is
/// dropped. Elsewhere it is an ordinary open that does not block on a pipe, judged once.
pub fn open_held(path: &Path) -> std::io::Result<File> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_SHARE_READ_WRITE: u32 = 0x1 | 0x2;
        const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
        File::options()
            .read(true)
            .share_mode(FILE_SHARE_READ_WRITE)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
            .open(path)
    }
    #[cfg(not(windows))]
    {
        open_unblocked(path)
    }
}

/// Opens `path` to read without waiting on it: a FIFO swapped in for a file would hold the open until a writer came
/// (Unix). Every caller then checks the handle is a regular file.
pub fn open_unblocked(path: &Path) -> std::io::Result<File> {
    let mut options = File::options();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NONBLOCK);
    }
    options.open(path)
}

/// The path of the file a handle is open on, as the canonicalisation spells it.
#[cfg(windows)]
pub(crate) fn final_path(file: &File) -> Option<PathBuf> {
    use std::ffi::{c_void, OsString};
    use std::os::windows::ffi::OsStringExt;
    use std::os::windows::io::AsRawHandle;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetFinalPathNameByHandleW(
            file: *mut c_void,
            path: *mut u16,
            len: u32,
            flags: u32,
        ) -> u32;
    }
    let mut buf = vec![0u16; 512];
    loop {
        // SAFETY: the handle is open for as long as `file` is, and `buf` holds `buf.len()` u16s.
        let n = unsafe {
            GetFinalPathNameByHandleW(file.as_raw_handle(), buf.as_mut_ptr(), buf.len() as u32, 0)
        } as usize;
        if n == 0 {
            return None;
        }
        if n < buf.len() {
            let path = PathBuf::from(OsString::from_wide(&buf[..n]));
            return Some(dunce::simplified(&path).to_path_buf());
        }
        buf.resize(n + 1, 0);
    }
}

/// Opens a file or folder only to ask the handle where it is and what it is. On Windows it asks for its attributes alone,
/// so a file another program holds without sharing still answers, as a stat by name would.
pub fn open_for_stat(path: &Path) -> std::io::Result<File> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_READ_ATTRIBUTES: u32 = 0x80;
        const FILE_SHARE_ALL: u32 = 0x1 | 0x2 | 0x4;
        const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
        File::options()
            .access_mode(FILE_READ_ATTRIBUTES)
            .share_mode(FILE_SHARE_ALL)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
            .open(path)
    }
    #[cfg(not(windows))]
    {
        open_unblocked(path)
    }
}

/// A write's folder, open for as long as the write runs. Dropping it lets the folder go.
#[derive(Debug)]
pub struct ParentHold {
    _folder: File,
}

/// Opens the folder `target` (a checked, canonical path) is written into and judges the file's place by that handle:
/// a junction or link swapped onto the folder after `check` is refused. On Windows the folder is opened without delete
/// sharing, so neither it nor a folder above it can be renamed or replaced until the write is done; on Unix the handle is
/// judged once, before the write stages.
pub fn hold_parent(
    set: &RwLock<OpenedSet>,
    target: &Path,
    need: Need,
) -> Result<ParentHold, ShellError> {
    let shown = target.to_string_lossy().into_owned();
    let (Some(parent), Some(name)) = (target.parent(), target.file_name()) else {
        return Err(ShellError::outside(shown));
    };
    #[cfg(windows)]
    let (folder, at) = {
        let folder = open_held(parent).map_err(|e| ShellError::io(&shown, e.to_string()))?;
        let at = final_path(&folder).ok_or_else(|| ShellError::outside(&shown))?;
        (folder, at)
    };
    #[cfg(not(windows))]
    let (folder, at) = {
        let folder = File::open(parent).map_err(|e| ShellError::io(&shown, e.to_string()))?;
        let at = dunce::canonicalize(parent).map_err(|e| ShellError::io(&shown, e.to_string()))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            let (Ok(opened), Ok(named)) = (folder.metadata(), std::fs::metadata(&at)) else {
                return Err(ShellError::outside(shown));
            };
            if opened.dev() != named.dev() || opened.ino() != named.ino() {
                return Err(ShellError::outside(shown));
            }
        }
        (folder, at)
    };
    if held(set, |s| s.holds_canonical(&at.join(name), need)) {
        Ok(ParentHold { _folder: folder })
    } else {
        Err(ShellError::outside(shown))
    }
}

/// Records a file the reader opened. Its spelling is kept even when it is not there (a document from the layout that was
/// deleted), so its read says `not-found` rather than `outside`; a file not there yet is held by its folder's canonical
/// path and its name, which is how a Save as names its destination.
pub fn open_file(set: &RwLock<OpenedSet>, raw: &str) -> Option<PathBuf> {
    let path = Path::new(raw);
    let spelled = spelling(path)?;
    let canonical = resolved(path, Need::Write).ok();
    if let Ok(mut set) = set.write() {
        set.add_file_spelling(spelled);
        if let Some(c) = &canonical {
            set.add_file(path, c.clone());
        }
    }
    canonical
}

/// An existing folder that may be a place: never a drive's or a share's root.
fn place(raw: &str) -> Result<PathBuf, ShellError> {
    crate::commands::fs::absolute(raw)?;
    let c = canonical(Path::new(raw)).map_err(|_| ShellError::outside(raw))?;
    if !c.is_dir() || c.parent().is_none() {
        return Err(ShellError::outside(raw));
    }
    Ok(c)
}

/// Records a folder chosen for the index (read only). The home folder may be one (a document saved straight into it is
/// indexed there).
pub fn open_root(set: &RwLock<OpenedSet>, raw: &str) -> Result<PathBuf, ShellError> {
    let c = place(raw)?;
    if let Ok(mut set) = set.write() {
        set.add_root(Path::new(raw), c.clone());
        set.keep_root(&c);
    }
    Ok(c)
}

/// As `open_root`, for a folder the index holds: `drop_root` ends it unless something else chose it too.
pub fn open_index_root(set: &RwLock<OpenedSet>, raw: &str) -> Result<PathBuf, ShellError> {
    let c = place(raw)?;
    if let Ok(mut set) = set.write() {
        set.add_index_root(Path::new(raw), c.clone());
    }
    Ok(c)
}

/// The index let go of a folder it held as a root: the path commands stop answering for it. A folder the reader also
/// opened, picked or scoped for a document stays in scope by those records. By spelling alone (each root keeps the name it
/// was given and its canonical one): the disk has nothing to say about what the set holds, and a path it does not hold may
/// be on a server nobody opened anything from.
pub fn drop_root(set: &RwLock<OpenedSet>, raw: &str) {
    let Some(spelled) = spelling(Path::new(raw)) else {
        return;
    };
    if let Ok(mut set) = set.write() {
        let OpenedSet {
            roots, roots_kept, ..
        } = &mut *set;
        roots.retain(|f| roots_kept.contains(&f.canonical) || !f.spellings.contains(&spelled));
        set.reindex_places();
    }
}

/// Records a folder the reader picked in the picker: read and written.
pub fn open_picked_folder(set: &RwLock<OpenedSet>, raw: &str) -> Result<PathBuf, ShellError> {
    let c = place(raw)?;
    if let Ok(mut set) = set.write() {
        set.add_picked_folder(Path::new(raw), c.clone());
    }
    Ok(c)
}

/// Records one of Marxy's own folders (data, config); one that does not canonicalise is held by its spelling alone.
pub fn open_app_folder(set: &RwLock<OpenedSet>, path: &Path) {
    let c = dunce::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    if let Ok(mut set) = set.write() {
        set.add_app_folder(path, c);
    }
}

/// The reader opened `path` (a file), or chose it as a folder for the index (`root`). The page calls it before it reads
/// what it opens: a link followed, a document from history or the restored layout, Compare's other side. For a file the
/// answer is the path it resolved to, each name as the disk spells it: the page files what it keeps under one spelling.
#[tauri::command]
pub async fn mark_opened(
    lockdown: tauri::State<'_, Lockdown>,
    path: String,
    root: Option<bool>,
    indexed: Option<bool>,
) -> Result<Option<String>, ShellError> {
    crate::commands::fs::absolute(&path)?;
    if on_a_new_share(opened(), &path) {
        lockdown.check(Reach::Share)?;
    }
    let shown = path.clone();
    crate::commands::fs::off_main(move || {
        if indexed.unwrap_or(false) {
            open_index_root(opened(), &path).map(|_| None)
        } else if root.unwrap_or(false) {
            open_root(opened(), &path).map(|_| None)
        } else {
            Ok(open_file(opened(), &path).and_then(|c| c.to_str().map(String::from)))
        }
    })
    .await
    .map_err(|e| ShellError::io(&shown, e))?
}

/// The index let go of `path`, a folder it held as a root (`mark_opened` with `root`).
#[tauri::command]
pub async fn forget_root(path: String) -> Result<(), ShellError> {
    crate::commands::fs::absolute(&path)?;
    let shown = path.clone();
    crate::commands::fs::off_main(move || drop_root(opened(), &path))
        .await
        .map_err(|e| ShellError::io(&shown, e))
}

#[cfg(test)]
#[path = "scope_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "scope_keys_tests.rs"]
mod key_tests;

#[cfg(test)]
#[path = "scope_browse_tests.rs"]
mod browse_tests;
