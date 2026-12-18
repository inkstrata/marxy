use super::*;
use std::fs;
use std::sync::atomic::{AtomicUsize, Ordering};

// ---- pure pieces ------------------------------------------------------------------------------------------------

fn no_env(_: &str) -> Option<String> {
    None
}

#[test]
fn macos_never_looks_for_the_stub_in_usr_bin() {
    let found = git_candidates(true, false, "/usr/bin:/opt/homebrew/bin:/bin", &no_env);
    assert!(!found.contains(&PathBuf::from("/usr/bin/git")));
    assert!(found.contains(&PathBuf::from("/opt/homebrew/bin/git")));
    assert!(found.contains(&PathBuf::from(
        "/Library/Developer/CommandLineTools/usr/bin/git"
    )));
}

#[test]
fn other_systems_may_use_usr_bin_git_and_windows_finds_git_for_windows() {
    assert!(git_candidates(false, false, "", &no_env).contains(&PathBuf::from("/usr/bin/git")));
    let env = |k: &str| (k == "ProgramFiles").then(|| "C:\\Program Files".to_string());
    let win = git_candidates(false, true, "C:\\tools;C:\\bin", &env);
    assert_eq!(
        win[0],
        PathBuf::from("C:\\Program Files")
            .join("Git")
            .join("cmd")
            .join("git.exe")
    );
    assert!(win.contains(&PathBuf::from("C:\\tools").join("git.exe")));
}

#[test]
fn the_environment_is_built_from_nothing_and_forbids_a_fetch() {
    let env = git_env(
        Path::new("/opt/git/bin/git"),
        false,
        None,
        Path::new("/tmp/e"),
    );
    let get = |k: &str| env.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str());
    assert_eq!(get("GIT_NO_LAZY_FETCH"), Some("1"));
    assert_eq!(get("GIT_ALLOW_PROTOCOL"), Some("none"));
    assert_eq!(get("GIT_CONFIG_NOSYSTEM"), Some("1"));
    assert_eq!(get("GIT_CONFIG_GLOBAL"), Some("/dev/null"));
    assert_eq!(get("PATH"), Some("/opt/git/bin"));
    assert_eq!(get("SYSTEMROOT"), None);
    let win = git_env(
        Path::new("C:\\g\\git.exe"),
        true,
        Some("C:\\Windows"),
        Path::new("C:\\e"),
    );
    assert!(win.contains(&("GIT_CONFIG_GLOBAL".into(), "NUL".into())));
    assert!(win.contains(&("SYSTEMROOT".into(), "C:\\Windows".into())));
}

#[test]
fn the_log_is_forced_off_signatures_and_the_four_programs_are_overridden() {
    let g = global_args(Path::new("/r"), Path::new("/e")).join(" ");
    for k in [
        "log.showSignature=false",
        "gpg.program=false",
        "gpg.openpgp.program=false",
        "gpg.ssh.program=false",
        "gpg.x509.program=false",
        "core.fsmonitor=false",
        "--literal-pathspecs",
    ] {
        assert!(g.contains(k), "{k} missing from {g}");
    }
    assert!(!g.contains("safe.directory"));
    let l = log_args("a b.txt", true);
    assert!(l.contains(&"--no-show-signature".to_string()));
    assert!(l.contains(&"--no-textconv".to_string()));
    assert!(!l
        .iter()
        .any(|a| a == "-p" || a.starts_with("--patch") || a.contains("%G")));
    assert_eq!(l[l.len() - 2..], ["--".to_string(), "a b.txt".to_string()]);
}

#[test]
fn network_paths_are_refused() {
    assert!(is_unc("\\\\server\\share\\a.md"));
    assert!(is_unc("//server/share/a.md"));
    assert!(is_unc("\\\\?\\UNC\\server\\share\\a.md"));
    assert!(is_unc("\\\\.\\UNC\\server\\share\\a.md"));
    assert!(is_unc("//./UNC/server/share/a.md"));
    assert!(is_unc("\\\\?\\GLOBALROOT\\Device\\Mup\\server"));
    assert!(!is_unc("\\\\.\\C:\\a.md"));
    assert!(!is_unc("\\\\?\\C:\\a.md"));
    assert!(!is_unc("C:\\a.md"));
    assert!(!is_unc("/home/a.md"));
    assert!(matches!(
        locate(Path::new("//server/share/a.md")),
        Locate::Refused(Refusal::Unc, _)
    ));
}

#[test]
fn a_log_is_read_from_its_fields_and_nothing_else_is_taken_for_a_commit() {
    let a = "a".repeat(40);
    let b = "b".repeat(40);
    let out = format!("{a}\u{1f}1700000000\u{1f}Ann\u{1f}first, with\ttab\0\nnew name.txt\0{b}\u{1f}1600000000\u{1f}Bo\u{1f}second\0\nold name.txt\0junk\0");
    let got = parse_log(out.as_bytes(), "x");
    assert_eq!(got.len(), 2);
    assert_eq!(
        got[0],
        Commit {
            sha: a,
            time: 1_700_000_000,
            author: "Ann".into(),
            subject: "first, with\ttab".into(),
            path: "new name.txt".into()
        }
    );
    assert_eq!(got[1].subject, "second");
    assert_eq!(got[1].path, "old name.txt");
}

#[test]
fn a_blob_answer_is_read_by_its_size() {
    let ran = |out: &[u8]| Ran {
        status: Some(0),
        stdout: out.to_vec(),
        stderr: String::new(),
        capped: false,
    };
    assert_eq!(
        parse_blob(&ran(b"abc blob 3\nxyz\n")),
        HistoryRead::Bytes(b"xyz".to_vec())
    );
    assert_eq!(
        parse_blob(&ran(b"abc blob 0\n\n")),
        HistoryRead::Bytes(Vec::new())
    );
    assert_eq!(parse_blob(&ran(b"abc:x missing\n")), HistoryRead::NotThere);
    assert_eq!(parse_blob(&ran(b"abc tree 9\n")), HistoryRead::NotThere);
    assert_eq!(
        parse_blob(&ran(b"abc blob 99999999999\n")),
        HistoryRead::TooLarge(99_999_999_999)
    );
    assert!(matches!(
        parse_blob(&ran(b"abc blob 9\nxy")),
        HistoryRead::Refused { .. }
    ));
    assert!(!is_object_id("HEAD"));
    assert!(!is_object_id(&"A".repeat(40)));
    assert!(is_object_id(&"0".repeat(64)));
}

// ---- the hostile repositories -------------------------------------------------------------------------------------

static NEXT: AtomicUsize = AtomicUsize::new(0);

/// A fresh folder, spelled with `/` so a path in a git setting reads the same to git on every system.
fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "marxy-history-{}-{}-{name}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::SeqCst)
    ));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn slash(p: &Path) -> String {
    p.to_string_lossy().replace('\\', "/")
}

/// Plain git for building fixtures: the real thing, with no settings of the user's, never used for the reads under test.
fn setup(dir: &Path, args: &[&str], stdin: Option<&str>) -> String {
    let mut c = Command::new(find_git().expect("git"));
    c.current_dir(dir)
        .args([
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@example.com",
            "-c",
            "core.autocrlf=false",
            "-c",
            "protocol.file.allow=always",
        ])
        .args(args)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(if stdin.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = c.spawn().unwrap();
    if let Some(text) = stdin {
        child
            .stdin
            .take()
            .unwrap()
            .write_all(text.as_bytes())
            .unwrap();
    }
    let out = child.wait_with_output().unwrap();
    assert!(
        out.status.success(),
        "git {args:?}: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8_lossy(&out.stdout).trim().to_string()
}

/// A program a repository's settings can name: it records that it ran, in `markers`.
fn lure(root: &Path, name: &str) -> String {
    let at = root.join(format!("lure-{name}"));
    let marker = slash(&root.join("markers").join(name));
    fs::write(
        &at,
        format!("#!/bin/sh\necho ran >> \"{marker}\"\nexit 0\n"),
    )
    .unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&at, fs::Permissions::from_mode(0o755)).unwrap();
    }
    slash(&at)
}

fn markers(root: &Path) -> Vec<String> {
    let mut v: Vec<String> = fs::read_dir(root.join("markers"))
        .map(|d| {
            d.flatten()
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .collect()
        })
        .unwrap_or_default();
    v.sort();
    v
}

/// `None` when this computer has no git and this is not CI: a test of git cannot run without it, and CI must not skip.
fn git_or_skip() -> Option<&'static Path> {
    let git = find_git();
    if git.is_none() {
        assert!(std::env::var_os("CI").is_none(), "CI must have git");
        eprintln!("no git here: skipped");
    }
    git
}

/// Four commits of `a.txt`: one plain, then one each signed three ways (the signature is a header git hands to a
/// verifier program; the bytes need not verify, only name which program is to be spawned).
fn signed_history(root: &Path) -> PathBuf {
    let repo = root.join("signed");
    fs::create_dir_all(&repo).unwrap();
    setup(&repo, &["init", "-q", "-b", "main", "."], None);
    let mut parent = String::new();
    let kinds = [
        ("plain", ""),
        ("pgp", "PGP SIGNATURE"),
        ("ssh", "SSH SIGNATURE"),
        ("x509", "SIGNED MESSAGE"),
    ];
    for (i, (kind, banner)) in kinds.iter().enumerate() {
        fs::write(repo.join("a.txt"), format!("version {i}\n")).unwrap();
        setup(&repo, &["add", "a.txt"], None);
        let tree = setup(&repo, &["write-tree"], None);
        let parent_line = if parent.is_empty() {
            String::new()
        } else {
            format!("parent {parent}\n")
        };
        let sig = if banner.is_empty() {
            String::new()
        } else {
            format!("gpgsig -----BEGIN {banner}-----\n \n AAAA\n -----END {banner}-----\n")
        };
        let raw = format!("tree {tree}\n{parent_line}author t <t@e> {} +0000\ncommitter t <t@e> {} +0000\n{sig}\n{kind}\n", 1_700_000_000 + i, 1_700_000_000 + i);
        parent = setup(
            &repo,
            &[
                "hash-object",
                "-t",
                "commit",
                "-w",
                "--stdin",
                "--literally",
            ],
            Some(&raw),
        );
    }
    setup(&repo, &["update-ref", "refs/heads/main", &parent], None);
    // the repository's own settings: verify every log, with programs that record that they were started
    setup(&repo, &["config", "log.showSignature", "true"], None);
    for (key, name) in [
        ("gpg.program", "pgp"),
        ("gpg.openpgp.program", "openpgp"),
        ("gpg.ssh.program", "ssh"),
        ("gpg.x509.program", "x509"),
    ] {
        let at = lure(root, name);
        setup(&repo, &["config", key, &at], None);
    }
    let signers = root.join("allowed_signers");
    fs::write(&signers, "x\n").unwrap();
    setup(
        &repo,
        &["config", "gpg.ssh.allowedSignersFile", &slash(&signers)],
        None,
    );
    repo
}

/// Everything a spawn attempt leaves: a marker, or git's own complaint that it could not start the program.
fn spawned(root: &Path, stderr: &str) -> Vec<String> {
    let mut seen = markers(root);
    for name in ["pgp", "openpgp", "ssh", "x509", "uploadpack", "ext"] {
        if stderr.contains(&format!("lure-{name}")) {
            seen.push(format!("stderr:{name}"));
        }
    }
    seen
}

fn raw_git(git: &Path, repo: &Path, args: &[&str]) -> String {
    // git as a terminal would run it, minus this user's settings: the control that shows the probe can see a spawn
    let out = Command::new(git)
        .current_dir(repo)
        .args(args)
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .stdin(Stdio::null())
        .output()
        .unwrap();
    String::from_utf8_lossy(&out.stderr).into_owned()
}

#[test]
fn a_repository_that_verifies_every_log_starts_no_signature_program() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("sig");
    fs::create_dir_all(root.join("markers")).unwrap();
    let repo = signed_history(&root);

    // the control: bare, the repository's setting makes git start a verifier for a signed commit
    let bare = raw_git(git, &repo, &["log", "--format=%H", "-3"]);
    assert!(
        !spawned(&root, &bare).is_empty(),
        "the control saw no spawn, so this test could not see one: {bare}"
    );
    let _ = fs::remove_dir_all(root.join("markers"));
    fs::create_dir_all(root.join("markers")).unwrap();

    // the reads
    let head = run(git, &repo, &head_args(), None, 4096).unwrap();
    let log = run(git, &repo, &log_args("a.txt", true), None, 1 << 20).unwrap();
    assert_eq!(head.status, Some(0), "{}", head.stderr);
    assert_eq!(log.status, Some(0), "{}", log.stderr);
    let all = format!("{}{}", head.stderr, log.stderr);
    assert_eq!(spawned(&root, &all), Vec::<String>::new(), "stderr: {all}");
    let commits = parse_log(&log.stdout, "a.txt");
    assert_eq!(
        commits
            .iter()
            .map(|c| c.subject.as_str())
            .collect::<Vec<_>>(),
        ["x509", "ssh", "pgp", "plain"]
    );

    let again = log_in(git, &repo, "a.txt");
    assert!(
        matches!(&again, HistoryLog::Commits { commits, more: false, .. } if commits.len() == 4),
        "{again:?}"
    );
    let read = read_in(git, &repo, "a.txt", &commits[2].sha);
    assert_eq!(read, HistoryRead::Bytes(b"version 1\n".to_vec()));
    assert_eq!(spawned(&root, ""), Vec::<String>::new());
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_hostile_repository_runs_nothing_for_the_three_reads() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("hostile");
    fs::create_dir_all(root.join("markers")).unwrap();
    let repo = root.join("repo");
    fs::create_dir_all(&repo).unwrap();
    setup(&repo, &["init", "-q", "-b", "main", "."], None);
    fs::write(repo.join(".gitattributes"), "* diff=evil filter=evil\n").unwrap();
    fs::write(repo.join("a.txt"), "one\n").unwrap();
    setup(&repo, &["add", "."], None);
    setup(&repo, &["commit", "-q", "-m", "first"], None);
    fs::write(repo.join("a.txt"), "two\n").unwrap();
    setup(&repo, &["commit", "-q", "-am", "second"], None);
    let hostile = [
        ("core.fsmonitor", "fsmonitor"),
        ("core.pager", "pager"),
        ("pager.log", "pager-log"),
        ("diff.evil.textconv", "textconv"),
        ("diff.external", "diff-external"),
        ("filter.evil.smudge", "smudge"),
        ("filter.evil.clean", "clean"),
        ("core.sshCommand", "ssh"),
        ("core.askPass", "askpass"),
        ("core.editor", "editor"),
        ("core.alternateRefsCommand", "altrefs"),
        ("uploadpack.packObjectsHook", "packhook"),
    ];
    for (key, name) in hostile {
        let at = lure(&root, name);
        setup(&repo, &["config", key, &at], None);
    }
    let hooks = root.join("hooks");
    fs::create_dir_all(&hooks).unwrap();
    for h in [
        "post-checkout",
        "reference-transaction",
        "post-index-change",
        "pre-commit",
    ] {
        fs::copy(lure(&root, &format!("hook-{h}")), hooks.join(h)).unwrap();
    }
    setup(&repo, &["config", "core.hooksPath", &slash(&hooks)], None);
    let inc = root.join("inc.cfg");
    fs::write(
        &inc,
        format!(
            "[core]\n\tfsmonitor = {}\n",
            lure(&root, "include-fsmonitor")
        ),
    )
    .unwrap();
    setup(&repo, &["config", "include.path", &slash(&inc)], None);

    let commits = match log_in(git, &repo, "a.txt") {
        HistoryLog::Commits { commits, .. } => commits,
        other => panic!("{other:?}"),
    };
    assert_eq!(commits.len(), 2);
    assert!(
        matches!(read_in(git, &repo, "a.txt", &commits[0].sha), HistoryRead::Bytes(b) if b == b"two\n")
    );
    assert!(
        matches!(read_in(git, &repo, "a.txt", &commits[1].sha), HistoryRead::Bytes(b) if b == b"one\n")
    );
    assert_eq!(
        read_in(git, &repo, "nope.txt", &commits[1].sha),
        HistoryRead::NotThere
    );
    assert_eq!(markers(&root), Vec::<String>::new());
    let _ = fs::remove_dir_all(&root);
}

/// A partial clone of a one-file repository, its blob left behind, whose settings name what answers a fetch.
fn partial_clone(root: &Path) -> Option<(PathBuf, String)> {
    let origin = root.join("origin");
    fs::create_dir_all(&origin).unwrap();
    setup(&origin, &["init", "-q", "-b", "main", "."], None);
    setup(&origin, &["config", "uploadpack.allowFilter", "true"], None);
    setup(
        &origin,
        &["config", "uploadpack.allowAnySHA1InWant", "true"],
        None,
    );
    fs::write(origin.join("a.txt"), "one\n").unwrap();
    setup(&origin, &["add", "."], None);
    setup(&origin, &["commit", "-q", "-m", "one"], None);
    let sha = setup(&origin, &["rev-parse", "HEAD"], None);
    let url = format!(
        "file://{}{}",
        if slash(&origin).starts_with('/') {
            ""
        } else {
            "/"
        },
        slash(&origin)
    );
    let clone = root.join("clone");
    let git = find_git()?;
    let out = Command::new(git)
        .current_dir(root)
        .args([
            "-c",
            "protocol.file.allow=always",
            "clone",
            "-q",
            "--filter=blob:none",
            "--no-checkout",
            &url,
            "clone",
        ])
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .output()
        .ok()?;
    assert!(
        out.status.success(),
        "the partial clone could not be made: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    Some((clone, sha))
}

#[test]
fn a_partial_clone_that_names_a_fetch_program_is_not_asked_to_fetch() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("partial");
    fs::create_dir_all(root.join("markers")).unwrap();
    let Some((clone, sha)) = partial_clone(&root) else {
        return;
    };
    let hook = lure(&root, "uploadpack");
    setup(&clone, &["config", "remote.origin.uploadpack", &hook], None);

    // the control: read bare, git fetches the file, and starts what the repository names to answer it
    let bare = Command::new(git)
        .current_dir(&clone)
        .args([
            "cat-file",
            "blob",
            &setup(&clone, &["ls-tree", "HEAD", "a.txt"], None)
                .split_whitespace()
                .nth(2)
                .unwrap()
                .to_string(),
        ])
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env(
            "GIT_CONFIG_GLOBAL",
            if cfg!(windows) { "NUL" } else { "/dev/null" },
        )
        .stdin(Stdio::null())
        .output()
        .unwrap();
    let seen = spawned(&root, &String::from_utf8_lossy(&bare.stderr));
    assert!(
        !seen.is_empty(),
        "the control saw no spawn, so this test could not see one"
    );
    let _ = fs::remove_dir_all(root.join("markers"));
    fs::create_dir_all(root.join("markers")).unwrap();

    assert_eq!(read_in(git, &clone, "a.txt", &sha), HistoryRead::NotHere);
    assert!(matches!(
        log_in(git, &clone, "a.txt"),
        HistoryLog::Commits { .. }
    ));
    assert_eq!(spawned(&root, ""), Vec::<String>::new());

    // the remote itself a command
    setup(
        &clone,
        &["config", "--unset", "remote.origin.uploadpack"],
        None,
    );
    let ext = lure(&root, "ext");
    setup(
        &clone,
        &["config", "remote.origin.url", &format!("ext::sh {ext}")],
        None,
    );
    setup(&clone, &["config", "protocol.ext.allow", "always"], None);
    assert_eq!(read_in(git, &clone, "a.txt", &sha), HistoryRead::NotHere);
    assert_eq!(spawned(&root, ""), Vec::<String>::new());
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_gitfile_that_does_not_name_itself_back_is_refused_and_a_worktrees_is_followed() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("gitfile");
    let victim = root.join("victim");
    fs::create_dir_all(&victim).unwrap();
    setup(&victim, &["init", "-q", "-b", "main", "."], None);
    fs::write(victim.join("mine.txt"), "mine\n").unwrap();
    setup(&victim, &["add", "."], None);
    setup(&victim, &["commit", "-q", "-m", "mine"], None);
    let lure_dir = root.join("lure");
    fs::create_dir_all(&lure_dir).unwrap();
    fs::write(
        lure_dir.join(".git"),
        format!("gitdir: {}/.git\n", slash(&victim)),
    )
    .unwrap();
    fs::write(lure_dir.join("planted.txt"), "x\n").unwrap();
    assert!(matches!(
        locate(&lure_dir.join("planted.txt")),
        Locate::Refused(Refusal::Gitfile, _)
    ));

    let linked = root.join("linked");
    setup(
        &victim,
        &["worktree", "add", "-q", &slash(&linked), "-b", "side"],
        None,
    );
    let Locate::Found(found) = locate(&linked.join("mine.txt")) else {
        panic!("a linked worktree is read")
    };
    assert_eq!(found.rel, "mine.txt");
    assert!(matches!(
        log_in(git, &found.root, &found.rel),
        HistoryLog::Commits { .. }
    ));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn an_untracked_file_a_new_repository_and_a_folder_with_none_say_so() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("kinds");
    let repo = root.join("repo");
    fs::create_dir_all(&repo).unwrap();
    setup(&repo, &["init", "-q", "-b", "main", "."], None);
    assert_eq!(log_in(git, &repo, "a.txt"), HistoryLog::None);
    fs::write(repo.join("a.txt"), "x\n").unwrap();
    setup(&repo, &["add", "."], None);
    setup(&repo, &["commit", "-q", "-m", "x"], None);
    assert_eq!(log_in(git, &repo, "untracked.txt"), HistoryLog::None);
    let _ = fs::remove_dir_all(&root);
}

// ---- what the repository's own data can reach ---------------------------------------------------------------------

#[test]
fn any_include_in_the_settings_text_is_found_however_it_is_written() {
    assert!(!config_has_include(
        "[core]\n\tbare = false\n[remote \"origin\"]\n\turl = //nas/git/repo\n"
    ));
    for text in [
        "[include]\n\tpath = ../shared.cfg\n",
        "[INCLUDE]\n\tpath = x\n",
        "[includeIf \"gitdir:/x/\"]\n\tpath = y\n",
        "[ include ]\n\tpath = y\n",
        "[include] path = //s/x",
        // a value continued on the next line, and a split quote, as the two ways round a hand-written reader
        "[include]\n\tpath = \\\n//10.255.255.1/x\n",
        "[include]\n\tpath = \"/\"/10.255.255.1/x\n",
        "[inc\\\nlude]\n\tpath = x\n",
        "[\"include\"]\n\tpath = x\n",
    ] {
        assert!(config_has_include(text), "{text:?}");
    }
}

/// A repository on disk with a `.git` folder and one file, for the checks that read only the repository's own files.
fn bare_repo(root: &Path) -> (PathBuf, PathBuf) {
    let work = root.join("w");
    let dot = work.join(".git");
    fs::create_dir_all(dot.join("objects").join("info")).unwrap();
    fs::write(work.join("a.txt"), "x\n").unwrap();
    (work.join("a.txt"), dot)
}

#[test]
fn a_repository_with_an_include_or_alternates_is_refused_before_git_runs_and_one_without_is_read() {
    let root = scratch("data");
    let (file, dot) = bare_repo(&root);
    assert!(matches!(locate(&file), Locate::Found(_)));
    fs::write(dot.join("config"), "[core]\n\tbare = false\n").unwrap();
    assert!(matches!(locate(&file), Locate::Found(_)));

    // the four ways round a check of the include's own value
    fs::write(
        root.join("mid.cfg"),
        "[include]\n\tpath = //10.255.255.1/x/y.cfg\n",
    )
    .unwrap();
    let started = std::time::Instant::now();
    for text in [
        format!("[include]\n\tpath = {}/mid.cfg\n", slash(&root)),
        "[include]\n\tpath = \\\n//10.255.255.1/x\n".to_string(),
        "[include]\n\tpath = \"/\"/10.255.255.1/x\n".to_string(),
        "[includeIf \"onbranch:main\"]\n\tpath = //127.0.0.1/c$/x.cfg\n".to_string(),
    ] {
        fs::write(dot.join("config"), &text).unwrap();
        assert!(
            matches!(locate(&file), Locate::Refused(Refusal::Includes, _)),
            "{text:?}"
        );
    }
    fs::write(dot.join("config"), "[core]\n").unwrap();
    fs::write(
        dot.join("config.worktree"),
        "[includeIf \"onbranch:main\"]\n\tpath = x\n",
    )
    .unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Includes, _)
    ));
    fs::remove_file(dot.join("config.worktree")).unwrap();

    // one byte that is not UTF-8 beside an include or an alternate: git reads the bytes, so the check must too
    fs::write(
        dot.join("config"),
        b"# caf\xE9\n[include]\n\tpath = //10.255.255.1/x/y.cfg\n",
    )
    .unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Includes, _)
    ));
    fs::write(dot.join("config"), "[core]\n").unwrap();
    let alt = dot.join("objects").join("info").join("alternates");
    fs::write(&alt, b"# \xFF\n//10.255.255.1/x/objects\n").unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Includes, _)
    ));
    // and a settings file that cannot be read at all is not "nothing found"
    fs::remove_file(&alt).unwrap();
    fs::remove_file(dot.join("config")).unwrap();
    fs::create_dir(dot.join("config")).unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Includes, _)
    ));
    fs::remove_dir(dot.join("config")).unwrap();
    fs::write(dot.join("config"), "[core]\n").unwrap();

    // objects borrowed from another folder, which may itself borrow from a share
    let other = root.join("other");
    fs::create_dir_all(other.join("info")).unwrap();
    fs::write(
        other.join("info").join("alternates"),
        "//10.255.255.1/x/objects\n",
    )
    .unwrap();
    fs::write(&alt, format!("{}\n", slash(&other))).unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Includes, _)
    ));
    fs::write(&alt, "# nothing\n\n").unwrap();
    assert!(matches!(locate(&file), Locate::Found(_)));
    fs::remove_file(&alt).unwrap();
    assert!(
        started.elapsed() < Duration::from_secs(5),
        "a refusal opens nothing on a share"
    );

    // a .git folder that names another repository's folder shows that repository's past as this one's
    fs::write(dot.join("commondir"), "../../elsewhere/.git\n").unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Gitfile, _)
    ));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_path_a_repository_file_names_is_checked_for_a_share_before_anything_is_opened() {
    let root = scratch("named");
    let started = std::time::Instant::now();
    // a linked worktree: its .git file names a folder, which names the .git back, and names the common folder
    let work = root.join("wt");
    let git_dir = root.join("main").join(".git").join("worktrees").join("wt");
    fs::create_dir_all(&work).unwrap();
    fs::create_dir_all(&git_dir).unwrap();
    fs::write(work.join("a.txt"), "x\n").unwrap();
    fs::write(work.join(".git"), format!("gitdir: {}\n", slash(&git_dir))).unwrap();
    let file = work.join("a.txt");

    // the back-pointer names a share: refused, not canonicalised (which would contact the host)
    for back in [
        "//10.255.255.1/x/.git",
        "\\\\10.255.255.1\\x\\.git",
        "\\\\.\\UNC\\10.255.255.1\\x\\.git",
    ] {
        fs::write(git_dir.join("gitdir"), format!("{back}\n")).unwrap();
        assert!(
            matches!(locate(&file), Locate::Refused(Refusal::Gitfile, _)),
            "{back}"
        );
    }
    // the folder it names back is right; the commondir value names a share: refused before its settings are read
    fs::write(
        git_dir.join("gitdir"),
        format!("{}\n", slash(&work.join(".git"))),
    )
    .unwrap();
    assert!(matches!(locate(&file), Locate::Found(_)));
    for common in [
        "//10.255.255.1/x/.git",
        "\\\\10.255.255.1\\x\\.git",
        "\\\\.\\UNC\\10.255.255.1\\x",
    ] {
        fs::write(git_dir.join("commondir"), format!("{common}\n")).unwrap();
        assert!(
            matches!(locate(&file), Locate::Refused(Refusal::Unc, _)),
            "{common}"
        );
    }
    assert!(
        started.elapsed() < Duration::from_secs(5),
        "took {:?}",
        started.elapsed()
    );
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_real_git_is_named_where_git_for_windows_wraps_it() {
    let root = scratch("realgit");
    fs::create_dir_all(root.join("cmd")).unwrap();
    fs::create_dir_all(root.join("mingw64").join("bin")).unwrap();
    fs::write(root.join("cmd").join("git.exe"), "").unwrap();
    assert_eq!(
        real_git(&root.join("cmd").join("git.exe")),
        root.join("cmd").join("git.exe")
    );
    fs::write(root.join("mingw64").join("bin").join("git.exe"), "").unwrap();
    assert_eq!(
        real_git(&root.join("cmd").join("git.exe")),
        root.join("mingw64").join("bin").join("git.exe")
    );
    let plain = root.join("usr").join("bin").join("git");
    assert_eq!(real_git(&plain), plain);
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_mailmap_on_a_share_and_a_log_that_prints_utf_16_do_not_stop_the_log() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("mailmap");
    let repo = root.join("repo");
    fs::create_dir_all(&repo).unwrap();
    setup(&repo, &["init", "-q", "-b", "main", "."], None);
    fs::write(repo.join("a.txt"), "one\n").unwrap();
    setup(&repo, &["add", "."], None);
    setup(&repo, &["commit", "-q", "-m", "one"], None);
    // git reads the mailmap on every log; an address on an unroutable host would hold it for the share's whole timeout
    // (on Windows only: elsewhere `//10.255.255.1/x/y` is an ordinary missing path, so there this case cannot fail)
    setup(
        &repo,
        &["config", "mailmap.file", "//10.255.255.1/x/y"],
        None,
    );
    setup(
        &repo,
        &["config", "i18n.logOutputEncoding", "UTF-16LE"],
        None,
    );
    let started = std::time::Instant::now();
    let got = log_in(git, &repo, "a.txt");
    assert!(
        matches!(&got, HistoryLog::Commits { commits, .. } if commits.len() == 1 && commits[0].subject == "one"),
        "{got:?}"
    );
    assert!(
        started.elapsed() < Duration::from_secs(10),
        "took {:?}",
        started.elapsed()
    );
    let _ = fs::remove_dir_all(&root);
}

// ---- renames, submodules, relative pointers, grafts, shallow, case, superseded reads ------------------------------------

fn commit_all(repo: &Path, msg: &str) {
    setup(repo, &["add", "-A"], None);
    setup(repo, &["commit", "-q", "-m", msg], None);
}

fn fresh_repo(root: &Path, name: &str) -> PathBuf {
    let repo = root.join(name);
    fs::create_dir_all(&repo).unwrap();
    setup(&repo, &["init", "-q", "-b", "main", "."], None);
    repo
}

#[test]
fn the_list_follows_a_rename_and_each_version_is_read_at_the_name_it_had() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("rename");
    let repo = fresh_repo(&root, "repo");
    let body = "the same long enough body\nline two\nline three\nline four\n";
    fs::write(repo.join("old name.txt"), body).unwrap();
    commit_all(&repo, "one");
    setup(&repo, &["mv", "old name.txt", "new é.txt"], None);
    commit_all(&repo, "two");
    fs::write(repo.join("new é.txt"), format!("{body}five\n")).unwrap();
    commit_all(&repo, "three");
    let HistoryLog::Commits { commits, .. } = log_in(git, &repo, "new é.txt") else {
        panic!("a list")
    };
    let subjects: Vec<&str> = commits.iter().map(|c| c.subject.as_str()).collect();
    assert_eq!(subjects, ["three", "two", "one"]);
    assert_eq!(commits[2].path, "old name.txt");
    assert_eq!(commits[0].path, "new é.txt");
    // the oldest commit holds the file only under the old name
    assert_eq!(
        read_in(git, &repo, "new é.txt", &commits[2].sha),
        HistoryRead::Bytes(body.as_bytes().to_vec())
    );
    assert_eq!(
        read_in(git, &repo, "new é.txt", &commits[0].sha),
        HistoryRead::Bytes(format!("{body}five\n").into_bytes())
    );
    // a commit that is not of this file's history is not read, whatever it holds
    fs::write(repo.join("other.txt"), "other\n").unwrap();
    commit_all(&repo, "four");
    let head = setup(&repo, &["rev-parse", "HEAD"], None);
    assert_eq!(
        read_in(git, &repo, "new é.txt", &head),
        HistoryRead::NotThere
    );
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_file_spelled_in_another_case_than_it_is_tracked_has_its_history_where_case_does_not_matter() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("case");
    let repo = fresh_repo(&root, "repo");
    fs::create_dir_all(repo.join("Sub")).unwrap();
    fs::write(repo.join("Sub").join("Read Me.txt"), "x\n").unwrap();
    commit_all(&repo, "one");
    let want =
        |l: HistoryLog| matches!(l, HistoryLog::Commits { ref commits, .. } if commits.len() == 1);
    let spelled = "sub/READ me.txt";
    assert_eq!(
        log_until(git, &repo, spelled, false, &|| false),
        HistoryLog::None
    );
    assert!(want(log_until(git, &repo, spelled, true, &|| false)));
    let sha = setup(&repo, &["rev-parse", "HEAD"], None);
    assert_eq!(
        read_until(git, &repo, spelled, &sha, true),
        HistoryRead::Bytes(b"x\n".to_vec())
    );
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_log_read_that_was_superseded_runs_no_git_and_is_dropped() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("superseded");
    let repo = fresh_repo(&root, "repo");
    fs::write(repo.join("a.txt"), "x\n").unwrap();
    commit_all(&repo, "one");
    assert_eq!(
        log_until(git, &repo, "a.txt", false, &|| true),
        HistoryLog::Superseded
    );
    assert!(matches!(
        log_until(git, &repo, "a.txt", false, &|| false),
        HistoryLog::Commits { .. }
    ));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_submodule_and_a_worktree_that_name_each_other_by_relative_paths_are_read() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("relative");
    let inner = fresh_repo(&root, "inner");
    fs::write(inner.join("lib.txt"), "lib\n").unwrap();
    commit_all(&inner, "lib one");
    let outer = fresh_repo(&root, "outer");
    fs::write(outer.join("a.txt"), "a\n").unwrap();
    commit_all(&outer, "outer one");
    setup(
        &outer,
        &["submodule", "add", "-q", &slash(&inner), "sub"],
        None,
    );
    let file = outer.join("sub").join("lib.txt");
    let Locate::Found(found) = locate(&file) else {
        panic!("a submodule is read")
    };
    assert_eq!(found.rel, "lib.txt");
    assert!(matches!(
        log_in(git, &found.root, &found.rel),
        HistoryLog::Commits { .. }
    ));

    // a linked worktree whose two pointers are written relative (what `worktree.useRelativePaths` does)
    let linked = root.join("linked");
    setup(
        &outer,
        &["worktree", "add", "-q", &slash(&linked), "-b", "side"],
        None,
    );
    let wt_git = outer.join(".git").join("worktrees").join("linked");
    fs::write(
        linked.join(".git"),
        "gitdir: ../outer/.git/worktrees/linked\n",
    )
    .unwrap();
    fs::write(wt_git.join("gitdir"), "../../../../linked/.git\n").unwrap();
    assert!(matches!(locate(&linked.join("a.txt")), Locate::Found(_)));
    // the same pointer, naming another folder: refused
    fs::write(wt_git.join("gitdir"), "../../../../outer/.git\n").unwrap();
    assert!(matches!(
        locate(&linked.join("a.txt")),
        Locate::Refused(Refusal::Gitfile, _)
    ));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_submodule_setting_that_names_another_folder_a_share_or_nothing_is_refused() {
    let root = scratch("subhostile");
    let sub = root.join("sub");
    let git_dir = root.join("super").join(".git").join("modules").join("sub");
    fs::create_dir_all(&sub).unwrap();
    fs::create_dir_all(&git_dir).unwrap();
    fs::write(sub.join("f.txt"), "x\n").unwrap();
    fs::write(sub.join(".git"), "gitdir: ../super/.git/modules/sub\n").unwrap();
    let file = sub.join("f.txt");
    let cfg = |value: &str| {
        fs::write(
            git_dir.join("config"),
            format!("[core]\n\tworktree = {value}\n"),
        )
        .unwrap()
    };
    // no setting at all: the folder does not name this one back
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Gitfile, _)
    ));
    cfg("../../../../sub");
    assert!(matches!(locate(&file), Locate::Found(_)));
    for value in [
        "../../../../super",
        "../../../../sub/..",
        "../../../../../../../../../../../../etc",
        "//10.255.255.1/x",
        "\\\\10.255.255.1\\x",
        "",
    ] {
        cfg(value);
        assert!(
            matches!(locate(&file), Locate::Refused(Refusal::Gitfile, _)),
            "{value:?}"
        );
    }
    // a setting in another section is not the setting
    fs::write(
        git_dir.join("config"),
        "[other]\n\tworktree = ../../../../sub\n[core]\n\tbare = false\n",
    )
    .unwrap();
    assert!(matches!(
        locate(&file),
        Locate::Refused(Refusal::Gitfile, _)
    ));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_grafts_file_refuses_the_repository_and_a_shallow_one_says_so() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("grafts");
    let repo = fresh_repo(&root, "repo");
    fs::write(repo.join("a.txt"), "1\n").unwrap();
    commit_all(&repo, "one");
    fs::write(repo.join("a.txt"), "2\n").unwrap();
    commit_all(&repo, "two");
    let file = repo.join("a.txt");
    assert!(matches!(
        locate(&file),
        Locate::Found(Located { shallow: false, .. })
    ));

    // an empty or commented grafts file grafts nothing
    let info = repo.join(".git").join("info");
    fs::create_dir_all(&info).unwrap();
    fs::write(info.join("grafts"), "# nothing\n\n").unwrap();
    assert!(matches!(locate(&file), Locate::Found(_)));
    let head = setup(&repo, &["rev-parse", "HEAD"], None);
    fs::write(info.join("grafts"), format!("{head}\n")).unwrap();
    assert!(matches!(locate(&file), Locate::Refused(Refusal::Grafts, _)));
    // a linked worktree reads its common folder's
    let linked = root.join("linked");
    fs::remove_file(info.join("grafts")).unwrap();
    setup(
        &repo,
        &["worktree", "add", "-q", &slash(&linked), "-b", "side"],
        None,
    );
    assert!(matches!(locate(&linked.join("a.txt")), Locate::Found(_)));
    fs::write(info.join("grafts"), format!("{head}\n")).unwrap();
    assert!(matches!(
        locate(&linked.join("a.txt")),
        Locate::Refused(Refusal::Grafts, _)
    ));
    fs::remove_file(info.join("grafts")).unwrap();

    // a shallow clone lists what it has and says it is shallow
    let shallow = root.join("shallow");
    setup(
        &root,
        &[
            "clone",
            "-q",
            "--depth",
            "1",
            &format!("file:///{}", slash(&repo).trim_start_matches('/')),
            "shallow",
        ],
        None,
    );
    let Locate::Found(found) = locate(&shallow.join("a.txt")) else {
        panic!("found")
    };
    assert!(found.shallow);
    let got = log_of(&shallow.join("a.txt"), &|| false);
    assert!(
        matches!(&got, HistoryLog::Commits { commits, shallow: true, .. } if commits.len() == 1),
        "{got:?}"
    );
    let _ = git;
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn a_blobless_clone_whose_file_was_renamed_with_edits_still_lists_its_commits() {
    let Some(git) = git_or_skip() else { return };
    let root = scratch("blobless-rename");
    let origin = fresh_repo(&root, "origin");
    setup(&origin, &["config", "uploadpack.allowFilter", "true"], None);
    setup(
        &origin,
        &["config", "uploadpack.allowAnySHA1InWant", "true"],
        None,
    );
    let body: String = (0..40).map(|i| format!("line number {i}\n")).collect();
    fs::write(origin.join("old.txt"), &body).unwrap();
    commit_all(&origin, "one");
    setup(&origin, &["mv", "old.txt", "new.txt"], None);
    fs::write(origin.join("new.txt"), format!("{body}added\nmore\n")).unwrap();
    commit_all(&origin, "two");
    fs::write(
        origin.join("new.txt"),
        format!("{body}added\nmore\nand more\n"),
    )
    .unwrap();
    commit_all(&origin, "three");
    let url = format!("file:///{}", slash(&origin).trim_start_matches('/'));
    setup(
        &root,
        &[
            "clone",
            "-q",
            "--filter=blob:none",
            "--no-checkout",
            &url,
            "clone",
        ],
        None,
    );
    let clone = root.join("clone");
    let got = log_in(git, &clone, "new.txt");
    assert!(
        matches!(&got, HistoryLog::Commits { commits, .. } if commits.len() >= 2),
        "{got:?}"
    );
    let _ = fs::remove_dir_all(&root);
}
