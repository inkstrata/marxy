# Hunt 10 findings

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### KEY-01 · The Line shows Ctrl+Tab for "Next tab" on Windows and Linux, and pressing it does nothing
- Severity: S3 wrong tip
- Domain: keys
- Where: apps/desktop/src/commands/frame.ts:160, apps/desktop/src/palette/commands.ts:177
- Repro: open fixtures/demo/plans/pg16-upgrade-plan.md, open a second file so there are two tabs; focus the page; Ctrl+Shift+P, type "next tab"; then press Ctrl+Tab
- Expected: a chord shown on a row runs that row's command (docs/keys.md says Ctrl+Tab is "on macOS" only, so off a Mac the row should show g t or nothing)
- Actual: the row for Next tab (and Previous tab) shows "Ctrl+Tab"; pressing Control+Tab leaves the current tab unchanged. `chordMatches` returns false for any spec with `Ctrl` off a Mac, and `tab.next` has `key: 'Ctrl+Tab'` on every platform with no platform split, so the keymap and shownChord offer a chord no listener hears
- Evidence: probe probes/KEY/tabchord.mjs (Edge, Windows): tabs before ["false","true"], after Control+Tab ["false","true"]; the Line list text contains "Ctrl+Tab". Same for Ctrl+Shift+Tab by the same code (not pressed). keys-table.test.mjs:253 only checks the Mac table
- Confidence: high
- Found by: catcher KEY, 2026-12-18

### XPL-01 · Show in columns on a hidden file (.env, .gitignore) lists its folder with the cursor on nothing
- Severity: S2 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:376-383, apps/desktop/src/explorer/page.ts:101
- Repro: open a folder's `.env` (or any dot-file) as a tab; press Mod+Shift+O (Show in columns)
- Expected: "at the open file's folder with the cursor on the file" (docs/using-marxy.md:322-323)
- Actual: the column lists the folder without the hidden file (hidden names are off), so the pick finds no row; no cursor, no facts, Metadata names the folder. The reader gets no hint why, and `.` shows the file but the cursor stays on nothing.
- Evidence: probe probes/XPL/xpl-probe.test.mjs 'hidden pick' prints `cursor null` for /Users/ada/H with `.env` open and names that omit `.env`. Cause: `pickIn` row is looked up in `c.rows`, built by `listingRows(listing, showHidden=false)`; a hidden pick is never turned on or retried.
- Confidence: high
- Found by: catcher XPL, 2026-12-18

### KEY-02 · Holding Mod+Shift+P (or Mod+/) strobes the Line open and shut; pane chords swallow a held key, the Line's do not
- Severity: S3 wrong behaviour
- Domain: keys
- Where: apps/desktop/src/palette/view.ts:1860-1888, apps/desktop/src/palette/early-chords.ts:16-25
- Repro: open any fixture page; hold Ctrl+Shift+P (key repeat)
- Expected: a held chord counts once (pane/keys.ts swallows `event.repeat` unless the command sets `repeats`; docs/keys.md "A held key runs its command once")
- Actual: each repeat toggles: `if (open && input.value === query) dismiss(); else summon(query)`, so the Line flips open, shut, open on every repeat. The same for Mod+/ . Neither the live listener nor the pre-load one (`holdPaletteChords`) looks at `event.repeat`; the pre-load one pushes every repeat into `held`, so replay opens or shuts the Line by the parity of the repeats
- Evidence: probe probes/KEY/heldline.mjs (Edge): Control+Shift held, `keyboard.down('P')` six times (repeats after the first), Line open per press: true,false,true,false,true,false
- Confidence: high
- Found by: catcher KEY, 2026-12-18

### NBR-01 · Copying text with a subscript in maths puts an invisible U+200B after it
- Severity: S3 wrong copy
- Domain: selection
- Where: apps/desktop/src/selection/copy-text.ts:7 (SKIP lacks KaTeX's `vlist-s`), :140-190 (textFromFragment)
- Repro: open a Markdown file holding `Para $a_b$ end.` and a table cell `$y_1$`; click in the page, Mod+A, Mod+C (or select the cell and copy); inspect the clipboard text
- Expected: `Para ab end.`, `y1`: the characters the page shows, as Copy "as the page shows it" promises
- Actual: `ab\u200B` and `y1\u200B` (a zero-width space after every subscripted symbol, in paragraphs and table cells); `x^2` has none. The page's DOM holds `<span class="vlist-s">&#8203;</span>` inside `.katex-html` (KaTeX's strut for a subscript), and `textFromFragment` pushes every text node not under a SKIP class
- Evidence: probes/NBR/p3.mjs (clipboard `"y1​\ttwo"`, `"math ab​ and"`), probes/NBR/p4.mjs (DOM of the cell and paragraph)
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### KEY-03 · In Source on Windows and Linux the Line shows "Ctrl+Shift+C" for Toggle comment, and that chord opens Copy as instead
- Severity: S2 wrong command
- Domain: keys
- Where: apps/desktop/src/commands/source-edit.ts:58-82 (the `Ctrl+...` keys), apps/desktop/src/palette/commands.ts:149-153 (`keyLabel` turns `Ctrl` into the same "Ctrl" as `Mod` off a Mac), apps/desktop/src/keys/keymap.ts:20 (`shownChord` has no platform)
- Repro: Windows or Linux build; open fixtures/demo/plans/pg16-upgrade-plan.md; Mod+3 (Source); click into the editor; Ctrl+Shift+P, type ">toggle comment" and read the row's chord; close the Line; with the editor focused press Ctrl+Shift+C
- Expected: a row shows a chord only where it runs that command (docs/keys.md: the Ctrl Source chords "exist on macOS only"); the same for Ctrl+Shift+T (shown for Toggle task) and Ctrl+Shift+B (Select block), Ctrl+Shift+S, Ctrl+J, Ctrl+Shift+Q, Ctrl+` , Ctrl+Shift+ArrowRight
- Actual: rows read "Toggle comment / Ctrl+Shift+C", "Toggle task in Source / Ctrl+Shift+T", "Select block / Ctrl+Shift+B". Off a Mac `Ctrl` and `Mod` both print "Ctrl", so the row names the chord of another command: Ctrl+Shift+C is Mod+Shift+C, Copy as, and it opens the Copy as menu (rows Markdown, Plain text, Rich text ...) with the document unchanged; Ctrl+Shift+T is Reopen the closed tab (`tab.reopen`)
- Evidence: probes/KEY/ctrlrows.mjs (row text for the three queries, Edge on Windows) and probes/KEY/ctrlshiftc.mjs (`[role=menu]` open after Ctrl+Shift+C in Source, rows Markdown|Plain text|Rich text|HTML source|Slack|Jira wiki, text unchanged). Adds to KEY-01 (same cause: `shownChord` and `keyLabel` do not know a `Ctrl` spec is Mac-only); the Ctrl+Shift+T half is code reading (not pressed)
- Confidence: high
- Found by: catcher KEY, 2026-12-18

### KEY-04 · Mod+/ (the transforms) does nothing on a layout where "/" is Shift+7 (German and most of Europe)
- Severity: S3 wrong behaviour
- Domain: keys
- Where: apps/desktop/src/palette/chords.ts:15-22 (`{ key: '/', shift: false }`, `paletteChordFor`), apps/desktop/src/palette/view.ts:1863-1865, apps/desktop/src/palette/early-chords.ts:19
- Repro: German layout (simulated: keydown with key "/", code Digit7, ctrlKey, shiftKey true); fixtures/demo/plans/pg16-upgrade-plan.md focused
- Expected: Mod+/ opens the Line on the transforms wherever "/" is typed (docs/keys.md lists Mod+/; `chordMatches` for `Plus` already says Shift is not asked about on layouts that type it with Shift)
- Actual: the Line's four chords are matched by `event.key` AND an exact Shift, so Ctrl+Shift+7 (key "/", shift true) finds no chord: not prevented, nothing opens. Pane chords were made physical for this reason (pane/keys.ts header), the Line's were not
- Evidence: probe probes/KEY/deslash.mjs (synthetic KeyboardEvents on Edge): US Ctrl+/ prevented true, Line open true; DE Ctrl+Shift+7 key "/" prevented false, Line open false. Real German keyboard not used. Workaround: Mod+Shift+P then type Transform
- Confidence: medium
- Found by: catcher KEY, 2026-12-18

### NBR-02 · Uppercase rewrites the attribute values of raw HTML (class, id, src, title) in Markdown prose
- Severity: S2 data change
- Domain: transforms
- Where: packages/core/src/transforms/registry.ts (upper), packages/core/src/transforms/prose.ts (`mapProse`, `mapInline`: opening HTML tags are not set aside as maths now are)
- Repro: run the Uppercase transform (Transforms panel, or Source selection) on `<div class="note">\nsome text\n</div>`, or on `<img src="a/pic.png" alt="d">`, or on `Go <a href="http://x.com/y" title="t">here</a> c`
- Expected: prose upper-cased, markup left alone (Uppercase is documented to leave code, and since the maths fix, maths, as written)
- Actual: `<DIV CLASS="NOTE">`, `<img src="A/PIC.PNG" alt="D">` (the picture no longer resolves on a case-sensitive disk), `<A HREF="http://x.com/y" TITLE="T">`. The opening tag's attribute names and values are cased; the closing tag (`</div>`) is left lowercase, so the pair differs. Class and id values stop matching CSS and `#id` links
- Evidence: probes/NBR/t4.mts and t5.mts (runTransform output; renderSafeHtml of `<img>` shows `src="A/PIC.PNG"`)
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### NBR-03 · Uppercase turns `&eacute;` into `&EACUTE;`, which the page shows as the literal text
- Severity: S2 data change
- Domain: transforms
- Where: packages/core/src/transforms/registry.ts (upper), prose.ts (`mapProse`)
- Repro: Uppercase on `caf&eacute; &amp; &nbsp;x`
- Expected: `CAFÉ` as the page shows it, or the entity left as written (`&eacute;`)
- Actual: `CAF&EACUTE; &AMP; &NBSP;X`; HTML entity names are case-sensitive and only a few have an upper-case twin, so the page now reads `CAF&EACUTE;` and `&NBSP;X` (rendered: `CAF&amp;EACUTE; ... &amp;NBSP;X`). Lowercase has the mirror problem for `&Eacute;` -> `&eacute;` (valid) but `&AElig;` -> `&aelig;` (not an entity)
- Evidence: probes/NBR/t4.mts (renderSafeHtml of the output)
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### NBR-04 · Uppercase and Lowercase change a heading's authored id (`{#my-id}`), so links to it stop landing
- Severity: S2 data change
- Domain: transforms / links
- Where: packages/core/src/transforms/prose.ts (`mapProse`), packages/core/src/render/heading-ids.ts:`authoredHeadingId` (ids are case-sensitive: `fragmentIdCandidates` tries the fragment, its lowercase and the prefixed forms, never the upper-case id)
- Repro: Uppercase on `# Head {#my-id}\n\n[x](#my-id)\n`
- Expected: the `{#my-id}` suffix is an identifier, left as written, as a link's `(#my-id)` is
- Actual: `# HEAD {#MY-ID}` with the link still `(#my-id)`; the page's heading id becomes `MY-ID` and the link finds no heading (candidates are `my-id`, `user-content-my-id`)
- Evidence: probes/NBR/t3.mts and t4.mts (rendered `<h1 id="MY-ID">` against `<a href="#my-id">`)
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### NBR-05 · Smart punctuation opens a quote after an inline HTML tag the wrong way round
- Severity: S3 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/registry.ts (smart-punct), prose.ts
- Repro: Smart punctuation on `Text <span>"a" $x"y"$</span>`
- Expected: `<span>“a”`
- Actual: `<span>”a”`: the quote after `>` is taken as closing (the tag's `>` counts as a word character), so the pair is `” ”`
- Evidence: probes/NBR/t2.mts
- Confidence: medium
- Found by: catcher NBR, 2026-12-18

### XPL-02 · Back to a table opens it with the cursor on nothing, not on the file just opened
- Severity: S3 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/table-model.ts:99-119 (`View` holds only `table` and `sort`), apps/desktop/src/explorer/page.ts:109-110,903-914
- Repro: open a folder in columns, `v`, click Size, ArrowDown twice, Enter on a file, then Alt+Left
- Expected: "Going to a file and Back finds the table as it was" (docs/using-marxy.md:343); the cursor on the file that was opened (the page is remade, and its address names no pick)
- Actual: the table and its sort come back, but no row has the cursor; Metadata names the folder, the reader starts again from the top with the keys
- Evidence: probe probes/XPL/xpl-probe2.test.mjs prints `AFTER BACK {"here":"T","table":true,"sort":"none,none,descending,none"}` with no `cur` (before the open the cursor was on b.txt). The kept view has no cursor; the existing test explorer-table.test.mjs:172 checks only sort and order.
- Confidence: high
- Found by: catcher XPL, 2026-12-18

### XPL-03 · Back after going into a folder in the table returns to the folder the page was opened at, not the one left
- Severity: S2 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:497-514 (`enterFolder`, `goUp` call `sync` and never tell the tab its address), apps/desktop/src/explorer/page.ts:79-110 (`subject` and `viewOf` stay the opening address)
- Repro: folder T with a subfolder `sub`: open T in columns, `v`, → on `sub` (table now lists sub), Enter on a file in it, then Alt+Left
- Expected: "Going to a file and Back finds the table as it was": the table of `sub`
- Actual: the page is remade at T (crumb `T`), `sub` is gone and the cursor is on nothing. Only a jump (Go to folder, crumb) is a step of Back, so → in the table, which the page itself calls going into a folder, is forgotten.
- Evidence: probe probes/XPL/xpl-probe2.test.mjs first run (descent variant, output recorded before I edited it): `IN SUB {"here":"sub","table":true,"cur":"inner.txt",...,"tab":"marxy:files:/Users/ada/T"}` then `AFTER BACK {"here":"T","table":true,...}`; the tab's address stays `marxy:files:/Users/ada/T` while the page shows `sub`. The same holds for columns (→ then open a file). Docs say cursor steps are not Back steps (using-marxy.md:351), so this may be read as by design for columns, but the table promise is explicit.
- Confidence: high
- Found by: catcher XPL, 2026-12-18

### NBR-06 · Smart punctuation curls the straight quotes inside HTML tags, so the tag's attributes break
- Severity: S2 data change
- Domain: transforms
- Where: packages/core/src/transforms/registry.ts (smart-punct), packages/core/src/transforms/prose.ts (`mapProse` hands raw HTML text to the transform)
- Repro: Smart punctuation on `<a href="http://x" title="a">t</a> "q"` or on `<div class="a b">\n"q"\n</div>`
- Expected: the tag as written; only the prose quote `"q"` curled
- Actual: `<a href=”http://x” title=”a”>t</a> “q”` and `<div class=”a b”>`: the attribute quotes are replaced by U+201D, the tag no longer parses as having attributes and the link or class is lost. Supersedes NBR-05 (the same cause: an HTML tag is treated as prose; NBR-05 is its mild form after `<span>`)
- Evidence: probes/NBR/t6.mts
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### NBR-07 · Uppercase rewrites the code of a raw `<script>` or `<style>` block
- Severity: S3 data change
- Domain: transforms
- Where: packages/core/src/transforms/prose.ts (`mapProse`), registry.ts (upper)
- Repro: Uppercase on `<script>var a = 1;</script>\n\ntext\n`
- Expected: HTML blocks that hold code (script, style, pre) left alone as fenced code is
- Actual: `<script>VAR A = 1;</script>`. Adds to NBR-02 (same cause, raw HTML treated as prose), differing in that it is the script's code and not an attribute
- Evidence: probes/NBR/t6.mts
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### NBR-08 · In a log whose lines have no recognised head (JSON lines, a bare message), the whole file is one entry
- Severity: S2 wrong result
- Domain: parts
- Where: apps/desktop/src/parts/reading-parts.ts:229-236 (`codeUnits`: `entry && logHead(...) === null` joins a line to the open entry, and the first line always opens one), packages/core/src/log/head.ts (`SHAPES`)
- Repro: open a `.log` holding `{"level":30,"time":1,"msg":"start"}\n{"level":50,"time":2,"msg":"boom"}\n{"level":30,"time":3,"msg":"end"}\n` (pino/bunyan output); `g g`, then `c`; `j`, `c`
- Expected: each line is a part (as before a log entry held its stack): `c` copies one line, `j` steps to the next
- Actual: one part, "entry", whose range is the whole file; `c` copies all three lines, and `j` does not move (the same entry is copied again). The same for `starting up\nloading config\nERROR 2026-10-14 boom\n` (no shape matches a level before a date)
- Evidence: probes/NBR/p5.mjs output (all three `c` give the whole file)
- Confidence: high
- Found by: catcher NBR, 2026-12-18

### KEY-05 · On a Mac, Control+letter on the page runs the bare page key (Ctrl+D removes the part, Ctrl+J moves the cursor)
- Severity: S2 wrong result
- Domain: keys
- Where: apps/desktop/src/palette/commands.ts:166-186 (`chordMatches`: `Mod` is the Command key on a Mac and nothing asks about `ctrlKey` for a spec without `Ctrl`), apps/desktop/src/selection/bind.ts:97-106 (`keysOnPage` has no modifier guard)
- Repro: macOS only (the matcher is shown below on Windows with `mac: true`); open a Markdown file, click a block (cursor on a part), press Control+D (Emacs delete-char, a Mac text-field habit) with focus on the page
- Expected: the way off a Mac: `if (!needMod && mod) return false` makes Ctrl+D match no `d`; a page key is a character with no Mod, Ctrl or Alt (docs/keys.md "Single-character keys")
- Actual: `chordMatches({key:'d', ctrlKey:true}, 'd', mac=true)` is true, so the bare key `d` (remove the part, staged), `j`, `k`, `t`, `u` ... also run on Ctrl+letter. The same hole makes Ctrl+Cmd+S match `Mod+S`; pane/keys.ts:~175 already knows this ("⌃⌘S is also Mod+S to the registry, which ignores Control") and holds only that one chord
- Evidence: probes/KEY/macctrl.mjs, run with node --experimental-strip-types: mac d true; mac Ctrl+d true; mac Ctrl+Cmd+s vs Mod+S true; win Ctrl+d vs d false. The real macOS key press was not driven (no Mac here), so the end-to-end removal is code reading: `commandForKey` reaches `chordMatches` for a page key with no other modifier check
- Confidence: medium
- Found by: catcher KEY, 2026-12-18

### UNO-01 · Show in columns over typed Source, with the column tab in the other pane, loses the question and shows no columns
- Severity: S3 wrong result
- Domain: unsaved work, columns
- Where: apps/desktop/src/commands/columns.ts:21-27, apps/desktop/src/close.ts:371-376 (prompt lives in the pane's notice region), apps/desktop/src/pane/pane-set.ts:243 (`unsplit` removes the pane host)
- Repro: two panes; column page (Show in columns, Mod+Shift+O) in the left pane, a file B in the right; type in B's Source (not folded); with the right pane focused press Show in columns again
- Expected: the question "B has changes that are not saved" (Save and open / Open without saving / Dismiss) stays up; on Dismiss the old column tab and B both stay
- Actual: `showInColumns` awaits `handle.open(address)`, which resolves at the prompt, then closes the old column tab at once; closing the left pane moves B into slot 0 and removes the right pane, taking the prompt's notice with it. The reader is left with B alone (typed text kept, folded in), no columns page, no question, no message. If the reader had dismissed instead, the column tab would be gone as well.
- Evidence: probe probes/UNO/p2.mjs `columnsTwice`, output probes/UNO/columns-twice.out: panes = [B.txt] only, notices = [], tabs = [A, B] (column tab gone). No bytes lost; the open the reader asked for silently never happens.
- Confidence: high
- Found by: catcher UNO, 2026-12-18

### NBR-09 · The heading transforms skip a setext heading that the Outline and the other transforms treat as a heading
- Severity: S3 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/prose.ts (`atxHeadings`), used by title-headings, sentence-headings, promote and demote in packages/core/src/transforms/clean.ts
- Repro: run Title case headings, Sentence case headings, Promote headings or Demote headings on `the setext heading here\n=======\n\ntext\n` or on `Sub\n---\n\ntext\n`
- Expected: the setext heading is changed like an ATX one (the other direction of the same fix: `x-headings`, `to-slack` and `to-plain` all read it as a heading)
- Actual: output equals input, with no notice; in a document with both forms, Demote moves the ATX headings only, so the setext ones end up above their former subsections' parents (`# A` stays `A\n===`, its `## B` becomes `### B`)
- Evidence: probes/NBR/t10.mts, t9.mts (runTransform outputs; Uppercase does change the setext text)
- Confidence: medium (it may be a chosen limit: no doc says so)
- Found by: catcher NBR, 2026-12-18

### XPL-04 · Show in columns on a Windows file opened under another letter case leaves the cursor on nothing
- Severity: S3 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:378 (`basename(row.path) === pick`), apps/desktop/src/commands/columns.ts:17
- Repro: Windows: open `d:\docs\readme.md` by a path whose case differs from the disk's (`README.md`): command line, Recent, a typed path); Mod+Shift+O
- Expected: cursor on the open file's row (docs/using-marxy.md:322-323); the rest of the app treats Windows paths as one file whatever the case (`sameFilePath`/`fileKey`, packages/core/src/index-model/paths.ts:42-71)
- Actual: the pick is the tab path's basename, matched to the listing's names with `===`, so a differing case finds no row and the cursor is on nothing
- Evidence: code reading only; I could not drive it because the memory shell lists no Windows paths in the browser build (probe probes/XPL/xpl-probe4.test.mjs: the `C:/…` columns come up `failed`). Needs the real window on Windows.
- Confidence: medium
- Found by: catcher XPL, 2026-12-18

### UNO-02 · Text typed in Source while a slow file opens over it, after "Open without saving", is replaced with no question
- Severity: S1 data loss (narrow window: the read must outlast the keystrokes)
- Domain: unsaved work, open path
- Where: apps/desktop/src/document/open-store.ts:54-61 (`typedSinceAsked`), apps/desktop/src/document/open.ts:221 (`typedBase`), apps/desktop/src/document/open-read.ts:204
- Repro: open a file A, switch to Source and type (not folded); open a slow-reading file C (a large file or a slow drive) in the same pane; answer "Open without saving"; while C is still being read, type more in A's Source
- Expected: the typing made after the answer is new unsaved work: the open stops and asks again, as it does for a clean document typed in during a read
- Actual: C lands over A and the late text is gone, no notice. `typedBase.unfolded` was true at the start of the open (the answered text), so `typedSinceAsked` skips the `sourceHasUnfoldedEdits` test; Source text never changes the store's `version`, so the other test cannot see it either. The same typing in a document that was clean at the start is caught (baseline below).
- Evidence: probe probes/UNO/p6.mjs, output probes/UNO/late-typing.out. `lateTypingAfterDiscard`: pane 0 ends on C.txt, notices empty, "LATE" gone. `lateTypingCleanBaseline`: the same typing over a clean A stays on A with the "Save and open / Open without saving" question. The read of C is delayed 2.5 s in the memory shell. Fix hint: compare the Source text's own change count (or its text) with the one at the start, not only its presence.
- Confidence: high
- Found by: catcher UNO, 2026-12-18

### UNO-03 · Comparing an earlier copy with the file, with Source typed and not folded, says "No difference"
- Severity: S2 wrong output
- Domain: unsaved work, versions
- Where: apps/desktop/src/left/panels/versions.ts:294, apps/desktop/src/line/scopes-rows.ts:447, apps/desktop/src/commands/compare.ts:263-270 (`showVersionChanges` reads `snap.buffer.bytes` and `snap.dirty` of a snapshot taken before any fold)
- Repro: open a text file, switch to Source, type a word (not folded); Versions panel (or the Line's earlier-copies rows) on an earlier copy that equals the file on disk; Compare
- Expected: a diff that includes the typed text ("against the file as it is now"), as "Show unsaved changes" gives (it folds first, compare.ts:316)
- Actual: the card says "No difference" (or a diff that leaves out the typed text) while the page shows the typed text; the unsaved text is not in the comparison and the card is told `dirty` false, so it does not open beside as an unsaved comparison either
- Evidence: probe probes/UNO/p7.mjs (output probes/UNO/version-compare.out): pane 0 Source "aaa\nTYPED0", copy "aaa\n", `showVersionChanges(store.snapshot(), copy, ...)` as versions.ts does -> notice "No difference". Code reading: the callers pass `store.snapshot()` with no `foldWholeStore` (versions.ts:294, scopes-rows.ts:445-447); `restore` in the same file folds (versions/restore.ts:24), so only Compare is missed.
- Confidence: high
- Found by: catcher UNO, 2026-12-18

### CHD-01 · In Fit, holding 1, 2 or Space answers round after round, and Ctrl+1 or Cmd+1 answers too
- Severity: S3 wrong result
- Domain: studio
- Where: apps/desktop/src/studio/fit.ts:363-392
- Repro: Studio, Fit…; hold Space (or 1 or 2) for a second; or press Ctrl+1 / Cmd+1
- Expected: a held key answers one comparison (docs/keys.md: "A held key runs its command once"); a chord with Ctrl or Cmd is not the bare answer key
- Actual: each auto-repeat answers the next round, so the eye test runs through to the summary on one held key and the answers recorded are the ones the reader never looked at; Ctrl+1 and Cmd+1 choose side 1 as the bare key does
- Evidence: probes/CHD/fit-repeat.mjs and fit-repeat2.mjs (+ .out): keydown ' ' with repeat:true moved "line spacing" to "line length" to "weight" on successive repeats; Ctrl+1 and Meta+1 moved "Comparison 1 of 3" forward. The key owner checks only `e.key` (no `e.repeat`, no ctrlKey/metaKey/altKey). Synthetic events dispatched on .marxy-studio in the browser build.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### BAK-01 · Hidden names switched on in the column page are off again after opening a file and taking Back
- Severity: S3 wrong but with a workaround
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:101 (`let showHidden = false`), :779 (`toggleHidden`)
- Repro: open `marxy:files:<a folder with a .dotfile>`; press `.` (Hidden names pressed, the dotfile listed); Enter on a file so it opens in the pane; Alt+Left
- Expected: the folder comes back as it was left, hidden names still shown (the kept view already keeps table and sort for the page)
- Actual: the page is made again with `showHidden = false`: the button is unpressed and the dotfiles are gone from the list; the reader presses `.` again after every Back, reopen of the tab or move to the other pane
- Evidence: probe probes/BAK/hidden.mjs prints `after .: pressed=true` with `.secret` listed, then after the file and Back `pressed=false` with no `.secret`. `keepView`/`viewOf` hold only `{ table, sort }`; the hidden flag is never written. Same cause as XPL-02/XPL-03 (state held only in the page), a different state.
- Confidence: high
- Found by: catcher BAK, 2026-12-18

### HTX-01 · Copy as Slack and Jira wiki put the document's hidden HTML comments into the message
- Severity: S2 wrong result
- Domain: transforms, copy-as
- Where: packages/core/src/transforms/markup.ts:56 (`SLACK.inlineHtml`, `SLACK.raw`), :99-100 (`JIRA.raw`), :161 (`htmlBlock` case)
- Repro: a file with `Visible text`, a blank line, `<!-- TODO: private note, do not share -->`, a blank line, `More <!-- inline secret --> text`; Copy as (Mod+Shift+C) > Slack, or Jira wiki; paste
- Expected: the comment is invisible in the render and in HTML, so it is left out of what is pasted (as to-html and to-plain leave it out)
- Actual: Slack gets `&lt;!-- TODO: private note, do not share --&gt;` and `More &lt;!-- inline secret --&gt; text`, which Slack shows as visible text; Jira gets `{noformat}<!-- TODO: private note -->{noformat}` as a visible block. Inline comments are dropped in Jira only. to-html prints `<p>Visible text</p><p>More  text</p>`.
- Evidence: probes/HTX/p5.mts (run with `node --experimental-strip-types`); the Dialect treats every `html` and `htmlBlock` node as shown markup, never checking for a comment
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-02 · Plain text conversion drops every word inside raw HTML blocks (details/summary, div)
- Severity: S2 wrong result
- Domain: transforms, copy-as
- Where: packages/core/src/operations/copy-plain.ts (reached by transforms/convert.ts:15 `toPlain` and copy-as.ts `copyAsFromText().plain()`)
- Repro: a file `<details><summary>Hi</summary>` / blank / `Body text` / blank / `</details>`, then `<div align="center">` / `<b>Centered</b> title` / `</div>`; Convert > Plain text, or Source selection > Copy as > Plain text
- Expected: the words the reader sees: Hi, Body text, Centered title
- Actual: `Body text` only; "Hi" and "Centered title" are gone. Inline `<img alt="pic">` also leaves a double space and no alt (`Para  and  end  x`).
- Evidence: probes/HTX/p3.mts (to-plain): output `"Body text\n\nPara  and  end  x"`; README-style `<p align="center">` titles vanish from the copy
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-03 · Copy as Jira wiki glues the words on either side of a `<br>` (and every cell line break)
- Severity: S3 wrong text
- Domain: transforms, copy-as
- Where: packages/core/src/transforms/markup.ts:98 (`JIRA.inlineHtml: () => ''`), with convert.ts `tableCell` which writes `<br>` for a line break
- Repro: `line<br>two` as a paragraph; or a table cell `x<br>y`; Copy as > Jira wiki. (Convert > "Delimited text to table" makes such cells from a spreadsheet copy.)
- Expected: a Jira line break (`\\`) or a space
- Actual: `linetwo`, and the table row `|xy|z|`. Slack gives `x y` in a table cell but `A&lt;br&gt;B` in a paragraph.
- Evidence: probes/HTX/p3.mts first two cases
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-04 · Copy as Jira wiki drops raw HTML links and pictures (badges, anchors) without a trace
- Severity: S3 wrong result
- Domain: transforms, copy-as
- Where: packages/core/src/transforms/markup.ts:98 (`JIRA.inlineHtml`), :56 (`SLACK.inlineHtml` shows the tag source instead)
- Repro: `<a href="https://x.com">site</a> <img src="p.png" alt="pic">`; Copy as > Jira wiki / Slack
- Expected: a link `[site|https://x.com]` and a picture or its alt, as the Markdown forms get
- Actual: Jira: `site ` (link and picture gone, no alt); Slack: the tags as escaped literal text (`&lt;a href=...`). x-links also leaves `<a href>` out of its list (probes/HTX/p4.mts).
- Evidence: probes/HTX/p3.mts third case, p4.mts first case
- Confidence: medium (the code comment says it is by design; the docs promise to check)
- Found by: catcher HTX, 2026-12-18

### HTX-05 · Smart punctuation rewrites link destinations, autolinks and comments (a dash between digits, `...`)
- Severity: S2 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/clean.ts:262-268 (`smartPunct` through `mapInline`, which does not step around link destinations or autolinks)
- Repro: `[r](report_2020-2021.pdf) <http://x.com/a...b> ![i](img_1-2.png "t")`; Clean > Smart punctuation
- Expected: destinations unchanged (only prose and the title change)
- Actual: `[r](report_2020–2021.pdf) <http://x.com/a…b> ![i](img_1–2.png “t”)`: the file and URL are now different names; `<!-- see 1-2 -->` becomes `1–2`. This is not NBR-06 (quotes inside tags): it is the dash and ellipsis rules, in link destinations and autolinks, which `case.ts` guards with `LOCATOR` and smartPunct does not.
- Evidence: probes/HTX/p1.mts cases 1-2
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-06 · Straight punctuation rewrites link destinations and autolinks (en dash, ellipsis, curly quotes in a URL)
- Severity: S2 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/clean.ts:276-282 (`straightPunct`)
- Repro: `[W](https://en.wikipedia.org/wiki/Foo–Bar) <https://x.com/a…b>`; Clean > Straight punctuation
- Expected: the destinations are kept (an en dash in a Wikipedia title is part of the address)
- Actual: `Foo-Bar` and `a...b`: the links point at pages that do not exist
- Evidence: probes/HTX/p1.mts case 3
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-07 · Title case and Sentence case on headings turn `&amp;` into `&Amp;` and change the `{#id}` of a heading
- Severity: S2 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/case.ts:48 (`KEEP` has no `&`/`;`/`{#`), :87-95 (`headingText`)
- Repro: `# fish &amp; chips &nbsp;and &copy; stuff {#my-id}` then Title case headings; and `# Setup Guide {#Setup}` with `[x](#Setup)` then Sentence case headings
- Expected: entities and the id stay as written
- Actual: `# Fish &Amp; Chips &Nbsp;and &Copy; Stuff {#My-id}` (the page shows literal `&Amp;`; the id is `My-id`); and `# Setup guide {#setup}` while the link still says `#Setup`. NBR-03 and NBR-04 are Uppercase/Lowercase, NBR-09 is setext; this is the two heading transforms on ATX headings.
- Evidence: probes/HTX/p6.mts
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-08 · Collapse blank lines squeezes the blank lines inside a raw `<pre>` block
- Severity: S3 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/clean.ts:150-165 (`collapseBlank` over `mapProseWithTail`; an HTML block is not a protected span)
- Repro: `<pre>`, `a`, three blank lines, `b`, `</pre>`; Clean > Collapse blank lines
- Expected: the preformatted text keeps its lines
- Actual: `<pre>\na\n\nb   \n</pre>`: two of the blank lines in the reader's `<pre>` are gone
- Evidence: probes/HTX/p1.mts case 4
- Confidence: medium
- Found by: catcher HTX, 2026-12-18

### HTX-09 · Strip bold, Strip citations and Strip emoji edit link destinations and HTML attributes
- Severity: S3 wrong result
- Domain: transforms
- Where: packages/core/src/transforms/clean.ts:22-28 (`stripEmoji`), :74-96 (`stripCitations` markers), :113-120 (`stripBold`), all through `mapInline`
- Repro: `[a](http://x.com/a**b**c) <a title="**x**">k</a>` Strip bold; `<a href="x[1]">k</a> ![alt[1]](u)` Strip citations; `# T {#🚀-x}` and `[a](http://x/🚀)` Strip emoji
- Expected: destinations, attributes and ids are not prose
- Actual: `[a](http://x.com/abc) <a title="x">`; `<a href="x">`; `{#-x}` and `http://x/` (the heading and the link no longer match their targets)
- Evidence: probes/HTX/p1.mts cases 5, 6, 14
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### HTX-10 · Copy as "Quote with source" writes a source link that breaks on `#`, `%`, `<T>` in the file path or title
- Severity: S3 wrong result
- Domain: copy-as
- Where: packages/core/src/operations/copy-as.ts:86-87 (`destination`, `label`)
- Repro: file `/docs/C# notes 100%.md` with first heading `Array<T> generics`; Copy as > Quote with source
- Expected: a working link whose label reads as the title
- Actual: `[C# & ...](/docs/C#%20notes%20100%.md)`: `#` starts a fragment, a bare `%` is not an escape; a heading `&lt;div&gt;` gives the label `<div> and code`, a raw HTML tag that swallows the label. `label` escapes only `[ ] \`, not `<`, `&`, `*`, `_` or a backtick.
- Evidence: probes/HTX/p3.mts last three cases
- Confidence: high
- Found by: catcher HTX, 2026-12-18

### BAK-02 · Clicking to another tab and back sends a column page to the folder it was opened at, and its tab names that folder all along
- Severity: S2 wrong result
- Domain: explorer, tabs
- Where: apps/desktop/src/explorer/page.ts:79-84 (the folder is the address given at mount; `sync`, `choose` never tell the tab), apps/desktop/src/viewers/app-pages.ts:79 (a page is made again from `appPageSubject(path)` each time its viewer is made)
- Repro: open `marxy:files:/demo` (Mod+Shift+O on a file, or Places); in columns (not the table) press Down three times and Right twice so the columns reach `/demo/data`; click another file's tab; click the columns tab again
- Expected: the columns stand where they were left, or at least the tab's name says the folder the page shows
- Actual: while on the page its crumbs read `This computer > / > demo > data` but the tab and window title stay `demo`; after the other tab and back the page is `demo` again with the deeper columns gone
- Evidence: probe probes/BAK/cols-switch.mjs prints `deeper: crumbs=...›demo›data cols=4 title=demo — Marxy` then, after opening a file and the same address again, `crumbs=This computer›/›demo cols=3`. Adds to XPL-03 (same cause: the folder lives only in the page) but a different place: the column view, not the table, and a tab click, not Back; the same loss meets a move of the tab to the other pane, a split and unsplit, which remake the viewer from the address.
- Confidence: high
- Found by: catcher BAK, 2026-12-18

### BAK-03 · Closing the left pane (or showing the tab in the other pane) drops everything the tab kept: image zoom, loaded network images, a chosen mail part, a data tree's root
- Severity: S3 wrong but with a workaround
- Domain: viewers, tabs
- Where: apps/desktop/src/viewers/tab-state.ts:66 (`const key = \`${pane.slot}:${tab.id}\``), :48-59 (a tab the pane's slot did not show gets `fresh()`)
- Repro: two panes: a note on the left, `fixtures/demo/images/boat-ribs.jpg` on the right; focus the image, press `=` three times (300 %); close the left pane (Close pane, or Close on its only tab)
- Expected: the image tab keeps its zoom; the page says its network images, mail part and header choice are kept "until its tab closes"
- Actual: the surviving pane is now slot 0, so its state key is `0:<id>` and not `1:<id>`: a new empty state, zoom back to fit. The same happens to an HTML page's or message's loaded remote images (the reader is shown the offer again and the images fetch again), the mail part chosen (html or text), "all headers", the card shown in place of an image, and Draw from here on a data tree; and when the tab is shown in the other pane ("Show in the other pane") or the split is made the other way round.
- Evidence: probe probes/BAK/unsplit-zoom.mjs prints `zoomed: zoomText=300 %` with the image in slot 1, then `left pane closed: zoomText=100 %` with `0:boat-ribs.jpg`. Cause by code reading: the state is `byTab` keyed by slot plus tab id, and `WindowTabs.paneClosed` moves the right pane's history to slot 0 without re-keying it (frame/window-tabs.ts:276-281). html-page.ts:57 / remote-images.ts promise the loaded images stay "for this page until its tab closes". Not driven: remote images and mail part (the code path is the same `tabState`).
- Confidence: high
- Found by: catcher BAK, 2026-12-18

### CHD-02 · In the columns page a held "." (or v, Space, c) flickers hidden files or the table on and off
- Severity: S3 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:798-860
- Repro: open any folder in columns; with a column focused, hold "." (also v, Space, c, +, o)
- Expected: a held key runs its command once (docs/keys.md); the column page's toggles run once per press
- Actual: every auto-repeat flips the toggle again; where the key is released decides the state, and a held "v" swaps columns and table repeatedly
- Evidence: probes/CHD/explorer-keys.mjs (+ .out): keydown "." with repeat:true flipped "Show or hide hidden names" aria-pressed false to true to false on two successive repeats. The handler tests ctrl/meta/alt/isComposing but never `e.repeat`.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### CHD-03 · The columns page's "~" (compare beside) does nothing on German, French, Spanish and Italian layouts
- Severity: S3 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:798 (guard) and :850 (case '~')
- Repro: on a layout where ~ is AltGr+key (German AltGr++, Spanish, Italian, Portuguese ABNT varies), focus a file in the columns, press ~
- Expected: docs/using-marxy.md lists `~` as "compare this file with disk, an earlier copy or another file"; the reader gets Compare beside
- Actual: the browser reports AltGr as ctrlKey+altKey, and the handler returns at `e.ctrlKey || e.metaKey || e.altKey` before the switch, so the key is not heard (same for any AltGr character: `@` and `\` would be too). On a US layout it works.
- Evidence: probes/CHD/explorer-keys.mjs (+ .out): keydown {key:'~', shiftKey:true} returns defaultPrevented true; keydown {key:'~', ctrlKey:true, altKey:true} returns false. Same shape as KEY-05's AltGr, at a different site.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### CHD-04 · Holding d on the Tray page removes piece after piece
- Severity: S2 data loss
- Domain: tray
- Where: apps/desktop/src/tray/page.ts:136-138
- Repro: collect five pieces (with notes if you like); open the Tray page; focus a piece row; hold d
- Expected: one piece is removed per press (docs/keys.md: a held key runs its command once)
- Actual: `dropPiece(i)` then focus moves to the row now at i, so each auto-repeat removes the next piece; a held d empties the tray from that row down, with the notes typed on them. No undo is offered.
- Evidence: probes/CHD/tray-d-repeat.test.mjs (+ .out): 5 pieces, 3 keydown "d" events with repeat:true on the focused row, 2 pieces left. The handler checks ctrlKey/metaKey/altKey but not `e.repeat`. Same shape in the panels' verb rows (left/frame.ts onKey runs any verb key, e.g. Versions "d" delete copy, Places "d" remove, with no repeat check); the Notes panel's "d" removed only one in the same probe.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### BAK-04 · An HTML page read halfway, then looked at in Source and returned to, is back at the top, and stays there after a tab switch
- Severity: S3 wrong but with a workaround
- Domain: viewers, position
- Where: apps/desktop/src/viewers/page-place.ts:9 and :72-76 (`stored(length, SCROLL_STAMP)` returns nothing once the one place kept for the path is Source's), apps/desktop/src/position/reading-persistence.ts:116,147 (Source's moves are noted under the same path)
- Repro: plant or open a tall `.html` (200 paragraphs); scroll the page to about 3000 px; Mod+E to Source; move in Source (Ctrl+End, Ctrl+Home, PageDown twice); Mod+E to Read
- Expected: the page is where it was left (the page keeps its place across Back, tab clicks and launches, the viewer says)
- Actual: Read comes back at 0; the zero is then noted as the place, so a click to another tab and back, Back, or a restart finds it at the top too. Without moving in Source, the toggle keeps 3000 (control run)
- Evidence: probes/BAK/html-source.mjs prints `scrolled read: html=3000/7028`, then `back in read after source visit: html=0/7028` and `after another tab and back: html=0/7028`; probes/BAK/html-source-control.mjs (no keys in Source) prints 3000 three times. The one entry per path in positions.json is overwritten by the Source's position, whose stamp is not `scroll`, so the page's fraction is refused. Not the file-page places of hunt 08 PLC/NBE: this is the page-place fraction for an HTML file or message.
- Confidence: high
- Found by: catcher BAK, 2026-12-18

### CHD-05 · Holding Delete on a focused tab closes tab after tab
- Severity: S3 wrong result
- Domain: frame
- Where: apps/desktop/src/frame/tab-row.ts:648-669 (the Delete branch); same file's Enter/Space branch ignores Ctrl, Alt, Meta too
- Repro: open five files; Tab to the tab row; hold Delete
- Expected: one tab closes per press; a held key runs once
- Actual: each auto-repeat closes the tab and focus moves to the next, so a held Delete closes the whole row (clean tabs close with no question)
- Evidence: probes/CHD/tab-delete-repeat.mjs (+ .out): 5 tabs, 3 keydown Delete with repeat:true, 2 tabs left. No `e.repeat` check.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### SNP-01 · Copy release notes in Source copies the old newest release, not the one just typed
- Severity: S3 wrong result
- Domain: kinds (changelog)
- Where: apps/desktop/src/commands/kind-tools.ts:50-58 (`focusedChangelog` reads `snapshot()` with no fold), :123-131 (`copyReleaseNotes`), :140-145 (`when: hasRelease`, not limited to Read)
- Repro: open a CHANGELOG.md holding "## 1.0.0"; switch to Source; type a new "## 2.0.0" section above it; run "Copy release notes" from the palette
- Expected: the notes of 2.0.0 (the newest version the editor shows), or the text folded first
- Actual: the clipboard gets the 1.0.0 section and the notice says "the newest version"; the typed 2.0.0 is not looked at
- Evidence: probe probes/SNP/kind.mjs (output probes/SNP/kind.out): mode source, unfolded edits true, command offered, copied "## 1.0.0\n\n- first\n" while the editor holds the 2.0.0 section above it. The command has no `foldWholeStore`/`foldSource` and no check for Source (compare `table-lens.ts:90`, `export.ts:319`).
- Confidence: high
- Found by: catcher SNP, 2026-12-18

### SNP-02 · Copy commands and Copy output on a terminal session in Source leave out the typed commands
- Severity: S3 wrong result
- Domain: kinds (terminal)
- Where: apps/desktop/src/commands/kind-tools.ts:14-20 (`focusedTerminal` takes `store.snapshot().buffer.text`), :42-50 (`copyOf`), :172-185 (`when: canCopy`, offered in Source)
- Repro: open a .session file with two prompt lines; switch to Source; type a third prompt line "sam@eris ~ % echo typed" and its output at the top; run "Copy commands" (or "Copy output")
- Expected: the typed command is among the copied commands (or the typing is folded in first)
- Actual: only the two saved commands are copied ("git status\nls"); the typed command is missing; no notice that Source holds text not yet in the file
- Evidence: probe probes/SNP/kind.mjs (probes/SNP/kind.out): source mode, unfolded edits true, copied "git status\nls" while the editor has three commands. Same cause as SNP-01, a different command pair.
- Confidence: high
- Found by: catcher SNP, 2026-12-18

### CHD-06 · The verb menu's own Enter and Space ignore a held key and any modifier, so the Enter that opened it also runs its first row
- Severity: S3 wrong result
- Domain: selection
- Where: apps/desktop/src/selection/verb-menu.ts:297-306 (the `Enter` / `' '` case of `onKey`)
- Repro: Read a file with a code block; click the block; press Enter and keep it down past the auto-repeat delay (about half a second)
- Expected: the menu opens and waits (a held key runs once; the dispatcher already drops the repeat of the opening Enter)
- Actual: the capture-phase `onKey` on window hears the next auto-repeat Enter, which runs the highlighted first row ("Copy code"): the menu closes at once and the part is copied, or whichever verb is first runs (it may be Edit or Collect for other parts). The same handler also runs a row on Ctrl+Enter, Alt+Enter, Cmd+Space, since no modifier is read.
- Evidence: probes/CHD/verbmenu-repeat.mjs (+ .out): after Enter the menu lists 10 rows; one keydown Enter with repeat:true later the menu is gone and the notice reads "Copied code". Synthetic event on window in the browser build.
- Confidence: high
- Found by: catcher CHD, 2026-12-18

### CHD-07 · Holding Mod+. in the Line pins and unpins the same file on every auto-repeat
- Severity: S3 wrong result
- Domain: line
- Where: apps/desktop/src/palette/view.ts:1892-1915
- Repro: Mod+K, type a word that finds a file, hold Ctrl+. (Cmd+. on a Mac)
- Expected: one pin per press (a held key runs once)
- Actual: no `event.repeat` check; `togglePin` runs on each repeat, so the pin ends on or off by when the key is let go. The handler also ignores Shift and Alt, so Mod+Shift+. and Mod+Alt+. pin too, while Mod+. is the only chord the scope footer (`line/scopes.ts:60`) promises.
- Evidence: code reading only (not probed: reaching the content phase with hits was out of budget); the same missing check was proved at CHD-02, CHD-04, CHD-05.
- Confidence: medium
- Found by: catcher CHD, 2026-12-18

### CHD-08 · The side panels' "~" (compare) in Versions and Places is not heard on a layout where ~ is AltGr
- Severity: S3 wrong result
- Domain: left
- Where: apps/desktop/src/left/frame.ts:559-561 (`e.ctrlKey` and `e.altKey` return), verbs at left/panels/versions.ts:320 and left/panels/places.ts:318-320
- Repro: German, Spanish or Italian layout; open Versions (or Places with two files ticked); put the cursor on a row; press ~ (AltGr plus its key)
- Expected: Compare, as the row's own hint ("~ compare") and docs/using-marxy.md say
- Actual: AltGr arrives as ctrlKey+altKey; `onKey` returns before looking up the verb, so nothing happens. Same cause as CHD-03, in the panel owner instead of the columns page; any AltGr verb key would fail the same way.
- Evidence: code reading: `if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.isComposing) return;` precedes `verbsOf(row).find((x) => x[0] === k)`; CHD-03's probe shows the event shape.
- Confidence: medium
- Found by: catcher CHD, 2026-12-18

### SNP-03 · The Line's "Go to line N" in Source counts the saved file's lines, so with typed text it lands on the wrong line and refuses lines the editor has
- Severity: S3 wrong result
- Domain: line
- Where: apps/desktop/src/line/go.ts:18-22 (`paneText` reads `store.snapshot().buffer.bytes`), :109-120 (`landAtLine`), :72-82 (`landAt` then `jumpToSource(byte)` with a store byte in a Source editor); apps/desktop/src/line/scopes-rows.ts:164-170 (`gotoRows` takes `n` and the preview from the same bytes), :110, :227 (heading and other rows)
- Repro: open a 10-line .txt; Source; type four lines at the top (editor now has 14 lines plus the end); Line (Mod+K), ":5", Enter
- Expected: the caret on line 5 of what the editor shows; ":14" accepted
- Actual: the caret lands on editor line 4 (store byte 24 is not editor offset 24 once text is typed above); ":14" answers "A line from 1 to 10"; the preview shows the saved file's line. Nothing is folded, so the next key edits the wrong line.
- Evidence: probe probes/SNP/line.mjs (output probes/SNP/line.out): after typing "typed a/b/c/row 0" above the file, `landAtLine(5)` in Source leaves the caret on "row 0" (editor line 4) with unfolded edits still true. Heading rows (scopes-rows.ts:94-110) feed `landAt(start)` the same way. Note that Outline's `goByte` is fine: `open(path,{at})` leaves Source and folds first (probe probes/SNP/go.mjs).
- Confidence: high
- Found by: catcher SNP, 2026-12-18

### SNP-04 · "Read as" another way, with Source typed and not folded, does nothing and says nothing, yet the choice is kept
- Severity: S3 wrong state
- Domain: read-as
- Where: apps/desktop/src/read-as/ladder.ts:149-173 (`readAs`: `setBytesChosen` / `setArchiveChosen` before `reopen`), apps/desktop/src/read-as/reopen.ts:8-16 (`open(path,{reread:true})`), apps/desktop/src/document/open.ts:353 (an open of the current path with unsaved changes returns with no notice); the `dirty`-only guard at `read-as/show-rendered.ts:33` is B89's, this is its sibling
- Repro: open a .txt; Source; type a line; Line (Mod+K), "As", choose the bytes reading (or Metadata's Reading card)
- Expected: a notice that Source holds text not yet in the file (as `showRendered` gives for dirty), or the typing folded first; no choice recorded
- Actual: the pane stays as it was, no notice; `bytesChosen('/r/A.txt')` is now true, so the Reading card and the next open of the file use bytes though the page never changed
- Evidence: probe probes/SNP/readas.mjs (output probes/SNP/readas.out): editor "TYPED\naaa\nbbb\n", store "aaa\nbbb\n", unfolded true, notices empty, `chosen:true`.
- Confidence: medium
- Found by: catcher SNP, 2026-12-18

### SNP-05 · The Clip panel's "Copy the text as written", its byte count and its section copies leave out text typed in Source
- Severity: S3 wrong result
- Domain: frame (Clip branch)
- Where: apps/desktop/src/frame/branches/clip.ts:78-81 ("This file": `store.snapshot().buffer`, `bytes.text`, `bytes.bytes.length`), :31-41 (`sectionHere`: the section text and the heading found from the store's parse at the pane's position), :63-85 (rows built from it); the same panel's section "The whole file" is headed "as Source holds it" (:51) and its rows run `copy-as.*`, which read the editor
- Repro: open a Markdown file; Source; type a paragraph at the end; open the Clip panel; "Copy the text as written"
- Expected: the file as Source shows it, with its byte count (the panel says Source's text is what the first group copies), or a note that typed text is not in yet
- Actual: the clipboard gets the saved text without the typed paragraph and the row says "44 bytes", the saved size; "Copy it as Markdown", "Copy its code blocks" and "Copy its links" for This section also read the store, and pick the section from the pane's Source position against the store's headings
- Evidence: probe probes/SNP/clip.mjs (output probes/SNP/clip.out): unfolded true, labels "as Source holds it" / "44 bytes", copied text lacks "typed paragraph" which the editor holds. No fold in clip.ts (`rg foldWholeStore` finds none). The Source-position-versus-store-heading half of `sectionHere` was not probed.
- Confidence: high
- Found by: catcher SNP, 2026-12-18

### STL-01 · Hiding hidden names with the cursor on a hidden folder leaves that folder's column open and the cursor on nothing
- Severity: S3 wrong result
- Domain: explorer
- Where: apps/desktop/src/explorer/page.ts:779-790, apps/desktop/src/explorer/page.ts:337
- Repro: plant /demo/h/.hid/inner.txt, a.txt, b.txt; open marxy:files:/demo/h; press `.` (hidden names on); focus the h column, ArrowDown onto `.hid` (a column for it opens); press `.` again
- Expected: the rows are rebuilt without hidden names, so the cursor moves to a row that is still listed (or the column for the hidden folder closes), as the page does for any other change of what the cursor rests on
- Actual: `h` lists only a.txt, b.txt with no cursor row, while the `.hid` column stays open to its right listing inner.txt; Enter or an arrow key on the h column acts on nothing (`rowUnder` is undefined) or jumps to the first row (ArrowDown/Right `step(0)`). `toggleHidden` rebuilds `c.base`/`c.rows` and repaints but never checks that each column's `cursor` key is still in the new rows nor syncs the later columns
- Evidence: probe probes/STL/hide.mjs (Edge, Windows): after the second `.` the h column has no `*` row and the `.hid[inner.txt]` column is still there; ArrowRight then selects a.txt and drops the column. Output was printed to the console (4 state lines)
- Confidence: high
- Found by: catcher STL, 2026-12-18

### STL-02 · In Kits, "-" on a button whose rule sits above a switched-off kit does not take the rule away; it stacks a second one
- Severity: S3 wrong result
- Domain: kits
- Where: apps/desktop/src/kits/arrange.ts:68-76, apps/desktop/src/frame/branches/kits.ts:343
- Repro: Kits where the rail is `[A, -, H, B]` and H is a kit switched off (it keeps its place in the order but draws no button, which `moveKit`/`toggleOnRail` document); select B and press `-`; press `-` again
- Expected: the rule drawn above B goes (the doc comment says "A rule above `id`, or none if it has one"), and B has none
- Actual: `toggleRule` looks only at `order[at - 1]`, which is the switched-off H, not the rule, so it inserts a second rule: `[A, -, H, -, B]`. `ruleAbove` still draws one rule, so nothing changes on the rail, and the second `-` removes the extra one again. The reader can never get rid of that rule from B while H is off; config.toml's `rail` is rewritten each time with the extra `"-"`. The same blind spot makes the rule dragged/moved with a kit switched off behave as if absent
- Evidence: probe probes/STL/rule.mjs (output probes/STL/rule.out): `ruleAbove(B)` true; after toggleRule `["A","-","H","-","B"]` true; after the second `["A","-","H","B"]` true. Calls the real `toggleRule`/`ruleAbove` with shown = not H. The UI path is `case '-'` in kits.ts, which calls it with no other check
- Confidence: high
- Found by: catcher STL, 2026-12-18

### BRW-01 · Add as a place on a typed path in another case or with a trailing dot adds the folder twice and gets past the "Marxy's own folder" and "whole drive" guards
- Severity: S2 wrong result
- Domain: explorer, places
- Where: apps/desktop/src/explorer/goto.ts:60-64 (the typed spelling is kept; `mark`'s canonical answer is dropped), apps/desktop/src/commands/collection.ts:45-56, packages/core/src/index-model/collection.ts:234
- Repro: Windows. Go to folder, type `C:\Users\<you>\AppData\Roaming\marxy` (or `...\Marxy.`, or the parent `c:\users\<you>\appdata\roaming`), Enter (the shell opens it: the volume ignores case, trailing dots and spaces), then press +. Or add a place, then go to it again spelled `C:/Users/me/notes` and press +
- Expected: the second spelling is the same folder: "already a place"; Marxy's own config and data folder (and any folder holding them) is refused as the guide says
- Actual: `addRoot` compares the typed text byte for byte. `own.some(d => d === root || d.startsWith(root + '/'))` misses a differently cased or dotted spelling, so Marxy's own state folder (trust, positions, snapshots) is added as a place and indexed; `appendRoot`'s `r.path === normalized` adds the same folder as a second `[[root]]` (two places, indexed twice)
- Evidence: probes/BRW/places-case.mjs (output probes/BRW/places-case.out) runs the real `appendRoot` (three roots written for `Notes`, `notes`, `Notes.`) and the guard's own comparison (`marxy`, `Marxy.` and `c:/users/me/appdata/roaming` print ADDED). Rust accepts all three spellings: `std::fs::canonicalize("C:/Users.")` gives `\\?\C:\Users` (checked on this machine). `goto.ts` `reach()` returns `{ folder: path }` with the typed text though `files.mark` returns the canonical path (shell/tauri.ts:567)
- Confidence: high for the compare, medium for the whole path (not driven in the real window)
- Found by: catcher BRW, 2026-12-18

### BRW-02 · Go to folder with `C://` or `C:\\` is refused with "C: is not a folder" though the guide allows a trailing separator and `C:/` works
- Severity: S3 minor
- Domain: explorer, Go to folder
- Where: apps/desktop/src/explorer/model.ts:253-272 with `plainPath` (:41-44)
- Repro: Go to folder, type `C://` (or `C:\\`, `C:\\\`), Enter
- Expected: the root of C: (as `C:/` and `C:\` give), or at least the guide's refusal for a drive without its separator
- Actual: the check at line 260 sees a separator, so it passes; `plainPath` then strips every trailing slash from `C://` (its root test only matches a single `C:/`) and the path becomes `C:`, a drive without its separator, which the guide refuses and Windows would read as the current folder on C. Rust's `absolute` refuses it, and the reader gets "C: is not a folder" (`parentOf('C:')` is null)
- Evidence: probes/BRW/rt2.mjs prints `"C://" -> {"kind":"path","path":"C:"}` (readtyped.out shows `C:/` gives `C:/`). The shell's refusal is the only thing between `C:` and a read
- Confidence: high
- Found by: catcher BRW, 2026-12-18

### NBE-01 · After moving a section, a note on a repeated first line (a code fence, "- todo", "---") stays at the old place and now sits on the other section
- Severity: S2 wrong output
- Domain: notes
- Where: apps/desktop/src/notes/anchor.ts:99 (`nearestKey` in `followOne`), apps/desktop/src/notes/store.ts:166
- Repro: a file `# A / ``` / code a / ``` / # B / ``` / code b / ````; put a note on A's code fence (line 2); in the Outline move section A below B (or Alt+Down on the part). Open Notes: the note is still on line 2, which is now B's fence; the part it was written about is at line 6.
- Expected: the note goes with its part (as a note on a heading does, #950), to line 6
- Actual: the note stays on line 2, on the first line that reads like its key and is nearest the old place
- Evidence: probe probes/NBE/notes-dup.mjs: `followLines` gives [1,4] where [5,8] is right, for a fence note and for a "- todo" item note, with a section swapped. `followOne` takes the nearest line of the changed range with the same key to the OLD line (`nearestKey(after, n.key, c.head, c.newEnd, n.l0, taken)`), so a part whose first line repeats elsewhere in the moved run matches the twin that now stands where it was. The fix for #950 is proved only with unique first lines.
- Confidence: high
- Found by: catcher NBE, 2026-12-18

### BRW-03 · A column page opened on a link or junction inside a place has its pictures served from where the link leads, outside every place
- Severity: S3 minor
- Domain: explorer, scope
- Where: apps/desktop/src/explorer/page.ts:361-365, apps/desktop/src/kits/context.ts:108-115 and :146-150, apps/desktop-src-tauri/src/commands/fs.rs:322-330 (no scope check), apps/desktop/src-tauri/src/scope/served.rs:108-118
- Repro: Windows or macOS. Inside a place (say Documents) make a junction or symlink `out` to a folder outside every place (say `~/Secret`, holding images). In the explorer go into `Documents/out` (a link row opens as a folder; or type the path)
- Expected: the guide's rule for browsed folders, "a link in the folder is judged where it leads": the target is outside the places, so its pictures are read on rest a file at a time and no folder is served to documents
- Actual: `inPlace` compares the typed/clicked spelling `Documents/out` with the place as text, so the column counts as in a place and `allowPictures` calls `allow_asset_scope`. That command checks no scope (the page is trusted) and `served::open_folder` canonicalises the path and records the link's target `~/Secret` as a served folder, recursively: every file under it is then servable to a document through `marxy-file://` for the session, though the reader never put it in a place
- Evidence: by reading the code only. The probe (probes/BRW/served-link.test.mjs, .out) could not show it: the memory shell does not list a folder through a link and the pictures did not reach `allowPictures` in the plain-folder variant either, so the real window is needed (`check:tauri`) to see `allow_asset_scope` get the link path
- Confidence: medium
- Found by: catcher BRW, 2026-12-18

### BRW-04 · "~" (compare beside) on a file kept online in the columns downloads and reads it whole, with no word that it is kept online
- Severity: S3 minor
- Domain: explorer, browsed folders
- Where: apps/desktop/src/explorer/page.ts:854-858, apps/desktop/src/kits/context-folder.ts:42-53, apps/desktop/src/commands/compare.ts:164-183
- Repro: a folder in OneDrive (Windows) or iCloud (macOS) whose file `big.docx` or `notes.md` is kept online (its row says "kept online", the glance says "not read here"). In the columns put the cursor on it, with a file open in the pane beside; press ~
- Expected: the rule the explorer keeps everywhere else (glance, pictures, `read_rest`): a file kept online is not touched on rest; at least a notice that comparing fetches it
- Actual: `~` does not look at `entry.onlineOnly`. `compareTwoFiles` calls `markOpened(from)` (which puts the file in the opened set) and `bytesOf` reads it with `readFile` (up to 256 MB), the ordinary read that recalls the placeholder. The reader sees a diff or "Could not read both files", never a word about the download
- Evidence: code reading. `page.ts:242` and `:606` carry `onlineOnly` to the pictures and the glance, but the `'~'` case at :855-856 passes only `r.path`. Probe probes/BRW/compare-online.test.mjs (memory shell with `keepOnline`) did not get as far as the compare: the split beside moved the column page away, so the readFile after "~" was not observed; the listing did flag the file `onlineOnly`
- Confidence: medium
- Found by: catcher BRW, 2026-12-18

### NBE-02 · An RTF document, and every Word, OpenDocument and deck page, opens at the top again after being left; the place #977 keeps for HTML and mail is not kept for them
- Severity: S3 wrong output
- Domain: position
- Where: apps/desktop/src/viewers/index.ts:95-101 (the office branch passes `place` but not `remember`), apps/desktop/src/viewers/office.ts:149,174,380 (reads `o.place` only, never `remember`), apps/desktop/src/document/open-read.ts:204 (an RTF is made with `remember: viewerMemory(...)`, which the office branch drops)
- Repro: open a long `.rtf` (600 paragraphs; a `.docx` takes the same branch); scroll to the middle; open another file; open the RTF again (or Back, or relaunch)
- Expected: the page comes back where it was left, as an HTML file or a message does (docs promise "a page that scrolls keeps its place", #977)
- Actual: the page is at the top (share 0)
- Evidence: probe probes/NBE/rtf-place.test.mjs (a copy of test/page-place.test.mjs with an RTF); output probes/NBE/rtf-place.out: "scrolled to 0.49998", "after return 0". `createOfficeViewer` takes only `place` (the carried place of a watch reload), so `positions.json` is neither read nor written for it. The HTML and mail branches pass `remember` and use `createPagePlace`; the office branch is the neighbour the fix missed. Not driven for .docx (no way to plant one in the memory shell); same code path.
- Confidence: high (RTF), medium (docx, odt, pptx)
- Found by: catcher NBE, 2026-12-18

### NBE-03 · A damaged layout.json, frame.json, trust.json or kinds.json is set aside, or its write refused, with no word in the app; only notes, history, positions and readings say so
- Severity: S3 wrong output
- Domain: state files
- Where: packages/core/src/layout/persistence.ts:50-66 and :80 (`flush` catch), packages/core/src/layout/frame-storage.ts:204-206, apps/desktop/src/frame/state.ts:107-129 (a failed open or write goes to `console.warn`), apps/desktop/src/trust/trust.ts:199-203, apps/desktop/src/commands/kind.ts:53-56
- Repro: put `{not json` in layout.json (or frame.json, trust.json) in the data folder; start Marxy. Or make the data folder refuse writes and change the layout.
- Expected: docs/data-on-disk.md line 61: "A state file set aside, or a write the folder refuses, is said once as an error notice in the app"; the reader is told their layout (or every HTML grant) was set aside and where the copy is
- Actual: the file is copied to `.bad-<ms>` and replaced by a fresh one (or, with a refusing folder, the layout/frame is dropped for the session) and nothing is said; the window comes up with the default arrangement, and trusted HTML pages are untrusted again, with no explanation. The #952/#984 fixes moved only the four files that call `setAsideAndRestart` / `writeStateFile` (`position/state-file.ts`); the other four state files keep their own copy of the set-aside code and never call the reporter. The #952 commit says so ("were not moved to the shared module"), but the doc line is written for all state files.
- Evidence: code reading alone: grep of `setAsideAndRestart|writeStateFile` finds only notes/store.ts, palette/history.ts, position/persistence.ts, reading/part-choices.ts; the four others use their own `quarantinePathFor` + `writeFileAtomic` and report nothing (kinds.json says it only when the reader runs Show as). Also a different cause for layout and frame: an open that fails because the copy was refused is cached (`file ??=` in frame/state.ts:110; `layout ??=` in reading-persistence.ts:288) so nothing is retried at the next change, as the doc promises ("tried again at the next change").
- Confidence: medium
- Found by: catcher NBE, 2026-12-18

### LND-01 · At launch, a scroll made while the stored place is still being read is undone when the place lands
- Severity: S3 wrong result
- Domain: position
- Where: apps/desktop/src/document/open-finish.ts:65-71 and :23-41 (`restorePersistedPosition`), apps/desktop/src/view/rendered-view.ts:3150 (`landedSinceOpen`), :1794 (`landOn`)
- Repro: a 1.4 MB-plus Markdown file with a place stored far down it in positions.json; launch Marxy on it; as soon as the first screens show, scroll down one screen
- Expected: the reader's scroll is the newest request; the page stays where they put it (as a link followed at once already does)
- Actual: about one second later (for a 3 MB page, the time `ensureLoaded` and `view.typeset()` take) the page jumps to the stored place, 30 screens away, and the scroll is lost
- Evidence: probe probes/LND/launch-scroll.test.mjs (WebKit): scroll to 700 at 7595 ms with scrollTop 0 before it; the log shows the next scroll event at 8644 ms with scrollTop 767866, the stored byte 1441144 (and it stays there). `restorePersistedPosition` guards only `view.landedSinceOpen()`, which counts `landOn` calls (`landings`), never the reader's own scroll, and nothing listens for a scroll before `landOn` runs `listenForReaderScroll`
- Confidence: medium (programmatic `scrollTop` stood in for a wheel; a wheel takes the same path, since the view hears no scroll before the landing)
- Found by: catcher LND, 2026-12-18
