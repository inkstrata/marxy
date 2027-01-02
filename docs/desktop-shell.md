# The desktop shell (Rust)

The Tauri 2 side of Marxy, in `apps/desktop/src-tauri/`: startup, the commands the page can call,
file access, watching, archives and decoders, operating-system integration, and what it writes to
disk. The page reaches all of it through one TypeScript module, `apps/desktop/src/shell/tauri.ts`,
which implements the `Shell` interface of `packages/shell-api`.

## Crate and configuration

- One binary, `src/main.rs`, package `marxy`. Release builds use `windows_subsystem = "windows"`
  (no console). Profiles: `release` (LTO, one codegen unit, stripped) and `ci` (thin LTO).
- `build.rs` lists the commands (`COMMANDS`); tauri-build generates an `allow-<command>` permission
  for each. `capabilities/main.json`, the only capability, grants those and
  nothing else: no plugin permission, Tauri's own event plugin included, reaches the page. `apps/desktop/scripts/shell-boundary.test.mjs`
  holds the three lists (`build.rs`, `generate_handler!` in `main.rs`, the capability) equal.
- `tauri.conf.json`: identifier `dev.marxy.app`; one window `main`, 960×760, minimum 564×480,
  created hidden and shown once placed; `withGlobalTauri: false`; Tauri's asset protocol off.
- `tauri.windows.conf.json` (replaces the base arrays on Windows): file drops handled by the app
  (`dragDropEnabled: false`), the browser arguments, the signing command, and a file association for Markdown only (the rest are offered by the installer
  hooks, below).
- `tauri.linux.conf.json`: the LGPL's text, which travels with the Linux builds, and the same window with a `proxyUrl`.
- **The web view has no network of its own** on Windows and Linux, so that a page that runs (below) has no way out its policy
  does not govern. On Windows the window's browser arguments close WebRTC's UDP, send all that connects to a proxy nobody runs
  (`127.0.0.1:9`, this machine's own servers included) and find no name; on Linux `proxyUrl` is that proxy. What Marxy fetches
  (a remote image) is fetched in Rust and is not touched. macOS has neither.
- `bundle.linux.deb`: the desktop entry template (the AppImage uses it too) and the MIME package in
  `src-tauri/linux/` (below).
- Content-Security-Policy: `default-src 'none'; script-src 'self'; style-src 'self';
  style-src-attr 'unsafe-inline'`, images, fonts and media from `marxy-file:` (and images from
  `marxy-remote:`), `connect-src` limited to IPC and `marxy-file:`, `frame-src` to `marxy-run:`. No `http(s)` source.

### File associations on macOS

`bundle.fileAssociations` in `tauri.conf.json` becomes `CFBundleDocumentTypes` in `Info.plist`, in three tiers.

- **Default** (a double-click opens Marxy): Markdown, which declares `net.daringfireball.markdown` (conforming to
  `public.plain-text`) because macOS has no type for it; and "Logs and diffs" (`log`, `jsonl`, `ndjson`, `diff`,
  `patch`), which macOS opens in a plain editor at best and Marxy reads better.
- **Alternate** (offered in Open With, never the default): "Data, notebooks and mail" (`yaml`, `yml`, `toml`, `ipynb`,
  `eml`), because editors, Jupyter and mail clients own those; "Source and text" (code, scripts, `json`, `html`, `xml`, `css`,
  `csv`, `tsv` and the rest), because editors, browsers and spreadsheets own those; PDF and images, because Preview owns
  them; and archives, Word, Excel, PowerPoint and OpenDocument files, audio and video, fonts and EPUB, so Marxy is
  listed for everything it reads without claiming any of it.
- **Not declared**: programs, installers and packages (`app`, `pkg`, `dmg`, `exe`, `apk`, `deb`, `rpm`, `iso`, `jar`),
  which Marxy only describes, never opens as a document.

Windows and Linux are separate (below).

### File associations on Windows

The installer is per-user (NSIS, `HKCU`). Tauri's own association writes the extension's default
value (`HKCU\Software\Classes\.md` = `Markdown`, with `Markdown_backup` holding the previous
value), which makes Marxy the handler of that type unless the user has chosen another app. That is
kept for Markdown only. Every other type Marxy has a page for (text and every source language, data,
logs, notebooks, mail, images, audio and video, PDF, Office files, spreadsheets, SQLite, archives,
EPUB and fonts; `openWithExtensions()` in the file-type registry) is offered in "Open with" and
"Choose another app" by `src-tauri/installer-hooks.nsh`, which never writes an extension's default
value and so takes over no existing handler. Types that get only the file card (programs, shortcuts,
certificates, bytes no viewer reads) are not offered.

| Key under `HKCU\Software\Classes` | Written |
| --- | --- |
| `.<ext>\OpenWithProgids`, value `Marxy.File` (empty) | per extension |
| `Marxy.File\shell\open\command` | the executable and `"%1"` |
| `Applications\marxy.exe\SupportedTypes`, value `.<ext>` | per extension |
| `Applications\marxy.exe` `FriendlyAppName`, `shell\open\command` | the name and the command |

Uninstall deletes those values and keys, and an `OpenWithProgids` or extension key left with nothing
in it; both ends call `SHChangeNotify(SHCNE_ASSOCCHANGED)`. The list of extensions in the hooks is
held equal to the registry by `packages/core/src/kind/registry.test.ts`.

### File associations on Linux

Linux desktops associate an app with MIME types, not extensions, and a file's type comes from the
shared-mime-info database (by its name, then its bytes). `src-tauri/linux/` holds what the `.deb` needs for that
(`bundle.linux.deb` in `tauri.conf.json`); the AppImage takes the desktop entry and not the MIME package, and
registers nothing until something integrates it:

- `mime-types.json` gives each extension in `openWithExtensions()` the freedesktop type a file of that name
  has, checked by hand rather than taken from the database: shared-mime-info gives `.ts` to Qt Linguist,
  `.tsx` to Tiled, `.mdx` to a Sega 32X ROM, `.vb` to a Virtual Boy ROM and `.pls` to a playlist. An
  extension with no type of its own, or only a wrong one, is listed as untyped; a text file of that name is
  sniffed as `text/plain`, which Marxy is offered for, so it still reaches Marxy in "Open with".
- `marxy.desktop` is the desktop entry template. It passes the opened files (`Exec=marxy %F`), and its
  `MimeType` key lists every type in the table, so Marxy is offered in "Open with" for all of them.
  `StartupWMClass=marxy` matches the window's app id (the binary's name), which is how a dock pairs the
  window with the entry.
- `marxy-mime.xml` is installed as `mime/packages/marxy.xml`. It adds the types Marxy is the default for
  that the database lacks: `.mdown` and `.mdx` as `text/markdown` (`.mdx` at a higher weight than the ROM),
  and JSON Lines (`application/jsonl`, `.jsonl` and `.ndjson`). The other Markdown spellings are offered
  as text, as they are on Windows.

`registry.test.ts` holds the table equal to `openWithExtensions()`, the template's `MimeType` equal to the
table, every glob in the MIME package equal to the table's type for it, and every Default-rank extension
typed.

A package lists types; it sets no defaults. `pnpm work installer` on Linux (`scripts/installer-linux.mjs`,
in [development.md](development.md)) installs the same files for one user and then writes
`~/.config/mimeapps.list` by the macOS tiers:

- A type the user already chose an app for is left alone.
- The types of the Default-rank extensions (Markdown; logs and diffs) become Marxy's.
- Every other type that had a handler keeps it, written down as that type's default. An entry in the user's
  own `applications` folder comes before the system's for every type it lists, so without this Marxy would
  quietly become the default for code, JSON, images and PDFs.
- A type no app handled is left to Marxy.

The previous list is kept once as `mimeapps.list.pre-marxy`. `--uninstall` removes the files and takes
`marxy.desktop` out of the list; the other apps written there stay, since they were the defaults before.

### Dependencies by purpose (`Cargo.toml`)

| Purpose | Crates |
| --- | --- |
| Shell and plugins | `tauri`, `tauri-plugin-single-instance`, `tauri-plugin-clipboard-manager`, `tauri-plugin-dialog` |
| Config and data | `serde`, `serde_json`, `toml` |
| Paths and watching | `dunce`, `notify`; `libc` on Unix |
| Detection and text | `infer`, `chardetng`, `encoding_rs`, `unicode_names2` |
| Images | `imagesize`, `image` (png, jpeg, tiff, tga, exr, hdr, qoi), `jxl-oxide`, `png` |
| Archives | `flate2`, `crc32fast`, `tar`, `bzip2-rs`, `lzma-rust2`, `sevenz-rust2`, `deflate64`, `ruzstd` |
| Tables and Outlook messages | `rusqlite` (bundled SQLite), `calamine`, `zip`, `quick-xml`, `cfb` |
| Fonts | `skrifa`, `wuff` |
| Network (remote images only) | `ureq` |
| Linux | `webkit2gtk` (a player's file) |
| Windows | `webview2-com`, `windows-core` (file drops), `windows` (clipboard) |
| macOS | `objc2`, `objc2-app-kit`, `objc2-foundation` (pasteboard, menu) |

A new crate needs an entry in `scripts/allowlists/dependencies.json` (`pnpm check`) and a licence
record (`node scripts/gate-licences.mjs`).

## Startup (`src/main.rs`)

1. Prints `MARK main_start`. With `MARXY_DATA_DIR` set, the app identifier becomes
   `dev.marxy.app.data-<hash of the folder>` (`data_dir.rs`), so the run has its own
   single-instance lock and its own folders.
2. Registers the navigation guard, the clipboard, dialog and single-instance plugins, and three URI
   schemes: `marxy-file` (`file_scheme.rs`), `marxy-remote` (`remote.rs`) and `marxy-run` (`run_page.rs`). The guard keeps the
   window on the app's own address. On macOS, WebKit also asks it about every frame in the page, by
   address alone, so it lets through `about:srcdoc`: the HTML and mail viewers draw into a frame
   from its own text, and that frame would otherwise stay empty. Off Windows it also lets through a page that runs now, at its own address.
3. `setup`: schedules the sweep of stale index files 20 s after launch, restores the window's
   bounds from `window.json` and shows it (`window_state.rs`), installs the Windows drop listener
   (`drop_windows.rs`), and on macOS builds the menu.
4. The run loop turns every window close into a request to the page (`marxy:close-requested`); the
   page answers with `close_confirmed` once unsaved work is settled. A second close request within
   1.5 s quits without asking. On macOS a quit from outside the app (Dock Quit, Log Out, an Apple-event
   quit) arrives as `ExitRequested` with no code; the run loop prevents it and sends the same request. The
   exit that follows an answered prompt, and any exit with a code, is let through.

### Opening files

- First launch: the page calls `args`; non-flag arguments come back absolute and canonical.
- Second launch: the single-instance plugin passes the new arguments to the running window; a
  launch with no file only focuses it.
- Drops: macOS and Linux through Tauri's drop event; Windows through a WebView2 message the page
  posts (`listenForFileDrops` in `shell/tauri.ts`), read by `drop_windows.rs`. Only regular files
  are kept.
- Files are delivered as `marxy:open-files`, one event naming one or several (each file opens in order, as a tab of its own, the last one shown); those that arrive before the page is listening are
  queued and drained by `take_pending_opens`. The page keeps what it has taken, and any open emitted while no boot is
  subscribed, for the next boot, which gets each batch once and in order.
- Every one of these routes (and `args`, `open_dialog`, `save_dialog`) records its paths as opened in the scope
  (below) before the page sees them.

### Harness mode

`MARXY_QUIT_AFTER_PAINT=1` (or `--quit-after-paint`) makes the app print `MARK <name> <epoch ms>`
lines for the page's startup marks and exit after the first paint; a render with no paint within
2.5 s exits 1 with `MARK no_paint`. The smoke check and the start-up measurement use it.

## Commands

**A command is answered only for the app's own page** (`own_address.rs`). Tauri takes a page at any scheme
Marxy registers (`marxy-file:`, `marxy-remote:`, `marxy-run:`) for the app itself, so every command first passes one check
in Rust: the window must be at the app's address (`tauri://localhost`, on Windows `http://tauri.localhost`, and
a local dev server in a debug build only), and so must the `Origin` the engine wrote on the request, which names
the frame that asks. Anyone else is refused, and the refusal goes to stderr with the page's scheme and host
(50 at most in a run). When Tauri falls back to a posted message there is no `Origin`: WebView2 passes on only
the window's own messages, and on WebKit no frame is given the key every message needs, so there the window's
address decides. One command of Tauri's is answered before the check: `plugin:__TAURI_CHANNEL__|fetch`, which hands
whoever asks a message Tauri left waiting because it was long (8 KB). No event of Marxy's is left there: each is sent
as a script whatever its length (`events::send_as_script`), and Tauri answers a command in the request itself or,
for a posted message, with a script.

All commands are registered in `generate_handler!` in `src/main.rs` and called only from
`apps/desktop/src/shell/tauri.ts` (the pasteboard ones from `shell/clipboard.ts`). Byte payloads
travel as raw IPC bodies, never JSON arrays; write paths ride percent-encoded in an `x-marxy-path`
header. Errors serialise as `{code, message, path?}` with codes `not-found`, `invalid`, `io`,
`exists`, `changed`, `permission`, `refused`, `unsupported`, `outside` (a path not in scope, below), `online-only` (`read_rest` of a file kept online; callers go by the listing's `onlineOnly`) (`src/error.rs`).

| Command | What it does | Module |
| --- | --- | --- |
| `args` | launch arguments, documents made absolute | `main.rs` |
| `set_title`, `set_menu_enabled` | window title; enable or disable macOS menu items by command id | `main.rs` |
| `set_fullscreen`, `is_fullscreen` | put the window in or out of full screen; whether it is | `main.rs` |
| `close_confirmed`, `quit` | the page's answer to a close request; quit with a code | `main.rs` |
| `mark_from_webview`, `startup_marks` | print a startup mark; whether this is a harness launch | `main.rs` |
| `listen_event`, `unlisten_event` | send the page one of the shell's events (below) from now on, through a channel it gives; stop | `events.rs` |
| `take_pending_opens` | files queued before the page listened | `main.rs` |
| `config_paths` | the config file and data folder (created if missing); the page's `configPaths` gives both with `/` between the names | `commands/app.rs` |
| `save_dialog`, `open_dialog` | native pickers | `main.rs` |
| `clipboard_write` | plain text, or HTML with a text alternative | `main.rs` |
| `pasteboard_types`, `pasteboard_read`, `pasteboard_write` | typed pasteboard items (macOS and Windows) | `pasteboard/` |
| `read_file` | a whole regular file, up to 256 MB, bytes as on disk | `commands/fs.rs` |
| `read_head` | the first bytes of a regular file, up to 256 KB; with `tail`, its last ones, where an agent's session keeps its title | `commands/fs.rs` |
| `write_file_atomic`, `write_file_new` | replace a file atomically; create a file only if the name is free | `atomic_write.rs` |
| `read_dir`, `stat_file`, `real_path` | one folder level; one entry; the canonical path | `commands/fs.rs` |
| `file_origin` | where the system recorded a file as coming from, read only: Windows' Mark of the Web (the `Zone.Identifier` stream: `ZoneId`, `HostUrl`, `ReferrerUrl`) and macOS' `kMDItemWhereFroms` with the quarantine flag; at most 4 KB read, each address capped and stripped of control characters, nothing written to the file or its streams, nothing opened or fetched; null elsewhere and when nothing was recorded. The Metadata panel shows it as text in its From row, a signal and never proof | `commands/origin.rs` |
| `mark_browsed`, `browse_dir`, `read_rest` | the explorer: record a folder the reader went into; its listing, links and hidden names kept and flagged (at most 100,000 entries, with the count; a file kept online flagged); the first bytes of a file directly in it, up to 2 MB. `browse_dir` given the `stamp` of an earlier listing answers null while no name in the folder was made, renamed or removed since | `commands/browse.rs`, `scope.rs` |
| `computer` | this computer for the explorer's first column: the home folder, then each volume with label, kind (local, removable, network, disc) and size and free bytes; Windows by drive letter, macOS `/` and `/Volumes`, Linux `/` and the mounts under `/media`, `/run/media` and `/mnt`; it reads the system's list of volumes, not what is inside them (each volume's size is asked on a thread of its own with a 2 second deadline, and a volume that misses it is listed with size 0; on Windows the calls fail quietly rather than raise a "no disk" dialog), and puts nothing in scope | `commands/computer.rs` |
| `image_size`, `image_facts` | image dimensions from the header; size, orientation, colour, EXIF, GPS | `commands/fs.rs`, `facts/` |
| `allow_asset_scope` | adds a folder to the opened set (below) | `commands/fs.rs` |
| `mark_opened` | records a file the reader opened, or a folder chosen for the index (`root`) | `scope.rs` |
| `forget_root` | the index let go of a folder it held as a root: the path commands stop answering for it | `scope.rs` |
| `detect_files` | classify up to 5,000 files from an 8 KB head each | `detect.rs` |
| `search_content`, `cancel_content_search` | literal search over the files passed, read in chunks | `commands/search.rs` |
| `watch_root`, `watch_ignore`, `unwatch_root` | watch a folder or a tree; change the folders a tree leaves out; release it | `main.rs`, `watch/` |
| `list_archive`, `read_archive_entry`, `read_archive_heads` | list an archive; read one entry (up to 16 MB); read the heads of many | `commands/archive.rs`, `archive/` |
| `tables_open`, `tables_rows`, `tables_blob` | open a SQLite database or a workbook; page through rows; read a BLOB | `commands/tables.rs`, `tables/` |
| `font_facts`, `font_glyph` | a font's faces, tables, axes and coverage; one glyph's outline | `commands/font.rs`, `font/` |
| `media_facts`, `media_envelope` | container facts of audio and video; a PCM WAV's waveform | `commands/media.rs`, `facts/` |
| `media_choose` | Linux only: gives the page's marked file input the file its player plays ([below](#sound-and-film-on-linux)) | `commands/media.rs`, `media_linux.rs` |
| `char_name` | a character's Unicode name | `commands/chars.rs` |
| `decode_text`, `encode_text`, `encoding_readings` | bytes to UTF-8 with a byte map (for a multi-byte encoding, runs of equal steps with an index every 64 records, about the size of the changes, not of the file); UTF-8 to an encoding; each candidate encoding's reading of a sample, with unreadable bytes counted in the first 1 MB of the file | `encoding/` |
| `mail_from_msg` | an Outlook message's bytes (a raw body the page already read) as the message it would be as it travels, framed after its facts; nothing read from disk | `outlook/` |
| `office_from_ole` | a Word 97-2003 document's or deck's bytes (a raw body the page already read) as the office page's blocks, through the compound-file reader `.msg` uses; nothing read from disk | `legacy_office/` |
| `open_external` | hand an http, https or mailto URL to the OS | `commands/os.rs` |
| `open_with_system` | open an opened file in its default app, or show it in the file manager | `commands/os.rs` |
| `note_recent` | add an opened document to the system's Recent list (Windows) | `commands/recent.rs` |
| `reveal_in_editor` | run the `external_editor` template from `config.toml` | `commands/os.rs` |
| `history_log`, `history_read` | a file's commits, and its bytes as one commit held them, from the repository it sits in (see History below) | `commands/history.rs`, `history/` |
| `run_command` | run one of the reader's `[[command]]` entries from `config.toml` | `commands/run.rs` |
| `fetch_remote_image` | fetch one https image into memory, served as `marxy-remote://` | `remote.rs` |
| `run_page`, `stop_page` | hold an HTML page whose scripts the reader allowed, and answer with the address its frame loads; let go of it (see [Pages that run](#pages-that-run)) | `run_page.rs` |
| `lockdown_state`, `lock_down` | why Lockdown is on, if it is; turn it on (see Lockdown below) | `commands/lockdown.rs` |

Rust tells the page of `fs-watch` (watch events), `marxy:open-files`, `marxy:close-requested` and, on
macOS, `marxy:menu` (`events::tell`). The page hears them through `listen_event`, not Tauri's event plugin,
whose commands Tauri would answer to any page it takes for the app.

## Files

### Paths

Every path command refuses a relative path (`commands::fs::absolute`), so archive-entry paths such as
`archive-entry:4/notes` never reach the disk; the page applies the same rule first (`onDiskOnly`).
Folders named `node_modules`, `target`, `.venv`, `venv`, `dist`, `build`, `out`, `.git`,
`__pycache__`, `.next`, `.turbo` and `coverage` are skipped by listing, search, the tree watch and
`marxy-file://` (`DENY_DIRECTORY_NAMES`, held equal to `packages/core/src/index-model/deny.ts`).

### Scope of the path commands (`src/scope.rs`)

One module decides which paths and handles the shell may touch: `src/scope.rs` with `src/scope/`. The opened set
(`scope/set.rs`) records what the reader opened and chose; `scope::check` judges it for a path command by what the
command needs (below), and `scope/served.rs` judges it for what a document may load (`marxy-file://` and the readers
of a file the page shows, further down). Every handle opened after either judgement is judged again in one place,
`scope.rs`, and must be open on the very path that was judged. No command judges a path or a handle any other way.

The path commands answer only for what the reader opened or chose, and for Marxy's own folders. The set has six
parts, each canonical and as spelled: **files** the reader opened, **folders** scoped for a document
(`allow_asset_scope`: its folder, an image root, a theme), **roots** chosen for the index (`mark_opened` with `root`:
the open document's repository or folder, a collection's folder, a recent folder, a theme folder; never a drive's or a
share's root), **picked folders** (a folder chosen in the picker), **browsed folders** (a folder the reader went into in
the explorer, `mark_browsed`; below) and **Marxy's folders** (data and config, recorded at startup). Reading a file, its head or its folder never adds anything: the index reads heads of files under a root, and
they stay out of `files`, so `marxy-file://` never serves a file because it was indexed. What adds a file:
`mark_opened` (the page calls it before every open, for each column and tab of the restored layout, for Compare's other
file, for a file changed from the Line and for a new file the tray writes), the launch arguments, a second launch, a
drop, Open with and the jump list, and the pickers (a Save as name counts before a file is there). After a restart the
set starts empty and is rebuilt from the launch, the restored layout and the folders the index holds, never from
history. Writing is narrower than reading: roots and folders scoped for a document are read-only.

A path is judged by spelling first, so a path outside never reaches the disk (no share lookup); then canonical, so a
`..`, a symlink or a junction inside a root that leads out is refused. `read_file`, which follows links, refuses a
handle open on any file but the one judged, or one the set no longer admits for reading (a repository probe is still
admitted while a file or place below it is held, so the index finds a document's repository above its folder);
`read_head` (and `detect_files` through it), `image_size` and `stat_file` refuse a handle open on
any file but the one judged and read from that handle, so a folder swapped for a junction between the check and the
open is refused; `read_dir` holds the judged folder open while it lists it (on Windows without delete sharing, so it
cannot be swapped meanwhile; on Unix the handle is judged once, then the folder is listed by name); `real_path` answers
with the path the check judged rather than resolving it again. A SQLite database's `-wal`, `-shm` and `-journal`
are opened and judged the same way before SQLite, which opens them by name and follows links, may read them: one that
is a link, junction or reparse point leading elsewhere, or a second name of another file (a hard link), is never read,
and the database is read from a copy in memory (with its log only when the log was judged). The judged files and the
database are held open while SQLite opens them. A `-journal` can also appear after that check, since SQLite looks for a
hot journal before every read, so a database read in place goes through a file layer of Marxy's own that opens the
journal itself, judges it by that handle and gives SQLite only that handle to read; one that is refused, or gone, is
taken by SQLite as hot, and the open falls to the copy (or, once open, that page is refused). SQLite reads at most a
journal's first byte, to tell whether it is hot, and never rolls one back: a database with a hot journal beside it is
read from a copy as the file stands, which can hold a writer's half-made change. Not covered: a database turned to
WAL by another program between the check and the open has its new `-wal` and `-shm` opened by SQLite by name; and on
Unix a held file can still be renamed, so there the database, `-wal` and `-shm` are judged once, before SQLite opens
them by name (the journal is read from its judged handle on every system). A write opens the folder it writes into, judges the
file's place by that handle and holds it through the write: on Windows without delete sharing, so neither that folder
nor one above it can be renamed or swapped for a junction meanwhile; on Unix the handle is judged once, before staging.
Paths compare with one separator, without the `\\?\` prefix, and in one case on Windows. A refusal is the shell error
`outside`; a path in scope that is not there is `not-found` (`stat_file`: null). A write into a folder that is not there is
`not-found` too, except inside Marxy's own folders, where the write makes the folder (`scope::make_own_folder`).

| Command | Must be in |
| --- | --- |
| `read_file`, `read_head`, `image_size`, `file_origin` | **Read**: a file opened, or inside a folder, root, picked folder or Marxy's folder (dot files too); plus `<dir>/.git` and `<dir>/.git/HEAD` for the nearest repository above an opened file or a place, so the index can find it |
| `detect_files` | Read; a path outside answers null |
| `search_content` | each root Read, and each file held for Read before it is opened (a root admitted only as a repository probe lends nothing below it); a file must also lie under a kept root, below no denied folder and through no link, and is opened without blocking and judged by its handle; files under no kept root are skipped |
| `real_path`, `stat_file` | **List**: Read, or any folder above an opened file or a place (the breadcrumbs), or a browsed folder and what lies directly in it |
| `read_dir`, `browse_dir`, a flat `watch_root` | **Folder**: inside a place, the folder of a file opened (its neighbours), or a browsed folder; a folder above is not listed. A folder held only as browsed is never watched on a network volume |
| `read_rest` | **Rest**: Read, or a file directly in a browsed folder; a link is judged where it leads |
| a tree `watch_root` | Read |
| `write_file_atomic` | **Write**: a file opened (a Save as name included), or inside a picked folder or Marxy's folder |
| `write_file_new` | **Create**: Write, or a new name beside a file opened (Fork); the name is judged, not a link at it |
| `note_recent` | Read; otherwise not recorded |
| `image_facts`, `list_archive`, `read_archive_*`, `tables_*`, `font_*`, `media_*` (a player's file on Linux among them), `open_with_system`, `reveal_in_editor`, `run_command`'s folder, `marxy-file://` | the **served** set: files opened, and what is under a scoped folder that is no dot name and not under a dot or denied folder there (roots, picked folders and Marxy's folders are not served) |
| `allow_asset_scope`, `mark_opened` | add to the set; a drive or share root (and for `allow_asset_scope` the home folder or above) is refused |
| `mark_browsed` | adds a browsed folder; a relative path, a file and a share named by its server (`\\server\share`, refused by its spelling before any lookup) are refused; a drive's or a volume's root is accepted |
| `open_dialog`, `save_dialog`, `args`, `take_pending_opens` | record what they return (a picked folder as a picked folder) |

Tauri's own asset protocol is off; `allow_asset_scope` is the app's command for `marxy-file://`.

`mark_opened`, `allow_asset_scope` and the roots they record trust the page's own code: the page decides what the
reader opened and chose. The scope stops content in a document (a link, an image path, a name in a file) from making
the shell read or write elsewhere; it does not stop a compromised page, which can call `mark_opened` itself.

#### Browsed folders (`mark_browsed`, `commands/browse.rs`)

The explorer goes anywhere on the disk, so it cannot work from places alone. A folder the reader goes into is marked
browsed, and the rule for it is flat: the folder is listed (`Folder`), it and each entry directly in it answer for their
facts (`List`), and a file directly in it is read on rest (`Rest`, by `read_rest` only). Nothing more: no file one folder
down (going into that folder is a browse of its own), no `read_file`, `read_head` or reader, no search and no tree
watch (they ask `Read`, which a browsed folder does not give), nothing served to a document, and never a write. A drive's
or a volume's root may be browsed, which lists `C:\` or `/` and reads the files directly in it, never one below. Why this is
safe enough, measured by the threat the scope is there for:

- **A document cannot browse a folder by itself.** The page marks a folder only for a gesture of the reader's: a key or a
  click in the explorer, a crumb, a place, a restored tab, a link they follow. A link in a document goes only to a file
  or a folder under the document's repository (its folder, when it is in none): its spelling is judged first
  (`names/link-target.ts`), then where it really leads (`names/there.ts`, by `real_path`), so a symlink or a junction
  in the repository takes no link out of it. What a document loads is judged by the served set, which a browsed folder is
  no part of.
- **Names and the first bytes, never further.** A listing gives names and facts; the read on rest gives at most 2 MB of a
  file the reader is resting on, in a folder the reader went into. A link in the folder is judged where it leads, so one
  that leads out of the folder is refused, and a link to a share's name is never looked up, even to say what is there.
- **Nothing is kept.** The browsed folders live in memory; after a restart the page marks again the folders its restored
  tabs show, never from history.
- **Nothing leaves the machine**, and a browsed folder on a network volume is never watched (a watch polls it).
- **The columns look again; they do not watch.** On Windows a watch holds its folder open, and while a folder is open no
  program can rename a folder above it (`EPERM`; the folder itself can be). So the page asks again on a slow beat, in front
  only (`explorer/again.ts`), with the folder's `stamp`: its own time of change, given only once the folder has been still
  for 2 s, since two changes in one tick of the disk's clock leave the same time. While the stamp holds, the folder is open for
  one look at its facts, not for a listing. A folder on a FAT or exFAT disk has no stamp: Windows never moves a folder's time
  there, macOS not that of an exFAT disk's top folder and Linux not that of a FAT disk's. The system says which file system
  the open folder is on, and where it cannot (on Linux, for whatever a program serves through FUSE) there is no stamp
  either; asking takes a few microseconds (0.2 ms for FAT on macOS), so it is asked each time and not kept.
  The page lists a folder with no stamp whole at every look. A listing says `network` for a folder on a network volume,
  which is not asked again by the page.
- **A compromised page** could browse any folder. It can already open any file, so this adds nothing of a new kind.

`browse_dir` lists what `read_dir` leaves out on purpose (that listing serves places, search and the index): links and
junctions (with where they lead, and whether a file, a folder or nothing is there), hidden names (a dot name, Windows'
hidden or system attribute, macOS's hidden flag), the folders search leaves out (with why: a denied name or a dot
folder) and an entry the system will not describe (no access). A folder the system will not open is the error
`permission`. It keeps the first 100,000 entries and counts them all.

### Content search (`commands/search.rs`)

Literal, byte for byte: smart case folds ASCII only, there is no regular expression and no decoding, so a UTF-16
file (its NULs mark it binary) is skipped and a legacy code page matches on its bytes. A file is read
4 MB at a time, each chunk starting `query length - 1` bytes before the last one's end, so a match across an edge
is whole in the next chunk and none is reported twice; a chunk is cut back to a character boundary when it is
UTF-8. Hits keep the file's byte offsets, line numbers and previews, whatever the chunk size. The first chunk
is also the binary sniff, so a file is read once, and smart case compares with ASCII folding as it scans rather
than on a lowered copy. The files passed must lie under a root, outside the deny list and not behind a symlink:
the path is judged by its spelling first (a path outside never reaches the disk), then the opened handle is
judged, on Windows by asking it where it is (as `read_head` does), on Unix by its device and inode against the
canonical path, so a link or junction swapped in after the check is refused. Each file must be a regular file of
at most 256 MB (the open limit) with no NUL in its first 8 KB, else it is skipped and counted in `skippedFiles`
(a path that no longer exists is not counted). Up to eight threads take the paths by an atomic index; their
results are put back in the order the paths were passed, and every limit is applied on that ordered prefix, so
the hits and counts are those a loop over the paths would give, whatever the timing. Budgets: 1 GB read in
all (the sizes of the files in order, so a file a thread read ahead of the point where it ran out is dropped),
15 s (one deadline for the search; a file in progress stops at its next chunk), 100,000 files, 10,000 hits, and
`perFile` hits in one file. The first three end the search with `truncated` and `stopped` (`bytes`, `time`,
`files`); the hit limits set `truncated` alone. Cancelling is polled between chunks.

### Reading

`read_file` follows symlinks, refuses anything that is not a regular file or is over 256 MB, and
refuses a file that grew during the read rather than cutting it. `read_head` refuses symlinks, FIFOs,
devices and folders. Asked for the end (`tail`; the page's `readTail`), it reads the last bytes from the same judged
handle under the same rule, and refuses a file kept online with `online-only` without recalling it: a title is never worth a
download. `read_rest` reads at most 2 MB from the start of a regular file, following a link only to a file
the scope holds for `Rest`, and judges the handle it opened. A file kept online (Windows' offline and recall attributes,
macOS's dataless flag; Linux has none) is flagged `onlineOnly` by `browse_dir` and refused by `read_rest` with `online-only`
without recalling it (on Windows the open carries `FILE_FLAG_OPEN_NO_RECALL`), so resting on one never downloads it; callers go by the listing's flag; `read_file`, the ordinary open, still fetches it. None of them adds the file to the scope. Nothing is decoded on read; text decoding is a separate
request (`decode_text`).

### Writing (`src/atomic_write.rs`)

- `write_atomic` writes through a symlinked destination, keeps the on-disk spelling of the name on
  Windows, and refuses a destination that is not a regular file, is read-only, is locked in Finder (macOS `uchg`, refused in those words; a staged file that picked the flag up is cleared and removed) or has more than one
  hard link. It stages the bytes in a hidden temporary file in the same folder, carries over the old
  file's permissions (and on Windows its ACL, creation time and hidden/system attributes; on Unix its
  owner and group, refusing a save that would change the owner; on macOS its creation date, put back with `setattrlist` because the replace is a new inode, and its extended attributes, Finder tags and Finder info among them, which `fs::copy` carries), syncs, and renames over the
  destination. On Windows a locked file is retried for about a second.
- `write_file_atomic` with an `x-marxy-expect` header (the length and SHA-256 of what the webview read, in
  hex) runs `write_atomic_unless_changed`: the file is opened and its length, then its SHA-256, compared
  through that handle before staging. The handle is held through the rename; on Windows it is opened so that
  other programs may read the file and rename over it but not open it for writing, so their write fails
  rather than being lost. Just before the rename the handle's and the name's length and write time, and which
  file the name leads to (inode on Unix, volume serial and file index on Windows), are compared again, so an
  editor's rename-into-place while the save stages is caught. A mismatch is the error code `changed`, with the
  old bytes and no staging file left. A file that is gone has nothing to overwrite and is written, by an
  exclusive rename, so one that another program made at the name meanwhile is refused (`changed`) rather
  than replaced. The hash is plain `std` so the module still compiles alone for the
  fidelity gate; it uses the CPU's SHA instructions on x86 and Arm when present (about 11 ms for 20 MB on x86), portable rounds otherwise.
- `write_new` refuses any existing entry at the name and publishes with an exclusive rename.
- After the first successful save or new file in a folder each run, that folder is swept of staging files an
  earlier Marxy left when it was stopped between staging and rename: only a name of exactly the form
  `.<name>.marxy-tmp-<pid>-<attempt>-<nanos>` that Marxy writes, only when that pid is neither this process nor
  any running process (a pid reused by another program keeps the file), and only a plain file with one name,
  judged by an open handle that does not follow links. A folder, a link, a junction or a hard link with such a name
  stays, and so does every folder this run did not save into. On Windows the file is removed through that handle;
  on Unix it is first moved by an exclusive rename to a fresh `.marxy-swept-…` name, which no sweep takes for a
  leftover, and removed only if that name still leads to the file judged; anything else found there is put back,
  and if that fails it stays under that name rather than being deleted later. Nothing about the sweep is logged.

### Watching (`src/watch/`)

- One OS watch per canonical root, shared and reference-counted. Its events name a file where it really is (through every
  link, a share by its verbatim name), so `watch_root` also answers with that folder, and the page's `watch` names each file
  from the folder as it was asked for (core's `spelledAsAsked`): a config folder that `~/.config`
  reaches through a link, or that is on a share, is heard under the path its reader compares. A file outside the folder (a
  document linked in it) keeps the name of where it is.
- A folder watch rescans the folder on each signal and every 2 s, diffing a snapshot of its regular
  files. After a scan the watch rests three times as long as the scan took (at most 5 s) and folds what signals in the rest into one scan (in a folder that scans slowly, a save by another program can show up to about 5 s plus one scan late), so a busy writer in a folder of 50,000 files does not hold a core; a small folder rests for milliseconds. A scan lists each folder once; on Windows that one listing also gives each file's id, size and write time, and only a reparse point (a link, a junction, a cloud placeholder) is asked of the file itself. A tree watch gathers events for 50 ms, re-examines only the reported paths, rescans when the
  OS reports lost events, reconciles quietly every 60 s, and stops with a refusal past 200,000 files.
- A tree watch is also given the folders the index walk left out through a `.gitignore`, a `.ignore`, the root's `.git/info/exclude` or a deny glob
  (`ignore` on `watch_root`, replaced by `watch_ignore`): they are not listed, counted or reported, and only folders
  inside the watched root count. A walk that finds the rules changed sends the new list; a folder that stops being left
  out is read again and its files reported created. A folder is left out only when every root the tree holds left it out.
- Events are `created`, `removed`, `modified`, and `renamed` (paired by inode on Unix and NTFS file id
  on Windows, so a save by rename is seen as one). On macOS and Linux a pair must also have been made at the
  same time, since ext4 gives the inode of a file just removed to the next one made; a volume that keeps no such time is
  asked for the same size and write time. On Windows the id is enough, and the time is not asked: an NTFS file
  [keeps its id until it is deleted](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/ns-fileapi-by_handle_file_information),
  the id [counts its uses](https://learn.microsoft.com/en-us/windows/win32/devnotes/mft-segment-reference), and a file
  put at a name that went a moment ago
  [is given the creation time of the one before it](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew#files).
  FAT volumes use ids again, and there a file made in place of a removed one can be taken for it. `\\?\` prefixes are stripped from Windows paths.
- A move between folders is not one event: Windows reports a removal and a creation, macOS and Linux a rename of each
  path. So a tree watch pairs the files themselves, and when a batch closes between the two names it remembers the
  first (up to 10,000 files gone, and as many made) and says `renamed` with both when the other comes: a page
  can hear that a file was removed and, a moment later, where it went. A file gone is forgotten once its name has a file
  again, and after 5 seconds: the OS reports both names at once, so the second waits only for the batch before it to be
  gathered (50 ms) and read, which takes seconds when that is a rescan of a large tree.
- Not a rename: a file copied and then removed, or moved to another volume (a removal and a creation, however alike the two
  are); moved out of the tree (a removal); moved onto a name that had a file (a removal of the old name, and `renamed` onto
  the new one with no `to`). The page then says that its file was removed, and offers the one new file with the same bytes, when
  there is one (`document/gone.ts`, `files/arrived.ts` in the app).

### `marxy-file://` and the served set (`src/file_scheme.rs`, `src/scope/served.rs`)

Images, fonts, media and PDFs a document shows are served through `marxy-file://` (on Windows
`http://marxy-file.localhost/…`). Only the served part of the scope can be reached: files the reader opened
(above), folders added with `allow_asset_scope` (never a drive root, the home folder or its
parents), and images measured under such a folder; never a file only read or indexed. `file_scheme.rs` only serves
bytes; the rule is `scope/served.rs`. Each request is checked by spelling, after canonicalisation and by the opened
handle, which must be open on the very file the canonical check resolved. Ranges are served up to 4 MB per response; a whole file over
64 MB needs a range. `?decoded` answers PNG from the first decoder that reads the file (an SVGZ's unpacked SVG, as `image/svg+xml`), cached on disk under a name ending in what it holds (`.png`, `.svg`). A decoder that panics on a hostile file refuses that file (422), and any panic in answering a request is a 500: the request always completes.
The archive, table, font and media commands open their file through the same rule and handle check
(`served::open_judged`); `open_with_system` and `run_command`'s working folder are limited to the same set.

#### Sound and film on Linux

WebKitGTK plays media through GStreamer, which before WebKitGTK 2.54.5 fetches `http:`, `blob:` and `file:` addresses and
refuses any other scheme, so on Linux nothing plays from `marxy-file://`. A player there is given a blob over the file on
the disk, which WebKit reads a part at a time, whatever the file's size (`viewers/play-linux.ts`, `src/media_linux.rs`):

1. The page makes a hidden file input marked with a random type in its `accept`, and calls `media_choose` with the file and
   the mark.
2. The command judges the file as `marxy-file://` would (`served::open_judged`), and opens the input's picker.
3. WebKitGTK asks the app to choose a file. The app answers with that one, once, and no dialog is shown. Any other
   file input, such as one on a page the reader runs, has the system's dialog. A `%` in the path is escaped, since
   WebKitGTK decodes what it is given: unescaped, a name could spell another file than the one judged.

The page asks for one file at a time, because WebKit drops a picker opened while another waits.

The page is given no path, and no scheme or folder is opened to it. The file is judged once, when it is asked for;
WebKit then reads it by its path while it plays. A window started to be driven by WebDriver answers every file picker
itself, with no file, so nothing plays in one: this is seen in a window opened as a reader opens it. On every other
system the player plays from `marxy-file://`, and Linux will too when 2.54.5 is the oldest WebKitGTK Marxy runs on.

## History (`src/history/`)

`history_log` and `history_read` read a file the page opened out of the git repository it sits in, for the Versions
panel's History section. They run `git`, and only three reads of it, each an argument vector Marxy builds (a path is
data after `--`, with `--literal-pathspecs`): `rev-list` (does `HEAD` name a commit), `log` with plain placeholders
(`%H`, `%at`, `%an`, `%s`; at most 200 commits) and `cat-file --batch` (one `<commit>:<path>` blob, at most 64 MB). No
`-p`, `diff`, `status`, `checkout`, `%G` placeholder, `--textconv` or `--filters` is ever run, because those start the
programs a repository's settings and attributes name.

- The child's environment is built from an empty one: `PATH` (git's own folder), `SYSTEMROOT` on Windows, an empty
  `HOME`, no system or user git settings, no prompt, no pager, `GIT_NO_REPLACE_OBJECTS`, and `GIT_NO_LAZY_FETCH=1` with
  `GIT_ALLOW_PROTOCOL=none`. In a partial clone a read of an old file would otherwise fetch it over the network and run
  the program `remote.<name>.uploadpack` names (or a remote that is itself a command); with the two set git says the
  object is missing, and History says the version is not on this computer. Nothing is fetched.
- `log` is forced to `--no-show-signature`, with `log.showSignature` and the four signature programs overridden, because
  a repository that sets `log.showSignature=true` makes `log` start the PGP, SSH and x509 programs it names. `core.fsmonitor`,
  the pager and the hooks folder are overridden too.
- `git` is found by testing for the file (Git for Windows' folders, `PATH`, the places each system installs it), never
  through a shell, and never `/usr/bin/git` on macOS, which without the command-line tools is a stub that offers an
  install. With none, History says so.
- `safe.directory` is never overridden: a repository another account owns is refused as git refuses it. The repository
  is found by walking up for `.git`, and these are refused before git runs: a file on a network path (UNC, including the
  `\\?\UNC\` and `\\.\UNC\` forms, and any other `\\.\` or `\\?\` device path); a `.git` file whose folder does not
  name it back (only a linked worktree's does; a submodule's is refused too); a `.git` folder holding a `commondir`
  file (it names another repository's folder); a path read from a repository file (a worktree's back-pointer or
  `commondir`) that is on a network path, checked before anything is opened; and any repository whose settings
  (`config`, `config.worktree`) have an `include` or `includeIf` section at all, or whose `objects/info/alternates` has
  any entry. Those two are refused whole, not followed: an include can bring in a file that includes a share, and
  alternates are followed through their own alternates, so what they name cannot be checked by reading the first
  level. The settings are scanned for the word `include`, with quotes, backslashes and white space ignored, so a
  repository that merely mentions it is refused too. The mailmap, which
  `log` reads whatever it prints, is switched off (`log.mailmap`, `mailmap.file`, `mailmap.blob`, `--no-mailmap`), and the
  log is pinned to UTF-8 output, because a repository can name a mailmap on a share or ask for UTF-16.
- On Windows the real `mingw64\bin\git.exe` is run, not the `cmd\git.exe` that wraps it, and a call past 20 seconds or
  past its output cap ends git's whole process tree (`taskkill` from the Windows folder's `System32`, not found through `PATH`).
- A `.git/info/grafts` file (the repository's, or a linked worktree's common folder) with any entry refuses the
  repository (`grafts`): it rewrites which commits have which parents whatever `--no-replace-objects` says, so the list
  would not be the history git records; it is read as data like the alternates. A `shallow` file is not refused: it only
  ends the history early, so the list is shown with `shallow: true` and the panel's foot says the older commits were
  never fetched.
- Renames are followed: `log` runs with `--follow --name-only -z`, each commit's path is taken from it, and a version is
  read at the path its commit had. The page's `history_read` names a commit only; the shell takes the path by running the
  log again and finding the commit in it, so a commit that is not of this file's history is not read.
  Where `--follow` fails (a partial clone does not hold the old blobs it must read to score a rename with edits, and
  Marxy never fetches them) the log is read again without it: the list then ends at the rename.
- A `.git` file is followed when the folder it names names it back in either way git writes: a linked worktree's
  `gitdir` file (named back to the `.git` file) or a submodule's `core.worktree` (named back to the folder holding it,
  read from `config` as data), either one absolute or relative to that folder (`worktree.useRelativePaths`). Each is
  checked for a network path before it is joined or canonicalised, and the joined path must canonicalise to the
  `.git` file (or its folder): a `..` that leads elsewhere, a link, or a case that differs on a system that ignores it
  is judged by where it lands, not by its text.
- A name that differs from the tracked one only in case (Windows, macOS) is found in `HEAD`'s tree (`ls-tree`, run only when
  the log is empty and only if exactly one entry matches), so the list is not "no commit has touched this file".
- `history_log` counts the reads begun; one that finds a later one begun ends its git calls (and the tree on Windows) and
  answers `superseded`, which the page drops: stepping past files does not leave their reads running for 20 seconds each.
- `history/tests.rs` is the check that this holds: it builds hostile repositories (signed commits of all three kinds with
  `log.showSignature=true`, every program-naming setting, a partial clone whose settings name a program for the fetch,
  and one whose remote is a command) with the system's git, shows that bare git starts the planted programs, and fails if
  any marker or spawn appears under the reads. In CI a computer without git fails it; elsewhere it is skipped.

## Archives and decoders

| Area | What is read | Limits |
| --- | --- | --- |
| Archives (`archive/`) | zip (stored, deflate, Deflate64, bzip2, LZMA, Zstandard and xz entries, zip64, CRC-checked), tar and tar.gz/bz2/xz, lone gz/bz2/xz, 7z (copy, LZMA, LZMA2, BCJ, BCJ2 and delta, solid or not, CRC-checked); detected by bytes, never by extension. A zip entry packed with PPMd or another method is listed with its method and refused as unsupported. A 7z entry packed with PPMd, bzip2, Deflate, Zstandard or another method is listed and refused the same way; an encrypted entry (zip or 7z, AES or not) is listed as encrypted and refused; a 7z whose list of entries is encrypted is refused before anything is listed. tar.zst and a lone .zst (one Zstandard frame, its window held as a zip entry's is, by the content size its header declares). An `ar` archive and a Debian package: the members as they lie, and a package's control and data tars (gzip, bzip2, xz, Zstandard or none) walked through the tar reader over the member's bytes, their files listed under `control/` and `data/` (only the first control tar and the first data tar; any more are members only, counted in the `note`); another packing is named in the listing's `note`. Only `.deb` is routed to the archive page; another `ar` (`.a`, `.lib`) keeps its own row and would list its members alone. A Windows cabinet from its CFHEADER, CFFOLDER and CFFILE records: stored and MSZIP folders read block by block (a block reaches back into the 32 KB before it), LZX and Quantum listed and refused, an entry that crosses into another cabinet refused. An ISO 9660 image from its volume descriptors and directory records, with Joliet names when a supplementary descriptor has them; a file is read from its extents as they lie. RAR 4 and 5 from their block headers, listed only: every read is refused, and the listing's `note` says the contents cannot be read here; an archive whose headers are encrypted lists nothing and says so | 100,000 entries, names to 1 KB and 64 segments, 16 MB per entry, 1 GB decompressed per stream; a zip entry's LZMA dictionary to 256 MB and its Zstandard window to twice its declared size, rounded up to a power of two and held between 8 MB and 32 MB (more is refused before the decoder is made, since the decoder fills a whole window before it gives out a byte), Deflate64's window fixed at 128 KB and bzip2 at about 4 MB for its largest (900 KB) block; a 7z's list of entries to 16 MB unpacked, 1,000,000 declared entries and 200,000 declared blocks or packed streams (more is refused, not cut short), and packed with one copy, LZMA or LZMA2 coder or not at all (a filter chain, another method or AES there is refused), the dictionaries of one block to 256 MB in all, and 1 GB unpacked per call (an entry further into a solid block than that is refused); a 7z whose signature header has a zero or wrong CRC is damaged, not searched; an ISO walk charged a step per record and per sector (4,000,000), 16 MB of records per folder and 256 MB in all, each folder walked once (a record pointing back at one already walked is listed, not followed); a RAR walk to 4,000,000 headers, a RAR 5 header to 2 MB; a cabinet's folder walk charged its unpacked bytes against the 1 GB stream cap; a Debian package's control and data tars share one 1 GB stream budget for the listing; every count, offset and length in a cabinet, ar, ISO or RAR checked against the file before it is used; links shown, never followed; nothing written to disk |
| SQLite (`tables/sqlite.rs`, `tables/wal.rs`) | read-only, `query_only`, no schema trust; an in-memory copy with the WAL laid over it when the file is locked or would need a `-shm` | pages of 200 rows and 100 columns, time caps per page, text cut at 2,000 characters |
| Spreadsheets (`tables/sheets.rs`, `tables/formats.rs`) | xlsx, xlsm, ods, xls through `calamine`; cached values, formulas as text, number formats | 256 MB workbook, 2,000,000 cells; macros reported, never run; external links listed, never opened |
| Fonts (`font/`) | TrueType, CFF, collections, WOFF, WOFF2 | 30 MB, 64 faces |
| Image facts (`facts/`) | png, jpeg, gif, webp, avif, heic, raw, tiff, exr, hdr, qoi, jxl, bmp, ico, tga, svg, pbm, pgm, ppm, pam, farbfeld, dds, psd, svgz | 64-byte identification, header reads; a PSD's resources walked to find its preview; an SVGZ unpacked within its cap to read its root |
| Image decoders (`decode/`) | RAW (embedded JPEG preview only), TIFF, OpenEXR, Radiance HDR, QOI, JPEG XL, TGA, the PNM family, farbfeld, DDS (BC1 to BC3; BC4 to BC7 and uncompressed refused), a PSD's flattened image when the file says it is real (raw or PackBits, 8 or 16 bits, bitmap, grey, indexed, RGB or CMYK; layers never) else its resource 1036 JPEG thumbnail, enlarged to the file's size within the pixel budget and when of the same shape (`decode/psd.rs`), converted to PNG; an SVGZ unpacked to its SVG (`decode/svgz.rs`); on Windows HEIC through the system's Windows Imaging Component decoder (`decode/wic.rs`), COM on a worker thread of its own, when a probe decode finds the codec | 2^26 pixels, 1 GiB per decode, two decodes at once; a HEIC judged on its coded size before the system decoder sees it (its `ispe` before `clap` crops it, and for a grid the larger of its output and the sum of its tiles' sizes), then on the decoder's own size before pixels are allocated; 20 s per system decode, and no new one starts while a decode past that has not returned; every PSD length judged against its section and the file before it is read; an SVGZ unpacked to 16 MB at most (past that refused, unread further) |
| Media (`facts/media.rs`) | wav, mp4, mov, mkv/webm, mp3, ogg, flac: duration, tracks, codecs, tags | `moov` up to 32 MB |
| Encodings (`encoding/`) | BOM as fact, else UTF-8 when valid (or damaged, with more bytes in well-formed characters than stray ones), else a `chardetng` guess; 13 candidate encodings for "read as"; Windows code page numbers mapped to `encoding_rs` (`of_code_page`) | first 1 MB for the guess |
| Outlook messages (`outlook/`) | `.msg` through `cfb`, from bytes in memory: the properties of the message, its recipients and attachments (strings as UTF-16 or in the message's code page), transport headers, `PR_HTML`, `PR_BODY`, `PR_RTF_COMPRESSED` (LZFu or stored; the CRC checked; HTML or text wrapped with `\fromhtml1` or `\fromtext` taken back out, any other RTF left unread), attachments by value, and messages attached to it; written as RFC 5322 and MIME with every value on one line and every boundary derived from what it holds and checked against it (`docs/file-kinds.md`) | 64 MB a message, 16 MB a stream, 128 MB read in all and at least 4 KB for each of at most 20,000 streams opened (a compound file can point many streams at the same sectors), 50,000 directory entries, streams declaring at most 64 times the file, 200 million sector-chain steps (the FAT and directory are read from the bytes first, so what cfb would walk is charged before it opens a stream), 4,096 properties, 1,000 recipients and 256 attachments an object, 8 levels of attached messages, RTF unpacked to its declared size and at most 16 MB, 60 MB written with headers and names counted (a filename cut at 1 KB, a header value at 64 KB); past a cap a part is left out and said; not a compound file, not a message, or damaged is said in a sentence; a panic in the read is caught and said as damaged; nothing written to disk |
| Word 97-2003 documents and decks (`legacy_office/`) | `.doc` and `.ppt` through `outlook/layout.rs` and `cfb`, from bytes in memory: a document's FIB, piece table (8-bit and UTF-16 pieces), paragraph and character property pages and style sheet; a deck's Current User, edit chain and persist directories (or a top-level record scan), slide list, slides' drawings and notes pages; SummaryInformation for the title, author and dates; answered as the office page's blocks (`docs/file-kinds.md`) | 64 MB a file and a stream, 16 MB of text and 500,000 paragraphs, cells and line breaks written, 50 million steps over records, pieces and characters, 200 million sector-chain steps, 50,000 directory entries, drawings 64 containers deep, 10,000 slides, 10,000 pictures and objects named; past the text or slide cap the rest is left out and said; encrypted, not a document, or damaged is said in a sentence; a panic in the read is caught and said as damaged; nothing written to disk |

## Operating-system integration

- **Links**: `open_external` accepts `http`, `https` and `mailto` only and passes the URL as one
  argument (`ShellExecuteW` on Windows, `open` on macOS, `xdg-open` on Linux).
- **Recent documents (Windows)**: `note_recent` (`commands/recent.rs`) calls `SHAddToRecentDocs` for a
  document the page has opened: any route (launch argument, second launch, drop, Open dialog, link,
  quick open), once per open and not for a reload of the open file. Archive entries and other paths
  that name no regular file are skipped, as is anything under the data folder, the config folder or
  the temp folder. It feeds Explorer's Recent list and the Recent category of the taskbar jump list;
  Windows' own "Show recently opened items" setting governs both, and Marxy adds no setting of its own.
  The process sets its AppUserModelID to the bundle identifier (`dev.marxy.app`), the same string the
  installer stamps on its Start menu and desktop shortcuts, so the taskbar button and the jump list
  belong to one app; neither tao nor wry sets one. No custom jump list is built.
- **Open and reveal**: `open_with_system` opens only files in the opened set and refuses programs
  (a list of extensions, `AssocIsDangerous` on Windows, and any file whose first two bytes are MZ, whatever its name); reveal selects the file in Explorer,
  Finder or the Linux file manager.
- **External editor**: `reveal_in_editor` reads `external_editor` from `config.toml` on every call
  and substitutes `{file}` and `{line}`. With none set, macOS runs `open -t`, Linux `xdg-open`, and
  Windows starts `notepad.exe` with the path as one argument; that path takes only files the window
  opened, never a program, and drops the line. A bare program name that is not found on Windows is
  tried again as a `.cmd` shim (`code`). On macOS, opened from Finder or the Dock the app has launchd's bare
  `PATH`, so a background thread started with the app (or the first program started, if sooner) asks the login shell for
  the reader's: `$SHELL` (else the account's shell, else zsh) run as `-l -c` in its own process group, 2 s limit, once, so a
  profile that leaves a daemon behind cannot hold it up. `-l` reads the profile files, not `.zshrc`. Only absolute
  folders are kept (an empty or relative entry would search the opened folder), and `/opt/homebrew/bin`,
  `/usr/local/bin` and mise's shims (`$MISE_DATA_DIR`, else `$XDG_DATA_HOME/mise`, else `~/.local/share/mise`) are
  added when they exist. Started from a terminal the app keeps the `PATH` it has. The same `PATH` serves `[[command]]`
  programs and the external editor.
- **Your own commands**: `run_command` receives only an id and a folder. The program and its
  arguments come from `[[command]]` in `config.toml`, read on every run; it runs without a shell,
  with the page's text on stdin, a 10 s limit and 16 MB of output; on Windows inside a job object
  that kills the process tree. On Windows the folder is kept out of the child's program search
  (`NoDefaultCurrentDirectoryInExePath`), so a `node.exe` planted in a document's folder is not run.
- **Clipboard**: typed pasteboard items on macOS (NSPasteboard) and Windows (Win32), named with the
  macOS types everywhere; Linux writes text and HTML through the plugin (`clipboard_write`) and has no
  read. On Windows `win_types.rs` maps the names: `public.utf8-plain-text` is `CF_UNICODETEXT`,
  `public.html` is `HTML Format` (CF_HTML; a read returns its `StartHTML`..`EndHTML`, or the fragment,
  after checking every offset against the buffer; a write wraps the HTML with a byte-exact header),
  `public.rtf` is `Rich Text Format`, `public.url` is `UniformResourceLocatorW`, `public.png` is
  `PNG`. Other formats are listed under their own names, up to 500. Reads and writes hold the
  clipboard open for the whole command on a thread with no window, retrying for about a third of a
  second while another app holds it; the window waits for that thread 3 s at most ("The app that
  copied this is not answering"). A format over the 16 MB cap is sized and skipped before it is
  copied.
- **Clipboard privacy**: nothing watches the clipboard; data is read only on a paste or a clipboard
  command, and only the types it needs. A concealed item (`org.nspasteboard.ConcealedType`; on
  Windows any of `ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory` or
  `CanUploadToCloudClipboard`, whatever its value, since password managers set them) is refused
  before any data is read. A transient write carries `org.nspasteboard.TransientType`; on Windows
  `ExcludeClipboardContentFromMonitorProcessing` plus `CanIncludeInClipboardHistory` and
  `CanUploadToCloudClipboard` set to 0. Writes on macOS name Marxy in `org.nspasteboard.source`;
  Windows has no such convention.
- **Menu**: a native menu on macOS only (`app_menu::MENU`), whose items run registry commands in the
  page through `marxy:menu`. Windows and Linux have no menu bar.

## Network

`src/remote.rs` is the only network code, used only by `fetch_remote_image` when a reader allows a
document's remote images. It accepts `https` URLs to public hosts only (no `localhost`, `.local`,
private, loopback, link-local, multicast or reserved addresses, including ones carried inside IPv6, checked again
after resolution; environment proxies are ignored so that check sees the real host), follows at most three
same-host redirects by hand, accepts only status 200 and a confirmed `image/*` body of at most 10 MB,
and keeps images in memory only (256 images or 128 MB). There is no updater and no telemetry.

## Pages that run

An HTML page's scripts run after one press for that file (`viewers/run-page.ts`; the grant is `run` in `trust.json`). The page
is loaded from `marxy-run://localhost/<id>/<its name>` (on Windows `http://marxy-run.localhost/…`) into a frame inside the app's
page. `<id>` is random and new for each run: every such frame's origin is `null`, so the address is what tells one page from
another. `run_page` takes the text the reader has, saved or not (32 MB at most, 16 pages at once), and `stop_page` lets go.

| What holds it | |
| --- | --- |
| `sandbox="allow-scripts"` and nothing more | no origin: no storage, no reach to the window around it, no form, popup, dialog or download, and no command of Marxy's |
| the policy on every answer of the scheme | scripts, styles, pictures, fonts and media from its own address only; no connection, worker, frame or form |
| the app's `frame-src` | the page cannot send its frame to another address |
| the web view without a network (above) | what no policy governs: WebRTC, a connection opened ahead of a link |
| `viewers/way-out.ts` | before any page runs, the engine is asked whether WebRTC is closed; where it is not, as on macOS, no page runs |

- **What it reads** is the files of its own folder and below, through the same checks as a document's pictures
  (`file_scheme.rs`): no climb, no dot name, no link that leads out, no other HTML page. In the home folder or a drive's root,
  only what lies directly beside it. A family of Google Fonts that Marxy ships comes from Marxy's copies
  (`viewers/run-fonts.ts`).
- **What it does not do:** go anywhere. A link that leads off it ends, in Chromium, on an empty frame: the page is started again when
  the reader was at work in it, and stopped when it left by itself
  (one that leaves before it has loaded cannot be told from one that is blank, and stands there empty under Stop). What is done in it is gone when its tab is left or its file changes; and
  while the keyboard is in it, Marxy's own keys are the page's until you click outside.
- **A page that never lets go** holds the window where the engine runs it on the window's own thread (WebKitGTK). The file that
  was starting is remembered for 1.5 s, so the next start does not run it again by itself.
- **Its console** (`viewers/run-console.ts`, `run-console-panel.ts`): a small script is put in front of the page's own before
  the shell holds it, and reports to the frame's parent what the page logs, the errors and unhandled rejections it throws, the
  dialogs it asks for (`alert`, `confirm` and `prompt` are answered as the sealed frame would, with nothing, and the console says
  the page asked), and what its policy refuses, with why: a host, a picture, a script, `window.open`, a download link. Only
  what comes from the frame last made is taken; 300 lines are kept for a run, and a new run starts it empty. The *Console*
  button on the line above the page (with a count of its errors) shows it in the Side. It is the page's own account of itself,
  kept for the reader and never acted on; a refusal the engine makes without a report (a link that leaves, a download started by
  script) is not in it.
- Everything a page tries is in `apps/desktop/scripts/run-page-probe.mjs`, which the real window's check opens.

## Lockdown

`lockdown = true` in `config.toml` keeps Marxy to the file it shows. `src/commands/lockdown.rs` holds whether it is on, and
each command that reaches beyond the file asks it before it does anything else, so a refusal does not rest on what the page
asks or believes. The page learns of it in the shell's record (`ShellCan`), where the same answers turn to no: at launch, and
when the page itself turns it on. There is one window; one made later in the same process asks as it loads. The frame's mark is
`frame/lockdown-mark.ts`, the setting `settings/lockdown.ts` (a file read again, `lockdown-heed.ts`), and the HTML a document was allowed is `drawHtml`, asked by
`trust/controller.ts`.

| Refused while it is on | |
| --- | --- |
| `open_external` | a link, in the browser or the mail app |
| `fetch_remote_image` | an image from the network, and each redirect of one already asked for |
| `open_with_system`, to open | another program. To show a file in its folder still works: nothing of it is opened |
| `reveal_in_editor` | the external editor, or the system's own |
| `run_command` | a `[[command]]` program |
| `run_page` | an HTML page's own scripts. One that runs is taken away, and its address answers nothing more |
| `history_log`, `history_read` | git. A log being read when Lockdown comes on is stopped |
| `mark_opened`, `allow_asset_scope`, on Windows | a file on a server (`\\server\share`) from which nothing has been opened: a link can name any server, and looking it up signs in to it as you. A file opened from outside the page (Explorer, a drop, the picker) brings its share with it. A device name (`\\.\...`, `\\?\GLOBALROOT\...`) can lead to a server too and is refused with it. `mark_browsed` refuses a server's name always |
| the login shell asked for its `PATH` at launch, on macOS | no program will be started, so none is looked for |

- **It is read once, before there is a window** (a plugin's setup, which Tauri runs first), and held until the process ends.
  `lock_down` turns it on at once and writes nothing. No command turns it off: that is the next start's, from `config.toml`.
- **A setting that cannot be read is on.** That is a `config.toml` that is not TOML or not UTF-8, may not be read, or is a link to
  nothing, and a `lockdown` that is neither `true` nor `false`. With no `config.toml` at all it is off.
- **What is left alone:** Marxy's own readers, the files you open and the folders you choose, its own data folder, the
  clipboard, the system's pickers and, on Windows, the name given to the Recent list. A `[[command]]` already running
  is left to its 10 s limit, and an image already fetched stays on its page until the tab closes: drawing it sends nothing.
  These take a path from the page too, and look none up on a server nothing was opened from: a path is judged by its spelling
  first, `forget_root` compares spellings only, and `save_dialog` starts with the file's name and not in its folder.
- **What it is not:** a sandbox. Marxy does not choose to reach out; a flaw in one of its readers that let a file run code
  would still run it with your rights. A link or a junction on your own disk that leads to a server is followed: only the
  name a path is given is judged. On Linux, a sound or film file goes to the system's player (GStreamer), which reads it by
  content, and whether one that names another address is followed there has not been tried. On macOS the Services menu is the system's, and hands what you selected to the
  program you pick there.
- A command added to the app is refused under Lockdown or listed as left alone (`lockdown_tests.rs`), and a program started
  or a connection opened anywhere new fails `scripts/shell-boundary.test.mjs`.

## Files the shell writes

| File | Contents | When |
| --- | --- | --- |
| `<data>/window.json` | window position, size and maximised state | on close and quit |
| `<data>/decoded/<hash>.png`, `.svg` | decoded images, an SVGZ's SVG | on a cache miss; trimmed to 512 MB |
| `<data>/index-<hash>.json` | (removed) index files whose folder is gone | 20 s after launch |
| `.<name>.marxy-tmp-…` beside a document | staging bytes for a save | during a write; renamed or removed, or swept by a later run's first save in that folder once its process is gone |
| `.marxy-swept-…` beside a document (Unix) | a leftover the sweep is removing | for an instant; left only if the removal or putting back a file swapped in there could not finish, or Marxy stopped between the two; nothing removes it later |

The page's own files are listed in [data-on-disk.md](data-on-disk.md).

## Tests

- `cargo test` in `apps/desktop/src-tauri` runs the Rust tests (inline `mod tests` and the `*_tests.rs`
  and `tests.rs` modules); `pnpm lint:rust` runs `cargo fmt --check` and `clippy -D warnings`.
- Fixtures: `src-tauri/tests/fixtures/` (archives, images) and the repo's `fixtures/` (corpus, demo,
  detect, sheets, media, content-search cases).
- `shell_suite.rs` runs the cases of `apps/desktop/test/support/shell-promises.ts` in Node through `shell/tauri.ts` over the
  real commands and real files, on a window with no webview behind it, and then turns Lockdown on and asks for each thing it
  refuses. Dialogs, the clipboard, the window, the menu, and opening in another program and the network with Lockdown off,
  are not asked there: only a stand-in answers for them in tests.
- `MARXY_BLESS=1 cargo test stand_in` rewrites `apps/desktop/src/harness/native-facts.ts`, the font and
  media facts the browser dev loop uses in place of the Rust readers; the test fails while they differ.
- Ignored tests write `apps/desktop/src/harness/tables-demo.json` (`write_the_demo_tables`) and run
  benchmarks.
- Outside cargo: `packages/core/src/position/watch-rust.test.ts` compiles `watch/mod.rs` alone;
  `scripts/gate-fidelity.mjs` compiles `atomic_write.rs` and drives it over the corpus.
