# File verbs: what the code has today
Notes from a read-only survey of main at 801e18c7, 18 Dec 2026. The report beside this file cites them.

## 1. Scope (Rust)

- `Need` enum, `apps/desktop/src-tauri/src/scope.rs:44-64`: `Read`, `List`, `Folder`, `Write`, `Create`, `Rest`. No "served" Need. Served is a separate set (`apps/desktop/src-tauri/src/scope/served.rs`, `served::resolve`, used by `open_with_system` at `apps/desktop/src-tauri/src/commands/os.rs:553`). [read]
- Judging: `check(set, raw, need) -> Result<PathBuf, ShellError>` (`scope.rs:372`), `admit(raw, need)` (`scope.rs:414`), `holds` (`scope.rs:420`), `handle_in` and `handle_is` (`scope.rs:515, 524`), `browse` (`scope.rs:435`).
- Write places are only `picked` and `app` folders (`scope.rs:76-78`). A browsed folder never gives Write or Create (`docs/desktop-shell.md:280-285`). This matters most for the explorer, which works in browsed folders. [read]
- `write_file_atomic` (`apps/desktop/src-tauri/src/main.rs:192-220`) runs `scope::admit(.., Need::Write)`, then `scope::hold_parent(opened(), &at, Need::Write)`, then `write_atomic_unless_changed`. `write_file_new` (`main.rs:228-239`) does the same with `Need::Create` and `write_new`.
- `hold_parent` (`scope.rs:626-662`) returns a `ParentHold { _folder: File }` that lives for the write.
  - Windows: it opens the folder with `open_held`, without delete sharing, so neither it nor a folder above it can be renamed meanwhile. It then compares `final_path`.
  - Unix: it compares dev and inode once, before staging.
- Other helpers: `open_held`, `open_unblocked`, `open_for_stat` (`scope.rs:531, 551, 597`).
- Existing remove, rename or move primitives, outside tests: none for reader files.
  - Staged-file cleanup: `apps/desktop/src-tauri/src/atomic_write.rs:131` (`remove_staged`), `atomic_write.rs:1178` (`remove_file(&aside)` in the sweep).
  - Save commit: `atomic_write.rs:1723` (`fs::rename(tmp, target)`).
  - Exclusive create: `renamex_np` / `renameat2` at `atomic_write.rs:863-896`, link-then-unlink fallback at `atomic_write.rs:711`, Windows `MoveFileExW` without replace at `atomic_write.rs:918-934`.
  - `apps/desktop/src-tauri/src/file_scheme.rs:148,188` rename and remove cache files.
  - `apps/desktop/src-tauri/src/data_dir.rs:111` removes stale index snapshots.
  - No `ReplaceFile`, `DeleteFile` or trash found (grep). [read]

## 2. `atomic_write.rs` write path

- Steps (`atomic_write.rs:96-126`, `docs/desktop-shell.md:355-384`):
  - Resolve the symlink and keep the on-disk case.
  - Refuse surprising destinations: not a regular file, read-only (`atomic_write.rs:1246`), macOS `uchg` (`atomic_write.rs:1252`), or more than one hard link (`atomic_write.rs:1259-1265`).
  - With `x-marxy-expect`, open the file and compare its length and SHA-256 on one handle (`check_unchanged`). On Windows that handle blocks other writers.
  - Stage in the same folder under the hidden name `.<name>.marxy-tmp-<pid>-<attempt>-<nanos>` (`temp_path_for`, `atomic_write.rs:957-976`). It copies metadata, ACL and xattrs, then calls `sync_all`.
  - Re-check the handle, the name and the file identity, then `fs::rename(tmp, target)` (`commit`, `atomic_write.rs:1722`), then `sync_directory`.
  - On failure the staged file is removed (`atomic_write.rs:121-123`).
  - A locked file is retried for about 1 s on Windows (`retry_locked`, `atomic_write.rs:1633`).
  - A target that has gone is made again with an exclusive rename (`commit_if_still_free`).
- `WriteErrorKind` is `Permission`, `Io`, `Exists`, `Changed` (`atomic_write.rs:19-26`).
- `ShellError` codes from `apps/desktop/src-tauri/src/error.rs`: `not-found`, `invalid`, `io`, `exists`, `changed`, `online-only`, `permission`, `refused`, `outside`, `unsupported`. The mapping from write kinds is at `main.rs:177-184`. [read]

## 3. Dependencies

- `apps/desktop/src-tauri/Cargo.toml`: `tauri-plugin-dialog = "2"` (line 18).
- `rfd` is in `apps/desktop/src-tauri/Cargo.lock:3818` as a transitive crate, not a direct dependency. [inferred: it comes from the dialog plugin]
- `windows = 0.62` (`Cargo.toml:92`) has features Foundation, Graphics_Imaging, System_Com, System_DataExchange, System_Memory, UI_Shell. There is no `Win32_Storage_FileSystem`.
- `windows-sys` is in the lock only, not direct. `windows-core` and `webview2-com` are direct (`Cargo.toml:86`).
- `libc = "0.2"` is under `cfg(unix)` (`Cargo.toml:96`). `objc2`, `objc2-app-kit` and `objc2-foundation` are macOS only, with pasteboard features (`Cargo.toml:101-103`). `rustix` is in the lock only. No `trash` crate (grep).
- Allow-listing:
  - Add the crate name to `scripts/allowlists/dependencies.json` under `"cargo"` (line 60, with the npm list above it and `forbidden.cargo`). `scripts/check-deps.mjs:10-15` fails on an unlisted crate.
  - Add `name@version` licence records to `scripts/allowlists/crate-licences.json`, read from each crate's own Cargo.toml.
  - `pnpm gate:licences` is `scripts/gate-licences.mjs`.
  - Both allow-list files are CODEOWNERS-held. [read]

## 4. Adding a command

- `apps/desktop/src-tauri/build.rs`: add the name to `COMMANDS` (lines 4 onward, same list as `generate_handler!`).
- `apps/desktop/src-tauri/src/main.rs`: add it to `generate_handler![` (line 1622; the writes are at lines 1625-1626).
- `apps/desktop/src-tauri/capabilities/main.json`: add `allow-<kebab-name>` (for example `allow-write-file-new` at line 13).
- `apps/desktop/test/shell-boundary.test.mjs:173` holds the three equal.
- The page side needs `apps/desktop/src/shell/tauri.ts`, `apps/desktop/src/shell/memory.ts` and `packages/shell-api/src/index.ts` (`writeFileAtomic` at line 440, `writeFileNew` at line 450).
- `.github/CODEOWNERS` (lines 2-18, all held by the repository owner's account): `/.github/`, `/.claude/`, `/scripts/auto/`, `/scripts/work.mjs`, `/scripts/lib/stale.mjs`, `/scripts/lib/stale-run.mjs`, `/scripts/lib/workspace.mjs`, `/AGENTS.md`, `/CLAUDE.md`, `/docs/working.md`, `/scripts/verify.mjs`, `/scripts/check.mjs`, `/scripts/allowlists/dependencies.json`, `/scripts/allowlists/dependency-licences.json`, `/scripts/allowlists/crate-licences.json`, `/apps/desktop/src-tauri/capabilities/`, `/apps/desktop/src-tauri/tauri.conf.json`, `/packages/core/src/sanitize/`. So a new command touching `capabilities/` waits for the owner. [read]

## 5. The explorer (front end)

- `apps/desktop/src/explorer/` files:
  - `page.ts`: column page, keys, rows, glance (941 lines).
  - `model.ts`: columns for an address, rows, widths, facts.
  - `table-model.ts`: table sort and cells.
  - `goto.ts`: Go to folder field.
  - `glance-page.ts` and `glance-model.ts`: the glance (Space).
  - `pictures.ts`: image thumbnails in image folders.
  - `picture-gate.ts`: header cost check.
  - `subject.ts`: what Metadata is about.
  - Tests: `model.test.ts`, `table-model.test.ts`, `glance-model.test.ts`, `picture-gate.test.ts`, `subject.test.ts`.
- `BrowseEntry` (`packages/shell-api/src/index.ts:40-56`): `path`, `name`, `isDir`, `size`, `mtimeMs`, `hidden?`, `link?: BrowseLink {to, leads: file|folder|nowhere|share}` (lines 33-37), `leftOut?: 'denied'|'dot'`, `noAccess?`, `onlineOnly?`.
- Selection is single: one `c.cursor` per column, with no multi-select state (`apps/desktop/src/explorer/page.ts:803`). [read]
- Keydown, `explorer/page.ts:793-868`. It ignores events with Ctrl, Meta or Alt (line 798), so Mod+Z never reaches it. Handled keys:
  - `ArrowDown`, `ArrowUp`, `Home`, `End`, `PageDown`, `PageUp`, `ArrowRight`, `ArrowLeft`, `Enter`, `o`, `O`, `Space`, `Escape` (only while a glance is up), `.`, `v`, `/`, `+`, `c`, `f`, `~`.
  - Free in this handler: `F2`, `Delete`, `Backspace`, `n`, `N`, `r`, `R`, `D`, `m`, `M`, `d`.
- Unhandled keys fall through to the global dispatch. Single-letter page keys there are `r` read another way, `d` remove part, `u/U`, `y/T`, `n` margin note, `Y`, `R` read patch (`docs/keys.md:51-61`) and `N` day or night (`docs/keys.md:126`). They run only when no field, list or menu has focus (`docs/keys.md:19-26`). Whether a column body counts as a list is [inferred, unverified]. Mod+Z is undo/redo (`docs/keys.md:84`); Mod+N and Mod+Shift+N are taken (`docs/keys.md:80-81`). Backspace appears only at `docs/keys.md:180`, in a different context. The table uses the same handler (`c.tabular`).
- Refresh: none found (grep `watch|refresh` in `explorer/page.ts`). A column lists once through `kit.files.list` -> `shell.browseDir` (`apps/desktop/src/kits/context.ts:143`; `explorer/page.ts:356`) and has no live refresh. `docs/desktop-shell.md:280,315` says a browsed folder on a network volume is never watched, but the page does not watch at all. [read]

## 6. Path-keyed state, and rename today

- Notes: `apps/desktop/src/notes/store.ts:146-156`, `follow(path, movedFrom)` moves a file's notes on Save as. It is fed by `onChangesSummary(cb(path, movedFrom))` (`apps/desktop/src/changes/state.ts:52-82`), which gets `renamedFrom` from a `save` change or `from` from a `rename` change.
- Open tabs: `apps/desktop/src/frame/window-tabs.ts:181` `renamed(from, to)` rewrites history steps and tab paths. Called from `apps/desktop/src/frame/tab-row.ts:282`. Also `apps/desktop/src/document/registry.ts:114` evicts a clashing warm store.
- No path move found for these (grep `rename|moved|repath|onPathChange`):
  - positions.json: path-keyed in core `packages/core/src/position/persistence.ts`.
  - history.json: `normalizePath` keys for opens, pins and recent roots (`apps/desktop/src/palette/history.ts:65-69`).
  - trust.json: `documents[normalizePath(path)]` (`apps/desktop/src/trust/trust.ts:61`).
  - kinds.json (`apps/desktop/src/commands/kind.ts:79`).
  - readings.json: path -> part key -> reading (`packages/core/src/reading/part-choices.ts:25,37`).
  - versions: file key is `sha1(path)` in UTF-8 hex (`apps/desktop/src/versions/store.ts:221`); the manifest stores the path (`versions/store.ts:4-5`). `apps/desktop/src/versions/recorder.ts:284` has `renamedFrom` in a type only.
  - layout.json: `{path, mode}` columns (`apps/desktop/src/layout/restore.ts:3`).
  - index (`apps/desktop/src/index/service.ts`): gets watch patches `{root, upserted, removed}`.
  - tray (`apps/desktop/src/tray/tray.ts`): no move found.
  - collection places: `apps/desktop/src/collection/watch.ts:102` matches `e.path === file || e.to === file` for a place file only.
- Save as:
  - Flow: `apps/desktop/src/save.ts:134` calls `deps.onSaveAs(path, snap.path)`, implemented at `apps/desktop/src/document/open-save.ts:63-86`.
  - Store: `apps/desktop/src/document/store.ts:799-821` commits `{kind:'save', path:target, renamedFrom}`.
  - Store API: `rename(to)` at `document/store.ts:219,827`, with `renameNow` at `document/store.ts:899-903`, which commits `{kind:'rename'}`.
- `document/store.ts:872-880` is `adopt()` (bytes read from disk), not a rename. The real rename trigger is `apps/desktop/src/document/live-reload.ts:507` (`retarget`, `store.rename(newPath)`). It runs when the watcher's `effectForOpenDocument` says `follow` (`live-reload.ts:343-368`), for example a file renamed on disk while it has unsaved edits. [read]

## 7. Asking and telling

- Notices (`apps/desktop/src/notices/index.ts`):
  - `notify(input: NoticeInput, target: NoticeTarget = {}): number` (line 353).
  - `NoticeInput {kind, text, transient?, fades?, actions?: {label, onClick}[], onDismiss?}` (lines 24-40).
  - Kinds: `blocked | info | done | refused | error | decision`.
  - `removeNotice(line)` (line 193), `dismiss(id)` (line 375).
- Notices carry action buttons. Call sites: `apps/desktop/src/commands/log.ts:175` (`actions: [{label:'Show all', onClick}]`) and `apps/desktop/src/close.ts:398-405`. Done notices fade at 4 s (`FADE_MS`). An action's click leaves the notice up unless it calls `removeNotice`.
- The unsaved question is `showPrompt` (`close.ts:371-425`). It is a `kind:'decision'` notice built with `noticeLine` and `actions: [{label: prompt.saveLabel...}, {discardLabel...}]`. It stays until answered and takes focus. Dismiss or Esc call `prompt.stop`.
- Unsaved queries (`apps/desktop/src/unsaved.ts`): `hasUnsavedAt(handle, path)` (line 26), `hasUnsaved(handle, store)` (line 13), `unsavedPaths(handle)` (line 32), `storeAt` (line 19).
- Confirmations:
  - Settings > Privacy has no modal. `apps/desktop/src/settings/settings.ts:628-670` swaps the button for an inline question (`role=alert`) with Cancel and a danger button, driven by `confirmClear` and `render()`.
  - Other dialog-role surfaces exist (`apps/desktop/src/source/replace-sheet.ts`, `apps/desktop/src/palette/view.ts`, `apps/desktop/src/export/viewer-dialog.ts`). I found no shared confirm primitive in `apps/desktop/src/frame/`. [read]

## 8. System calls already there

- `open_with_system(path, reveal)` (`apps/desktop/src-tauri/src/commands/os.rs:547-577`) needs the file in the served set, refuses folders, and refuses programs unless revealing. `file_launch` (`os.rs:493-508`):
  - Windows open: `ShellExecute`. Reveal: `explorer.exe /select,"<file>"`.
  - macOS: `open <file>` and `open -R <file>`.
  - Linux open: `xdg-open <file>`. Reveal: `xdg-open <parent dir>`.
- The dialogs are drawn by `tauri-plugin-dialog`: `save_dialog` (`apps/desktop/src-tauri/src/main.rs:291`), `open_dialog` (`main.rs:320`), `app.dialog().file()` (`main.rs:1441`). The plugin is initialised at `main.rs:1565`, with a comment at `main.rs:1576` saying the webview never calls it directly.
- Native message dialog from Rust: none found (grep `MessageDialog|blocking_show|.message(`; the only `.message(` hits are WIC errors in `apps/desktop/src-tauri/src/decode/wic.rs`).

## 9. Files kept online and links

- Kept online (`apps/desktop/src-tauri/src/commands/browse.rs`):
  - Windows attributes `OFFLINE 0x1000`, `RECALL_ON_OPEN 0x40000`, `RECALL_ON_DATA_ACCESS 0x400000` (lines 101-106).
  - macOS `SF_DATALESS 0x40000000` (lines 109-113).
  - `kept_online(meta)` is true for regular files only (lines ~118-137). Linux has no mark.
  - Set per entry at lines 229-253 (`online_only`).
- Links: `link_of` (`browse.rs:161`), `entry_of` (`browse.rs:195`). A symlink gets `LinkTo{to, leads: file|folder|nowhere|share}`; `share` is never looked up (`browse.rs:169`). Whether a Windows junction takes the same `is_symlink()` path is [inferred].
- Protected lists:
  - There is no list of system or protected folders in Rust (grep).
  - `DENY_DIRECTORY_NAMES` (`apps/desktop/src-tauri/src/commands/fs.rs:19`, `denied_name` at `fs.rs:56`) is for search and `leftOut: 'denied'`: `node_modules`, `target`, `.venv`, and so on.
  - Marxy's own folders: `apps/desktop/src/commands/collection.ts:50-54` (`COLLECTION_SAYS.ownFolder`, from `shell.configPaths()`), and the `app` places in `scope.rs`. `apps/desktop/src/shell/memory.ts:301` has `own()`.
  - `isFilesystemRoot` (`apps/desktop/src/collection/load.ts:53`).
  - `mark_opened` and `allow_asset_scope` refuse a drive or share root (`docs/desktop-shell.md` near line 290).
  - `apps/desktop/src-tauri/src/user_path.rs` is PATH handling for child programs, not a guard.

## 10. Volumes (`apps/desktop/src-tauri/src/commands/computer.rs`)

- A volume has `kind` (`local | removable | network | disc`) plus path, label, total and free (`computer.rs:11-18`; `ComputerVolume` at `packages/shell-api/src/index.ts:65-73`).
- Windows: `GetDriveTypeW` mapped by `windows_kind` (`computer.rs:50-58`): 2 and 6 removable, 3 local, 4 network, 5 disc.
- Linux: `linux_kind(at, fs)` (`computer.rs:127-136`). nfs, cifs, smb3, smbfs, 9p, sshfs and others are network. iso9660 and udf are disc. Mounts under `/media/` or `/run/media/` are removable. The rest are local.
- macOS: `kind_at` (`computer.rs:372-390`) uses `statfs`. cd9660 and udf are disc. nfs, smbfs, afpfs, webdav and ftp are network. A non-`MNT_LOCAL` volume is network. Non-root volumes that come back local are labelled removable (`computer.rs:443`).

## 11. Tests to extend

- `check:tauri` is `apps/desktop/scripts/tauri-check.mjs` (1857 lines). A case is `check(name, condition, detail?)` after `ev(() => ...)` runs in the page and `page.waitForFunction`, for example lines 206-208, and the rename-over-file case at lines 351-362 (copies to a temp dir, `renameSync`, waits for the text, checks).
- Shell-level node tests use a Tauri stub, for example `apps/desktop/test/tauri-write-new.test.mjs:1-25` (`shell.writeFileNew`, `fs`, `hooks.invoked`).
- Rust scope tests: `apps/desktop/src-tauri/src/scope_tests.rs`.
  - `Tree::new(name)` builds `temp/marxy-scope-<name>-<pid>/{inside/sub, outside}` with fixture files (lines 9-30); `t.s("inside/a.md")` spells a path.
  - `rooted(t)` calls `open_root`. `code(result)` returns the `ShellError` code.
  - Links are made with `link_dir(target, link)` (lines 175-206): symlink, else a junction through `mklink /J`.
  - Related files: `scope_browse_tests.rs`, `scope_keys_tests.rs`.
- Memory shell (`apps/desktop/src/shell/memory.ts`):
  - Files are a flat `Map<path, bytes>` (lines 376-377).
  - Folders are implied by path prefix. I found no folder or mkdir store (grep `mkdir|emptyDir`), so an empty folder probably cannot exist. [inferred]
  - Separate maps and sets hold dir links (`links`, line 410), file links, hidden, denied, `keptOnline` and mtimes (lines 410-418).
  - `createScope` (lines 293-346) mirrors Rust. Write is narrower than read (lines 314-316).
  - Harness hooks for tests are `hide`, `deny`, `keepOnline` and a touched time.

## 12. Open document that disappears or is renamed

- The folder watch feeds `effectForOpenDocument(events, path)` (`packages/core/src/position/watch-events.ts`). Actions: `ignore`, `gone`, `follow`, reload.
- `gone` (`apps/desktop/src/document/live-reload.ts:338-342`): `fileRemovedNotice` says "The file was removed from disk" (`apps/desktop/src/notices/disk.ts:13`, text "your open copy is unchanged ... Save as to keep it."). It also marks the pane with a GONE attribute (`disk.ts:65-68`). The same notice appears if the re-read comes back null (`live-reload.ts:382`).
- `follow` = renamed (`live-reload.ts:343-368`). Clean buffer: re-open at the new path with the same byte offset. Unsaved edits: `retarget(newPath)` (`live-reload.ts` about lines 500-512), which calls `store.rename` and `markOpened`. Unsaved edits stay and are saved under the new name.
- `fileOnDiskNotice` withdraws the notice when the file comes back (`disk.ts:71`). `apps/desktop/src/document/open-viewer.ts:141` handles `gone` for a viewer.

## 13. `docs/using-marxy.md`

- "Folders in columns" runs from line 319 through roughly line 352 (its last paragraph starts "Getting there"). I read lines 319-350.
- It says nothing in these lines about never changing files. The nearest lines are about Space on a file: "read-only ... nothing typed or saved changes it, the file is not marked opened" (line 329), and "Metadata follows the cursor ... reading nothing from the file" (line 333).
- "Nothing is written until Save" is at line 365, and "History never writes, stages or fetches anything" at line 431.
- No promise that the explorer is read-only (grep `never changes|does not change|never writes`). The Rust side already says the browsed set is "never a write" (`docs/desktop-shell.md:303`).
