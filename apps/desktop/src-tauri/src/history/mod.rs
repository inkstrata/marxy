//! History, read-only: a file's commits and its bytes as a commit had them, read from the repository the file sits in
//! without running anything that repository names.
//!
//! Three reads of `git`, each an argument vector Marxy builds (the repository's text is only ever data, never an
//! argument): `rev-list` (does `HEAD` name a commit, and may this repository be read), `log` with plain placeholders
//! (the file's commits) and `cat-file --batch` (one blob). Nothing else is run: no `-p`, `diff`, `status`, `checkout`,
//! no `%G` placeholder, no `--textconv` or `--filters`, because those start the programs a repository's settings and
//! attributes name, and for the driver settings among them no override can be written ahead of time.
//!
//! What keeps the three reads quiet:
//! - the child's environment is built from an empty one, so no `GIT_*` variable of the shell that started Marxy reaches
//!   it, with `GIT_NO_LAZY_FETCH=1` and `GIT_ALLOW_PROTOCOL=none` (in a partial clone a read of an old file would
//!   otherwise fetch it, over the network, and run the program `remote.<name>.uploadpack` names, or a remote that is
//!   itself a command; with the two set, git says the object is missing and History says the version is not on this
//!   computer), no system or user settings, and a home folder that is empty;
//! - `log` is forced to `--no-show-signature`, with `log.showSignature` and the four signature programs overridden,
//!   because a repository that sets `log.showSignature=true` makes `log` spawn the PGP, SSH and x509 programs it names;
//! - `git` is found by file test, never through a shell and never `/usr/bin/git` on macOS (a stub there starts an
//!   installer); `safe.directory` is never overridden, so a repository another account owns is refused as git refuses it;
//! - a `.git` file is followed only when the folder it names points back, and a `.git` folder that names another
//!   repository's folder (`commondir`) is refused;
//! - a network path (UNC) is refused where Marxy can see it and neutralised where only git would: the file's own path,
//!   the repository's alternates and every `include` path in its settings are read as data before git runs (a UNC one
//!   refuses the repository), and the mailmap, which git reads on every `log`, is switched off;
//! - `log` is pinned to UTF-8 output (`i18n.logOutputEncoding` is the repository's to set), so what it prints can be read.
//!
//! A `.git/info/grafts` file rewrites the history git shows whatever `GIT_NO_REPLACE_OBJECTS` says, so a repository with
//! one is refused (read as data, like the alternates). A `.git/shallow` file only cuts the history short, so the list is
//! shown and says it is shallow. A file's renames are followed: each commit's path comes from the log (`--follow
//! --name-only`), and a version is read at that path.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::sync::OnceLock;
use std::time::Duration;

use serde::Serialize;

#[cfg(test)]
mod tests;

/// The most commits listed; `more` says there were others.
pub const MAX_COMMITS: usize = 200;
/// The largest version read; a larger one is refused, not cut.
pub const MAX_BLOB_BYTES: usize = 64 * 1024 * 1024;
/// How long one git call may take before it is killed.
const TIME_LIMIT: Duration = Duration::from_secs(20);
/// The most stderr kept.
const MAX_STDERR_BYTES: usize = 64 * 1024;

/// One commit that touched the file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Commit {
    pub sha: String,
    /// Author time, seconds since the epoch.
    pub time: i64,
    pub author: String,
    pub subject: String,
    /// The file's path in this commit (it differs from the open file's where the file was renamed); never sent to the page.
    #[serde(skip)]
    pub path: String,
}

/// Why a repository was not read.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Refusal {
    /// A network path: git over a share would run what the share's owner placed there.
    Unc,
    /// A `.git` file that does not name a folder that names it back: another repository's past would be shown as this one's.
    Gitfile,
    /// Git calls the repository another account's (`safe.directory`); never overridden.
    Ownership,
    /// Settings with an `include`, or borrowed objects (`alternates`): what they name is not followed or checked.
    Includes,
    /// A `.git/info/grafts` file: it rewrites which commits have which parents, whatever Marxy tells git.
    Grafts,
    /// Anything else git said, its first line.
    Unreadable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum HistoryLog {
    /// The commits that touched the file, newest first.
    Commits {
        commits: Vec<Commit>,
        more: bool,
        /// The repository is shallow: older commits were never fetched, and the list ends where they would begin.
        shallow: bool,
    },
    /// Another read of the log began, and this one was dropped; the page ignores it.
    Superseded,
    /// A repository, and no commit touched the file (it is new, untracked or ignored), or the repository has no commit.
    None,
    NotRepository,
    /// There is no `git` on this computer.
    NoGit,
    Refused {
        why: Refusal,
        detail: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HistoryRead {
    Bytes(Vec<u8>),
    /// The commit does not hold the file, or holds something that is not a file.
    NotThere,
    /// The object is not on this computer (a partial clone left it behind): never fetched.
    NotHere,
    TooLarge(u64),
    NoGit,
    Refused {
        why: Refusal,
        detail: String,
    },
}

// ---- finding git ------------------------------------------------------------------------------------------------

/// Where `git` may be, in order, for a platform: from the directories of `PATH` and the places each platform installs it.
/// Never `/usr/bin/git` on macOS: without the command-line tools it is a stub that offers to install them.
pub fn git_candidates(
    macos: bool,
    windows: bool,
    path: &str,
    env: &dyn Fn(&str) -> Option<String>,
) -> Vec<PathBuf> {
    let sep = if windows { ';' } else { ':' };
    let name = if windows { "git.exe" } else { "git" };
    let mut out: Vec<PathBuf> = Vec::new();
    if windows {
        for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] {
            if let Some(base) = env(var).filter(|b| !b.is_empty()) {
                out.push(PathBuf::from(&base).join("Git").join("cmd").join(name));
            }
        }
        if let Some(base) = env("LOCALAPPDATA").filter(|b| !b.is_empty()) {
            out.push(
                PathBuf::from(&base)
                    .join("Programs")
                    .join("Git")
                    .join("cmd")
                    .join(name),
            );
        }
    }
    for dir in path.split(sep).filter(|d| !d.is_empty()) {
        let at = Path::new(dir).join(name);
        if !windows && !macos || !is_macos_stub(&at, macos) {
            out.push(at);
        }
    }
    if macos {
        for fixed in [
            "/opt/homebrew/bin/git",
            "/usr/local/bin/git",
            "/Library/Developer/CommandLineTools/usr/bin/git",
            "/Applications/Xcode.app/Contents/Developer/usr/bin/git",
        ] {
            out.push(PathBuf::from(fixed));
        }
    } else if !windows {
        out.push(PathBuf::from("/usr/bin/git"));
        out.push(PathBuf::from("/usr/local/bin/git"));
        out.push(PathBuf::from("/bin/git"));
    }
    out.retain(|c| !is_macos_stub(c, macos));
    let mut seen: Vec<PathBuf> = Vec::new();
    out.retain(|c| {
        let new = !seen.contains(c);
        if new {
            seen.push(c.clone());
        }
        new
    });
    out
}

fn is_macos_stub(at: &Path, macos: bool) -> bool {
    macos && at == Path::new("/usr/bin/git")
}

/// The first candidate that is a file, found once.
pub fn find_git() -> Option<&'static Path> {
    static GIT: OnceLock<Option<PathBuf>> = OnceLock::new();
    GIT.get_or_init(|| {
        let path = std::env::var("PATH").unwrap_or_default();
        git_candidates(cfg!(target_os = "macos"), cfg!(windows), &path, &|k| {
            std::env::var(k).ok()
        })
        .into_iter()
        .find(|c| c.is_file())
        .map(|c| real_git(&c))
    })
    .as_deref()
}

/// Git for Windows' `cmd\git.exe` only starts the real `mingw64\bin\git.exe` and waits for it, so ending it (a time limit)
/// would leave the real one running: the real one is named instead when it is there.
pub fn real_git(found: &Path) -> PathBuf {
    let in_cmd = found
        .parent()
        .and_then(|p| p.file_name())
        .is_some_and(|n| n.eq_ignore_ascii_case("cmd"));
    if let (true, Some(root)) = (in_cmd, found.parent().and_then(Path::parent)) {
        for sub in [["mingw64", "bin"], ["mingw32", "bin"]] {
            let real = root.join(sub[0]).join(sub[1]).join("git.exe");
            if real.is_file() {
                return real;
            }
        }
    }
    found.to_path_buf()
}

/// Ends git and whatever it started: on Windows the whole tree, elsewhere the process.
fn end(child: &mut std::process::Child) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // by its absolute path from the Windows folder, never found through the app's folder or PATH
        let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
        let _ = Command::new(Path::new(&root).join("System32").join("taskkill.exe"))
            .args(["/F", "/T", "/PID", &child.id().to_string()])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(0x0800_0000)
            .status();
    }
    let _ = child.kill();
}

/// A folder that is always empty, for git's home, its config home and its hooks: made once, never written into.
fn empty_dir() -> Option<PathBuf> {
    static DIR: OnceLock<Option<PathBuf>> = OnceLock::new();
    DIR.get_or_init(|| {
        let dir = std::env::temp_dir().join("marxy-git-empty");
        std::fs::create_dir_all(&dir).ok()?;
        Some(dir)
    })
    .clone()
}

// ---- the command ------------------------------------------------------------------------------------------------

/// The child's whole environment. Built from nothing: only what is named here exists for git.
pub fn git_env(
    git: &Path,
    windows: bool,
    system_root: Option<&str>,
    empty: &Path,
) -> Vec<(String, String)> {
    let mut env: Vec<(String, String)> = Vec::new();
    let mut put = |k: &str, v: String| env.push((k.to_string(), v));
    put(
        "PATH",
        git.parent()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_default(),
    );
    if windows {
        if let Some(root) = system_root {
            put("SYSTEMROOT", root.to_string());
        }
    }
    put("HOME", empty.to_string_lossy().into_owned());
    put("XDG_CONFIG_HOME", empty.to_string_lossy().into_owned());
    put("GIT_CONFIG_NOSYSTEM", "1".into());
    put(
        "GIT_CONFIG_GLOBAL",
        if windows { "NUL" } else { "/dev/null" }.into(),
    );
    put("GIT_ATTR_NOSYSTEM", "1".into());
    put("GIT_TERMINAL_PROMPT", "0".into());
    put("GIT_PAGER", "cat".into());
    put("GIT_NO_REPLACE_OBJECTS", "1".into());
    put("GIT_OPTIONAL_LOCKS", "0".into());
    // A partial clone reads an old file by fetching it: from the network, and through the program the repository names.
    put("GIT_NO_LAZY_FETCH", "1".into());
    put("GIT_ALLOW_PROTOCOL", "none".into());
    env
}

/// The options before the subcommand, every one fixed here: the repository's own text is never an argument.
pub fn global_args(root: &Path, empty: &Path) -> Vec<String> {
    let mut a: Vec<String> = Vec::new();
    for fixed in [
        "--no-pager",
        "--no-optional-locks",
        "--no-replace-objects",
        "--literal-pathspecs",
    ] {
        a.push(fixed.into());
    }
    for (k, v) in [
        ("core.fsmonitor", "false".to_string()),
        ("core.hooksPath", empty.to_string_lossy().into_owned()),
        ("core.pager", "cat".to_string()),
        ("log.showSignature", "false".to_string()),
        // `log` reads the mailmap whatever the placeholders; a repository can name a file on a share
        ("log.mailmap", "false".to_string()),
        ("mailmap.file", String::new()),
        ("mailmap.blob", String::new()),
        // a repository can set log output to UTF-16, which no record would parse from
        ("i18n.logOutputEncoding", "UTF-8".to_string()),
        ("gpg.program", "false".to_string()),
        ("gpg.openpgp.program", "false".to_string()),
        ("gpg.ssh.program", "false".to_string()),
        ("gpg.x509.program", "false".to_string()),
    ] {
        a.push("-c".into());
        a.push(format!("{k}={v}"));
    }
    a.push("-C".into());
    a.push(root.to_string_lossy().into_owned());
    a
}

/// `rev-list`: does `HEAD` name a commit.
pub fn head_args() -> Vec<String> {
    ["rev-list", "--max-count=1", "HEAD"]
        .iter()
        .map(|s| s.to_string())
        .collect()
}

/// `log`: the file's commits, following renames, one record each: the fields (separated by the unit separator) end with a
/// NUL, and `--name-only -z` adds the file's path in that commit, newline first and NUL last.
pub fn log_args(rel: &str, follow: bool) -> Vec<String> {
    let mut a: Vec<String> = [
        "log",
        "--no-show-signature",
        "--no-ext-diff",
        "--no-textconv",
        "--name-only",
        "-z",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    if follow {
        a.push("--follow".into());
    }
    a.push(format!("--max-count={}", MAX_COMMITS + 1));
    a.push("--format=%H%x1f%at%x1f%an%x1f%s".into());
    a.push("HEAD".into());
    a.push("--".into());
    a.push(rel.into());
    a
}

/// `cat-file --batch`: one `<commit>:<path>` line on stdin.
pub fn read_args() -> Vec<String> {
    ["cat-file", "--batch"]
        .iter()
        .map(|s| s.to_string())
        .collect()
}

/// `rev-list` again, after a `missing` answer: does that commit's file name an object this computer does not hold
/// (a partial clone left it behind)? Such objects print as `?<id>`.
pub fn missing_args(commit: &str, rel: &str) -> Vec<String> {
    [
        "rev-list",
        "--objects",
        "--missing=print",
        "--max-count=1",
        commit,
        "--",
        rel,
    ]
    .iter()
    .map(|s| s.to_string())
    .collect()
}

pub struct Ran {
    pub status: Option<i32>,
    pub stdout: Vec<u8>,
    pub stderr: String,
    /// stdout was longer than the cap and was cut there.
    pub capped: bool,
}

/// Runs `git` with `args` after the global ones, in an environment built from nothing, with no shell and no window.
pub fn run(
    git: &Path,
    root: &Path,
    args: &[String],
    stdin: Option<&[u8]>,
    max_stdout: usize,
) -> Result<Ran, String> {
    run_until(git, root, args, stdin, max_stdout, &|| false)
}

/// The text of the error `run_until` gives when `cancelled` said so.
const SUPERSEDED: &str = "superseded";

/// `run`, ended early (git and what it started killed) once `cancelled` says so; checked every 100 ms.
pub fn run_until(
    git: &Path,
    root: &Path,
    args: &[String],
    stdin: Option<&[u8]>,
    max_stdout: usize,
    cancelled: &dyn Fn() -> bool,
) -> Result<Ran, String> {
    if cancelled() {
        return Err(SUPERSEDED.into());
    }
    let empty = empty_dir().ok_or_else(|| "no temporary folder".to_string())?;
    let mut command = Command::new(git);
    command.env_clear();
    for (k, v) in git_env(
        git,
        cfg!(windows),
        std::env::var("SYSTEMROOT").ok().as_deref(),
        &empty,
    ) {
        command.env(k, v);
    }
    command.args(global_args(root, &empty)).args(args);
    command.stdin(if stdin.is_some() {
        Stdio::piped()
    } else {
        Stdio::null()
    });
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW: a console program would otherwise flash a console window over the app.
        command.creation_flags(0x0800_0000);
    }
    let mut child = command.spawn().map_err(|e| e.to_string())?;
    if let (Some(bytes), Some(mut pipe)) = (stdin, child.stdin.take()) {
        let bytes = bytes.to_vec();
        std::thread::spawn(move || {
            let _ = pipe.write_all(&bytes);
        });
    }
    let mut out = child.stdout.take().ok_or("no stdout")?;
    let mut err = child.stderr.take().ok_or("no stderr")?;
    let (tx, rx) = mpsc::channel::<(Vec<u8>, bool)>();
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let capped = match (&mut out).take(max_stdout as u64 + 1).read_to_end(&mut buf) {
            Ok(_) => buf.len() > max_stdout,
            Err(_) => false,
        };
        if capped {
            buf.truncate(max_stdout);
        }
        let _ = tx.send((buf, capped));
    });
    let (etx, erx) = mpsc::channel::<Vec<u8>>();
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = (&mut err)
            .take(MAX_STDERR_BYTES as u64)
            .read_to_end(&mut buf);
        let _ = std::io::copy(&mut err, &mut std::io::sink());
        let _ = etx.send(buf);
    });
    let started = std::time::Instant::now();
    let (stdout, capped) = loop {
        match rx.recv_timeout(Duration::from_millis(100)) {
            Ok(got) => break got,
            Err(_) if cancelled() => {
                end(&mut child);
                let _ = child.wait();
                return Err(SUPERSEDED.into());
            }
            Err(_) if started.elapsed() < TIME_LIMIT => {}
            Err(_) => {
                end(&mut child);
                let _ = child.wait();
                return Err("git took too long".into());
            }
        }
    };
    if capped {
        end(&mut child);
    }
    let status = child.wait().map_err(|e| e.to_string())?.code();
    let stderr = erx.recv_timeout(Duration::from_secs(2)).unwrap_or_default();
    Ok(Ran {
        status,
        stdout,
        stderr: String::from_utf8_lossy(&stderr).into_owned(),
        capped,
    })
}

// ---- where the repository is ------------------------------------------------------------------------------------

/// A network path: `\\server\share`, `//server/share`, `\\?\UNC\...` and `\\.\UNC\...`; and any other device path
/// (`\\.\` or `\\?\` not followed by a drive letter), which can name one.
pub fn is_unc(p: &str) -> bool {
    let n = p.replace('\\', "/").to_ascii_lowercase();
    for device in ["//?/", "//./"] {
        if let Some(rest) = n.strip_prefix(device) {
            let b = rest.as_bytes();
            return !(b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':');
        }
    }
    n.starts_with("//")
}

/// Whether a repository's settings text has any `include` or `includeIf` section. Not parsed as git parses it: quotes,
/// backslashes and white space are dropped first, so a section split by a continuation or a quote still reads as one, and
/// anything that merely contains the word refuses too. An include can name a file on a share, or a file that includes one,
/// and the settings it brings in are applied by git before anything Marxy can check.
pub fn config_has_include(text: &str) -> bool {
    let squeezed: String = text
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '"' && *c != '\\')
        .collect::<String>()
        .to_ascii_lowercase();
    squeezed.contains("include")
}

pub struct Located {
    pub root: PathBuf,
    /// The file's path from the root, spelled with `/`.
    pub rel: String,
    /// The repository has a `shallow` file: its history ends where the fetch did.
    pub shallow: bool,
}

pub enum Locate {
    Found(Located),
    NotRepository,
    Refused(Refusal, String),
}

/// The repository a file sits in, found by walking up for `.git` and testing files, never by asking git. A `.git` that
/// is a file is followed only when the folder it names names it back: a linked worktree's `gitdir` file does, a
/// submodule's `core.worktree` setting does (either may be relative, to that folder). A lure folder whose `.git` names someone else's repository is refused.
pub fn locate(file: &Path) -> Locate {
    let text = file.to_string_lossy();
    if is_unc(&text) {
        return Locate::Refused(Refusal::Unc, "a network path".into());
    }
    let mut dir = file.parent();
    while let Some(d) = dir {
        let dot = d.join(".git");
        if let Ok(meta) = std::fs::symlink_metadata(&dot) {
            if meta.is_dir() {
                // A repository's own folder has no `commondir`; one that has names another repository's objects and refs.
                if dot.join("commondir").exists() {
                    return Locate::Refused(
                        Refusal::Gitfile,
                        "its .git folder names another repository's folder".into(),
                    );
                }
                if let Some(refused) = preflight(&dot, &dot) {
                    return refused;
                }
                return finish(d, file, &dot, &dot);
            }
            if meta.is_file() {
                return match gitfile_points_back(&dot) {
                    Some(git_dir) => match common_dir(&git_dir) {
                        Err(refused) => refused,
                        Ok(common) => match preflight(&git_dir, &common) {
                            Some(refused) => refused,
                            None => finish(d, file, &git_dir, &common),
                        },
                    },
                    None => Locate::Refused(
                        Refusal::Gitfile,
                        "its .git file names a folder that does not name it back".into(),
                    ),
                };
            }
            return Locate::Refused(
                Refusal::Gitfile,
                "its .git is neither a folder nor a file".into(),
            );
        }
        dir = d.parent();
    }
    Locate::NotRepository
}

/// A linked worktree's folder of the main repository, from its `commondir` file; the git folder itself when it has none.
/// The value is checked for a network path before anything is joined or opened.
fn common_dir(git_dir: &Path) -> Result<PathBuf, Locate> {
    let Ok(text) = read_capped(&git_dir.join("commondir"), 4096) else {
        return Ok(git_dir.to_path_buf());
    };
    let named = text.lines().next().unwrap_or("").trim();
    if named.is_empty() {
        return Ok(git_dir.to_path_buf());
    }
    let joined = git_dir.join(named);
    if is_unc(named) || is_unc(&joined.to_string_lossy()) {
        return Err(Locate::Refused(
            Refusal::Unc,
            "its commondir names a network path".into(),
        ));
    }
    Ok(joined)
}

/// What git would reach, or take as the repository's, from files the repository names, refused before git runs and
/// without following any of it: a settings file with an include (a share's text would be applied; so would a local file's
/// that includes a share), and objects borrowed from another folder (`alternates`, which git follows through the
/// alternates' own alternates). A repository with either is not read at all. The mailmap, the third way, is switched off
/// in git's options instead.
fn preflight(git_dir: &Path, common: &Path) -> Option<Locate> {
    let refuse = |why: &str| {
        Some(Locate::Refused(
            Refusal::Includes,
            format!("{why}, and what they name is not checked"),
        ))
    };
    const CAP: u64 = 1 << 20;
    for cfg in [
        common.join("config"),
        common.join("config.worktree"),
        git_dir.join("config.worktree"),
    ] {
        match read_bytes(&cfg, CAP) {
            Ok(bytes) if bytes.len() as u64 >= CAP => {
                return refuse("its settings are too large to check")
            }
            Ok(bytes) if config_has_include(&String::from_utf8_lossy(&bytes)) => {
                return refuse("its settings include another file")
            }
            Ok(_) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            // anything else (a refusal to read, a folder in its place) is not "nothing found": git may read it
            Err(_) => return refuse("its settings cannot be read to be checked"),
        }
    }
    // `info/grafts` rewrites parents whatever `--no-replace-objects` says: any content at all refuses (as alternates do)
    for grafts in [
        common.join("info").join("grafts"),
        git_dir.join("info").join("grafts"),
    ] {
        match read_bytes(&grafts, CAP) {
            Ok(bytes) => {
                let text = String::from_utf8_lossy(&bytes);
                let any = bytes.len() as u64 >= CAP
                    || text
                        .lines()
                        .map(str::trim)
                        .any(|l| !l.is_empty() && !l.starts_with('#'));
                if any {
                    return Some(Locate::Refused(
                        Refusal::Grafts,
                        "it has a grafts file, which rewrites the history git shows".into(),
                    ));
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(_) => {
                return Some(Locate::Refused(
                    Refusal::Grafts,
                    "its grafts file cannot be read to be checked".into(),
                ))
            }
        }
    }
    let alternates = common.join("objects").join("info").join("alternates");
    match read_bytes(&alternates, CAP) {
        Ok(bytes) => {
            let text = String::from_utf8_lossy(&bytes);
            let any = bytes.len() as u64 >= CAP
                || text
                    .lines()
                    .map(str::trim)
                    .any(|l| !l.is_empty() && !l.starts_with('#'));
            if any {
                return refuse("its objects are borrowed from another folder (alternates)");
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(_) => return refuse("its alternates cannot be read to be checked"),
    }
    None
}

/// Whether git would call the repository shallow: a non-empty `shallow` file (it lists the commits whose parents were cut).
fn is_shallow(git_dir: &Path, common: &Path) -> bool {
    [common.join("shallow"), git_dir.join("shallow")]
        .iter()
        .any(|f| std::fs::metadata(f).is_ok_and(|m| m.is_file() && m.len() > 0))
}

fn finish(root: &Path, file: &Path, git_dir: &Path, common: &Path) -> Locate {
    if is_unc(&root.to_string_lossy()) {
        return Locate::Refused(Refusal::Unc, "a network path".into());
    }
    let Ok(rest) = file.strip_prefix(root) else {
        return Locate::NotRepository;
    };
    let mut parts: Vec<String> = Vec::new();
    for c in rest.components() {
        match c.as_os_str().to_str() {
            Some(s) if !s.contains('\n') && !s.contains('\0') => parts.push(s.to_string()),
            _ => {
                return Locate::Refused(
                    Refusal::Unreadable,
                    "the file's name cannot be given to git".into(),
                )
            }
        }
    }
    if parts.is_empty() {
        return Locate::NotRepository;
    }
    Locate::Found(Located {
        root: root.to_path_buf(),
        rel: parts.join("/"),
        shallow: is_shallow(git_dir, common),
    })
}

/// `.git` is a file reading `gitdir: <folder>`; the folder when it names this `.git` back. A linked worktree's folder holds
/// a `gitdir` file that names the `.git` file; a submodule's folder has none, and its `core.worktree` names the folder
/// holding the `.git` file. Both pointers may be relative, to the git folder (git 2.48's `worktree.useRelativePaths`).
/// Checked for a network path before anything is opened or canonicalised (Windows would contact the host).
fn gitfile_points_back(dot_git: &Path) -> Option<PathBuf> {
    let text = read_capped(dot_git, 4096).ok()?;
    let named = text
        .lines()
        .next()
        .and_then(|l| l.strip_prefix("gitdir:"))
        .map(str::trim)?;
    if named.is_empty() || is_unc(named) {
        return None;
    }
    let base = dot_git.parent().unwrap_or(Path::new("."));
    let folder = base.join(named);
    if is_unc(&folder.to_string_lossy()) {
        return None;
    }
    let (back, wanted) = match read_capped(&folder.join("gitdir"), 4096) {
        Ok(back) => (
            back.lines().next().unwrap_or("").trim().to_string(),
            dot_git.to_path_buf(),
        ),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (
            core_worktree(&folder)?,
            dot_git.parent().unwrap_or(Path::new(".")).to_path_buf(),
        ),
        Err(_) => return None,
    };
    if back.is_empty() || is_unc(&back) {
        return None;
    }
    let pointed = folder.join(&back);
    if is_unc(&pointed.to_string_lossy()) {
        return None;
    }
    match (dunce::canonicalize(&pointed), dunce::canonicalize(&wanted)) {
        (Ok(a), Ok(b)) if a == b => Some(folder),
        _ => None,
    }
}

/// `core.worktree` from a git folder's `config` only, read as data (git also lets `config.worktree` override it under
/// `extensions.worktreeConfig`; that file is not read here, and the folder must still point back through `config`): the last `worktree` key of a `[core]` section, quotes
/// dropped. Not git's whole syntax (a value with escapes or a continuation reads as something that will not point back,
/// which refuses the folder).
fn core_worktree(git_dir: &Path) -> Option<String> {
    let text = read_capped(&git_dir.join("config"), 1 << 20).ok()?;
    let mut in_core = false;
    let mut found: Option<String> = None;
    for line in text.lines() {
        let line = line.trim();
        if let Some(head) = line.strip_prefix('[') {
            let name = head.split(']').next().unwrap_or("").trim();
            in_core = name.eq_ignore_ascii_case("core");
            continue;
        }
        if !in_core {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            if k.trim().eq_ignore_ascii_case("worktree") {
                found = Some(v.trim().trim_matches('"').to_string());
            }
        }
    }
    found
}

fn read_capped(p: &Path, max: u64) -> std::io::Result<String> {
    Ok(String::from_utf8_lossy(&read_bytes(p, max)?).into_owned())
}

/// The file's first `max` bytes, whatever they are: git reads settings and alternates as bytes, so a check of them must not
/// stop at one that is not UTF-8.
fn read_bytes(p: &Path, max: u64) -> std::io::Result<Vec<u8>> {
    let mut v = Vec::new();
    std::fs::File::open(p)?.take(max).read_to_end(&mut v)?;
    Ok(v)
}

// ---- the reads --------------------------------------------------------------------------------------------------

fn first_line(s: &str) -> String {
    s.lines()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("")
        .trim()
        .chars()
        .take(300)
        .collect()
}

/// Said by git when it will not read a repository: `NotRepository`, `Ownership`, or the line.
fn classify(stderr: &str) -> HistoryLog {
    let lower = stderr.to_ascii_lowercase();
    if lower.contains("dubious ownership") {
        HistoryLog::Refused {
            why: Refusal::Ownership,
            detail: first_line(stderr),
        }
    } else if lower.contains("not a git repository") {
        HistoryLog::NotRepository
    } else if lower.contains("unknown revision")
        || lower.contains("ambiguous argument 'head'")
        || lower.contains("does not have any commits")
    {
        HistoryLog::None
    } else {
        HistoryLog::Refused {
            why: Refusal::Unreadable,
            detail: first_line(stderr),
        }
    }
}

/// The commits the log printed: a record's fields end with a NUL, and its path (newline first, NUL last) follows. A commit the
/// log printed no path for (a merge) keeps the path of the one before it, or `rel` for the first.
pub fn parse_log(stdout: &[u8], rel: &str) -> Vec<Commit> {
    let text = String::from_utf8_lossy(stdout);
    let mut out: Vec<Commit> = Vec::new();
    let mut path_of_last = rel.to_string();
    let mut named = true;
    for token in text.split('\0') {
        let rec = token.trim_start_matches('\n');
        let mut f = rec.splitn(4, '\u{1f}');
        let record = (|| {
            let sha = f.next()?;
            let time = f.next()?.parse::<i64>().ok()?;
            let author = f.next()?;
            let subject = f.next()?;
            is_object_id(sha).then(|| Commit {
                sha: sha.into(),
                time,
                author: author.into(),
                subject: subject.into(),
                path: String::new(),
            })
        })();
        match record {
            Some(mut c) => {
                c.path = path_of_last.clone();
                out.push(c);
                named = false;
            }
            None if !named && !rec.is_empty() => {
                if let Some(c) = out.last_mut() {
                    c.path = rec.to_string();
                    path_of_last = rec.to_string();
                }
                named = true;
            }
            None => {}
        }
    }
    out
}

pub fn is_object_id(s: &str) -> bool {
    (s.len() == 40 || s.len() == 64)
        && s.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// The commits of the file at `file` (an absolute path the page has opened). `cancelled` ends the git calls early.
pub fn log_of(file: &Path, cancelled: &dyn Fn() -> bool) -> HistoryLog {
    let Some(git) = find_git() else {
        return HistoryLog::NoGit;
    };
    let located = match locate(file) {
        Locate::Found(l) => l,
        Locate::NotRepository => return HistoryLog::NotRepository,
        Locate::Refused(why, detail) => return HistoryLog::Refused { why, detail },
    };
    let mut got = log_until(
        git,
        &located.root,
        &located.rel,
        !cfg!(target_os = "linux"),
        cancelled,
    );
    if let HistoryLog::Commits { shallow, .. } = &mut got {
        *shallow = located.shallow;
    }
    got
}

#[cfg(test)]
pub fn log_in(git: &Path, root: &Path, rel: &str) -> HistoryLog {
    log_until(git, root, rel, false, &|| false)
}

fn refused(detail: String) -> HistoryLog {
    if detail == SUPERSEDED {
        return HistoryLog::Superseded;
    }
    HistoryLog::Refused {
        why: Refusal::Unreadable,
        detail,
    }
}

/// The file's tracked spelling, where a name that differs from it only in case is the same file (Windows, macOS): the
/// one entry of `HEAD`'s tree that matches `rel` ignoring case, when there is exactly one.
pub fn tracked_spelling(
    git: &Path,
    root: &Path,
    rel: &str,
    cancelled: &dyn Fn() -> bool,
) -> Option<String> {
    let args: Vec<String> = ["ls-tree", "-r", "-z", "--name-only", "HEAD"]
        .iter()
        .map(|s| s.to_string())
        .collect();
    let ran = run_until(git, root, &args, None, 16 * 1024 * 1024, cancelled).ok()?;
    if ran.status != Some(0) || ran.capped {
        return None;
    }
    let want = rel.to_lowercase();
    let mut hits = String::from_utf8_lossy(&ran.stdout)
        .split('\0')
        .filter(|n| !n.is_empty() && n.to_lowercase() == want && *n != rel)
        .map(str::to_string)
        .collect::<Vec<_>>();
    (hits.len() == 1).then(|| hits.remove(0))
}

/// The commits that touched `rel`, newest first, with the path each had it at; or the listing to answer with instead.
fn follow(
    git: &Path,
    root: &Path,
    rel: &str,
    case_insensitive: bool,
    cancelled: &dyn Fn() -> bool,
) -> Result<Vec<Commit>, HistoryLog> {
    let head = run_until(git, root, &head_args(), None, 4096, cancelled).map_err(refused)?;
    if head.status != Some(0) {
        return Err(classify(&head.stderr));
    }
    let mut spelled = rel.to_string();
    for attempt in 0..2 {
        let mut log = run_until(
            git,
            root,
            &log_args(&spelled, true),
            None,
            16 * 1024 * 1024,
            cancelled,
        )
        .map_err(refused)?;
        if log.status != Some(0) {
            // `--follow` reads old blobs to score a rename with edits, which a partial clone does not hold and Marxy never
            // fetches: git dies. Read the log again without it: the list then ends at the rename, as a file that was never
            // renamed would.
            log = run_until(
                git,
                root,
                &log_args(&spelled, false),
                None,
                16 * 1024 * 1024,
                cancelled,
            )
            .map_err(refused)?;
        }
        if log.status != Some(0) {
            return Err(classify(&log.stderr));
        }
        let commits = parse_log(&log.stdout, &spelled);
        if !commits.is_empty() {
            return Ok(commits);
        }
        if attempt == 0 && case_insensitive {
            match tracked_spelling(git, root, rel, cancelled) {
                Some(tracked) => spelled = tracked,
                None => break,
            }
        }
    }
    Err(HistoryLog::None)
}

pub fn log_until(
    git: &Path,
    root: &Path,
    rel: &str,
    case_insensitive: bool,
    cancelled: &dyn Fn() -> bool,
) -> HistoryLog {
    let mut commits = match follow(git, root, rel, case_insensitive, cancelled) {
        Ok(c) => c,
        Err(other) => return other,
    };
    let more = commits.len() > MAX_COMMITS;
    commits.truncate(MAX_COMMITS);
    HistoryLog::Commits {
        commits,
        more,
        shallow: false,
    }
}

/// The file's bytes as `commit` held them.
pub fn read_of(file: &Path, commit: &str) -> HistoryRead {
    let Some(git) = find_git() else {
        return HistoryRead::NoGit;
    };
    let located = match locate(file) {
        Locate::Found(l) => l,
        Locate::NotRepository => return HistoryRead::NotThere,
        Locate::Refused(why, detail) => return HistoryRead::Refused { why, detail },
    };
    read_until(
        git,
        &located.root,
        &located.rel,
        commit,
        !cfg!(target_os = "linux"),
    )
}

#[cfg(test)]
pub fn read_in(git: &Path, root: &Path, rel: &str, commit: &str) -> HistoryRead {
    read_until(git, root, rel, commit, false)
}

/// The commit's own path for the file is taken from the log again (never from the page), so only a commit of this file's
/// history is read, and a renamed file is read at the name it had then.
pub fn read_until(
    git: &Path,
    root: &Path,
    rel: &str,
    commit: &str,
    case_insensitive: bool,
) -> HistoryRead {
    if !is_object_id(commit) {
        return HistoryRead::NotThere;
    }
    let never = || false;
    let listed = match follow(git, root, rel, case_insensitive, &never) {
        Ok(c) => c,
        Err(HistoryLog::Refused { why, detail }) => return HistoryRead::Refused { why, detail },
        Err(HistoryLog::NoGit) => return HistoryRead::NoGit,
        Err(_) => return HistoryRead::NotThere,
    };
    let Some(at) = listed.iter().find(|c| c.sha == commit) else {
        return HistoryRead::NotThere;
    };
    let rel = at.path.as_str();
    let spec = format!("{commit}:{rel}\n");
    if rel.contains('\n') {
        return HistoryRead::NotThere;
    }
    let ran = match run(
        git,
        root,
        &read_args(),
        Some(spec.as_bytes()),
        MAX_BLOB_BYTES + 4096,
    ) {
        Ok(r) => r,
        Err(e) => {
            return HistoryRead::Refused {
                why: Refusal::Unreadable,
                detail: e,
            }
        }
    };
    let read = parse_blob(&ran);
    if read == HistoryRead::NotThere && ran.stdout.ends_with(b" missing\n") {
        if let Ok(r) = run(git, root, &missing_args(commit, rel), None, 1024 * 1024) {
            if r.stdout
                .split(|&b| b == b'\n')
                .any(|l| l.first() == Some(&b'?'))
            {
                return HistoryRead::NotHere;
            }
        }
    }
    read
}

/// `<oid> blob <size>\n<bytes>\n`, or `<spec> missing\n`.
pub fn parse_blob(ran: &Ran) -> HistoryRead {
    let Some(nl) = ran.stdout.iter().position(|&b| b == b'\n') else {
        let lower = ran.stderr.to_ascii_lowercase();
        if lower.contains("dubious ownership") {
            return HistoryRead::Refused {
                why: Refusal::Ownership,
                detail: first_line(&ran.stderr),
            };
        }
        return HistoryRead::Refused {
            why: Refusal::Unreadable,
            detail: first_line(&ran.stderr),
        };
    };
    let header = String::from_utf8_lossy(&ran.stdout[..nl]).into_owned();
    let words: Vec<&str> = header.split(' ').collect();
    if words.last() == Some(&"missing") {
        return HistoryRead::NotThere;
    }
    if words.len() != 3 || words[1] != "blob" {
        return HistoryRead::NotThere;
    }
    let Ok(size) = words[2].parse::<u64>() else {
        return HistoryRead::NotThere;
    };
    if size > MAX_BLOB_BYTES as u64 {
        return HistoryRead::TooLarge(size);
    }
    let body = &ran.stdout[nl + 1..];
    if ran.capped {
        return HistoryRead::TooLarge(size);
    }
    if (body.len() as u64) < size {
        return HistoryRead::Refused {
            why: Refusal::Unreadable,
            detail: "git's answer was cut short".into(),
        };
    }
    HistoryRead::Bytes(body[..size as usize].to_vec())
}
