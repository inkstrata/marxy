//! A folder the reader browsed in the explorer: listed, its entries' facts given, a file directly in it read on rest, and
//! nothing more. Each refusal the rule promises has its own case.

use super::tests::{code, link_dir, Tree};
use super::*;
use crate::commands::browse::{
    browse_again_in, browse_dir_in, browse_dir_with, file_system, keeps_folder_times, kept_online,
    list_all_with, macos_dataless, read_rest_in, read_rest_with, stamp_on, windows_kept_online,
    MAX_REST_BYTES,
};
use crate::commands::fs::{read_dir_in, read_file_in, read_head_in, stat_in};
use std::fs;

fn browsed(t: &Tree, rel: &str) -> RwLock<OpenedSet> {
    let set = RwLock::new(OpenedSet::default());
    browse(&set, &t.s(rel)).unwrap();
    set
}

fn names(set: &RwLock<OpenedSet>, dir: &str) -> Vec<String> {
    browse_dir_in(set, dir)
        .unwrap()
        .entries
        .into_iter()
        .map(|e| e.name)
        .collect()
}

#[test]
fn a_browsed_folder_is_listed_and_a_file_directly_in_it_is_read_on_rest() {
    let t = Tree::new("browse-flat");
    let set = browsed(&t, "inside");
    assert_eq!(names(&set, &t.s("inside")), [".env", "a.md", "sub"]);
    assert!(read_dir_in(&set, t.s("inside")).is_ok());
    assert_eq!(
        read_rest_in(&set, &t.s("inside/a.md"), 64).unwrap(),
        b"# a\n"
    );
    assert_eq!(
        read_rest_in(&set, &t.s("inside/.env"), 64).unwrap(),
        b"KEY=1\n"
    );
    assert!(
        stat_in(&set, t.s("inside/sub")).unwrap().is_some(),
        "a folder in it gives its facts"
    );
}

#[test]
fn browsing_never_opens_a_file_to_the_readers_search_or_a_tree_watch() {
    let t = Tree::new("browse-noread");
    let set = browsed(&t, "inside");
    assert_eq!(code(read_file_in(&set, &t.s("inside/a.md"))), "outside");
    assert_eq!(code(read_head_in(&set, &t.s("inside/a.md"), 4)), "outside");
    // A tree watch and content search ask `Read` of the folder itself.
    assert_eq!(code(check(&set, &t.s("inside"), Need::Read)), "outside");
    assert!(!holds(&set, &t.0.join("inside/a.md"), Need::Read));
}

#[test]
fn a_browsed_folder_is_never_written_or_made_in() {
    let t = Tree::new("browse-nowrite");
    let set = browsed(&t, "inside");
    for need in [Need::Write, Need::Create] {
        assert_eq!(
            code(check(&set, &t.s("inside/a.md"), need)),
            "outside",
            "{need:?}"
        );
        assert_eq!(
            code(check(&set, &t.s("inside/new.md"), need)),
            "outside",
            "{need:?}"
        );
    }
    assert_eq!(
        code(hold_parent(&set, &t.0.join("inside/new.md"), Need::Create)),
        "outside"
    );
}

#[test]
fn a_file_one_folder_down_is_not_read_and_the_folder_below_is_not_listed() {
    let t = Tree::new("browse-down");
    let set = browsed(&t, "inside");
    assert_eq!(
        code(read_rest_in(&set, &t.s("inside/sub/b.md"), 64)),
        "outside"
    );
    assert_eq!(code(browse_dir_in(&set, &t.s("inside/sub"))), "outside");
    assert_eq!(code(read_dir_in(&set, t.s("inside/sub"))), "outside");
    assert_eq!(code(stat_in(&set, t.s("inside/sub/b.md"))), "outside");
    // Nor the folder above it, nor beside it.
    assert_eq!(code(browse_dir_in(&set, &t.0.to_string_lossy())), "outside");
    assert_eq!(
        code(read_rest_in(&set, &t.s("outside/secret.md"), 64)),
        "outside"
    );
    // Going into the folder below is a browse of its own.
    browse(&set, &t.s("inside/sub")).unwrap();
    assert_eq!(
        read_rest_in(&set, &t.s("inside/sub/b.md"), 64).unwrap(),
        b"# b\n"
    );
}

#[test]
fn what_a_document_names_never_lists_or_reads_through_a_browsed_folder() {
    let t = Tree::new("browse-doc");
    // A link followed in a document opens that file: its folder's names, never the folder below or beside.
    let set = RwLock::new(OpenedSet::default());
    open_file(&set, &t.s("inside/a.md"));
    assert_eq!(code(browse_dir_in(&set, &t.s("inside/sub"))), "outside");
    assert_eq!(
        code(read_rest_in(&set, &t.s("inside/sub/b.md"), 64)),
        "outside"
    );
    assert_eq!(code(read_rest_in(&set, &t.s("inside/.env"), 64)), "outside");
    // What a document loads (an image, `marxy-file://`) is served by its own rule, which a browsed folder is not part of.
    let set = browsed(&t, "inside");
    assert_eq!(
        served::resolve(&set, &t.0.join("inside/a.md")),
        Err(Refusal::Outside)
    );
    assert!(served::open_judged(&set, &t.s("inside/a.md")).is_err());
}

#[test]
fn a_drive_root_is_browsable_but_never_a_place() {
    let t = Tree::new("browse-root");
    let root =
        t.0.ancestors()
            .last()
            .unwrap()
            .to_string_lossy()
            .into_owned();
    let set = RwLock::new(OpenedSet::default());
    browse(&set, &root).unwrap();
    assert!(browse_dir_in(&set, &root).is_ok());
    assert_eq!(code(open_root(&set, &root)), "outside");
    assert_eq!(code(open_picked_folder(&set, &root)), "outside");
    // Flat: the root's own names, never a file deep under it.
    assert_eq!(code(read_rest_in(&set, &t.s("inside/a.md"), 64)), "outside");
}

#[test]
fn a_relative_path_a_file_and_a_shares_name_are_not_browsed() {
    let t = Tree::new("browse-refuse");
    let set = RwLock::new(OpenedSet::default());
    assert_eq!(code(browse(&set, "inside")), "invalid");
    assert_eq!(code(browse(&set, &t.s("inside/a.md"))), "invalid");
    assert_eq!(code(browse(&set, &t.s("nowhere"))), "not-found");
    #[cfg(windows)]
    {
        assert_eq!(code(browse(&set, r"\\server\share")), "outside");
        assert_eq!(code(browse(&set, r"\\server\share\docs")), "outside");
        assert_eq!(code(browse(&set, r"\\?\UNC\server\share\docs")), "outside");
    }
}

#[test]
fn a_link_in_a_browsed_folder_is_flagged_with_where_it_leads_and_judged_there() {
    let t = Tree::new("browse-link");
    let gone = t.0.join("gone");
    fs::create_dir_all(&gone).unwrap();
    assert!(
        link_dir(&t.0.join("outside"), &t.0.join("inside/escape")),
        "could not make a link or a junction"
    );
    assert!(link_dir(&gone, &t.0.join("inside/dangling")));
    fs::remove_dir(&gone).unwrap();
    let set = browsed(&t, "inside");
    let listed = browse_dir_in(&set, &t.s("inside")).unwrap();
    let entry = |n: &str| listed.entries.iter().find(|e| e.name == n).unwrap();
    let escape = entry("escape").link.as_ref().unwrap();
    assert_eq!(escape.leads, "folder");
    assert_eq!(
        dunce::canonicalize(&escape.to).unwrap(),
        t.0.join("outside")
    );
    assert!(entry("escape").is_dir);
    assert_eq!(entry("dangling").link.as_ref().unwrap().leads, "nowhere");
    assert!(!entry("dangling").is_dir);
    // The link is not followed out: what lies through it is outside, read or listed.
    assert_eq!(
        code(read_rest_in(&set, &t.s("inside/escape/secret.md"), 64)),
        "outside"
    );
    assert_eq!(code(browse_dir_in(&set, &t.s("inside/escape"))), "outside");
    // A file link that leads out of the folder is judged where it leads (it needs a real symlink).
    let file_link = t.0.join("inside/secret-link.md");
    #[cfg(unix)]
    let made = std::os::unix::fs::symlink(t.0.join("outside/secret.md"), &file_link).is_ok();
    #[cfg(windows)]
    let made =
        std::os::windows::fs::symlink_file(t.0.join("outside/secret.md"), &file_link).is_ok();
    if made {
        assert_eq!(
            code(read_rest_in(&set, &t.s("inside/secret-link.md"), 64)),
            "outside"
        );
    }
}

#[test]
fn hidden_names_and_the_folders_search_leaves_out_are_flagged() {
    let t = Tree::new("browse-flags");
    fs::create_dir_all(t.0.join("inside/node_modules")).unwrap();
    fs::create_dir_all(t.0.join("inside/.cache")).unwrap();
    let set = browsed(&t, "inside");
    let listed = browse_dir_in(&set, &t.s("inside")).unwrap();
    let entry = |n: &str| listed.entries.iter().find(|e| e.name == n).unwrap();
    assert!(entry(".env").hidden);
    assert_eq!(
        entry(".env").left_out,
        None,
        "a dot file is hidden, not a folder left out"
    );
    assert!(entry(".cache").hidden);
    assert_eq!(entry(".cache").left_out, Some("dot"));
    assert_eq!(entry("node_modules").left_out, Some("denied"));
    assert!(!entry("node_modules").hidden);
    assert!(!entry("a.md").hidden && entry("a.md").left_out.is_none());
    assert_eq!(listed.total, listed.entries.len());
}

#[test]
fn a_listing_keeps_its_first_entries_and_counts_them_all() {
    let t = Tree::new("browse-cap");
    for i in 0..7 {
        fs::write(t.0.join(format!("inside/n{i}.txt")), b"x").unwrap();
    }
    let listed = list_all_with(&t.s("inside"), &t.0.join("inside"), 4, kept_online).unwrap();
    assert_eq!(listed.entries.len(), 4);
    assert_eq!(listed.total, 10);
}

#[test]
fn a_read_on_rest_stops_at_its_cap() {
    let t = Tree::new("browse-rest-cap");
    let big = vec![b'x'; (MAX_REST_BYTES + 4096) as usize];
    fs::write(t.0.join("inside/big.log"), &big).unwrap();
    let set = browsed(&t, "inside");
    let read = read_rest_in(&set, &t.s("inside/big.log"), u64::MAX).unwrap();
    assert_eq!(read.len() as u64, MAX_REST_BYTES);
    assert_eq!(
        read_rest_in(&set, &t.s("inside/big.log"), 5).unwrap(),
        b"xxxxx"
    );
    assert_eq!(code(read_rest_in(&set, &t.s("inside/sub"), 5)), "invalid");
}

#[test]
fn only_a_folder_held_by_browsing_alone_counts_as_browsed_for_the_watch() {
    let t = Tree::new("browse-watch");
    let set = browsed(&t, "inside");
    let inside = t.0.join("inside");
    assert!(browsed_only(&set, &inside, Need::Folder));
    open_root(&set, &t.s("inside")).unwrap();
    assert!(!browsed_only(&set, &inside, Need::Folder));
    assert!(!crate::commands::browse::on_network(&inside));
}

#[test]
fn the_attributes_that_keep_a_file_online_are_told_apart() {
    // Windows: offline, recall on open, recall on data access; the ordinary attributes are not.
    assert!(windows_kept_online(0x1000));
    assert!(windows_kept_online(0x4_0000));
    assert!(windows_kept_online(0x40_0000));
    assert!(windows_kept_online(0x20 | 0x40_0000));
    assert!(!windows_kept_online(0x20 | 0x2 | 0x4));
    assert!(!windows_kept_online(0));
    // macOS: the dataless flag, not the hidden flag.
    assert!(macos_dataless(0x4000_0000));
    assert!(macos_dataless(0x4000_0000 | 0x8000));
    assert!(!macos_dataless(0x8000));
    assert!(!macos_dataless(0));
}

#[test]
fn an_ordinary_file_and_a_folder_are_not_kept_online() {
    let t = Tree::new("browse-online");
    let set = browsed(&t, "inside");
    let listed = browse_dir_in(&set, &t.s("inside")).unwrap();
    assert!(listed.entries.iter().all(|e| !e.online_only));
    assert!(!kept_online(
        &fs::metadata(t.0.join("inside/a.md")).unwrap()
    ));
    assert!(!kept_online(&fs::metadata(t.0.join("inside/sub")).unwrap()));
    assert_eq!(read_rest_in(&set, &t.s("inside/a.md"), 3).unwrap().len(), 3);
}

/// A test's own decision: a file of exactly seven bytes is kept online.
fn seven_is_online(meta: &fs::Metadata) -> bool {
    meta.is_file() && meta.len() == 7
}

#[test]
fn a_file_the_decision_calls_online_is_flagged_and_refused_on_rest_but_never_read() {
    let t = Tree::new("browse-online-wired");
    fs::write(t.0.join("inside/cloud.md"), b"1234567").unwrap();
    fs::write(t.0.join("inside/near.md"), b"123456").unwrap();
    let set = browsed(&t, "inside");
    let listed = browse_dir_with(&set, &t.s("inside"), seven_is_online).unwrap();
    let flag = |n: &str| {
        listed
            .entries
            .iter()
            .find(|e| e.name == n)
            .unwrap()
            .online_only
    };
    assert!(flag("cloud.md"));
    assert!(!flag("near.md") && !flag("a.md") && !flag("sub"));
    let refused = read_rest_with(&set, &t.s("inside/cloud.md"), 3, seven_is_online);
    assert_eq!(code(refused), "online-only");
    assert_eq!(
        read_rest_with(&set, &t.s("inside/near.md"), 3, seven_is_online).unwrap(),
        b"123"
    );
}

#[test]
fn a_link_to_a_file_the_decision_calls_online_is_flagged_and_refused_where_it_leads() {
    let t = Tree::new("browse-online-link");
    fs::write(t.0.join("inside/cloud.md"), b"1234567").unwrap();
    if !link_file(&t.0.join("inside/cloud.md"), &t.0.join("inside/via.md")) {
        println!("file-link: skipped: file symbolic links need Developer Mode or elevation");
        return;
    }
    let set = browsed(&t, "inside");
    let listed = browse_dir_with(&set, &t.s("inside"), seven_is_online).unwrap();
    assert!(
        listed
            .entries
            .iter()
            .find(|e| e.name == "via.md")
            .unwrap()
            .online_only
    );
    let refused = read_rest_with(&set, &t.s("inside/via.md"), 3, seven_is_online);
    assert_eq!(code(refused), "online-only");
}

/// Makes a file link; false only where Windows lacks the privilege for one, any other failure panics.
fn link_file(to: &std::path::Path, at: &std::path::Path) -> bool {
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(to, at).expect("symlink");
        true
    }
    #[cfg(windows)]
    {
        const ERROR_PRIVILEGE_NOT_HELD: i32 = 1314;
        match std::os::windows::fs::symlink_file(to, at) {
            Ok(()) => true,
            Err(e) if e.raw_os_error() == Some(ERROR_PRIVILEGE_NOT_HELD) => false,
            Err(e) => panic!("symlink_file: {e}"),
        }
    }
}

/// Sets the folder's own time of change, as a folder left alone since then has it.
fn leave_since(dir: &std::path::Path, ago: std::time::Duration) {
    let then = std::time::SystemTime::now() - ago;
    #[cfg(windows)]
    let folder = {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_WRITE_ATTRIBUTES: u32 = 0x100;
        const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
        fs::File::options()
            .access_mode(FILE_WRITE_ATTRIBUTES)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
            .open(dir)
            .unwrap()
    };
    #[cfg(not(windows))]
    let folder = fs::File::open(dir).unwrap();
    folder.set_modified(then).unwrap();
}

#[test]
fn a_folder_asked_for_again_is_listed_only_when_a_name_in_it_changed() {
    let t = Tree::new("browse-again");
    let set = browsed(&t, "inside");
    let dir = t.s("inside");
    let minute = std::time::Duration::from_secs(60);
    // Just made: another change could still leave the same time, so there is no stamp to trust.
    assert_eq!(browse_dir_in(&set, &dir).unwrap().stamp, None);

    leave_since(&t.0.join("inside"), minute);
    let listed = browse_dir_in(&set, &dir).unwrap();
    assert!(!listed.network, "a temporary folder is on this computer");
    let stamp = listed.stamp.expect("a folder left alone has a stamp");
    assert!(browse_again_in(&set, &dir, &stamp).unwrap().is_none());

    let changes: [(&str, fn(&std::path::Path)); 3] = [
        ("made", |d| fs::write(d.join("new.md"), "n").unwrap()),
        ("renamed", |d| {
            fs::rename(d.join("new.md"), d.join("named.md")).unwrap()
        }),
        ("removed", |d| fs::remove_file(d.join("named.md")).unwrap()),
    ];
    for (what, change) in changes {
        leave_since(&t.0.join("inside"), minute);
        let stamp = browse_dir_in(&set, &dir).unwrap().stamp.unwrap();
        change(&t.0.join("inside"));
        let again = browse_again_in(&set, &dir, &stamp).unwrap();
        assert!(again.is_some(), "a name {what} lists the folder again");
    }
}

#[test]
fn only_a_fat_or_exfat_disk_keeps_no_times_for_its_folders() {
    for fat in ["FAT", "FAT32", "exFAT", "exfat", "msdos"] {
        assert!(!keeps_folder_times(fat), "{fat}");
    }
    for other in ["NTFS", "ReFS", "apfs", "hfs", "ext4", "UDF", "fuseblk", ""] {
        assert!(keeps_folder_times(other), "{other}");
    }
    let t = Tree::new("browse-fat");
    leave_since(&t.0.join("inside"), std::time::Duration::from_secs(60));
    let folder = open_held(&t.0.join("inside")).unwrap();
    let now = std::time::SystemTime::now();
    assert!(stamp_on(&folder, now, |_| Some("exFAT".into())).is_none());
    assert!(stamp_on(&folder, now, |_| Some("NTFS".into())).is_some());
    // Nobody can say: it may be one of them, so the folder is listed whole.
    assert!(stamp_on(&folder, now, |_| None).is_none());
    // The system is really asked: a temporary folder's disk has a name, and none of these.
    let name = file_system(&folder).expect("the disk of the temporary folder has a name");
    assert!(!name.is_empty() && keeps_folder_times(&name), "{name}");
}

/// Needs a disk the test cannot make: `MARXY_FAT_DIR` names the top folder of a mounted FAT or exFAT volume.
#[test]
fn a_folder_on_a_fat_disk_has_no_stamp_and_is_listed_at_every_look() {
    let Some(top) = std::env::var_os("MARXY_FAT_DIR") else {
        println!("fat-disk: skipped: MARXY_FAT_DIR names no folder of a FAT or exFAT volume");
        return;
    };
    let top = dunce::canonicalize(top).unwrap();
    let sub = top.join("marxy-stamp");
    let _ = fs::remove_dir_all(&sub);
    fs::create_dir(&sub).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(4100));
    for folder in [&top, &sub] {
        let dir = folder.to_string_lossy().into_owned();
        let set = RwLock::new(OpenedSet::default());
        browse(&set, &dir).unwrap();
        // Long since still, so on any other disk it would have one.
        assert_eq!(browse_dir_in(&set, &dir).unwrap().stamp, None, "{dir}");
        fs::write(folder.join("marxy-new.md"), "n").unwrap();
        let again = browse_again_in(&set, &dir, "0").unwrap().expect("listed");
        assert!(again.entries.iter().any(|e| e.name == "marxy-new.md"));
        fs::remove_file(folder.join("marxy-new.md")).unwrap();
    }
    fs::remove_dir(&sub).unwrap();
}

#[test]
fn a_folder_asked_for_again_is_judged_again_and_one_that_is_gone_says_so() {
    let t = Tree::new("browse-again-gone");
    let set = browsed(&t, "inside/sub");
    assert_eq!(code(browse_again_in(&set, &t.s("inside"), "1")), "outside");
    fs::remove_dir_all(t.0.join("inside/sub")).unwrap();
    assert_eq!(
        code(browse_again_in(&set, &t.s("inside/sub"), "1")),
        "not-found"
    );
}
