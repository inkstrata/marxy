# File verbs: what each system gives

Notes from a web survey, 18 Dec 2026. Each fact says whether its source was read (verified) or not. The report beside this file cites them.

Verified items cite a page that was fetched or searched. Items from general knowledge are marked [unverified]. Several Apple pages are rendered by script and returned nothing usable, so most macOS API facts are [unverified]. Wording taken from a page is paraphrase unless in quotation marks; recheck any text you intend to copy verbatim.

## 1. `trash` crate (trash-rs)

- Version 5.4.2, labelled the "final planned release". The crate is **unmaintained** with no further fixes, security fixes included. Licence MIT. [verified: https://docs.rs/trash/latest/trash/ , https://raw.githubusercontent.com/Byron/trash-rs/master/README.md]
- API: `delete`, `delete_all` (wrappers over `DEFAULT_TRASH_CTX`) and `TrashContext` (preferences). `delete_all` is not atomic, so on error some items may already be trashed. [verified: README]
- `os_limited` (list, restore_all, purge_all) exists on Windows and Freedesktop (Linux and BSD) only, **not macOS**. [verified: README]
- macOS `DeleteMethod` is `Finder` or `NsFileManager`, and the default is **Finder**. [verified: https://raw.githubusercontent.com/Byron/trash-rs/master/src/macos/mod.rs]
  - Finder runs `osascript`. It may ask for extra permission (Automation, per the doc comment), plays the Trash sound, supports "Put Back", and rejects non-UTF-8 paths.
  - NsFileManager is somewhat faster, silent, and needs no permissions. The doc comment says "Put Back" is unavailable on some systems, blaming a macOS bug.
- No call returns the trashed item's new location. The macOS code passes `None` for `resultingItemURL`, and Freedesktop returns `Result<(), Error>` (the location can be derived from `files/<name>` plus `info/*.trashinfo`). [verified: macos/mod.rs, https://raw.githubusercontent.com/Byron/trash-rs/master/src/freedesktop.rs]
- Windows: the code uses `ITransferSource::RecycleItem`, not `IFileOperation` delete. The source says `DeleteItem` deletes **permanently without asking** on a network share. `RecycleItem` either recycles or fails with "Recycle Bin is not available on this drive". It validates all paths first, and one failure does not stop the others. `\\?\` prefixes are converted to shell parsing names, and a test covers paths over 260 characters. [verified: https://raw.githubusercontent.com/Byron/trash-rs/master/src/windows.rs]
- Linux (freedesktop.rs, verified):
  - Same filesystem as home: home trash.
  - Other mount: per-mount `.Trash/$uid` (only if a sticky, non-symlink directory) or `.Trash-$uid`. On PermissionDenied it falls back to the home trash.
  - When rename gives EXDEV it **copies then deletes**. This is not atomic and a failure can leave partial data.
  - Restore fails with RestoreCollision if the original path exists.

## 2. Windows `IFileOperation` flags

[verified: https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-ifileoperation-setoperationflags , https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ns-shellapi-shfileopstructa]

- If you never call `SetOperationFlags`, the default is `FOF_ALLOWUNDO | FOF_NOCONFIRMMKDIR`.
- `FOFX_RECYCLEONDELETE` (Win8+) sends deletes to the Recycle Bin instead of permanently deleting.
- `FOF_ALLOWUNDO` preserves undo information. It is ignored if paths are not fully qualified. Since Vista, undo is held in Explorer.exe and scoped to the user session.
- `FOFX_ADDUNDORECORD` (Win8+) marks the operation as user-invoked and puts it on the undo stack. It is preferred over `FOF_ALLOWUNDO`.
- `FOF_NOCONFIRMATION` answers Yes to All for any dialog.
- `FOF_WANTNUKEWARNING` warns when an item is being destroyed rather than recycled, and "partially overrides" `FOF_NOCONFIRMATION`.
- `FOF_SILENT` hides the progress dialog only.
- `FOF_NOERRORUI` suppresses error dialogs. Without `FOFX_EARLYFAILURE`, an error is treated as Ignore and the rest continues.
- `FOFX_EARLYFAILURE` stops the whole set on the first error. It is valid only with `FOF_NOERRORUI`.
- Bins and size limits [unverified; only forum or third-party sources found]: network shares have no bin. USB flash drives and SD cards typically have none, and external hard drives usually do. An item too big for the bin triggers the "too big" prompt, and confirming deletes it permanently. Sources: https://askleo.com/why-arent-deleted-files-always-moved-into-the-recycle-bin/ , https://techcommunity.microsoft.com/discussions/windows11/can-windows-accidentally-delete-files-without-putting-them-in-the-recycle-bin/4552135
- Whether an app-recycled item appears in Explorer's Ctrl+Z: [unverified]. The documented route is `FOFX_ADDUNDORECORD` or `FOF_ALLOWUNDO`, with undo state held in Explorer.exe as above.

## 3. macOS

- `FileManager.trashItem(at:resultingItemURL:)` [unverified; the Apple page was not renderable]:
  - Returns the new URL through an out-parameter.
  - It throws on volumes with no Trash.
  - "Put Back": the trash-rs doc comment says it is **not reliable** on some systems with this call. [verified: https://raw.githubusercontent.com/Byron/trash-rs/master/src/macos/mod.rs]
- `NSWorkspace.recycle(_:completionHandler:)` [unverified]: the handler gets a `[URL: URL]` map of old to new locations, plus an error.

## 4. FreeDesktop Trash 1.0

[verified: https://specifications.freedesktop.org/trash/1.0/]

- Home trash is `$XDG_DATA_HOME/Trash` and MUST be available.
- Per-mount method 1 is `$topdir/.Trash/$uid`. The sticky bit must be set and it must NOT be a symlink, otherwise it MUST NOT be used. Method 2 is `$topdir/.Trash-$uid`, created on demand.
- Each item needs `info/<name>.trashinfo` starting `[Trash Info]`, with `Path` and `DeletionDate` (`YYYY-MM-DDThh:mm:ss`, local time). Absolute `Path` should be used only in the home trash. The info file is created first, atomically.
- Restore takes the original name from the info file only, never from the `files/` name. Directories are restored or erased whole.
- If both methods fail, the implementation MUST trash to home or refuse. If it refuses it MUST warn clearly and MUST NOT erase without user confirmation. It MAY decline to trash on network or removable media.
- GLib `g_file_trash` returns FALSE with `G_IO_ERROR_NOT_SUPPORTED` when trash is unsupported. System mounts are off by default (`x-gvfs-notrash` / `x-gvfs-trash` options). [verified: https://docs.gtk.org/gio/method.File.trash.html]

## 5. Rename without replace

- `std::fs::rename` replaces an existing file target on Unix. A directory replaces only an empty directory. On Windows 10 1607+ with `FileRenameInfoEx` behaviour is the same as Unix, otherwise the target must not be a directory. [verified: https://doc.rust-lang.org/std/fs/fn.rename.html]
- The `renameat2` `RENAME_NOREPLACE` flag gives EEXIST if the target exists, and **EINVAL if the filesystem does not support it**. Support: ext4 3.15, btrfs/tmpfs/cifs 3.17, xfs 4.0, many others 4.9. [verified: https://man7.org/linux/man-pages/man2/rename.2.html]
- `MoveFileExW` without `MOVEFILE_REPLACE_EXISTING` fails if the target exists. A directory move must stay on the same drive. [verified: https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw]
- macOS `renamex_np(..., RENAME_EXCL)` returns EEXIST, and ENOTSUP on filesystems without support. [unverified; Apple man page not retrievable]
- Stable std API: **none**. `std::fs::rename_noreplace` is **nightly-only** (feature `rename_noreplace`, tracking issue #161427). It uses `renameat2` on Linux/Android, `renamex_np` on Apple, `MoveFileExW` without replace on Windows, and `link` then `unlink` elsewhere. Its docs say that on Linux, Android and Apple it also falls back to `link`/`unlink` at runtime when the filesystem lacks support. [verified: https://doc.rust-lang.org/nightly/std/fs/fn.rename_noreplace.html]
- Crates:
  - `renamore` 0.3.2. Docs list only Linux x86_64 and no licence. Its non-atomic fallback only "probably" avoids overwriting. [verified: https://docs.rs/renamore/latest/renamore/]
  - `rustix::fs::renameat_with` takes `RenameFlags`. [verified: https://docs.rs/rustix/latest/rustix/fs/fn.renameat_with.html]
  - `nix` and `atomicwrites`: [unverified].

## 6. Case-only rename

- The `rename_noreplace` docs do not cover it. On a case-insensitive volume the target "exists" (it is the same file), so a no-replace call can return EEXIST/AlreadyExists. [unverified]
- Plain rename works on NTFS and APFS. [unverified]
- Safe plan: detect same-file case-only (same parent, names equal under case folding) and do a plain rename, or go through a temporary name.

## 7. Names

- Windows [verified: https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file]:
  - Forbidden characters: `< > : " / \ | ? *`, NUL, and 1-31.
  - Reserved names: CON, PRN, AUX, NUL, COM1-9, LPT1-9, plus the superscript digits COM¹²³ and LPT¹²³.
  - Those names are reserved **with any extension**, for example `NUL.txt`.
  - Names must not end in a space or a period.
  - Paths are limited to 260 characters (MAX_PATH) unless long paths are opted in or the `\\?\` prefix is used. The per-component 255 limit is not stated on this page. [unverified]
- macOS: `:` and `/` rules, APFS normalisation-insensitive and normalisation-preserving, 255 UTF-8 bytes. HFS+ stores decomposed names. [all unverified]
- Linux: `/` and NUL are forbidden, 255 bytes per component. [unverified, standard]

## 8. Duplicate

- `std::fs::copy` copies the permission bits. Linux uses `copy_file_range`, `sendfile` or `splice`. Windows uses `CopyFileEx` and copies alternate NTFS streams. macOS uses `fclonefileat` and `fcopyfile`. Overwrite is silent, and the same source and destination can truncate the file. [verified: https://doc.rust-lang.org/std/fs/fn.copy.html]
- Timestamps and xattrs are not documented. Zone.Identifier survives via the ADS copy. [ADS verified; the rest unverified]
- Quarantine xattr: [unverified].

## 9. Cross-volume move

- `rename` fails across mounts. [verified: rename docs above] `MoveFileEx` with `MOVEFILE_COPY_ALLOWED` simulates a move with copy then delete, and if the source delete fails the call still succeeds with the source intact. [verified: MoveFileExW page above]
- Safe sequence: copy to a temp name in the destination directory, fsync, verify size and hash, rename no-replace into place, then remove the source. [design inference, unverified]

## 10. Symlinks and CVE

- `remove_dir_all` does not follow symlinks and removes the link itself. [verified: https://doc.rust-lang.org/std/fs/fn.remove_dir_all.html]
- TOCTOU protection is on by default on most platforms. It is **absent** on Miri, ESP-IDF, Horizon, PS Vita, QNX, Redox and VxWorks. [verified: same page]
- CVE-2022-21658 was fixed in **Rust 1.58.1**. It affected 1.0.0 to 1.58.0. [verified: https://nvd.nist.gov/vuln/detail/CVE-2022-21658 , https://blog.rust-lang.org/2022/01/20/cve-2022-21658/]
- `remove_file` is `unlink` on Unix, which removes the link and not the target. On Windows it uses `DeleteFile`. [verified: https://doc.rust-lang.org/std/fs/fn.remove_file.html]
- On Windows, directory symlinks and junctions need `remove_dir`. [unverified]

## 11. App wording

- VS Code [verified in source: https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/files/browser/fileActions.ts]:
  - Dialog text: "Are you sure you want to delete '{0}'?", with the detail "You can restore this file from the Recycle Bin/Trash".
  - Permanent delete: "Are you sure you want to permanently delete…", with "This action is irreversible!" for folders.
  - When the trash fails: "Failed to delete using the Recycle Bin. Do you want to permanently delete instead?", with a "Delete Permanently" button.
  - There is a "do not ask again" checkbox and an `explorer.confirmDelete` setting. The `files.enableTrash` setting was not found in this file.
  - Undo: the detail says the file(s) can be restored using the Undo command when a folder or unknown file type is not involved.
- Finder: Cmd+Delete moves to Trash. Opt+Cmd+Delete is "Delete Immediately" and shows a confirm dialog. Whether Cmd+Z undoes a move to Trash: [unverified]. [verified for the shortcut and dialog: https://support.apple.com/guide/mac-help/mchlp1093/mac]
- Windows Explorer: Ctrl+Z after a delete restores it. Shift+Delete skips the bin and warns. [forum and how-to sources only: https://techcommunity.microsoft.com/discussions/windows10space/when-you-press-the-delete-key-to-delete-a-file-the-file-is-permanently-deleted-i/4542305]
- Obsidian "Deleted files" choices: [unverified; help pages not found at the URLs tried]. From general knowledge they are system trash, Obsidian `.trash` folder, and permanently delete.
- GNOME Files: after Move to Trash there is an in-app Undo notification. Permanent deletion asks for confirmation, and an undo for it was closed WONTFIX. [verified: https://bugzilla.gnome.org/show_bug.cgi?id=746947]

## Traps (most likely silent data loss)

1. `std::fs::rename` and `copy` **replace silently**, and so does `IFileOperation` move/copy without collision flags. Use no-replace rename and check existence yourself.
2. On a Windows share, `IFileOperation::DeleteItem` or a recycle with `FOF_NOCONFIRMATION` can **permanently delete** with no bin. Use `RecycleItem`-style calls that fail instead, and treat "no bin" as a hard stop.
3. `RENAME_NOREPLACE` and `RENAME_EXCL` are filesystem-dependent. Nightly `rename_noreplace` silently falls back to `link`/`unlink`. Behaviour then differs per filesystem, and a case-only rename on a case-insensitive volume looks like a collision.
4. Cross-device moves and trashes are copy then delete (trash-rs does exactly this). Verify, fsync, then remove, and never delete the source after a failed or partial copy.
5. macOS `NsFileManager` trash may lose "Put Back". The `trash` crate returns no new location, and on macOS has no `os_limited` restore. Undo must be built on your own record of the trashed path, and the crate is unmaintained.
