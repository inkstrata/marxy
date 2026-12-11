# Hunt 08: axes

Planned on `origin/main` at 6fa943bb. Ranked: expected bugs only this axis would find, times severity, over cost. The
orchestrator runs the top six first. Every area below confirmed at least one finding at its last sweep, or changed
since (coverage ledger); nothing here repeats a row in `work/todo.md` (B65, B66, B67, B70 to B72 and the open L rows
are named where an axis passes near them, so catchers leave them out).

### UND · many scattered edits, undo and redo to the end, then an outside change
- Round: 1
- Type: invariant
- Source: proposed UND (9 Dec, review of #897); AGENTS.md "Bytes are the document"; hunt-03 EDT, hunt-04 ENC (the byte map named wrong bytes twice), hunt-06 EDT S1
- Lens: Assume #897's spliced buffer drifts from a fresh decode once a document has had many edits in scattered places (past the 256-piece reset), undo and redo all the way, and a reload after an outside change. After each step compare the store's buffer (text, unit and byte offsets, line-ending counts, BOM) and the page's `data-marxy-s`/`-e` ranges with a fresh open of the same bytes, and the saved bytes with the buffer; include a CRLF file, a file with a stray non-UTF-8 byte, astral characters, and a legacy-encoded file (Shift_JIS or UTF-16), whose encoding checkpoints are rebuilt per version and do not follow a splice.
- Start in: packages/core/src/buffer/, packages/core/src/parse/byte-offsets.ts, apps/desktop/src/document/store.ts, apps/desktop/src/document/live-reload.ts, apps/desktop/src/document/encoding.ts, apps/desktop/src/render/incremental.ts
- Model: sonnet

### UNS · unsaved work is never dropped, whatever takes the document away
- Round: 1
- Type: invariant
- Source: `docs/using-marxy.md` ("A document with unsaved changes is never left behind: leaving it asks first"; closing asks in the pane; quitting walks every unsaved document); hunt-01 EDT-01, EDT-02; hunt-06 "Not reached" (the tab cap closing a tab with staged changes)
- Lens: Assume some path takes a document with unsaved or staged changes out of every pane without asking. Drive each: the 48-tab cap, narrowing the window (it gives back the unfocused pane), closing a split, Close the others and to the right, a newer open replacing an older one (#884), Save As onto an open file, a restart with staged changes, Search's Stage into files no pane shows, a Versions restore and the warm store's three documents; after each, check the changes still exist or a question was asked.
- Start in: apps/desktop/src/close.ts, apps/desktop/src/frame/tabs.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/pane/narrow.ts, apps/desktop/src/pane/pane-set.ts, apps/desktop/src/document/open.ts, apps/desktop/src/layout/restore.ts, apps/desktop/src/save.ts
- Model: sonnet

### KEPT · every way a file comes back to a pane keeps its place
- Round: 1
- Type: invariant
- Source: proposed KEPT (hunt-07 HIS-02, HIS-05; #893 has since fixed Forward and Mod+Shift+T); hunt-06 NAV-04
- Lens: Assume an open that passes no landing lands at the top or at another file's offset. Scroll a long file, leave it, and bring it back by every route except Forward and Mod+Shift+T: Back, a tab click, the Places, Outline, Notes and Versions panels, a link to the file, a system open, Open beside and a split, the Line's go rows, Read as, a reload from disk, a kit page's source button, and a restart; check the landing against the kept place, in each pane.
- Start in: apps/desktop/src/position/, apps/desktop/src/document/open.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/layout/restore.ts, apps/desktop/src/read-as/reopen.ts, apps/desktop/src/line/go-rows.ts, apps/desktop/src/left/panels/
- Model: sonnet

### PGS · notes, the tray and the reply page as kits and `marxy:` pages
- Round: 1
- Type: spec
- Source: changes since hunt 07 (#896, #899, #901, #904: the newest code on `main`, never hunted); `docs/using-marxy.md` "The tray, notes and the reply page", "Pages that are not documents", the tab rules for app pages
- Lens: Assume the promises for notes and app pages fail where the new kit code meets the old frame. Check: a note follows its lines through edits, undo and a reload; the Notes panel's grouping, badge, `o`/`O`/`e`/`d`/`y` and filter; the tray and reply pages as tabs (Back returns to the document, left out of Mod+Shift+T's list and the tab cap, gone once no pane shows them, restored or not at start as the doc says); a `marxy:` address typed, restored and opened twice; switching the `notes` proposal off and on with the panel open; every listener these panels and pages add is removed on close.
- Start in: apps/desktop/src/left/panels/notes.ts, apps/desktop/src/notes/, apps/desktop/src/viewers/app-pages.ts, apps/desktop/src/document/page-address.ts, apps/desktop/src/tray/page.ts, apps/desktop/src/kits/, apps/desktop/src/commands/app-page-open.ts
- Model: sonnet

### VWR · viewers for small files, the half hunt 06 did not reach
- Round: 1
- Type: domain
- Source: hunt-06 VWR (10 confirmed, the most of any axis) and its "Not reached"; hunt-07 verifier's note (the SQLite foot strip lists an internal `\u0000schema` table)
- Lens: Assume each reader written in Rust or reached only by an odd extension mis-reads a small ordinary file. Open small real-shaped files through zip, tar, 7z, sheets (`.xlsb`, `.docm`), fonts and media facts, `.mbox`, `.vcf`, a zero-byte `.sqlite`, mail with a `message/rfc822` top level, and 1900-serial dates before March, and compare what the page says with what the file holds; leave out B49, B50, B54 and B55.
- Start in: apps/desktop/src-tauri/src/archive/, apps/desktop/src-tauri/src/tables/, apps/desktop/src-tauri/src/font/, apps/desktop/src-tauri/src/facts/, apps/desktop/src/viewers/, packages/core/src/kind/, packages/core/src/mail/
- Model: sonnet

### EMP · empty, tiny and unterminated files everywhere
- Round: 1
- Type: shape
- Source: no hunt has run this shape; hunt-06 VWR-07 (an `.eml` with no header reads as empty) and the zero-byte `.sqlite` note; `document/new-file.ts` and `untitled.ts` changed in #893
- Lens: Assume code written for real content breaks on a file of zero bytes, one byte, only a BOM, only a line ending (LF, CR, CRLF), or no final line ending. Open each as every kind its extension or a Read as can give it, then use the panels, find, Copy as, Export, a Source edit, undo and save; find throws, blank pages with no word, wrong counts and saved bytes that differ.
- Start in: apps/desktop/src/viewers/, apps/desktop/src/kinds/, apps/desktop/src/left/panels/, apps/desktop/src/document/new-file.ts, apps/desktop/src/document/untitled.ts, packages/core/src/reading/
- Model: sonnet

### CRX · CR-only and mixed files through every Source operation
- Round:
- Type: shape
- Source: proposed CRX (hunt-06 EDT-01 to 03, the hunt's only S1; hunt-07 LFE-02, LFE-03)
- Lens: Assume an operation that names a position after a CR, or a match that ends between CR and LF, changes a line ending. Drive paste, drop, the format commands, outline move, Transforms, code-run copy and the block editor over CR-only and mixed files, read the saved bytes back, and file only what B66 does not already cover.
- Start in: apps/desktop/src/source/, apps/desktop/src/paste/, apps/desktop/src/selection/copy-text.ts, apps/desktop/src/frame/model/outline.ts, packages/core/src/operations/, packages/core/src/transforms/
- Model: sonnet

### SLG · two rules for one heading anchor
- Round:
- Type: pattern
- Source: proposed SLG (row B59, #883; #900 fixed the Links panel's own copy since); hunt-06 NAV-01, NAV-02
- Lens: Assume some code still derives or matches a heading's anchor on its own. Find every place that does (the Outline's `slugOf`, export, Read part, the incremental render's renumbering of duplicate ids, the heading scan of a page read as lines, the Line's `#`, a link from another file) and open a file where it disagrees with the rendered id: duplicate headings edited above each other, non-ASCII and emoji, an authored `{#id}`, a reserved `marxy-` id, a file of 5 MiB.
- Start in: packages/core/src/render/heading-ids.ts, apps/desktop/src/render/incremental.ts, apps/desktop/src/left/doc-model.ts, apps/desktop/src/selection/view.ts, apps/desktop/src/export/, apps/desktop/src/commands/read-part.ts
- Model: sonnet

### RNG · a DOM range read as more than it is, in copy and export
- Round:
- Type: pattern
- Source: proposed RNG (#889: a page export repeated the document after its first block); hunt-01 EXP-04; hunt-04 FND-01; #904 added Export's notes feed and the tray page
- Lens: Assume a copy or export path reads a selection range as wider (or narrower) than it is. For every caller of the copy and export paths (Copy, Copy as each form, Clip, Export of the selection and of the file in every form, the tray's `y` and copy all), build the range at the document's first and last block, across a fold, a table and a footnote, and check the output holds those blocks once and nothing else; leave out B67.
- Start in: apps/desktop/src/selection/copy-text.ts, apps/desktop/src/selection/copy-html.ts, apps/desktop/src/selection/input.ts, apps/desktop/src/export/, apps/desktop/src/commands/copy-as.ts, apps/desktop/src/tray/
- Model: sonnet

### NBR · the case next to each fix since hunt 07
- Round:
- Type: pattern
- Source: proposed NBR (hunt-07 HIS: 6 confirmed, all alone, by looking beside recent fixes); narrowed to the fixes no other axis here takes: #884 (a newer open replaces an older one, repeat opens, mid-open rewrites) and #861 (select all copies the whole file; find counts again after KaTeX and the code pass)
- Lens: Assume #884 and #861 are right for the cases their tests cover and wrong beside them. For #884, the other entry points (a link, Places, a system open, Read as, the other pane) and a rewrite on disk at each stage of an open; for #861, the other page kinds (lines, rows, a PDF, a book, an office page) and the other passes that change text after mounting (diagrams, the frontispiece, highlighting off).
- Start in: apps/desktop/src/document/open.ts, apps/desktop/src/document/live-reload.ts, apps/desktop/src/find/view.ts, apps/desktop/src/startup/idle-work.ts, apps/desktop/src/selection/view.ts
- Model: sonnet

### YLD · a loop moved onto `yieldToMain` lost its stop
- Round:
- Type: pattern
- Source: #902 moved twelve timer loops onto `yieldToMain`; hunt-05 SCH-01 (work on the scheduler lost its place or its cancellation); `docs/big-files.md` rule 2 (whole-file work can be cancelled when the bytes change or the reader leaves)
- Lens: Assume a loop that #902 moved still runs, or writes its result, after its document changed, its view was destroyed or the reader left. For each (compare, log, table lens, transcript, document model, Transforms, Source find scan and frame, Source notes, the Versions recorder, archive sheet, PDF), change the bytes or close the tab mid-loop and look for a stale result drawn, a write to a gone view, or a loop that never ends.
- Start in: apps/desktop/src/scheduler/, apps/desktop/src/commands/compare.ts, apps/desktop/src/commands/log.ts, apps/desktop/src/kinds/table-lens.ts, apps/desktop/src/source/find-scan.ts, apps/desktop/src/versions/recorder.ts, apps/desktop/src/viewers/pdf.ts
- Model: sonnet

## Cut

- **WKT (WebKit), the real window:** Windows Playwright WebKit is not WKWebView and its known failures (B60 to B62, M4)
  would bury the verifiers; `check:tauri` is one run per machine, so it cannot run beside five catchers.
- **ENC extension** (Rust `decode_mapped`, the write path): its edit half is in UND's lens; hunt 06 found Save and Save As
  across encodings clean.
- **CAP extension** (bytes past each cap in Source and hex): code reading only last time, S3 at best.
- **LOK, CMD, MOD, FOOT second passes:** each last found only S3; `[strip]`'s retirement (#894) is small.
- **AUTO:** not what a reader meets.
- **A changes-since-hunt-07 domain axis:** split across PGS (kits, pages), UND (#897), YLD (#902), KEPT (#893) and SLG (#900).
