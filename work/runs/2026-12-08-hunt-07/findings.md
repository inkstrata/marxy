# Hunt 07 findings

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### HIS-01 · Find with a space matches across paragraphs, headings and list items
- Severity: S3 wrong result
- Domain: find
- Where: apps/desktop/src/find/query.ts:7, apps/desktop/src/find/text-index.ts:30
- Repro: plant a Markdown file `# Title\n\nalpha beta\ngamma delta\n\nepsilon zeta\n\n- item one\n- item two\n`, open it in Read, Mod+F, type `delta epsilon`, then `Title alpha`, then `one item`
- Expected: no match; those words are in different blocks (a space should match the line break inside a wrapped paragraph, as using-marxy.md:362 says, not a block boundary)
- Actual: each query shows "1 of 1" with a highlight spanning the two blocks; `delta\nepsilon` and `one - item` give 0
- Evidence: probe probes/HIS/find1.mjs (output: "delta epsilon" => 1 of 1, "Title alpha" => 1 of 1, "one item" => 1 of 1). The index joins text nodes with no separator and SPACE matches `\n`, so the whitespace text nodes between blocks become matchable gaps; neighbour of the fix for the space-matches-line-break change
- Confidence: high
- Found by: catcher HIS, 2026-12-08

### MOD-01 · Holding Alt+2 (any Alt+N) opens and shuts the drawer on every key repeat
- Severity: S3 wrong behaviour
- Domain: left section, chords
- Where: apps/desktop/src/commands/frame.ts:32, apps/desktop/src/pane/keys.ts:163-168
- Repro: open fixtures/demo/plans/pg16-upgrade-plan.md; hold Alt+2 (Metadata) a second; any Alt+1..Alt+9 of a rail button does the same
- Expected: one press shows the panel; the repeats do nothing (as the fold key's repeats are swallowed)
- Actual: the first press shows the panel, each auto-repeat toggles it shut and open again, so the drawer strobes while the key is held and may stop shut
- Evidence: probe probes/MOD/held-alt-digit.test.mjs (copied into apps/desktop/test to run, then removed; output in probes/MOD/held-alt-digit.out): pressed rail button reads metadata | - | metadata | - | metadata | - over six repeats. `installPaneKeys` guards `event.repeat` only for `view.toggle-workspace`; `panelCommand.run` treats the same Alt+Digit on the shown panel as "fold to the rail", so a repeat is read as the second press
- Confidence: high
- Found by: catcher MOD, 2026-12-08

### FOOT-01 · Clicking a table in the Foot drops keyboard focus, so ← and → stop working
- Severity: S3 wrong
- Domain: foot
- Where: apps/desktop/src/view/foot.ts:283-295 (the current-item branch of `apply` removes the clicked button), :299-307
- Repro: open fixtures/demo/data/gauges.sqlite; click the table "readings" in the Foot; press ArrowRight
- Expected: focus stays on the tab (the strip's keydown handler keeps the keyboard on the strip, foot.ts:319)
- Actual: document.activeElement is BODY after the click; ArrowRight does nothing (still on readings); Tab lands in the panel body
- Evidence: probes/FOOT/focus.mjs: active "BODY." after click and after Right. A click's `strip.pick` rings the bell, `apply` removes the nodes of the old and new current item (including the focused button) and draws new ones; only the keyboard path refocuses (focusFrame, :338)
- Confidence: high
- Found by: catcher FOOT, 2026-12-08

### FOOT-02 · After a pick the Foot's items are out of order in the DOM (tab list reads wrong)
- Severity: S3 cosmetic
- Domain: foot
- Where: apps/desktop/src/view/foot.ts:243-248, :287-293
- Repro: open fixtures/demo/data/gauges.sqlite; click "readings"; list `.marxy-foot-item` in DOM order
- Expected: items in list order (aria-posinset 1..n), so a screen reader follows the strip
- Actual: DOM order is surveys, tide_constants, ..., stations, readings; the two redrawn items are appended after the rest (positions are by `left`, so it looks right)
- Evidence: probes/FOOT/focus.mjs "after click" items list. `paint` appends each new node to `track` with no regard to its index
- Confidence: high
- Found by: catcher FOOT, 2026-12-08

### MOD-02 · A rail setting with no valid id empties the whole rail instead of leaving the app's own
- Severity: S3 wrong behaviour
- Domain: config, rail
- Where: packages/theme/src/config.ts:531-551 (`parseRail` returns `[]` once every id was skipped), apps/desktop/src/mods/rail.ts:22-37, packages/theme/src/settings-schema.ts:199
- Repro: Settings > Appearance > Rail, type `Places Outline` (capitals) and leave the field; or hand-write `rail = ["Places", "outline "]`
- Expected: ids that name nothing are reported and the rail stays the app's own (or the field shows what was kept); a reader who really wants no buttons says `rail = []`
- Actual: both ids are warned and skipped, `config.rail` is `[]` (the same value as the deliberate empty list), so every panel button and every Alt+N vanishes at once; the Settings field then reads empty (indistinguishable from "Every panel") with only the invalid flag and the warning to explain
- Evidence: probes/MOD/rail-typo.mjs, output probes/MOD/rail-typo.out: `writeFor` gives `['Places', 'Outline']`, `readSettings` gives rail `[]`, value `""`, invalid true, changed true. The ids are case sensitive and not trimmed in the parse. Code reading for the visible result (the draw path was driven for `[]` in a browser probe: only look and settings remain)
- Confidence: medium
- Found by: catcher MOD, 2026-12-08

### LFE-01 · Rendered "Copy as Markdown" of a whole file puts a byte-order mark on the clipboard; Source and the transform sheet do not
- Severity: S3 wrong result
- Domain: copy
- Where: apps/desktop/src/commands/copy-as.ts:108-110, apps/desktop/src/selection/input.ts:17-19, packages/core/src/operations/copy-source.ts
- Repro: open a UTF-8 file with a BOM (EF BB BF) and a heading; Rendered, nothing selected; Copy as, Markdown; paste into a plain editor
- Expected: the text of the file without the mark (Source copy of the same file has none; transform/chain.ts `withoutBom` says "the mark is the file's, not the text's, so a copy never carries it")
- Actual: the clipboard text begins with U+FEFF; `textOf(buffer, document.src)` covers byte 0 so the mark is a character of the copied text
- Evidence: probes/LFE/copybom.mjs prints "markdown starts FEFF: true" for a BOM+CRLF file; the same file in Source gives text from `cmDocText` (BOM left out)
- Confidence: high
- Found by: catcher LFE, 2026-12-08

### LFE-02 · Line-ending guard turns an insertion at a CRLF line's end into the loss of that line's CR
- Severity: S2 data change
- Domain: source
- Where: apps/desktop/src/source/line-ending-guard.ts:55-56 (`if (splitAt(doc, from)) from -= 1` for an empty change)
- Repro: mixed-ending file `b\r\nx\r\na\n` in Source (editor lineSeparator `\n`); any user-event transaction that inserts `x` at 2 (the line end of `b\r`, which is where `line.to` and a drop or a command that works from `lineAt().to` land)
- Expected: `bx\r\nx\r\na\n`, or the insertion before the CR; no line ending changes
- Actual: `bx\nx\r\na\n`: the change is widened to [1,2) and the CR is replaced by the inserted text, so the line's CRLF becomes a bare LF. A deletion is widened to take both bytes; a pure insertion is widened the same way and eats the CR
- Evidence: probes/LFE/guard.mjs (random user-event inserts over mixed docs) reports "ORPHAN LF" for s="b\r\nx\r\na\n" specs [{from:2,insert:"x"}] and s="x\r\na\na"; runFormat footnote at caret 9 in probes via src/source/lfe-probe.test.ts (deleted after the run) gave `para one[^1]\n` from `para one\r\n`. Typing at the caret is safe (the selection guard parks the caret before the CR); the harm is for edits that name the position after the CR (drop, format ops using line.to). Reachability from a real gesture not driven in the window
- Confidence: medium
- Found by: catcher LFE, 2026-12-08

### LFE-03 · Replace all with `\s+$` skips every CRLF line of a mixed-ending file, so trailing blanks stay
- Severity: S3 wrong result
- Domain: source
- Where: apps/desktop/src/source/replace.ts (rule "a match never starts or ends between the CR and the LF")
- Repro: Source, file `a  \r\nb \nc\r\n` (mixed); Find regex `\s+$`, Replace empty, Replace all
- Expected: trailing blanks removed on every line (LF lines and CRLF lines alike), line endings kept
- Actual: only `b ` is trimmed; line 1 keeps `a  `. The greedy match `  \r` ends between CR and LF and is dropped whole instead of being cut back to `  ` (JS `m`-flag `$` also stops before the CR), so the reader sees a silent partial result
- Evidence: src/source/lfe-probe2.test.ts (deleted after the run): planReplace on `a  \r\nb \nc\r\n\r\nd` with `\s+$` gives `a  \r\nb\nc\r\n\r\nd`; `\s*$`/`!` also leaves `a  ` untouched on the CRLF line while LF line gets `b!!`
- Confidence: high
- Found by: catcher LFE, 2026-12-08

### HIS-02 · Alt+Right (Forward) lands at the top of a file read before, and the place of the file left is lost
- Severity: S2 wrong result
- Domain: history
- Where: apps/desktop/src/view/rendered-view.ts:2837, apps/desktop/src/frame/tab-row.ts:280, apps/desktop/src/frame/window-tabs.ts:140
- Repro: plain-text files a.txt, b.txt (3000 lines each); open a, scroll to 2500; open b, scroll to 1500; Alt+Left (a shows at 2500, correct); Alt+Right; Alt+Left
- Expected: Forward shows b at 1500; Back shows a at 2500 (a back step restored the place in the same run)
- Actual: Forward shows b at 0; the next Back shows a at 0 as well; opening b by command shows 0
- Evidence: probe probes/HIS/hist2.mjs: "back to a" y=2500, "fwd to b" y=0, "back to a again" y=0, "open b by command" y=0. In hist1.mjs the same files restore 1500 and 2500 on Back, so only the Forward direction (and what follows it) loses the place. Likely `show` setting `scroller.scrollTop = 0` when `landing` is undefined (the first-open-starts-at-top change) runs for a step that has a kept place whose landing is not found, and the scroll event it causes overwrites the kept place; not isolated against the commit before it
- Confidence: medium
- Found by: catcher HIS, 2026-12-08

### HIS-03 · A held Source editing chord (delete line, next occurrence, join lines) runs once
- Severity: S3 wrong result
- Domain: keys
- Where: apps/desktop/src/selection/bind.ts:372, apps/desktop/src/commands/source-edit.ts:107
- Repro: open a 30-line .md, Mod+E to Source, caret at the top; hold Ctrl+Shift+K (delete line) for five key repeats; then hold Ctrl+D
- Expected: a held editing chord repeats like a held key in any editor: five lines deleted, one more occurrence added per repeat
- Actual: one line deleted (30 -> 29 lines), one selection layer; every repeat is dropped because `sourceEditCommands` entries do not set `repeats`
- Evidence: probe probes/HIS/held1.mjs ("after held Ctrl+Shift+K x5 (delete line) 29"; "Ctrl+D x4 selection layers 1"). bind.ts:372 `if (event.repeat && !cmd.repeats) return` after `preventDefault()`, so the editor never sees the repeat either. Same family: source.join-lines, source.select-line, expand-selection. Adjacent to the held-key rule written for the parts verbs (`d` removing the next part); the editor's line operations are the case where a repeat is wanted
- Confidence: high
- Found by: catcher HIS, 2026-12-08

### HIS-04 · A phrase wrapped across lines is found in a small file, but not in the same text as lines (from 1 MiB), the Line's / or Search
- Severity: S3 wrong result
- Domain: find
- Where: apps/desktop/src/line/refs.ts:154 (`lineHits` runs the pattern on one line at a time), apps/desktop/src/left/search-model.ts:39, apps/desktop/src/find/query.ts:7
- Repro: plant a 1.4 MiB uncut .txt of 30000 CRLF lines `rowN alpha beta gamma delta epsilon zeta eta theta`, open it (it opens as lines), Mod+F, type `theta row2`; same on a small copy of the file; then Mod+K, `/theta row2`
- Expected: using-marxy.md:362 says a typed space matches a line break so a phrase wrapped across lines in the source is found; the same phrase should be found at any size and in every find (Line, Search panel)
- Actual: small file: found. Lines page of the big file: "theta row2" and "theta row29999" give "0 of 0". The Line's `/` and the Search panel split into lines first (`lineHits`, `splitLines`) so the line-break half of a typed space can never match there
- Evidence: probe probes/HIS/big1.mjs (output: "theta row2" => 0 of 0; "theta row29999" => 0 of 0; the `:25000` jump in the same run lands correctly); code reading for the Line and Search panel (not driven). Neighbour of the space-matches-line-break change: its test covers a wrapped paragraph in Read only
- Confidence: medium
- Found by: catcher HIS, 2026-12-08

### HIS-05 · A tab closed and reopened (Mod+Shift+T) comes back at the top, not where it was read
- Severity: S3 wrong result
- Domain: history
- Where: apps/desktop/src/view/rendered-view.ts:2837, apps/desktop/src/frame/tab-row.ts:236, apps/desktop/src/position/reading-persistence.ts:244
- Repro: plant a.txt and b.txt (3000 lines each); open a, scroll to 2500, open b, open a again (it shows at 2500); Alt+W to close a's tab; Ctrl+Shift+T
- Expected: a reopens at 2500, as the same file does when opened by command or stepped to with Back (docs/using-marxy.md:180 "at its old place")
- Actual: a reopens at scrollY 0; opening a by command just before closing it restored 2500, so the kept place was lost by the close
- Evidence: probe probes/HIS/reopen1.mjs ("a by open" y=2500; "reopened (Ctrl+Shift+T)" y=0, selected tab a.txt). Adds to HIS-02: same loss of a kept place when the pane's document is swapped without a landing; whether a scroll sample of the leaving file is written as 0 was not isolated. The doc's "old place" may mean the tab's slot in the row only (ClosedTab.index); if so this is a doc gap, not a bug
- Confidence: medium
- Found by: catcher HIS, 2026-12-08

### HIS-06 · Alt+Left does nothing on a folder page (or any page with no document) while the Back button works
- Severity: S3 wrong result
- Domain: history
- Where: apps/desktop/src/commands/navigation.ts:30 (`historyAllowed` returns false when `openDocument()` is null)
- Repro: open a.md; open its folder as a page (the folder row / `handle.open('/demo')`); press Alt+Left, Mod+[ or the mouse Back button; then click the head's Back button
- Expected: the key steps the focused pane's history exactly as the button does (the stated aim of the history keys), so the folder page goes back to a.md
- Actual: the key does nothing and Alt+Right the same (pane stays on /demo); the head's Back button returns to /demo's previous file, a.md
- Evidence: probe probes/HIS/page1.mjs ("Alt+Left" path /demo, doc none; "Back button clicked" path /demo/a.md). `when: historyAllowed` needs `appHandle()?.openDocument() != null`; a folder page, the app's own pages and a failed open have no document. The same gate applies to the BrowserBack key, so a mouse's back button is dead there too
- Confidence: high
- Found by: catcher HIS, 2026-12-08

### HIS-07 · After Save As onto a file already in the pane's history, Back cannot get past the doubled step
- Severity: S3 wrong result
- Domain: history
- Where: apps/desktop/src/frame/window-tabs.ts:167 (`renamed`), :140 (`landed` returns early when `leaving === path`)
- Repro: in one pane visit X.md, then A.md, then an untitled/other doc B; Save As B to A.md's path (overwriting A) so history is [X, A, A]; press Alt+Left repeatedly
- Expected: Back reaches A's earlier entry and then X
- Actual: `renamed` maps every step `B -> A` without merging neighbours, leaving two consecutive A steps; `canBack` is true, `step(-1)` yields A, and `landed(.., 'back')` returns at `leaving === path` without moving `view.at`, so Back is stuck on the doubled step and X is unreachable
- Evidence: code reading alone (window-tabs.ts:167-171 and :140), not driven; `push` avoids consecutive duplicates but `renamed` does not
- Confidence: low
- Found by: catcher HIS, 2026-12-08
