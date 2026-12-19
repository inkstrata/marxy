# What a reader can and cannot do today

Notes from a read-only survey of main at 801e18c7, 18 Dec 2026. The report above this folder cites them.

Not run: no build, no app, no tests. Docs were read and the code was grepped. [read] means seen in a file; [inferred] means not.

## A) Feature map (area: what exists: maturity: evidence)

- **Opening**: CLI args, Open dialog, drop, Line, Places, columns page, next/prev file in folder, scratch doc, clipboard doc: solid: `docs/using-marxy.md:9-18` [read]
- **Formats**: Markdown, text, code, data trees, tables, logs, diffs, notebooks, mail incl. .msg, archives, PDF, image, audio/video, fonts, sheets, Word/deck/RTF, EPUB, sqlite, certs, .lnk: solid, with caps (text 256 MB; Lines tier from 5 MiB): `docs/file-kinds.md:262-460` [read]
- **Read and Source**: typeset page plus CodeMirror 6 over exact bytes; byte-range splices: solid: `docs/using-marxy.md:44-62` [read]
- **Cursor and verbs**: single-key copy, fold, edit, move, note, tray; lenses: solid: `docs/using-marxy.md:98-121` [read]
- **The Line**: 12 scopes (files, headings, goto, find, content search, filter, transforms, lenses, compare, read-as): solid: `docs/using-marxy.md:123-163` [read]
- **Tabs and panes**: one tab row, at most 2 panes, reopen closed tab (Mod+Shift+T, 20 kept), 48-tab cap, drag tab to other pane (`drag` proposal), saved sets: solid: `docs/using-marxy.md:183-217` [read]
- **Find**: Read find (Mod+F, including PDF text layer), Source find/replace (Mod+Alt+F, regex and whole word, preview), Search panel across file/folder/places with staged replace: solid: `docs/using-marxy.md:296,449-457` [read]
- **Editing and saving**: staged edits, atomic save, stale-write refusal, Save as, Fork, version copies (20 per file, 30 days), git History read-only: solid: `docs/using-marxy.md:363-440` [read]
- **Disk change while editing**: edits kept; "Keep my version as a copy" or "Take the version on disk": solid: `docs/using-marxy.md:389-392` [read]
- **Watching**: folder watch, reload keeping place, tail-follow for logs: solid: `docs/using-marxy.md:31-36` [read]
- **Session restore**: `layout.json` restores panes, tabs and modes at launch; `window.json` restores bounds; reading place for 5,000 paths: solid: `docs/data-on-disk.md:39-50` [read]
- **Recent**: Line lists recent and pinned files; Windows Explorer/jump-list Recent via `SHAddToRecentDocs`: partial; no Recent menu on macOS or Linux: `docs/desktop-shell.md:489-497` [read]
- **Export and copy**: HTML, PDF via system print, Markdown, text, JSONL, CSV, zip bundle; Clip lists Copy-as forms, including rich text (HTML in a CF_HTML clipboard item) and Slack/Jira: solid: `docs/using-marxy.md:298,471-480,304-313` [read]
- **Print**: only via the Export panel, which calls `window.print()` after injecting `@media print` rules: partial: `apps/desktop/src/export/page.ts:198-234`; print CSS in `packages/theme/src/frame.css:575,1222` [read]
- **Notes and tray**: margin notes in `notes.json`, anchored by line text or by address for byte-read kinds (cell, page, glyph); Reply page; Notes rail panel is off by default: solid for text, partial elsewhere: `apps/desktop/src/notes/anchor.ts:15-18`; `docs/using-marxy.md:397-419` [read]
- **Looks**: themes, Studio, per-language colours, typesetter, chrome size 11-26: solid: `docs/using-marxy.md:482-487,504` [read]
- **Settings**: page drawn from the `SETTINGS` schema: solid: `docs/using-marxy.md:489-526` [read]
- **Windows and installer**: NSIS per-user installer with file associations; single-instance hand-off; drop handled on all three OSes (Windows through its own WebView2 path): solid on Windows and macOS: `docs/desktop-shell.md:44-66,144-156` [read]
- **Empty state**: random Commonplace passage; the code also has a frontispiece folder: solid: `docs/using-marxy.md:317-318` [read]
- **Narrow window**: second pane refused below 2x45 characters; columns page collapses to one column; tests `apps/desktop/test/split-narrow.test.mjs`, `apps/desktop/test/explorer-narrow.test.mjs`: partial: `docs/using-marxy.md:213-215,332` [read]
- **Accessibility**: 462 `aria-` hits in 115 src files; documented tree/listbox roles, `aria-activedescendant`, a status region for notices; Contrast and Reduce-transparency settings; 23 `prefers-*`/`forced-colors` rules in theme CSS: partial: `docs/using-marxy.md:276-281` [read]; counts from grep
- **Viewers**
  - PDF: pdf.js canvas with text layer, zoom, fit, page input, thumbnails, outline, find: solid: `apps/desktop/src/viewers/pdf.ts:2-4,98` [read]
  - Image: zoom (`+`/`-`/`0`/`1`, Ctrl-wheel), EXIF orientation applied, next/prev in folder: partial; no rotate: `docs/keys.md:163`; `apps/desktop/src/viewers/image.ts:4` [read]
  - Media: player plus container facts and a waveform for WAV: partial: `docs/file-kinds.md:273` [read]
  - Word/deck: text only, no layout, fonts, headers or footers: thin by design: `docs/file-kinds.md:300,304` [read]

## B) Top 15 gaps (most felt first)

1. **No Windows or Linux download.** README line 31: "There is no Windows or Linux download yet"; macOS release is not notarised. The Windows NSIS installer is built locally (`docs/development.md:95`). [read]
2. **No rename, delete, move or new-folder in the app.** `packages/shell-api/src/index.ts:433-640` lists `writeFileNew`, `writeFileAtomic` and `saveDialog`; no rename/remove/mkdir method. Rust grep found only the atomic-write internals. A reader of folders can only look. [read, absence by grep]
3. **Crash recovery of typed text is not found.** Edits are in memory until Save; a version copy is made only before a save or reload (`docs/using-marxy.md:421-427`). No autosave or draft hit in `apps/desktop/src`. Source typing is folded into the document only when Source is left (`docs/using-marxy.md:76`). [read; absence inferred]
4. **One window only.** One `main` window, with the single-instance plugin sending a second launch's files to it. The window-creation hit in `apps/desktop/src-tauri/src/main.rs:1588` is the isolated-data-dir path only. `docs/research/audit-2026-10/07-feature-split-view.md` discusses a second window as an open decision. [read]
5. **No printing from the file itself.** Print exists only as an Export option (`apps/desktop/src/left/panels/export.ts:410`); no Mod+P (taken by the Line) or File > Print. A viewer page such as a PDF or image prints only through its own export forms. [read]
6. **No spell check in Source or the block editor.** Every `spellcheck` hit in `apps/desktop/src` is `= false` on a UI input; CodeMirror has no spellcheck attribute. Whether the webview's default applies is unknown. [read; inferred]
7. **No update path.** No updater in `apps/desktop/src-tauri` (grep: no hit); `docs/desktop-shell.md:547` says "There is no updater and no telemetry". A new release is found only by the reader. [read]
8. **No first-run guide.** No welcome, tour or help hit under `apps/desktop/src/palette`, `frontispiece`, `commands`, `menu`. The demo tour is a test script (`apps/desktop/test/demo-tour.test.mjs`), not shipped UI. The empty state is a literary passage, not instructions. [read for greps; inferred]
9. **No localisation.** No i18n/locale hit in `apps/desktop/src`; `locale|rtl` hits are about text direction in documents (`apps/desktop/src/render/direction.ts`) and file handling. UI strings are inline English. [read]
10. **Mobile/touch is not built.** The mobile build is deferred (research in `docs/research/mobile/`). Touch handling is minimal: 5 `touchstart|pointerType` hits in `apps/desktop/src`, 4 `pointer: coarse` rules in `packages/theme/src`. [read]
11. **Linux gaps.** Clipboard has no read, so no HTML-to-Markdown paste (`docs/using-marxy.md:310`); no native menu; no download. [read]
12. **No window-level menu on Windows or Linux.** Discoverability is the Line and the keys only (`docs/using-marxy.md:549-551`). [read]
13. **Image viewer has no rotate or fit options beyond zoom.** `docs/keys.md:163` lists only zoom, fit and 100%. [read]
14. **Word and deck pages are text only.** No layout, no charts, no embedded objects (`docs/file-kinds.md:300-307`). [read]
15. **Settings coverage is incomplete.** The full key list was not compared; documented rows cover theme, sizes, Source options, privacy, `rail`, `proposals`, `command` and `kind`. `docs/using-marxy.md:497-522` omits undo depth (100), tab cap (48) and glance-size caps, which look fixed in code. [inferred]

## C) Platform-specific holes

- **Windows:**
  - No code-signing certificate in use (Azure mode needs endpoint, account and profile settings; `docs/development.md:119`).
  - No custom jump list (`docs/desktop-shell.md:497`).
  - Default editor is Notepad unless `external_editor` is set.
  - Drops go through a separate WebView2 path (`apps/desktop/src-tauri/src/drop_windows.rs`) [read].
- **macOS:**
  - Not notarised; Open Anyway or `xattr` is needed (`README.md:28-31`).
  - Apple silicon only, macOS 13+ [read].
  - WebKit has a frame-address quirk for `about:srcdoc` (`docs/desktop-shell.md:132-134`).
  - A mail page's HTML body cannot be selected by Mod+A (`docs/using-marxy.md:307`).
- **Linux:**
  - `.deb` and AppImage config exists (`docs/desktop-shell.md:67-104`), but there is no published release and no clipboard read.
  - A `[linux] weight_offset` font tweak is needed.
  - The CI `linux` job exists (`docs/development.md:19-22`) [read].

## D) Surprises

- `docs/using-marxy.md` has almost no "not done" sentences. The honest limits are in `docs/file-kinds.md` and `docs/desktop-shell.md`.
- Windows has one OS integration the others lack: Explorer Recent via `SHAddToRecentDocs` (`docs/desktop-shell.md:489`). The Rust side is Windows-first; macOS gets the native menu.
- `docs/using-marxy.md:549` says Windows and Linux have no menu bar, so the whole UI is keyboard-and-Line driven by design.
- There is both a `apps/desktop/src/commonplace` folder (the pieces and rights rules) and a `apps/desktop/src/frontispiece` folder (`bundled.ts`, `mount.ts`, a test `apps/desktop/test/frontispiece-boot.test.mjs`). `docs/using-marxy.md:317` names only `commonplace/pieces/`. `frontispiece` appears to be the wiring (`pieces.ts`, `mount.ts`), but it was not read [inferred].
- `apps/desktop/test/new-file.test.mjs` and `apps/desktop/test/scratch-document.test.mjs` exist. "New file" is in the Line and writes nothing until Save as (`apps/desktop/test/new-file.test.mjs:1-3`). There are no templates [read].
- `docs/research/audit-2026-10/10-overfit-decisions.md:67` records single-instance as "right while the app is one window".

**Not checked:** 12 proposal ids exist (listed in `packages/theme/src/proposals.ts`: minimap, glance, pairs, drag, inspector, paging, notes_in_place, sets, compare_files, table_aids, log_zone, notes); the Settings key-versus-`config.toml` diff; touch behaviour in a real window; whether every `aria-` use passes a screen-reader test.
