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
- Round: 3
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

## Round 2

Planned from round 1's verdicts (`findings.md`, `verification.md`, README "Round 1"). Ranked across the new axes and
the five still waiting; the rank is in "Round 2 notes" below, and the new blocks are in that order.

### ASK · a check made when an action is asked, acted on when it lands
- Round: 2
- Type: pattern
- Source: UNS-01 (S1: `open()` asks about unsaved work at `open.ts:1202`, `openReplacing` tears down at `open.ts:725` after the read, without asking again)
- Lens: Assume other actions decide "is anything unsaved, is this still the same document, is the pane still there" before an await and act on the answer after it. For each action that awaits a read, a dialog or a timer before it replaces, closes or rewrites a document (Read as and its reopen, reload from disk and the outside-change prompt, Save As and its overwrite question, Discard, a Versions restore, Close and Close the others, narrowing, Stage, a rename or move from Places, quit), type in Source or edit in the page during the wait and find the edit dropped or the action applied to the wrong document; leave out the plain open of UNS-01 and the open ordering NBR takes.
- Start in: apps/desktop/src/read-as/reopen.ts, apps/desktop/src/document/live-reload.ts, apps/desktop/src/save.ts, apps/desktop/src/document/save-as-guard.ts, apps/desktop/src/close.ts, apps/desktop/src/versions/restore.ts, apps/desktop/src/pane/narrow.ts, apps/desktop/src/left/panels/places.ts
- Model: sonnet

### ANC · what is pinned to lines, through a delete, undo and an outside change
- Round: 2
- Type: invariant
- Source: PGS-02, PGS-03, PGS-08 (a note clamped onto a blank line with an empty key; the reply page quoting old words); `docs/using-marxy.md` (a note follows its lines through edits, undo and a reload); PGS "Not reached" (the tray-piece edit index)
- Lens: Assume everything else pinned to lines or bytes moves the way notes do: clamped, rekeyed, or left reading old text. Delete a pinned line, undo, change it on disk and back, edit inside a multi-line part, and check where each lands and what it quotes: tray pieces and their text, notes by address on cells and pages, Source notes, the kept reading place, folds, and the Notes panel's badge and grouping; leave out PGS-01 to PGS-08 themselves.
- Start in: apps/desktop/src/notes/anchor.ts, apps/desktop/src/notes/store.ts, apps/desktop/src/notes/part-notes.ts, apps/desktop/src/tray/tray.ts, apps/desktop/src/tray/markdown.ts, apps/desktop/src/source/notes.ts, apps/desktop/src/position/
- Model: sonnet

### FMT · the rest of the sheet's number and date formats
- Round: 2
- Type: pattern
- Source: VWR-01, VWR-03, VWR-04, VWR-08, VWR-09, VWR-10 (six of VWR's nine confirmed, all in `formatNumber`, `formatDate`, `clockOf` and `isDateCode`)
- Lens: Assume the format-code paths of `tables.ts` are wrong past the codes round 1 tried. Feed `sheetValueIn` and the CSV copy the codes Excel writes and readers meet (fractions `# ?/?`, percent, scientific, elapsed `[h]:mm:ss`, `AM/PM`, colour and condition sections `[Red]`, `[<100]`, currency and locale tags `[$€-407]`, a text section `@`, the 1904 date system, negative and fractional serials, a time that rounds to 24:00, literal text and escapes) and compare with the value Excel's documented rules give; leave out VWR-01 to VWR-10.
- Start in: packages/core/src/viewer/tables.ts, packages/core/src/viewer/tables.test.ts, apps/desktop/src-tauri/src/tables/
- Model: sonnet

### UNF · every form of unsaved is honoured wherever "unsaved" is decided
- Round: 2
- Type: invariant
- Source: UNS-02 (the tab cap closes a held tab that Close spares); UNS-01's verification (Source text typed but not folded is not `store.dirty`; it counts only through `sourceHasUnfoldedEdits`); UNS "Not reached" (staging with the unfocused pane's Source unfolded)
- Lens: Assume a place that decides whether a document is unsaved reads `store.dirty` alone, or spares dirty documents but not held (staged) ones. List every reader of `.dirty`, `held` and the unfolded-Source check (the tab mark, the tab cap, narrowing, compare, changes, Export, Places, Transforms, Versions, the Line's scopes, quit) and for each find the form it misses: unfolded Source text, a held file no pane shows, the unfocused pane; leave out UNS-02 itself.
- Start in: apps/desktop/src/left/held.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/frame/tab-row.ts, apps/desktop/src/pane/narrow.ts, apps/desktop/src/commands/compare.ts, apps/desktop/src/changes/state.ts, apps/desktop/src/line/scopes-rows.ts, apps/desktop/src/export/model.ts
- Model: sonnet

### IDN · an object held across a pass that replaces it
- Round: 2
- Type: pattern
- Source: PGS-01 (S1: `keepEdit` matched a note by identity after the follow pass made a moved copy, and said "Kept the note")
- Lens: Assume other panels and pages keep an object or index from a list and later match it by `===`, `indexOf` or position after the list was rebuilt by a follow, a reload, a filter or a re-sort. Find each (the tray's piece edit and remove, the Notes panel's cursor, Search results and Stage, Versions rows, Places, the tab row model, the Transforms list, the Outline cursor) and drive the rebuild between picking and acting; find an action that does nothing or hits the wrong item while saying it worked. Leave out `keepEdit` itself.
- Start in: apps/desktop/src/tray/, apps/desktop/src/left/panels/, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/left/held.ts
- Model: sonnet

### POS · a place the app names to the reader
- Round:
- Type: invariant
- Source: UND-02 (the status line's byte and the saved reading place drift after an edit in Shift_JIS); EMP-05 (a one-line JSON, XML or notebook blamed at "line 2"); the status title's promise "offsets are the file's bytes"
- Lens: Assume a line, column or byte the app shows or stores is counted on the wrong text. Check the status line's line, column and byte, a reading's failure line (JSON, XML, YAML, TOML, notebook, CSV), go to line, the Line's go rows and a kept place, on files with a BOM, CRLF, CR only, astral characters, a missing or a trailing final newline, and UTF-16 or a legacy encoding, before and after an unsaved edit; leave out UND-02 itself.
- Start in: apps/desktop/src/source/frame.ts, apps/desktop/src/document/encoding.ts, packages/core/src/encoding/byte-map.ts, packages/core/src/reading/, apps/desktop/src/line/go-rows.ts, apps/desktop/src/position/reading-persistence.ts
- Model: sonnet

### SPL · every splice built from a range over stray or joining bytes
- Round:
- Type: pattern
- Source: UND-01 (the inverse of a legal splice is refused because legality is judged on the bytes after the edit; undo then throws for good)
- Lens: Assume other callers build a splice range against one version of the bytes and apply it to another, or splice at a place that `validateSpliceRange` refuses, and the throw is not caught. Drive redo, find replace-all, Stage, Transforms, outline move, paste, the block editor and a Versions restore over files with stray non-UTF-8 bytes and lone lead or continuation bytes that join with a neighbour; find a throw, a stuck history or saved bytes that differ. Line endings are CRX's; leave out UND-01 itself.
- Start in: packages/core/src/buffer/buffer.ts, apps/desktop/src/document/store.ts, apps/desktop/src/source/buffer-commit.ts, apps/desktop/src/source/replace.ts, packages/core/src/operations/, packages/core/src/transforms/
- Model: sonnet

### UNT · numbers turned into words outside the sheet
- Round:
- Type: pattern
- Source: VWR-05 ("1 min 60 s"), VWR-06 ("1024.0 KB"), EMP-02 ("1 bytes"): a unit chosen before rounding, a plural without a singular
- Lens: Assume other helpers that turn a number into words round after choosing the unit or the form, or pluralise "1". Find every size, length, count, percent, rate and relative-time helper (cards, Metadata, the status line, archive and PDF strips, Versions times, the Line, notices) and feed each its boundaries: 0, 1, a value a hair under each unit, 99.95 %, a negative and a huge value; leave out the three findings above.
- Start in: packages/core/src/viewer/, apps/desktop/src/left/panels/metadata.ts, apps/desktop/src/viewers/file.ts, apps/desktop/src/source/frame-facts.ts, apps/desktop/src/left/panels/versions.ts
- Model: haiku (pattern: `rg -n "toFixed\(|>= 1024|bytes\`|\${n} \w+s\b"`; its three sources were all confirmed)

## Round 2 notes

**Rank for round 2** (five catchers; KEPT is still out and counts as taken): 1 ASK, 2 ANC, 3 FMT, 4 UNF, 5 IDN;
then 6 POS, 7 SPL, 8 NBR, 9 UNT, 10 YLD, 11 RNG, 12 SLG, 13 CRX. The top five extend the two S1 causes (ASK, IDN), the
two areas that found most (VWR's format code: FMT; PGS's following: ANC) and UNS's other side (UNF).

**Dropped.** No round-1 axis found nothing alone, so none is dropped for yield. Left out as repeats of a round-1 lens:
a "blank is not empty" axis (whitespace-only files in Read is EMP-05's ground; its one new cause, the "line 2" failure
place, went to POS); a second viewers sweep (VWR's non-format finds were one each in mail, Xiph tags and helpers, the
helpers went to UNT); a second undo-depth axis (UND-03 by design, UND-04 a notice).

**What extends what.** ASK: UNS-01's cause in the other actions that await. UNF: UNS-02 and the unfolded-Source path
UNS-01's verifier found. IDN: PGS-01's cause outside `keepEdit`. ANC: PGS-02, 03, 08 to tray pieces, address notes,
Source notes, the kept place, folds. FMT: VWR-01, 03, 04, 08 to 10 within `tables.ts`. UNT: VWR-05, VWR-06, EMP-02 in the
other helpers. POS: UND-02 and EMP-05's line count from the reader's side. SPL: UND-01 in the other splice callers.

**Waiting ones re-ranked.** NBR stays highest of them (beside-the-fix found 6 alone in hunt 07); ASK takes the
unsaved-guard part of an open, so NBR keeps #884's ordering and #861. CRX falls to last: UND and EMP both found plain
Source edit, undo and save byte-faithful on CR and CRLF, leaving it only the operations (paste, format, outline,
Transforms), and SPL now holds the joining-bytes half of its cause.

**Converged** (two or more axes, found clean; for a stronger model or the real window, not another cheap round):
- Source edit, undo and save byte-faithful on LF, CRLF, CR, BOM, UTF-16 and zero-byte files (UND, EMP).
- The Rust readers on zero-byte and tiny files: `tables/sqlite.rs`, `font/mod.rs`, the media facts (VWR, EMP).
- MIME parsing of ordinary and empty mail apart from a top-level `message/rfc822` (VWR, EMP).

## Round 3

Planned from rounds 1 and 2's verdicts (`findings.md`, `verification.md`, README "Round 2"). The last round: four
catchers. New blocks in rank order; the full rank, with the waiting axes, is in "Round 3 notes" below.

### BAD · a state file that does not parse, or a write that fails, loses nothing silently
- Round: 3
- Type: invariant
- Source: ANC-06 (a broken `notes.json` is never set aside and every note of the session is silently not saved); `docs/data-on-disk.md` ("`<file>.bad-<ms>`: a state file that did not parse, set aside, by the modules above"); ANC "Not reached" (Rust-side write failures); no hunt has swept the data folder
- Lens: Assume another state file is not set aside, is written over, or stops saving without a word when it does not parse or cannot be written. For each file in `docs/data-on-disk.md` (positions, history, layout, frame, readings, kinds, trust, the folder index, the Versions manifest and copies, the looks, `window.json`; leave out `notes.json`), give it truncated JSON, valid JSON of the wrong shape (a field of the wrong type in one entry, an unknown `version`, an array for an object), an empty file and a read-only data folder, then use the app and restart; find state lost for good, a good file written over by an empty one, a `.bad-` file never made, or a module that stops writing with no notice.
- Start in: packages/core/src/position/storage.ts, packages/core/src/layout/storage.ts, packages/core/src/layout/frame-storage.ts, apps/desktop/src/versions/store.ts, apps/desktop/src/index/service.ts, apps/desktop/src/look/store.ts, apps/desktop/src/render/readings-file.ts, apps/desktop/src-tauri/src/window_state.rs, apps/desktop/src-tauri/src/atomic_write.rs
- Model: sonnet

### PLC · every way a file comes back to a pane keeps its place
- Round: 3
- Type: invariant
- Source: KEPT (round 1, never ran: its catcher was held on a permission prompt the whole hunt), proposed from hunt-07 HIS-02, HIS-05; #893 fixed Forward and Mod+Shift+T; hunt-06 NAV-04. Navigation is the one domain no round of this hunt reached
- Lens: Assume an open that passes no landing lands at the top or at another file's offset. Scroll a long file, leave it, and bring it back by every route except Forward and Mod+Shift+T: Back, a tab click, the Places, Outline, Notes and Versions panels, a link to the file, a system open, Open beside and a split, the Line's go rows, Read as, a reload from disk, a kit page's source button, and a restart; check the landing against the kept place, in each pane. Leave out PGS-05 and ANC-05 (notes and tray pieces that open at the wrong line).
- Start in: apps/desktop/src/position/, apps/desktop/src/document/open.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/layout/restore.ts, apps/desktop/src/read-as/reopen.ts, apps/desktop/src/line/go-rows.ts, apps/desktop/src/left/panels/
- Model: sonnet

### FLD · a whole-store writer that does not fold Source first
- Round: 3
- Type: pattern
- Source: ASK-03 (a Versions restore applies over the whole file with typed Source text unfolded; Save then refuses and blames "the other pane"), ASK-05 (Discard all, the same); both confirmed. `rg -n "store\.apply\(" apps/desktop/src` lists the writers; those whose file does not call `foldSource` include `commands/block-edit.ts`, `left/panels/outline.ts` (its section move), `transform/chain.ts`
- Lens: Assume other writers apply a splice to a store while a pane (this one or the other pane on the same file) holds Source text typed and not folded. For each `store.apply` caller that does not fold first (the block editor, the Outline panel's move, a transform chain, a kit's write, the format commands, Copy as's paste-back if any), type in Source in one pane and run the writer from the other pane or a panel; find the typing dropped or held apart, a refused Save, or a notice that blames the wrong pane. Leave out ASK-03, ASK-05 and Stage (ASK-06 was not reproduced).
- Start in: apps/desktop/src/commands/block-edit.ts, apps/desktop/src/left/panels/outline.ts, apps/desktop/src/transform/chain.ts, apps/desktop/src/commands/edits.ts, apps/desktop/src/kits/, apps/desktop/src/view/rendered-view.ts, apps/desktop/src/pane/pane-set.ts
- Model: sonnet

### XLS · sheet formats on the Rust side, other calendars and the CSV copy
- Round:
- Type: pattern
- Source: FMT "Not reached" (`formats.rs` for xls and ods, `csvField` quoting, Japanese era codes); FMT found 5 alone in 11 tool calls, all confirmed; FMT-03 and FMT-04 were half in `sheets.rs` (a time delta dropped, text cells given no format index)
- Lens: Assume the format code that reaches `tables.ts` is already wrong for `.xls` and `.ods`, and that the CSV copy quotes what it should not or misses what it should. Build small `.xls`, `.ods` and `.xlsx` files with the codes FMT tried (durations, text sections, scaled and digit-pattern codes) plus era and calendar codes (`[$-411]ggge`, `B2`), and ODS's own number styles; compare the page, the Cell card and the copied CSV and TSV (fields holding the separator, a quote, a leading `=`, CR, LF and a leading space) with what the workbook holds. Leave out VWR-01 to 10 and FMT-01 to 05.
- Start in: apps/desktop/src-tauri/src/tables/formats.rs, apps/desktop/src-tauri/src/tables/sheets.rs, packages/core/src/viewer/tables.ts, packages/core/src/operations/copy-table.ts
- Model: sonnet

### TAB · a tab object held across a pass that replaces it
- Round:
- Type: pattern
- Source: IDN-05 (`closeRight` holds a `WindowTab` across `await row.show(id)`; `pairShown` replaces it, `indexOf` is -1, every tab closes); IDN "Not reached" (Places `st.sel` never pruned, Outline drag-drop over a stale `dragover`); the same replace-by-copy for a glance tab kept by an edit (`tab-row.ts:682`)
- Lens: Assume other code holds a `WindowTab`, a Places selection or a drag source across an await or an event, and matches it by `===` or `indexOf` after `replace`, a glance tab kept by an edit, a pair shown or a folder rescan made a new one. Find each in `window-tabs.ts`, `tab-row.ts`, `places.ts` and the Outline's drag, and drive the replace between holding and acting with Pairs on and with glance tabs; leave out IDN-01 to 05.
- Start in: apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/frame/tab-row.ts, apps/desktop/src/left/panels/places.ts, apps/desktop/src/left/panels/outline.ts
- Model: sonnet

## Round 3 notes

**Rank for round 3** (four catchers): 1 BAD, 2 PLC, 3 FLD, 4 SLG; then 5 RNG, 6 XLS, 7 POS, 8 NBR, 9 UNT, 10 TAB,
11 SPL, 12 YLD, 13 CRX. BAD and PLC take areas no round reached (the data folder; navigation and place keeping) and
both can lose the reader's work or place; FLD is ASK-03 and ASK-05's cause in writers neither touched, found by one
`rg`; SLG is the best of the waiting ones on rendering, also unreached this hunt. RNG is close behind SLG (export and
copy out, reached only through UNF-01's unfolded text).

**Dropped.** No round-2 axis found nothing alone, so none is dropped for yield. Not extended, by the brief or as a
third pass on one cause: ASK's landing guard (UNS-01, ASK-01, ASK-04: one fix covers them); UNF (a third sweep of
"unsaved" readers; its unreached search dirty mark, live Changes page and Show rendered are UNF-02's cause, for the fix
to sweep); ANC (notes and tray following: PGS and ANC have read `notes/` and `tray/` twice; ANC-06's cause went to BAD).
FMT's own `tables.ts` codes are done; only its Rust and CSV side goes on, as XLS.

**What extends what.** BAD: ANC-06 to every other state file and to failed writes. FLD: ASK-03, ASK-05 to the other
`store.apply` callers. XLS: FMT to `formats.rs`, ODS and the CSV copy. TAB: IDN-05 to the other tab, Places and drag
holders. PLC is KEPT unchanged but for leaving out PGS-05 and ANC-05.

**Waiting ones re-ranked.** SLG and RNG rise: rendering and export are the two domains this hunt reached least. POS
stays below them: its sources are one plausible (UND-02) and one confirmed (EMP-05), and PLC now covers the kept place
it named. NBR keeps only #861's half (find counts and select all on other page kinds and after late passes): ASK read
#884's open ordering in `open.ts` twice. UNT stays a cheap haiku sweep. SPL, YLD and CRX stay last: UND and EMP found
Source edit, undo and save byte-faithful, ASK-06 showed Stage's minimal splice carries typing across, and #902's loops
have no finding behind them.

**Converged** (two or more axes, found clean; for a stronger model or the real window, not another cheap round):
- Round 2's list stands: Source edit, undo and save byte-faithful on every line ending, BOM, UTF-16 and empty file
  (UND, EMP); the Rust readers on zero-byte and tiny files (VWR, EMP); MIME parsing of ordinary and empty mail (VWR, EMP).
- `save.ts` and `save-as-guard.ts` fold and snapshot with no await between; the quit walk re-checks after Save; `close.ts`
  pane guards (UNS, ASK).
- Staging and narrowing fold Source first; staging into a store whose other pane has unfolded Source keeps the typing
  apart (UNS, UNF, ASK).
- `store.reload` re-asks at commit (UND, ASK).
- `followLines` under a 20k random-edit fuzz and fold mapping across swaps (ANC, IDN); the cases left are ANC-01's
  same-size swap and ANC-03's stacking, both filed.
- The tab row's close, show and drag by id, without Pairs (UNS, IDN).
- Percent, currency tags, AM/PM, colour and hidden sections, literals in `tables.ts` (VWR, FMT).
