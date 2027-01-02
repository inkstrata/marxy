# What Marxy keeps on disk

Every file Marxy writes outside the documents a reader saves, where it lives, what it holds and
which module writes it. Browser storage holds one switch (below), and nothing is sent anywhere (see
[desktop-shell.md](desktop-shell.md#network) for the one network path, remote images a reader allows).

## Folders

| Folder | Default | Holds |
| --- | --- | --- |
| Config folder | Tauri's `app_config_dir` for `dev.marxy.app`: `%APPDATA%\dev.marxy.app` on Windows, `~/Library/Application Support/dev.marxy.app` on macOS, `~/.config/dev.marxy.app` on Linux | `config.toml`, `collection.toml`, `look.toml`, `looks/` |
| Data folder | Tauri's `app_data_dir` for the same identifier | everything in the data table below |
| Webview profile | Tauri's `app_local_data_dir` (`%LOCALAPPDATA%\dev.marxy.app` on Windows) | the engine's own data, and its local storage, where Marxy keeps one key: `marxy.account.open`, whether How this is shown is open (`frame/account.ts`) |

On Windows and macOS the config folder and the data folder are the same folder; on Linux they are
`~/.config/dev.marxy.app` and `~/.local/share/dev.marxy.app`.

`MARXY_DATA_DIR=<folder>` puts the config folder, the data folder and (on Windows and Linux) the
webview profile in that one folder, and gives the run its own single-instance identifier
(`apps/desktop/src-tauri/src/data_dir.rs`). The real-window check and the smoke check use it so they
never touch a reader's own Marxy.

## Config folder

| File | Contents | Written by |
| --- | --- | --- |
| `config.toml` | settings (see [using-marxy.md](using-marxy.md#settings)): theme, variant, sizes, typesetting, Source options, contrast, versions, unsaved changes (`keep_unsaved`), Lockdown (`lockdown`), proposals, the rail's order (`rail`), `[syntax]` colours, `[[kind]]` rules, `[[command]]` entries, `external_editor`. Applied before first paint. | `settings/settings.ts` and the commands that change one key (`commands/appearance.ts`, `commands/size-and-variant.ts`, `commands/kind.ts`, `commands/source-view.ts`, `left/panels/versions.ts`, `frame/branches/look-by-language.ts`). A write changes one line over the bytes last read, and is refused if the file changed on disk or is not valid TOML. An edit made by hand is read while Marxy runs (`theme/config-file.ts`). |
| `collection.toml` | places (`[[root]]`) and saved searches | `collection/load.ts`, `commands/collection.ts`, the Places and Search panels |
| `look.toml` | whether looks are on, the look in use, scheme mode, lean-back, rule switches, per-look tweaks, the reader's own rules | `look/store.ts`, which also reads an edit made by hand while Marxy runs |
| `looks/<id>.look.toml` | one look of the reader's own | `look/store.ts` |
| `<theme folder>/` | a theme of the reader's own, if `config.toml` names one | the reader |

## Data folder

Paths are relative to the data folder; modules are under `apps/desktop/src/` unless marked Rust.

| File | Contents | Written by | Read at |
| --- | --- | --- | --- |
| `positions.json` | reading place per path (up to 5,000) | `position/reading-persistence.ts` | each open |
| `history.json` | opened files (up to 500), pins, recent roots | `palette/history.ts` | the Line's Recent and Pinned, Places' Pinned |
| `layout.json` | panes, their files and modes, split ratio, focus, the tab row | `layout/restore.ts` | launch, to restore the window |
| `frame.json` | fold state, the panel shown, rail mode, saved tab sets, place order | `frame/state.ts` | launch |
| `readings.json` | how each file or part is read: chosen readings, colour tier overrides, encodings, bytes views, code files put in Source (a `pages` list an earlier Marxy wrote is kept and no longer read) (up to 5,000 files) | `render/readings-file.ts` | each open |
| `kinds.json` | "show as" choices by path | `commands/kind.ts` | each open |
| `trust.json` | per-file grants for raw HTML, remote image hosts and an HTML page's own scripts (`run`) (up to 2,000) | `trust/trust.ts` | after first text |
| `notes.json` | margin notes by path | `notes/store.ts` | first use |
| `index-<sha1 of root>.json` | titles, headings and paths of a folder, for the Line; an agent's session has the title it gives itself once a row has shown it, and none of its text | `index/service.ts` | when a folder is indexed; removed by the shell when its folder is gone |
| `versions-<key>.json`, `versions-<key>-NN` | a file's earlier copies and their manifest (20 per file by default, 30 days, 200 MB in all) | `versions/store.ts`, `versions/recorder.ts` | the Versions panel |
| `draft-01` to `draft-99` | what is typed into a file and not saved: the file's path, the size and SHA-256 of the bytes it was typed on, and each changed place with what it replaced (at most 4 KB of it) and the 200 bytes before it; the whole text of a new document that has no file, with its name and the folder its Save as opens in, and of a file that changed on disk under the changes. An empty file is one that is free. 16 MB a draft, 64 MB in all | `drafts/keeper.ts`, `drafts/shelf.ts` | launch, after first text, to offer them back |
| `<file>.bad-<ms>` | a state file that did not parse, set aside: the copy is made first, and only when it is made is a fresh file written (if it cannot be made, the file is left as it is and not written this session) | `notes/store.ts`, `palette/history.ts`, `position/persistence.ts`, `reading/part-choices.ts`, through `position/state-file.ts` | never |
| `window.json` | window position, size and maximised state | Rust `window_state.rs` | before the window shows |
| `decoded/<hash>.png` | decoded images (RAW previews, TIFF, EXR, HDR, QOI, JPEG XL, TGA), trimmed to 512 MB | Rust `file_scheme.rs` | when such an image is shown |

`marxy-run-starting`, in the web view's own storage and not in a file here, is the path of an HTML page whose scripts are
starting. It is gone 1.5 s later; left behind by a page that took the window with it, it keeps that page from being run again
at the next start.

`positions.json` keeps, for each path, a byte offset, a fraction, the mode and the time, and, for a place in the text of a file
other than its very top, a `mark`: at most 100 characters by which the place is found again in a file that changed while no page
showed it (`packages/core/src/position/found-again.ts`). A mark is numbers only, in base 36: its version, the length of the text,
how far into its line the place was, a 32-bit hash of that line and of the lines before and after it, and, for its heading and the
one over that, how far below it the place was and a hash of its line. A line of fewer than 8 bytes that is not a heading has no
hash, only the word that it is short. No text of the file is in a mark, but a hash hides only what cannot be guessed: someone who
reads `positions.json` can try likely lines against it, so a short or formulaic line (a password on a line of its own, "Name:"
and a name) can be recovered without having seen the file. An entry without a mark, as an earlier Marxy wrote it, goes by its byte; an
earlier Marxy reads the entries as it always did and leaves the marks out when it writes. A page with no byte ranges to name (a
text file shown as written, an HTML file, a mail message) keeps byte 0 and, as the fraction, how far down its scroll range the
reader was; an HTML file and a message mark it with the stamp `scroll`, as a book marks its place with a stamp of its page, so a
place kept for a text document of the same name is not taken for it.

## When a file is renamed or moved

Marxy keys most of what it keeps by a file's path: the place in `positions.json`, the line and the pin in `history.json`,
the kind chosen in `kinds.json`, the choices in `readings.json`, the notes in `notes.json`, the sets of tabs in `frame.json`, the
grant in `trust.json`, and the earlier copies (`versions-<sha1 of the path>.json` and its slots). `files/moved.ts` is the one owner
of what follows: the watcher says that an open file was renamed by another program, whether its page is in front or its tab is behind, and each holder carries its own under the new path, a folder taking every path under it. The copies are written under the
new key first and the old record is emptied last, so a failure part way leaves them under the old name; a new path that already has
earlier copies of its own is refused and nothing of either is changed. A path the move lands on loses what it kept (it was
another file's): its place, kind, trust and reading choices, but never its notes, which are the reader's own words. Notes that meet
under one name are all kept, those of the name found by their line in the text that came. The same move said twice within a few seconds is one move, so nothing the first carried is dropped by the second. `notes.json` and `readings.json` are each written whole in one atomic write: one that is refused leaves
the old names on disk, and the next write carries them. A Save As takes the notes along through the document store. A file renamed
while Marxy is closed is a new file to it, and so is one whose tab is behind, no longer held open, when no folder or project Marxy
watches is where it was renamed (`files/heard.ts`). A folder renamed inside a project Marxy watches is heard file by file, and each
file Marxy knows of there, with a tab or not, takes what is kept for it along; the kind and the earlier copies of a file known for
nothing else stay under the old name.

### One file, one spelling

On Windows and on most Macs `Notes.md` and `notes.md` are one file; on Linux, and in some folders of any system, they are two. The
disk is asked, never the letters: what the reader opens is spelled as the disk writes it before anything is read or kept for it
(`files/spelling.ts`), so every file above holds one spelling and compares paths letter for letter. The folder of a column page is
spelled so too, before the page finds each folder on the way in the listing before.

What an earlier Marxy kept under other spellings of a file is not lost. The next time the file is opened it is put together under
the disk's spelling: one line in Recent, one pin, every note, the later of two reading places, and the earlier copies of both in the
order they were kept, within the usual limits. Until then each spelling keeps its own line. On a Mac, where the shell opens to the
page only the spelling the reader asked for, another spelling joins when it is itself opened. `kinds.json` used to keep every path in small letters; those keys
are listed in its `folded` field and still stand for the file in any case until a kind is chosen for it again.

## Unsaved changes

One `draft-NN` holds one document's unsaved changes (two, when two panes hold different text of it): those of a file a pane
shows, of a file a replace changed that no pane shows, and of a new document that was never saved. It holds the changes, not the
file, but in two cases: a new document has no file, so its whole text is kept once it has changes; and when another program
writes or removes the file under the changes, or it cannot be read any more, the bytes they were made on may be nowhere else, so
the whole text as the reader has it is kept from then on. The changes alone stay kept when that is past 16 MB or there is no
room, and for a file a replace changed that no pane has shown since: such a file is not watched, so nothing says it changed. It is emptied by a save, by undoing back to what is on disk, by "without saving", by taking the version on disk, by
"Throw them away" (in the question, the Versions panel or Settings › Privacy), and by `keep_unsaved = false`: those
of the open documents, and, when a change in Settings turns it off, those of an earlier start. Set by hand, or back again by the Undo of a
reset, it leaves those to be asked about, whatever other setting is written after; and one that another running copy of Marxy has
written since is that copy's. One of an earlier start that went back into its document is left by that too, as it is: with
keeping off nothing typed after is written into it (only the file's new name, when it is renamed), and it is emptied when the
document is saved, by "without saving" and by taking the version on disk, but not by an undo. With keeping off no draft
is stamped for a save, so a crash between the save and the emptying is asked about once more. By nothing else: a store that closes in any other way leaves it, and from then on it
waits with those of an earlier start, to be listed, thrown away and asked about as they are; a write that fails leaves the one before it whole and is tried again, and a
draft of a newer format or a damaged one is never written over. A save first writes into it the SHA-256 of what it is about
to put in the file, so that a crash between the two is not asked about; a draft with typing newer than that save carries
no such stamp. An open document renamed, by Marxy or by another program, carries its draft along. One still waiting for an answer, dismissed or not, is written again
under the new name of its file, or of the folder it lies in. Nothing here writes to the reader's file. An archive's entry cannot be edited, so nothing of one is kept.

## Timing

A state file set aside, or a write the folder refuses, is said once as an error notice in the app (`notices/state-files.ts`, set at boot) and the next change tries again; a refusal first said during the window's close flush is said as the window goes and kept in the page's own storage (the data folder is what refused) to be said again at the next launch; one already said earlier in the session is not said again at close and is not kept.

`frame.json`, `notes.json`, `readings.json` and the looks are written 400 ms after a change;
a `draft-NN` 1 s after the last key and at least every 5 s while typing goes on;
`positions.json` and `layout.json` after 500 ms; `history.json` after 1 s. Everything is flushed when
the window closes or the app quits (the close waits at most 1.5 s). Writes go through the shell's
atomic write. A write the folder refuses is said once and tried again at the next change and when the window closes.

## Not kept

The tray, panel filters, folds and ticks, what Look is only showing (a look tried, Before, a view of day or night), glance and pair marks on tabs, each pane's
back and forward history, and closed tabs live only as long as the window.

## Clearing it

Settings › Privacy shows stored files with their sizes, clears all versions (asked first; it cannot
be undone), forgets how parts are read, and throws away the unsaved changes no open document holds (asked first; it cannot be
undone) (`settings/privacy.ts`). One draft at a time is thrown away in the Versions panel, with an Undo.
