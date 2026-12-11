# Hunt 09: axes

Planned on `origin/main` at 07294f2f, with hunt 08 (6fa943bb, an open pull request; `known/`) counted as run and its rows
B85 to B110 and B49 as known. Ranked: bugs only this axis would find, times severity, over cost, weighted to the hunt's
goal (what a reader meets first). The top six run in round 1.

Where the sources point. All eight hunts together have put 58 finding sites in `src/left`, 38 in `src/document` and 28 in
`src/commands`, and none in `packages/core/src/render`, `packages/core/src/log`, `packages/core/src/diff`, `src/index`,
`src/transform` or `src-tauri/src/remote.rs`. Just one site is in `packages/core/src/transforms`, five in
`packages/core/src/operations` and four in `src/export`. Reading an ordinary Markdown file was last swept as a domain
in hunt 01 (14aefa0a), and export too. Since 6fa943bb `main` has changed only by the scale work (#909, #912, #913,
#915): bounded loops and batched reads in render, view, viewers, find and frame, and an unused `scale/class.ts`. So the
round leans on spec axes over the pages a reader opens first, rather than on a changed area. Hunt 08 closed these areas, so no axis
here returns to them: unsaved work and the Source fold, notes and their anchors, the Notes panel and the tray, empty
files, `tables.ts` codes, state files, place keeping in the browser. Hunt 08's waiting axes take new prefixes here.

### PAG · an ordinary Markdown page against what the doc says it draws
- Round: 1
- Type: spec
- Source: `docs/using-marxy.md` "Read and Source" (title, byline from `date`/`published`/`created` with its bytes, the caption line and How this is shown, fenced blocks read as what they hold, KaTeX, local images, raw HTML and remote images held back until allowed in every pane at once), "The cursor" (`x`, `X`, `z`, `v`); no axis has opened `packages/core/src/render` (0 finding sites in eight hunts); hunt-01 RDR is the last domain sweep of reading at ordinary sizes
- Lens: Assume the page a reader sees first is wrong for small, ordinary Markdown files. Write files of 2 to 50 KB that use each feature the doc names: front matter (each date key, a calendar day, odd types), alerts, footnotes, task lists, tables with alignment, math inline and display, fenced JSON/CSV/patch/log/session/Mermaid blocks, local and missing images, smart punctuation next to code, `$` in prose, a hard break, nested lists and quotes. Then find whatever is drawn wrong, left out or doubled, a byline value whose bytes are wrong, a Reveal or x-ray that disagrees with the file, a fold or `v` that hides the wrong blocks, and a fence guess that differs from what `partsOf` promises. Leave heading ids to HID, find to B65, and anything over 1 MB.
- Start in: packages/core/src/render/, apps/desktop/src/render/post.ts, apps/desktop/src/render/math.ts, apps/desktop/src/render/images.ts, apps/desktop/src/depths/, packages/core/src/reading/parts.ts, apps/desktop/src/frame/account.ts
- Model: sonnet

### VRB · the cursor's verbs and the operations on an ordinary page
- Round: 1
- Type: spec
- Source: `docs/using-marxy.md` "The cursor" (`c`, `C`, `e` puts the caret after a list or quote marker, `t`, `d`, Alt+↑/↓, `<` `>`, `o`, `r`, the verb menu lists the bar's verbs after the operations) and "Editing and saving" (each change one step, a splice over exact bytes); five finding sites ever in `packages/core/src/operations`; hunt-08 converged on Source edits, not on the page's own edit verbs
- Lens: Assume a verb pressed on a part of an ordinary Markdown page splices other bytes than the part, or does what the bar does not say. On headings, list items (nested, numbered, loose, with tasks), quotes, table rows, code fences and front matter, press each single-key verb and each `op.*` operation (renumber a list, align table pipes, sort list items, format a JSON or YAML fence, move or copy a section, toggle a task). Read the file's bytes after each one, then after undo and redo. Find a change outside the part, a lost or doubled line ending or marker, a number or indent that ends up wrong, a verb offered that does nothing, and a change that takes two undo steps.
- Start in: apps/desktop/src/selection/verbs.ts, apps/desktop/src/selection/verb-bar.ts, apps/desktop/src/selection/apply.ts, apps/desktop/src/parts/moves.ts, apps/desktop/src/commands/block-edit.ts, packages/core/src/operations/
- Model: sonnet

### TXT · the text readings against file-kinds.md
- Round: 1
- Type: spec
- Source: `docs/file-kinds.md` "Detection from bytes" (sniffing names no row knows), "Reader kinds", "Log lines" (11 writers' heads, the rank rules, the 60 % detection rule), "ANSI colour in a log", "Readings in Read" (data tree, Records, Table, Verse, Prose, Written, Terminal, Diff, Conversation; `carriesMarkdown`); no finding site ever in `packages/core/src/log` or `packages/core/src/diff`; hunt-08 EMP saw these readings only empty
- Lens: Assume each promise in those sections is broken for some small real-shaped file. Feed `logHead` one real line of every writer in the table, plus SGR codes cut short and 256-colour codes. Then feed the readings JSON with comments and JSON5 spellings (edit a node and check that only its span is spliced), CSV with quoted line breaks and quotes, a `.config` that holds XML and INI, plain text on each side of `carriesMarkdown`, verse and prose by the wrap rule, a terminal session and a patch with renames. Find a wrong kind, level, time or tone, a reading that loses or merges lines, a node span that runs into its trivia, and a sniff that disagrees with the doc.
- Start in: packages/core/src/log/, packages/core/src/reading/, packages/core/src/kind/registry.ts, packages/core/src/kind/detect.ts, packages/core/src/diff/, apps/desktop/src/render/log-page.ts
- Model: sonnet

### HID · two rules for one heading anchor
- Round: 1
- Type: pattern
- Source: proposed by hunt 08 (README "Axes proposed"; SLG in its round 3, held on a permission prompt and never run); night run 8 Dec (row B59, #883; #900 fixed the Links panel's copy); hunt-06 NAV-01, NAV-02; `docs/using-marxy.md` "an anchor lands on its heading (named as GitHub names it, accents, digits and all, percent-encoded or not)"
- Lens: Assume some code still derives or matches a heading's anchor on its own. Find every place that does: the Outline's `slugOf`, export, Read part, the incremental render's renumbering of duplicate ids, the heading scan of a page read as lines, the Line's `@`, the Links panel and a link from another file. Then open a file where it disagrees with the rendered id: duplicate headings edited above each other, non-ASCII and emoji, an authored `{#id}`, a reserved `marxy-` id, a heading made only of punctuation or code. Leave out B51.
- Start in: packages/core/src/render/heading-ids.ts, apps/desktop/src/render/incremental.ts, apps/desktop/src/left/doc-model.ts, apps/desktop/src/left/panels/links.ts, apps/desktop/src/export/, apps/desktop/src/commands/read-part.ts, packages/core/src/reading/heading-scan.ts
- Model: sonnet

### CPY · copy out and Export at ordinary sizes, read as wider or narrower than asked
- Round: 1
- Type: pattern
- Source: hunt-08 RNG (waiting, never run: #889, a page export repeated the document after its first block); hunt-01 EXP-04; hunt-04 FND-01; `docs/using-marxy.md` "Copy and paste" and "Export" (the CSV guard for `=`, `+`, `-`, `@`, tab, CR, while `-3.5` is left alone; a sheet or table as CSV; notes in the margin; one combined page); hunt-08 XLS's CSV-quoting half; `src/export` has had four finding sites, all from hunt 01
- Lens: Assume a copy or export path reads its range or its source as more or less than was asked. For Copy, every Copy as form, Clip, and Export of the selection, the file, the ticked files and the tray in every form, build the range at the document's first and last block, across a fold, a table and a footnote, and with a viewer's own forms (a sheet or table as CSV, an archive's listing, a PDF's text). Find output that holds a block twice, misses one or takes text from outside the range, and a CSV field that breaks the guard or the quoting the doc gives (separator, quote, CR, LF, a leading space). Leave out B67, B109, L34 and UNF-01's unfolded text.
- Start in: apps/desktop/src/selection/copy-text.ts, apps/desktop/src/selection/copy-html.ts, apps/desktop/src/commands/copy-as.ts, apps/desktop/src/commands/copy-write.ts, apps/desktop/src/export/, packages/core/src/operations/copy-table.ts, apps/desktop/src/viewers/exports.ts
- Model: sonnet

### SAN · a file that reaches a script, the network or a file outside its place
- Round: 1
- Type: invariant
- Source: `AGENTS.md` "One parser, one sanitiser" (HTML reaches the DOM only sanitised) and "No network" (only the reader-approved fetch in `remote.rs`); `docs/using-marxy.md` (raw HTML and remote images held back until allowed; HTML pages sandboxed, no scripts; notebook scripts named, never run; schemes other than `http`, `https`, `mailto` refused); no finding site ever in `remote.rs` or `file_scheme.rs`, two in the sanitiser
- Lens: Assume a hostile file gets past the sanitiser, the sandbox or the served-file scope. Open Markdown with raw HTML, an SVG image, a notebook's HTML outputs, an HTML mail, an `.html` page and a fenced Mermaid block that each try a script, an event handler, a `javascript:`, `data:` or custom-scheme link, a CSS `url()`, `srcset`, `<base>`, `<meta refresh>`, an `http` image before Trust, and on Windows a UNC path (`\\host\share\x.png`, `file://host/…`), which would reach the network. Then ask the app's file scheme for a path outside the document's place by `..`, encoding and a link that leaves the place. Find any script that runs, any request made before the reader allowed it, any file served from outside the scope, and any Trust revoke that leaves a pane trusted.
- Start in: packages/core/src/sanitize/, apps/desktop/src-tauri/src/file_scheme.rs, apps/desktop/src-tauri/src/scope.rs, apps/desktop/src-tauri/src/scope/served.rs, apps/desktop/src-tauri/src/remote.rs, apps/desktop/src/viewers/html-page.ts, apps/desktop/src/viewers/sandbox.ts, apps/desktop/src/viewers/remote-images.ts, packages/core/src/reading/notebook-html.ts, apps/desktop/src/selection/link-target.ts, apps/desktop/src/trust/
- Model: sonnet

### WIN · Windows path spellings and the real window's opens
- Round:
- Type: environment
- Source: proposed by hunt 08 (README "Axes proposed"); hunt-08 PLC-04 (plausible: `positions.json` keys by raw path, `fileKey` folds them); hunt-08 triage "Not reached" (the real window, `layout/restore.ts` run for real and a restart's landing, `window_state.rs`); every hunt so far has run headless Chromium only
- Lens: Assume a path that reaches the app spelled two ways (drive-letter case, `..`, a `\\?\` prefix, forward slashes, an 8.3 short name) is two files to some store. In the built window on Windows (`pnpm --filter @marxy/desktop build`, then `check:tauri`'s driver, the only one on this machine at a time), open one file by each spelling through a launch, a second launch, a link, Places and a drop. Then restart, and find a place, history entry, trust grant, reading or tab kept under one spelling and lost or doubled under the other, and a restart that does not land where the layout said. Leave out notes (closed by hunt 08).
- Start in: packages/core/src/position/storage.ts, apps/desktop/src/palette/history.ts, apps/desktop/src/trust/trust.ts, apps/desktop/src/shell/tauri.ts, apps/desktop/src/layout/restore.ts, apps/desktop/src-tauri/src/window_state.rs, apps/desktop/src-tauri/src/user_path.rs
- Model: sonnet

### TRF · the transforms against their promises
- Round: 2
- Type: spec
- Source: `docs/using-marxy.md` "Transforms" (they keep line endings and BOM; those that leave code alone do so for code, maths and front matter; each row says how many lines it would change; apply as one undo step, chain, open as a new document); one finding site ever in `packages/core/src/transforms`, none in `src/transform`
- Lens: Assume some of the fifty transforms break the doc's promises. Run each, through the core registry first (cheap and exact) and then through the sheet, on a small Markdown file holding front matter, a fenced block, inline code, inline and display maths, CRLF and CR endings and a BOM, on the whole file and on a selection that starts and ends mid-line. Find a transform that changes code, maths or front matter it says it leaves, changes a line ending or the BOM, reports a line count other than the lines its patch changes, or changes text outside the selection; also a chain whose second step reads the first step's input. Leave out L35.
- Start in: packages/core/src/transforms/, apps/desktop/src/transform/sheet.ts, apps/desktop/src/transform/chain.ts, apps/desktop/src/left/panels/transforms.ts
- Model: sonnet

### SCL · what #909 and #915 rewrote, and find and select all on every page kind
- Round: 2
- Type: domain
- Source: the standard axis, `git log --stat 6fa943bb..origin/main` (#909: 20 files in render, view and viewers; #915: find, crumbs, spine, tab row, typeset; #912: `scale/class.ts`, unused; #913: test waits only); hunt-08 NBR's half that ASK did not read (#861: select all copies the whole file, and find counts again after KaTeX and the code pass)
- Lens: Assume a loop that #909 or #915 bounded, batched or rewrote changed what it does: `measureBoxes` and `columnsOf` in wide tables (only the first 9 rows, RTL), `holdWidths` in reading rows, `slideNumbers` keyed by start (two slides at one start), the task box found only under the nearest `li, ul, ol` (a click beside a nested task, a task in a table), and the crumb widths read once. Separately, assume #861 holds only for the Markdown page: run find's count and stepping, and Select all then Copy, on the lines, rows, PDF, book and office pages and after diagrams draw. Find a changed result, a count that is off, or a copy that holds less than the file.
- Start in: apps/desktop/src/render/wide-tables.ts, apps/desktop/src/view/reading-rows.ts, apps/desktop/src/viewers/office.ts, apps/desktop/src/render/tasks.ts, apps/desktop/src/frame/crumbs.ts, apps/desktop/src/find/view.ts, apps/desktop/src/viewers/page-find.ts, apps/desktop/src/selection/view.ts
- Model: sonnet

### LOC · a line, column or byte the app names to the reader
- Round: 2
- Type: invariant
- Source: hunt-08 POS (waiting, never run); UND-02 (plausible: the Shift_JIS byte readout after an edit); EMP-05 (a one-line JSON, XML or notebook blamed at "line 2"); the frame's promise "the caret's line, column and byte" and the status title's "offsets are the file's bytes"
- Lens: Assume a line, column or byte the app shows is counted on the wrong text. Check Source's frame (line, column, byte), a reading's failure line (JSON, XML, YAML, TOML, notebook, CSV), `:N` and the Line's go rows, a verb bar address (`notes.md:12–18`, `@0x1F00`), and the Metadata panel's counts. Use files with a BOM, CRLF, CR only, astral characters and tabs, a missing or doubled final newline, and UTF-16 or Latin-1, before and after one unsaved edit. Leave out UND-02 itself and the kept reading place (closed by hunt 08 PLC).
- Start in: apps/desktop/src/source/frame.ts, apps/desktop/src/source/frame-facts.ts, packages/core/src/encoding/byte-map.ts, packages/core/src/reading/, apps/desktop/src/line/go-rows.ts, apps/desktop/src/selection/verb-bar.ts
- Model: sonnet

### IDX · what the Line and the Search panel search, and what they skip
- Round: 2
- Type: spec
- Source: `docs/using-marxy.md` "The Line", "What it searches" (`.gitignore` and `.ignore` honoured, `node_modules`, `target` and `.git` skipped, credential files such as `.env` and `.npmrc` skipped by `#`, stops after 1 GB, 15 s or 100,000 files with the counts said, the Search panel leaves out files over 4 MB and says how many), "Kinds" (kind words and `.ext` narrow; `md` keeps `md-guide.txt`); no finding site ever in `src/index`
- Lens: Assume the search scope and its skip rules break the doc's promises. Build a place with nested `.gitignore` and `.ignore` (negations, a directory pattern, a rule in a subfolder), `node_modules` and `target` at depth, credential files by each name the registry lists, a binary named `.txt` and a 5 MB file. Then run `#`, the Search panel and the Line with kind words, plurals and `.ext`. Find an ignored or credential file searched or listed, a skipped file not counted in the notice, a kind word that narrows wrongly, and an index that misses a heading after a tree-watch patch.
- Start in: apps/desktop/src/index/, apps/desktop/src/collection/, apps/desktop/src-tauri/src/commands/search.rs, apps/desktop/src-tauri/src/scope.rs, apps/desktop/src/line/, apps/desktop/src/palette/view.ts, packages/core/src/index-model/
- Model: sonnet

### WRD · numbers turned into words outside the sheet
- Round: 2
- Type: pattern
- Source: hunt-08 UNT (waiting, never run); VWR-05 ("1 min 60 s"), VWR-06 ("1024.0 KB"), EMP-02 ("1 bytes"), all three confirmed (B104, B108): a unit chosen before rounding, a plural with no singular
- Lens: Assume other helpers that turn a number into words round after choosing the unit or the form, or pluralise "1". Search with `rg -n "toFixed\(|>= 1024|bytes\`|\$\{n\} \w+s\b"`. For every size, length, count, percent, rate and relative-time helper (cards, Metadata, the status line, archive and PDF strips, Versions times, the Line, notices), feed it its boundaries: 0, 1, a value a hair under each unit, 99.95 %, a negative and a huge value. Leave out the three findings above.
- Start in: packages/core/src/viewer/, apps/desktop/src/left/panels/metadata.ts, apps/desktop/src/viewers/file.ts, apps/desktop/src/source/frame-facts.ts, apps/desktop/src/left/panels/versions.ts
- Model: haiku

## Rank and round 1

1 PAG, 2 VRB, 3 TXT, 4 HID, 5 CPY, 6 SAN (round 1); then 7 WIN, 8 TRF, 9 SCL, 10 LOC, 11 IDX, 12 WRD. The first three are
spec axes over the pages and keys a reader meets in the first minutes: the Markdown page, its cursor, and the text
readings. All three are in core or near it, where probes are cheap and exact, and no hunt has looked there since
hunt 01. HID and CPY are the best of hunt 08's proposals and waiting axes for this goal, and SAN is the one S1-class
invariant no hunt has driven. WIN is the only axis that needs the real window. It can run beside browser catchers (it
uses the debugging port, not the browser probes), but it is costly and its source was S3, so it leads round 2. SCL is
the standard axis, ranked low because the changes since hunt 08 are refactors that each kept their tests.

## Proposals and waiting axes, taken or not

| Proposal | From | Outcome |
| --- | --- | --- |
| HID | hunt 08 README | taken, rank 4 |
| WIN | hunt 08 README | taken, rank 7: the only real-window axis; its source is S3 and a build costs a lot, so not round 1 |
| UNO | hunt 08 README | not proposed: waits for B85, B88 and B89 to land (the brief) |
| RNG | hunt 08 axes (waiting) | taken as CPY, rank 5, widened with the Export promises and XLS's CSV-quoting half |
| NBR | hunt 08 axes (waiting) | its #861 half folded into SCL (same files: `find/view.ts`, `page-find.ts`, the viewers #909 touched); its #884 half was read twice by ASK |
| POS | hunt 08 axes (waiting) | taken as LOC, rank 10, without the kept place that PLC closed |
| UNT | hunt 08 axes (waiting) | taken as WRD, rank 12, haiku (three sources, all confirmed) |
| XLS | hunt 08 axes (waiting) | cut: B49 rewrites the format engine and `formats.rs` feeds it, so findings would land in a row about to be rewritten; its CSV quoting went to CPY |
| TAB | hunt 08 axes (waiting) | cut: hunt 08 converged on the tab row's close, show and drag by id (UNS, IDN), and B94's fix for IDN-05 will sweep `closeRight`'s siblings; what is left is narrow (Pairs, glance tabs, Places `st.sel`) |
| SPL | hunt 08 axes (waiting) | cut: stray and joining bytes are rare for a reader, and B91's fix sits at the one owner (`validateSpliceRange` in the store) that every caller goes through |
| YLD | hunt 08 axes (waiting) | cut: no finding behind it; hunt 05 SCH found the scheduler's abort paths clean, and nothing in #902's loops has changed since |
| CRX | hunt 08 axes (waiting) | cut: UND and EMP converged on Source edit, undo and save over CR and CRLF; its operations half is inside VRB's lens, and B66 holds the rest |

## Cut

- **A big-file axis on the scale work**: hunt 03 swept every shape, and the open L rows (L8, L10, L19 to L28, L33 to L35)
  and B19, B35, B42, B58 already hold what is known. `scale/class.ts` has no caller yet (L21).
- **Listeners left behind on close** (principles: "every listener added is removed on destroy"): hunt 07 FOOT and hunt
  08 PGS found their listeners removed; S9 already names `createRenderedView`'s imbalance as structure.
- **Compare and the Changes page**: no finding site ever, but UNF read `commands/compare.ts` and `changes/` in hunt 08,
  and a reader meets them later than the pages above. Next in line if a round 2 axis drops.
- **LOK, CMD, MOD, FOOT second passes**: each found only S3 last time, and their areas have not changed since.
- **WebKit**: Windows Playwright WebKit is not WKWebView, and its known failures (B60 to B62, M4) would bury the verifiers.
- **A domain axis per remaining viewer** (PDF, book, media): hunts 06 and 08 VWR found 19 between them, and hunt 08
  converged on the Rust readers. SCL's lens carries find and select all into the PDF, book and office pages.
