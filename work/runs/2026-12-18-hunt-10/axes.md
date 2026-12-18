# Hunt 10 axes

Planned on `origin/main` f3104402. Ranked by expected bugs only this axis would find, times severity, over cost. The
first four run in round 1. Open pull requests in flight, left out of every lens: #1059 (menu shape), #1056 (glance
read), #1055 (geometry table splice), #1047 (file words), #1006 (Source open stall), #949 (palette hold on 2 MB pages).

### XPL · the column page and its table against what the guide promises
- Round: 1
- Type: spec
- Source: `docs/using-marxy.md:319-353` ("Folders in columns"); #999, #1005, #1023, #1027, #1044, #1048, #1049, #1053, #1054, #990, #1019 (about 15 merges since hunt 09, no hunt has looked here); hunt-09 PAG, TXT, CMP (spec axes at 100%, 90%, 100% precision)
- Lens: Assume each promise of "Folders in columns" fails on an ordinary folder: one column tab at a time that moves when shown again, *Show in columns* landing on the open file's row, the table's order (folders first, names by number and case-blind, biggest and newest first, a missing size or date a dash and last), → / Enter / ← in the table and ← from a drive's root, Back to a table finding it as it was, pictures only for rows near the view and none past 64 megapixels, Metadata naming the cursor's row while reading nothing from the file, the narrow window's single column. Plant folders with names `a2`/`a10`/`A1`, a folder and file of one name, entries with no size or date, a mostly-image folder and 10,000 entries, and find each promise the page does not keep. Leave out the glance's drawing (#1056), Go to folder's path rules (BRW) and the keys F35 lists as not yet built (`c`, `f`, `+`, `/`, Space).
- Start in: apps/desktop/src/explorer/page.ts, apps/desktop/src/explorer/model.ts, apps/desktop/src/explorer/table-model.ts, apps/desktop/src/explorer/pictures.ts, apps/desktop/src/explorer/picture-gate.ts, apps/desktop/src/explorer/subject.ts, apps/desktop/src/kits/context-folder.ts
- Model: sonnet

### KEY · one keymap: every chord, where the reader presses it
- Round: 1
- Type: invariant
- Source: #1051 (one keymap owns chords; "dispatch is unchanged"), #1058 (the menu key is a command), #975; `AGENTS.md` "One owner per concern" (chords) and "A chord is a `key` on a command"; hunt-06 CMD-03, CMD-06, CMD-07 (B53), hunt-07 MOD-01, MOD-02 (B68, B69), HIS held keys (B65); todo Q2
- Lens: Assume the keymap refactor changed what a chord does somewhere its fixture does not look: a chord shown in a tip, the Line or a menu that runs another command or none; a chord that now fires while typing in a field, the Line, Source or a viewer's own keys, or twice (the Line's four chords, `heardBy`); the rail's Alt+N after Kits rearranges the rail or a kit is switched off (the keymap is kept "until the rail changes"); Mac Mod against Ctrl, AltGr and Option characters, Shift+digit on a non-US layout, the numpad, a held repeat; the menu key and Shift+F10 on a row, a field and the page. Press each in the browser build and compare with `test/fixtures/keys/chords-of-today.json` and `docs/keys.md`; leave out the menu's rows and groups (#1059).
- Start in: apps/desktop/src/keys/keymap.ts, apps/desktop/src/pane/keys.ts, apps/desktop/src/commands/frame.ts, apps/desktop/src/menu/menu-commands.ts, apps/desktop/src/menu/context.ts, apps/desktop/src/kits/rail.ts, apps/desktop/src/kits/arrange.ts, apps/desktop/src/line/
- Model: sonnet

### UNO · unsaved work is never left behind, through the one owner and the new surfaces
- Round: 1
- Type: invariant
- Source: `docs/using-marxy.md:204` ("A document with unsaved changes is never left behind"), `:332` (the glance never goes over unsaved edits); hunt-08 UNS-01, ASK-01, ASK-04 (B85, S1), UNF (B89), FLD (B88); hunt-08 proposed UNO, now that #951, #969 and #997 landed; new pane replacers since: #1005, #1044, #1050, #1022, #1058
- Lens: Assume a path built since the owner landed replaces or closes a document in a pane without asking `src/unsaved.ts`: the column tab moving to another pane when shown again, Enter or `o` opening a file "in the columns' own pane", a kit's panel taking the Side (#1050), History opening a commit in a scratch tab beside, *Show in columns* from a pane with typed Source, Close others and Close to the right from the menu key, a newer open over a slower one. Type in Source (not folded) and edit in the page in either pane, then take each path; find text gone with no question. Leave out the redraw of the tab mark and badge and the readers B89 names.
- Start in: apps/desktop/src/unsaved.ts, apps/desktop/src/kits/side.ts, apps/desktop/src/kits/context-side.ts, apps/desktop/src/explorer/page.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/document/open.ts, apps/desktop/src/close.ts, apps/desktop/src/versions/
- Model: sonnet

### NBR · the case beside each reading fix since hunt 09
- Round: 1
- Type: pattern
- Source: hunt-07 HIS (6 of 7 confirmed, all alone, by this lens) and its proposed NBR; proposed SEP (now-20261212-1658, #979 review); fixes #967, #971, #1014, #979, #965, #961, #1007, #966, #964, #948, #968, #993, #994, #1018, #991, #1020, #1000, #1003
- Lens: Assume each fix is right for the case its test covers and wrong beside it: the other page kind, the other entry point, the other direction, the other encoding. Copy as the page shows it (#967) on a table, a footnote, a folded block and a windowed reading; a part's own range (#971, #1014) on a stack trace in a JSON log and a hunk at the file's end; find's typed space (#979) with `.`, `\W` and a lookaround that can match the joining separator; a link to a heading in other case (#965) from another file and the Outline; the one encoding owner (#961, #1007) through the paths it did not route; maths left alone (#966, #964) in a heading and a table cell. Leave out what B112, B117 and B130 already name.
- Start in: apps/desktop/src/selection/copy-text.ts, apps/desktop/src/parts/reading-parts.ts, apps/desktop/src/find/, apps/desktop/src/selection/link-target.ts, apps/desktop/src/document/encoding.ts, packages/core/src/transforms/, packages/core/src/parse/
- Model: sonnet

### BIG · what landed since hunt 09, on a 2 to 5 MB file
- Round:
- Type: shape
- Source: `AGENTS.md` "Big files are ordinary" and `docs/big-files.md` rules 1 to 4; hunt-03 MEA (9 confirmed), EDT (8), NAV (6); #1026 (direction of the first strong block), #1012 and #1011 (the Column setting), #1009 (code and log pages fill), #1039 (typeset nearest first, bounded dense pages), #1048 and #1053 (the table of 100,000 names), #1022 (History), #1058 (the right-click's head)
- Lens: Assume the new work does whole-file work for a key, a setting or a panel: the direction scan over a 5 MB page with no strong letter until its end, changing the Column setting on a 2 MB page ("sets no line again"), a 5 MB log filling the pane, a right-click whose head names a 2 MB selection, History on a 2 MB file, the table sorting and scrolling 100,000 names, a dense page under #1039's bound. Measure main-thread tasks with `scripts/measure-scale.mjs` and long-task probes, and find any over 200 ms that grows with the file. Leave out #1006, #949, B58, B161 and L-rows already open.
- Start in: apps/desktop/src/render/direction.ts, apps/desktop/src/view/page-fill.ts, apps/desktop/src/theme/live-config.ts, packages/typeset/src/distance.ts, packages/typeset/src/background-queue.ts, apps/desktop/src/explorer/table-model.ts, apps/desktop/src/menu/context.ts
- Model: sonnet

### LND · a landing started while the page mounts or sets ends where the newest asked
- Round: 3
- Type: invariant
- Source: proposed LND (now-20261210-2202, #919 review); proposed YLD (hunt-08 axes, unrun); hunt-03 NAV-03 (L8), hunt-07 HIS-02, HIS-05 (B64), hunt-08 PLC (3 confirmed); #1039 (a jump's target set on demand), #977, #974, #957, #1025
- Lens: Assume a jump made while a long page is still mounting or typesetting by distance lands on a block that then moves, or loses to an older request: an Outline row, a link, Back and Forward, `:N`, a find step, a restored place, each started mid-restore and followed by a second one. Check where the page ends and the reading line's byte against the newest request, and that leaving the tab stops the queued setting (a write to a gone view, a queue that keeps running). Leave out the geometry table's splice (#1055).
- Start in: apps/desktop/src/view/rendered-view.ts, apps/desktop/src/view/mounted-set.ts, packages/typeset/src/distance.ts, packages/typeset/src/background-queue.ts, packages/typeset/src/index.ts, apps/desktop/src/position/, apps/desktop/src/scheduler/
- Model: sonnet

### COL · where the page sits, in Chromium and WebKit
- Round:
- Type: spec
- Source: `docs/using-marxy.md:64-72` ("Where the page sits"); #1008 to #1012, #1015, #1026; hunt-09 PAG (10 confirmed); #1046 and M4 (what WebKit draws apart from Chromium)
- Lens: Assume each promise of the Column setting fails at one width or one page kind: Offset's margin a fifth of the room between 2.5 em and 8 em, Left at 2.5 em, the column never past the middle (a narrow pane and a split centre it), the margin on the start side of a right-to-left page (#1026, a page whose first strong block is Hebrew after a Latin heading), fixed-size pages centred, Source filling, code and log pages filling from the gutter, Marxy's own pages following the setting, margin notes, footnotes and wide tables using the room after. Measure the column's box at several widths in Playwright's Chromium and WebKit and find each width where it breaks the rule.
- Start in: packages/theme/src/base.css, packages/theme/src/config.ts, apps/desktop/src/theme/reader-config.ts, apps/desktop/src/view/page-fill.ts, apps/desktop/src/render/direction.ts, apps/desktop/src/notes/margin.ts
- Model: sonnet

### BRW · a browsed folder gives names and first bytes, never more; typed paths and two spellings
- Round: 3
- Type: invariant
- Source: `docs/desktop-shell.md:296-320`, `:345-353` (browsed folders; a file kept online never read on rest); `docs/using-marxy.md:343-350` (Go to folder's path rules); proposed PTH (now-20261217-1846, #1052 review); hunt-08 proposed WIN (two spellings, PLC-04); #911, #998, #1052, #1057, #1023, #1027; hunt-09 SAN (2 confirmed, the scope at an earlier commit)
- Lens: Assume something reaches past the browsed rule: a file one folder down read, a `read_file`, `read_head`, search or watch on a browsed (not placed) folder, a picture or first lines fetched for a file kept online (the memory shell's `keepOnline`), Mark of the Web read on a browsed or online file, a link leading out of the folder followed. And assume Go to folder and the other fields that take a path accept a spelling the guide refuses (`C:foo`, `\\?\`, a share, `.` and `..`, mixed separators, trailing dots and spaces, `~user`) or treat one folder as two (drive-letter case, a trailing separator) in the browsed set, Places and the column tab. Spy on the shell's calls in the browser build and read the Rust scope; find each call or spelling the rule does not allow.
- Start in: apps/desktop/src-tauri/src/commands/browse.rs, apps/desktop/src-tauri/src/scope.rs, apps/desktop/src-tauri/src/scope/, apps/desktop/src-tauri/src/user_path.rs, apps/desktop/src-tauri/src/commands/origin.rs, apps/desktop/src/explorer/goto.ts, apps/desktop/src/explorer/pictures.ts, apps/desktop/src/shell/memory.ts
- Model: sonnet

### STL · a row or target picked, acted on after its list was rebuilt
- Round: 3
- Type: pattern
- Source: hunt-08 IDN (5 of 5 confirmed), ASK (3 confirmed), proposed TAB (hunt-08 axes, unrun); hunt-05 TWO (4 confirmed); new lists since: History's list read again after ten seconds (#1022, #1035), Kits' arrangement (#1037), the explorer's sort from the kept order (#1053), the right-click making a row the cursor row (#1058), the Outline's row keys (#1018)
- Lens: Assume a list rebuilt between picking and acting matches the old pick by `===`, index or position: a History row opened after the list was read again, a Kits row dragged while a kit is switched off, a Places or tab row whose menu-key action lands after the row moved, an explorer row acted on after the folder changed on disk, the same key pressed twice before the first action lands. Drive the rebuild between the pick and the action and find an action that hits another item or does nothing while saying it worked. Leave out the explorer's table order itself (XPL).
- Start in: apps/desktop/src/left/panels/versions.ts, apps/desktop/src/kits/arrange.ts, apps/desktop/src/menu/context.ts, apps/desktop/src/left/panels/places.ts, apps/desktop/src/frame/tab-row.ts, apps/desktop/src/explorer/model.ts
- Model: sonnet

### NBE · the case beside each editing and place fix since hunt 09
- Round: 3
- Type: pattern
- Source: hunt-07 HIS (the lens's yield); proposed STO (now-20261212-1658, #977 review); proposed SPL (hunt-08 axes, unrun); fixes #950, #958, #962, #1017 (notes), #977, #974, #957 (places), #953 (stray bytes), #946 (CRLF split), #954 (close right), #976 (history keys), #973, #963 (part moves), #952, #984 (state files)
- Lens: Assume each fix holds only for its test's case: a note followed through a reorder (#950) also through a section move from the Outline and a Transform; the CRLF split (#946) for a CR-only and a mixed file; undo after stray bytes (#953) for a lone continuation byte at a splice's end and for redo; a place kept for every page that scrolls (#977) for store-path pages (HTML, `.eml`, converted documents) and the other options a file open passes; Close to the right (#954) with pinned and app-page tabs; a damaged state file (#952, #984) for the files those fixes did not name. Find the neighbour each fix missed.
- Start in: apps/desktop/src/notes/anchor.ts, apps/desktop/src/source/line-ending-guard.ts, packages/core/src/buffer/, apps/desktop/src/position/, apps/desktop/src/document/open-read.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/changes/
- Model: sonnet

### HTX · every transform and copy-out against raw HTML, entities, ids and link destinations
- Round: 2
- Type: pattern
- Source: round 1 NBR-02, NBR-03, NBR-04, NBR-06, NBR-07, NBR-09 (6 confirmed, all alone, one cause: `mapProse` and its callers hand markup to the transform as prose); hunt-09 TRF (5 confirmed, spec at 07294f2f); `packages/core/src/transforms/prose.ts:196-274`
- Lens: Assume every transform and Copy as that NBR did not run treats markup as prose the way Uppercase and Smart punctuation do: Lowercase, Title and Sentence case, the dash and ellipsis rewrites, the cleaning transforms, wrap, the conversions (to Slack, Jira, plain) and Copy as Markdown, Plain text, Slack and Jira wiki. Feed each raw inline and block HTML, `<!-- comments -->`, named and numeric entities, `{#id .class}` attributes, autolinks `<http://...>`, link destinations and titles, reference definitions, footnote labels, front matter and setext headings, and find each output whose bytes change markup, or whose render loses a link, id, entity or picture. Leave out the six NBR sites above (Uppercase on tags, entities, `{#id}`, `<script>`; Smart punctuation in tags; the heading transforms on setext) and B142.
- Start in: packages/core/src/transforms/prose.ts, packages/core/src/transforms/markup.ts, packages/core/src/transforms/case.ts, packages/core/src/transforms/clean.ts, packages/core/src/transforms/convert.ts, packages/core/src/transforms/wrap.ts, packages/core/src/transforms/registry.ts, apps/desktop/src/commands/copy-as.ts
- Model: sonnet

### SNP · a whole-document reader that takes the store's bytes while typed Source is not folded
- Round: 2
- Type: pattern
- Source: round 1 UNO-03 (Compare an earlier copy reads `store.snapshot()` with no fold); catchers' note that many panels read `store.snapshot().buffer`; hunt-08 FLD (4 confirmed, the writers' half, B88) and UNF (B89, the `dirty`-only readers); `docs/using-marxy.md:204`; about 40 non-test files under `apps/desktop/src` read `snapshot().buffer`
- Lens: Assume each reader of `store.snapshot()` that does not fold typed Source first shows, copies, exports, counts or searches the bytes before the typing: Export, Copy as on the whole document, Metadata's counts, the Outline, Links, Notes, the Line's go rows, a kit's context, the frame's head and cards, the table lens, the log commands, a transform's preview, the depths lens. Type in Source (not folded), then use each, and find each one whose result leaves out what the editor shows. Leave out the readers B89 names (tab mark, Versions badge, `pane/narrow.ts:117`, `read-as/show-rendered.ts:33`, `left/panels/search.ts:467` and `:729`), UNO-03's two callers and B88's writers.
- Start in: apps/desktop/src/unsaved.ts, apps/desktop/src/left/panels/export.ts, apps/desktop/src/left/panels/metadata.ts, apps/desktop/src/left/panels/outline.ts, apps/desktop/src/left/panels/links.ts, apps/desktop/src/kits/context.ts, apps/desktop/src/frame/head.ts, apps/desktop/src/frame/cards/index.ts, apps/desktop/src/commands/copy-as.ts, apps/desktop/src/line/go.ts
- Model: sonnet

### CHD · a key heard or shown by its own rule, outside the keymap
- Round: 2
- Type: pattern
- Source: round 1 KEY-01 to KEY-05 (4 confirmed, 1 plausible, all alone: `keyLabel` printing Ctrl and Mod alike, the Line's chords matching `event.key` with an exact Shift, no `event.repeat` check, Mac Control falling through); 36 non-test files under `apps/desktop/src` match `key ===` on an event; `docs/keys.md` ("A held key runs its command once", "Single-character keys")
- Lens: Assume every keydown handler that is not the keymap's repeats one of round 1's causes: a character matched by `event.key` with an exact Shift (`?`, `/`, `+`, `[`, `]`, `<` on a German or French layout), a held key that toggles or repeats a one-shot action, a Mac Control+letter or an AltGr character taken for a bare key, a key heard while focus is in a field the handler should leave alone; and every tip, button title or menu row that prints a chord by its own string or `keyLabel` names a chord the handler does not hear. Dispatch synthetic events with `key`, `code`, modifiers and `repeat` in the browser build on the viewers' own keys, the explorer page, the replace and transform sheets, the verb bar and menu, the transcript view and dialogs. Leave out KEY-01 to KEY-05's sites (`palette/chords.ts`, `palette/early-chords.ts`, `chordMatches`, the Source `Ctrl` rows, `tab.next`) and the menu's rows (#1059).
- Start in: apps/desktop/src/keys/keymap.ts, apps/desktop/src/palette/commands.ts, apps/desktop/src/explorer/page.ts, apps/desktop/src/source/replace-sheet.ts, apps/desktop/src/transform/sheet.ts, apps/desktop/src/selection/verb-bar.ts, apps/desktop/src/selection/verb-menu.ts, apps/desktop/src/kinds/transcript-view.ts, apps/desktop/src/viewers/
- Model: sonnet

### BAK · state a page holds that its tab's address does not, lost on Back, reopen or a move
- Round: 2
- Type: pattern
- Source: round 1 XPL-02, XPL-03 (confirmed, alone: the column page's folder and cursor live in the page, `enterFolder` and `goUp` never tell the tab, the kept view holds only table and sort); hunt-08 PLC (3 confirmed, for file pages); new pages since hunt 09: HTML pages (#1043, #1046), History's commit view (#1022), the Kits and Keys pages (#1037), the Look kit's preview (#1050)
- Lens: Assume each page whose reader moves within it without a jump keeps that state only in the page: the column page's folder outside the table (columns, Go up, a crumb), an HTML page's scroll and fragment, a Compare or Changes scratch's place, History's chosen commit, a `marxy:` page's section or filter, the Keys page's chosen keyboard. Move within it, then take Back and Forward, Reopen closed tab, a split and unsplit, moving the tab to the other pane, and a restart, and find each that brings the page back at its opening state or at another page's. Leave out XPL-02 and XPL-03 themselves, file pages' places (hunt 08 PLC, NBE) and the glance (#1056).
- Start in: apps/desktop/src/explorer/page.ts, apps/desktop/src/explorer/table-model.ts, apps/desktop/src/document/page-address.ts, apps/desktop/src/viewers/app-pages.ts, apps/desktop/src/viewers/html-page.ts, apps/desktop/src/frame/window-tabs.ts, apps/desktop/src/commands/navigation.ts, apps/desktop/src/position/
- Model: sonnet

## Cut

- **GIT** (History never writes or starts a repository's programs, #1022, #1035): S1 if broken, but `history/mod.rs` builds the environment from empty with 1,178 lines of Rust tests, the memory shell has no History, and catchers cannot run the real window; next hunt, as its own axis with `cargo test`.
- **MTH**, **LNS** (hunt 09, unrun): areas mostly unchanged since 07294f2f apart from #964 and #966, which NBR takes.
- **TXO** (hunt 09): B112 and B130 have not landed whole; most of what it would find is already in those rows.
- **KIT / Look** (#1037, #1050, #983, #972): hunt-07 MOD and hunt-06 LOK found S3 only; the rail-change half is in KEY, the Side half in UNO, B172 is known.
- **WIN**, sleep and resume, the real WebView2: catchers may not run `check:tauri`; WebKit is taken by COL's lens.
- **Number words since hunt 09**: B104 and B158 hold the cause, and #1047 rewrites the file words.
- **CAC**, **LKY**, **CRX**, **XLS**, **YLD**, **POS**, **UNT**: CAC's caches sit under #1055 and L26; LKY is 14 days old over ground hunt 03 swept; CRX's Source ground converged in hunt 08; XLS is beside B49 and #1021 (the reader meets it late); YLD folds into LND, POS into hunt 09 LOC, UNT into WRD. SEP folds into NBR, STO and SPL into NBE, PTH and WIN's spellings into BRW.

## Round 2 notes

Every round-1 axis found bugs alone (20 of 21 findings alone, precision 67% to 100%), so none is dropped; round 2
extends each one's confirmed cause into its sibling area under a new prefix: HTX takes NBR's cause (markup handed to a
transform as prose) to every other transform and Copy as; SNP takes UNO-03's (a reader of `store.snapshot()` that
does not fold typed Source) to the readers B89 does not name; CHD takes KEY's (a key heard or shown by its own rule) to
the handlers outside the keymap; BAK takes XPL-02 and XPL-03's (page state the tab's address does not hold) to the
other pages a reader moves within. Ranked HTX, SNP, CHD, BAK: HTX and SNP have the largest families (the transform
registry; about 40 readers) and S2 outputs, CHD's sites are many but mostly S3, BAK's are fewer and newer.

Cut for round 2: the six that waited stay waiting. NBE is the next strongest (NBR's lens on the editing fixes) and
goes first in a round 3; BIG needs measurement time a light-only hunt cannot spend; LND and COL want the real window
or WebKit to be worth their cost; BRW's path half needs Windows paths the memory shell does not list (XPL-04 showed
it); STL partly overlaps BAK and UNO-01's cause. A narrower UNO (an open awaited at a question, then acted on, as in
UNO-01) was folded out: UNO-01 is S3 and ASK in hunt 08 covered the cause. UNO-02 is by design and goes to the owner,
so no axis repeats it.

Converged: none yet. Round 1's four axes read disjoint areas; the one area two of them met (Show in columns, XPL and
UNO) found bugs, not clean ground. The README lists what was not reached (the narrow window's table, a real
10,000-entry image folder, Mac Option and AltGr in real events, quitting with the new surfaces up, select-all copy
over folds and windowed readings, the Outline); those want the real window or a Mac, not another cheap round.
