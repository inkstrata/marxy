# Change spike, Windows part: what the system does

The fourteen questions of the file-verbs design report (section 8, "The spike's list") answered on Windows 11 by
`windows/`, a small standalone Rust project (the `windows` crate at 0.62 the app's shell already uses, plus
`windows-core` for the one callback; both are on the dependency allow-list; its own `[workspace]`, so nothing in
`apps/` or the app's lockfile changes). Run: `cd windows && cargo run -- all` (one question: `q1` ... `q14`;
`purge ""` empties only the spike's own items from the bin). Every line it printed is in
[`windows/results.txt`](windows/results.txt), as `Qn | what | result`; this page quotes the lines that matter.

Run on Osiris, 19 December 2026, Windows 11 26200, three fixed NTFS disks (C:, D:, G:), long paths enabled in the
registry, no Developer Mode and no elevation (so no symlinks, no mounts, no VHD). Everything happened in
`windows/scratch/` (gitignored, removed after); the spike removed only items whose original place was that folder
from the Recycle Bin, never anything else. Nothing was created in OneDrive.

This is one part of three. macOS and Linux are not run here; the list of what remains is at the end.

## Bottom line for the design

- **Use `ITransferSource::RecycleItem`, not `IFileOperation::DeleteItem`.** `DeleteItem` with the recycle flag and
  every no-UI flag *succeeds* and **permanently deletes** on a share, on an item bigger than the bin allows, and on
  a path past 260 characters. It reports `ok`; the only sign is that the answer carries no new item. `RecycleItem`
  fails closed in all three, leaves the item where it is, and answers with the item's place in the bin when it
  works. That is the answer to the design's "does the recycle call fail closed": the one `RecycleItem` does.
- **The way back is the shell's `undelete` verb** on the bin's item; it works, for a file and a folder. Onto a
  taken name it opens a modal "Replace or Skip Files" window that the no-UI flag does not stop, and the call blocks.
  So the shell must check the name is free first and never call it otherwise.
- **The no-replace rename exists and refuses cleanly on NTFS**: `MoveFileExW` without the replace flag, or
  `SetFileInformationByHandle(FileRenameInfoEx)` with flags 0. `std::fs::rename` replaces silently.
- **A held file is refused whole for a file, but not for a delete of a folder**: `remove_dir_all` over a folder with
  one locked file removes everything else first. The recycle is whole-or-nothing; a permanent delete is not.
- **A name ending in a dot or a space is a different file** under the plain path rules (the system drops the dot),
  so a verb on it must use the `\\?\` form, and `RecycleItem` cannot take that form.

## The fourteen

### 1. Does the recycle call fail closed? Which call says there is no bin?

- `SHQueryRecycleBinW` on `C:\`, `D:\`, `G:\` answers `ok` with item and byte counts. On a share root
  (`\\localhost\D$\`, the loopback share of D:, `GetDriveTypeW` = 4) it answers `0x80070003`: **a failure there says
  "no bin"**, and it is the call to ask beforehand. (A removable stick with no bin could not be tried: none here.)
- **`IFileOperation`**, flags `FOF_NO_UI | FOFX_RECYCLEONDELETE`, on a file of the share: `call=ok`, sink
  `PostDelete ... new=(no new item)`, file gone, in no bin. `SHFileOperationW(FO_DELETE, FOF_ALLOWUNDO |
  FOF_NOCONFIRMATION | FOF_SILENT)` the same: `rc=0`, file gone. Both **delete permanently, silently**.
- **`RecycleItem`** on the same share file: `0x8027003A`, file still there.
- An item over the bin's limit (a sparse 400 GB file on D:, whose bin cap I assumed to be about 100 GB, 5 percent of the disk, and did not read from the registry): `IFileOperation` `ok`,
  gone, not in the bin; `RecycleItem` `0x80270037`, file still there. (Against the survey, the "too big" prompt did
  not appear with these flags; the item was deleted without a word.)
- On a local disk both calls recycle. `IFileOperation`'s success `hr` is `0x00270008` in every case, so it cannot
  tell recycled from deleted; only the new item can.

### 2. Where did it go, and the way back

- `RecycleItem` answers with the item in the bin: `D:\$RECYCLE.BIN\<sid>\$R351AO1.txt` (the name the bin gave).
  The bin's enumeration (`SHGetKnownFolderItem(RecycleBinFolder)` then `BHID_EnumItems`) lists it with its original
  folder (property `{9B174B33-40FF-11D2-A27E-00C04FC30871}`, 2) and its display name, so the record can be kept
  by the answer and checked by the list.
- `IContextMenu::InvokeCommand("undelete")` with `CMIC_MASK_FLAG_NO_UI`, bound from the bin item
  (`BHID_SFUIObject`, after a `QueryContextMenu`): `ok`; the file is back at its place with its content, a folder
  with its file. 
- **Taken name** (`cargo run -- q2x`, alone because it blocks): a file was recycled, a new file made under the old
  name, then `undelete`. Six seconds later the call had not returned, the process's window was titled "Replace or
  Skip Files", and the name still held the newcomer (recorded in `results.txt`, `Q2 | undelete onto a taken name`).
  It does not refuse; it asks.
- Own items were removed from the bin with `IFileOperation::DeleteItem` on the bin item, after matching their
  original folder to the scratch folder.

### 3. Explorer's own Ctrl+Z

Not answerable by a program: the undo stack is inside `explorer.exe` and has no query; it needs a person pressing
Ctrl+Z in an Explorer window after Marxy recycled something. Not run. No recycle here was made with
`FOFX_ADDUNDORECORD`; `RecycleItem` was called with `TSF_NORMAL` and no other flag, and `IFileOperation` without the
undo flag. So the question is open in both directions and the spike should be repeated with that flag set. Left for a
session with a screen.

### 4. macOS, 5. Linux

Not run here (see "Remaining").

### 6. The rename that refuses

On NTFS (all three disks), file onto an existing file:

| Call | Result |
| --- | --- |
| `std::fs::rename` | `ok`, **target replaced** |
| `MoveFileExW`, no replace flag | `0x800700B7` (already exists), both files intact |
| `SetFileInformationByHandle(FileRenameInfoEx)`, flags 0 | `0x800700B7`, both intact |
| the same, flags `REPLACE_IF_EXISTS | POSIX_SEMANTICS` | `ok`, replaced |

Directory onto an existing **empty** directory: `std::fs::rename` `ok` (replaces); `MoveFileExW` no-replace
`0x800700B7`. Directory onto a **non-empty** directory: `std` os error 145; by handle flags 0 `0x800700B7`.
Through the share (SMB loopback to NTFS): `MoveFileExW` no-replace `0x800700B7`, intact; the by-handle form fails
`0x80070057` (the parameter is incorrect), which may be my name form for a UNC target rather than a refusal of the
flag, so on a share use `MoveFileExW`. exFAT, FAT32 (a stick) and ReFS: no such disk here, and a VHD needs admin.
**Not run.** The `EINVAL` fallback question of the report is a Linux and macOS one.

### 7. Case and spelling

- Case-only rename on NTFS (which folds case): `MoveFileExW` no-replace `Readme.txt` to `README.TXT` `ok`, the name
  changed; by handle flags 0 `README.TXT` to `readme.txt` `ok`; `std` the same. So **no refusal for the same file**.
- A different file whose name folds to the same (`Readme.txt` to `OTHER.TXT` while `Other.txt` exists): `0x800700B7`.
  `Path::exists` on another spelling of an existing name answers true, so the check "does the target exist" already
  folds, and the case-only rename must be recognised by comparing the two paths itself, before that check.
- Per-folder case sensitivity (`fsutil file setCaseSensitiveInfo`): access denied unelevated, so not exercised;
  writing `X.txt` over `x.txt` in an ordinary folder wrote the one file.
- Two spellings of one accented name: NFC `caf\u00e9.txt` and NFD `cafe\u0301.txt` both write, **two entries** side
  by side (NTFS keeps names as given). Nothing folds them. The APFS half is a macOS question.

### 8. Links

- A file symlink and a directory symlink could not be created unelevated and without Developer Mode:
  `os error 1314`. So symlink cases are **not run**; the design must not assume it can test them on a default
  Windows (the repository's own tests fall back to junctions for the same reason).
- A **junction** (made with `mklink /J`) shows as attrs `0x410` (directory + reparse point) and `std` reports it as
  a symlink. Renamed with `std::fs::rename`: ok, target and its contents intact. `RecycleItem` on it: `ok`, the
  item is in the bin, the target and its contents **intact**. `std::fs::remove_dir` on it: ok, target intact.
  `std::fs::remove_file` on it: `os error 5` (access denied). `std::fs::remove_dir_all` on it: ok, junction gone,
  target intact. So a junction is removed as itself, with `remove_dir`, and never entered.
- A disk mounted in a folder: needs admin. Not run.

### 9. What a copy keeps

`std::fs::copy` on NTFS: modified time **kept**; created time **not** kept; read-only attribute kept; the
`Zone.Identifier` stream (the mark of a download) **kept**, and a second named stream **kept**. Cloning: none, NTFS
does not; only ReFS does, and there is none here (not run). Extended attributes: `std` shows none (not tested).

### 10. A file kept online

This machine has OneDrive. A scan of its first three levels, reading **attributes only** (no file opened, nothing
fetched): of 162 entries, 149 carry `FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS` (`0x400000`), 2 `UNPINNED`, 2 `PINNED`.
So **kept-online is visible from `GetFileAttributesW` alone, without a fetch**, which is what the check before a
rename needs. Whether a rename fetches, where the system's trash sends one, and what a move out of the synced tree
does were **not run**: every placeholder here is the owner's real file and creating a cloud file is out of bounds.
That needs a sacrificial placeholder the owner marks for it.

### 11. Marks

Each of read-only, hidden, system and all three together, on a file: `std::fs::rename` `ok`; `std::fs::remove_file`
`ok` (std clears the flag itself); `RecycleItem` `ok`, in the bin. **No refusal on Windows for any of them.** The
macOS locked flag is the macOS part.

### 12. In use

| A file open with | rename | `remove_file` | recycle |
| --- | --- | --- | --- |
| share none | os error 32 | os error 32 | `0x80270027`, intact |
| share read+write (no delete) | os error 32 | os error 32 | `0x80270027`, intact |
| share read+write+delete (Rust's default) | `ok` | `ok` (file gone while open) | not tried |

A folder with one such file inside (and four others): rename of the folder `os error 5`; `RecycleItem` `0x80270028`,
**the folder untouched** (all of its files still there); **`remove_dir_all` removed `a.txt`, `b.txt` and `sub/` and
left only the locked file**, error 32. A folder that is another process's working directory: rename error 32,
recycle `0x80270027`, `remove_dir_all` error 32. So rename and recycle are whole-or-nothing; a permanent delete of a
folder is **not**, and its error does not say what was already removed.

### 13. Long and odd names

- A 315-character path: created and renamed by `std` (it adds `\\?\`). `GetFileAttributesW` on the plain form
  `none`; `MoveFileExW` plain `0x80070003`: **an un-manifested process cannot use the plain long path** even with
  long paths on in the registry. `RecycleItem` on it: `0x80270038`, file left. With the `\\?\` form: `0x80070057`.
  `IFileOperation` on it: `ok`, **file gone, not in the bin** (permanent delete, as in question 1). Recycling the
  *top folder* of the over-260 tree worked whole (`ok`, answered with a bin item).
- A name ending in a dot or a space, and `NUL.txt`: all three can be created with the `\\?\` prefix. **Without it
  the system drops the trailing dot or space, so the plain path names a different file** (`dot.` and `dot` are two
  files; recycling the plain `dot.` recycled `dot`; `remove_file` of the plain `dot.` said not found). With the
  prefix `RecycleItem` is refused (`0x80070057`); rename and `remove_file` work with the prefix. `NUL.txt` could be
  created plain and prefixed and recycled plain (`ok`); no refusal.

### 14. Marxy's own holds

A handle opened the way `notify` opens one for `ReadDirectoryChangesW` (list-directory access, share
read+write+delete, backup semantics, overlapped) on a folder: renaming a file inside `ok`; renaming the watched
folder `ok`; recycling it `ok`. A viewer-style read handle with share read+write+delete (Rust's and Chromium's
default): rename `ok`, recycle `ok`. A reader that opens with **share read only** blocks rename (error 32). So the
watch does not make a file "in use" for the app's own verbs, and a std-opened viewer does not either. A video in the
app's WebView2: **not run** (needs the app and a person); its media open is believed to share delete but is
unverified.

## Remaining

1. **macOS part:** questions 4, 6, 7, 8, 9, 10, 11, 12 on APFS (and an external disk, a case-sensitive volume):
   `trashItem` and its answer, the Trash on a disk with none, Put Back, `renamex_np(RENAME_EXCL)`, NFC and NFD,
   symlinks, the locked flag, the quarantine attribute and `clonefile`. As tests the pull request's macOS CI job
   runs, or on the Mac.
2. **Linux part:** questions 5, 6, 7, 8, 9, 12 on ext4 and tmpfs in the `linux` job (`renameat2` with
   `RENAME_NOREPLACE` and its `EINVAL`, the trash layout, per-disk trash, symlinks), and what the job cannot give
   (btrfs, FAT, a Windows disk under WSL).
3. **Windows, needing a person or other media:** Explorer's Ctrl+Z (3); exFAT, FAT32, ReFS and a removable disk's
   missing bin (1, 6, 9); a real symlink (8, Developer Mode on); a mounted disk (8, admin); a sacrificial OneDrive
   placeholder (10); a video playing in the app (14).

The labelled hresults are as seen; the spike names none it did not read from a message. `RecycleItem` takes one argument of transfer-source flags (`TSF_NORMAL` here); the operation flags named in
an earlier draft's labels do not apply to it and the labels were removed. The share check in question 1 looks for the
item in any bin whatever its original place, so a share path counts.

The record redacts itself: the profile folder prints as `<user>` and any SID as `<sid>`.
