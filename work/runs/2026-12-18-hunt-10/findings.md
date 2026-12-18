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
