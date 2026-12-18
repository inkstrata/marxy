# Hunt 10 verification

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### KEY-01 verdict
- Verdict: CONFIRMED
- Proof: probes/KEY/all.verify.mjs (output all.verify.out), Edge on Windows: the Line row for Next tab shows "Ctrl+Tab" (and "Key Ctrl+Tab" in its detail) beside "g t"; a Ctrl+Tab keydown leaves the tabs unchanged (false,true before and after). chordMatches returns false for `Ctrl` specs off a Mac (commands.ts:177). docs/keys.md:111 says Ctrl+Tab is "on macOS" only, so the row is wrong off a Mac. Not in work/todo.md.
- Severity: S3 (agrees)
- Fix hint: a platform split on `tab.next`/`tab.previous` keys, or shownChord/keyLabel hiding a Mac-only `Ctrl` spec off a Mac; test: the Line's rows off a Mac show no Ctrl+Tab.
- Checked by: verifier KEY, 2026-12-18

### KEY-02 verdict
- Verdict: CONFIRMED
- Proof: probes/KEY/all.verify.mjs: five Ctrl+Shift+P keydowns, the 2nd onward with repeat:true, give Line open true,false,true,false,true (output all.verify.out). Code: palette/view.ts:1884-1886 toggles with no event.repeat check; early-chords.ts:16-25 likewise. docs/keys.md:25 says a held key runs its command once.
- Severity: S3 (agrees)
- Fix hint: ignore event.repeat in both listeners (and in holdPaletteChords before pushing); test: a repeat keydown leaves the Line as it is.
- Checked by: verifier KEY, 2026-12-18

### KEY-03 verdict
- Verdict: CONFIRMED
- Proof: probes/KEY/all.verify.mjs: in Source the row reads "Toggle comment / Key Ctrl+Shift+C"; Ctrl+Shift+C in the editor opens a [role=menu] (Copy as) (output all.verify.out). Cause in keyLabel (commands.ts:149-153) printing Ctrl for both Mod and Ctrl. Same family as KEY-01 but a different symptom (wrong command, S2), so confirmed in its own right. The Ctrl+Shift+T half is code reading only.
- Severity: S2 (agrees)
- Fix hint: keyLabel/shownChord drop a Mac-only `Ctrl` spec off a Mac; test: Toggle comment's row off a Mac shows no chord.
- Checked by: verifier KEY, 2026-12-18

### KEY-04 verdict
- Verdict: CONFIRMED
- Proof: probes/KEY/all.verify.mjs: a keydown with key "/", code Digit7, ctrlKey and shiftKey is not prevented and the Line stays shut (output all.verify.out). Code: PALETTE_CHORDS has `{key:'/', shift:false}` and paletteChordFor needs the exact shift (chords.ts:15-22). Synthetic events, no real German keyboard, hence the catcher's medium confidence; the logic is certain.
- Severity: S3 (agrees)
- Fix hint: for key "/" ignore shift in paletteChordFor (as chordMatches does for Plus), here and in early-chords.ts.
- Checked by: verifier KEY, 2026-12-18

### KEY-05 verdict
- Verdict: PLAUSIBLE
- Proof: probes/KEY/macctrl.verify.out (macctrl.mjs under node with mac:true): chordMatches({key:'d',ctrlKey:true},'d',true) is true, as is Ctrl+Cmd+S for Mod+S. Reading bind.ts:317-333 and commandForKey (commands.ts:209-221): nothing else checks ctrlKey for a page key, so Ctrl+D would run the `d` command. Not driven on a real Mac. To drive: macOS window, click a block, press Control+D.
- Severity: S2 (agrees)
- Fix hint: in chordMatches, for a spec without Ctrl on a Mac return false when event.ctrlKey (keeping the pane-chord case); test: Ctrl+D matches no `d`.
- Checked by: verifier KEY, 2026-12-18

### NBR-02 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-a.verify.mts (output nbr-a.verify.out): `<img src="a/pic.png" alt="d">` becomes `src="A/PIC.PNG"` and renders so; `<a href=... title="t">` gets `TITLE="T"`; `<div class="note">` becomes `<DIV CLASS="NOTE">` with `</div>` left lower-case
- Severity: S2 (agrees)
- Fix hint: set opening HTML tags aside in mapProse/mapProseShielded as maths are; test: runTransform('upper') on the img case leaves the tag unchanged
- Checked by: verifier NBR-A, 2026-12-18

### NBR-03 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-a.verify.mts: `caf&eacute; &amp; &nbsp;x` becomes `CAF&EACUTE; &AMP; &NBSP;X`; rendered `CAF&amp;EACUTE;` and `&amp;NBSP;X` show as literal text. `&AMP;` still renders as `&` (a legacy entity), so the damage is for names without an upper-case twin. The catcher's Lowercase claim is wrong: `&AElig;` becomes `&aelig;`, which is valid and renders æ
- Severity: S2 (agrees; S3 arguable, the text is visibly wrong but recoverable)
- Fix hint: shield `&name;` and `&#..;` references in the prose mapper
- Checked by: verifier NBR-A, 2026-12-18

### NBR-04 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-a.verify.mts: Uppercase on `# Head {#my-id}` + `[x](#my-id)` gives `<h1 id="MY-ID">` with the link still `#my-id`, so it misses. Only Uppercase breaks it: Lowercase of `{#My-Id}` gives `my-id` and the link `#My-Id` still resolves through the lower-case candidate. The Lowercase part of the title does not hold
- Severity: S2 (agrees; S3 arguable, the link lands on nothing but no data is lost). Also the heading text shows `{#MY-ID}` in the h1, which may be a separate issue
- Fix hint: leave the `{#id}` suffix unchanged in mapProse; test: render the output and resolve `#my-id`
- Checked by: verifier NBR-A, 2026-12-18

### NBR-07 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-a.verify.mts: `<script>var a = 1;</script>` becomes `<script>VAR A = 1;</script>` and `<style>.a{color:red}</style>` becomes `.A{COLOR:RED}`. The sanitiser drops both on render, so only the file's bytes change. Same cause as NBR-02, but a separate site (block contents), so not marked a duplicate
- Severity: S3 (agrees)
- Fix hint: treat script, style and pre HTML blocks as code gaps, with the NBR-02 fix
- Checked by: verifier NBR-A, 2026-12-18

### NBR-01 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-b.verify.mjs (output nbr-b.verify.out): Mod+A, Mod+C on `Para $a_b$ end.` and a list item `$z_2$` copies `ab\u200B` and `z2\u200B`; `$x^2$` copies `x2` clean; the page holds 2 `.katex-html .vlist-s` nodes
- Severity: S3 (agrees)
- Fix hint: add `vlist-s` to SKIP in selection/copy-text.ts:7; test: copy a paragraph with a subscript and assert no U+200B
- Checked by: verifier NBR-B, 2026-12-18

### NBR-05 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/t.verify.mts (output t.verify.out): `Text <span>"a"</span>` becomes `<span>”a”</span>`; same cause as NBR-06, which supersedes it (a fix to NBR-06 covers it)
- Severity: S3 (agrees)
- Fix hint: see NBR-06; skip HTML tags when mapping prose
- Checked by: verifier NBR-B, 2026-12-18

### NBR-06 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/t.verify.mts (output t.verify.out): `<a href="http://x" title="a">` becomes `<a href=”http://x” title=”a”>`, also `<img src=... alt=...>`, `<b class="z">` inside a sentence, and `<div class="a b">` on its own lines; the prose quotes curl correctly. Not in todo.md (B142 is about opening-quote context only)
- Severity: S2 (agrees; the bytes change and the tag loses its attributes)
- Fix hint: smart-punct (transforms/registry.ts) should leave HTML tags, and raw HTML blocks, alone as mapProse's callers do for code; test over the probe's inputs
- Checked by: verifier NBR-B, 2026-12-18

### NBR-08 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/nbr-b.verify.mjs (output nbr-b.verify.out): a three-line JSON-lines .log and a three-line bare-message .log each give the whole file for all three `c` (j never moves); the control log with timestamped heads gives one line per `c`. Cause at parts/reading-parts.ts:229-236 (first line opens an entry, headless lines join it). B125 is the earlier fix that made continuations join, so this is a case beside it, not a duplicate
- Severity: S2 (agrees)
- Fix hint: when a log has no head on most lines (or on the first line), make each line its own part; test: parts of a headless log
- Checked by: verifier NBR-B, 2026-12-18

### NBR-09 verdict
- Verdict: CONFIRMED
- Proof: probes/NBR/t.verify.mts (output t.verify.out): with `# A / ## B / Sub---` Demote gives `## A`, `### B` and leaves `Sub\n---`; Title and Sentence case change the ATX heading and leave the setext one; Promote leaves setext and moves ATX. Deliberate in code (prose.ts `atxHeadings` comment: setext has no `#` run to edit) but no doc in docs/ states it, so not BY-DESIGN; related to todo row B144 (the index also reads ATX only)
- Severity: S3 (agrees)
- Fix hint: have atxHeadings' callers handle setext (case: edit the text; promote/demote: rewrite the underline or convert to ATX), or document the limit in docs/using-marxy.md
- Checked by: verifier NBR-B, 2026-12-18

### XPL-01 verdict
- Verdict: CONFIRMED
- Proof: probes/XPL/xpl-all.verify.mjs (output .verify.out): Show in columns on a.txt gives cursor "a.txt"; on .env (same folder) gives cursor null, tab path `...T#pick=.env`. page.ts:376-383 looks the pick up in c.rows, which omit hidden names.
- Severity: S2 wrong result (docs/using-marxy.md:322-323 promises the cursor on the file)
- Fix hint: when pick is a hidden name, turn showHidden on for that listing (or retry with hidden rows) before choosing.
- Checked by: verifier XPL, 2026-12-18

### XPL-02 verdict
- Verdict: CONFIRMED
- Proof: probes/XPL/xpl-all.verify.mjs, variant top: table with cursor on a.txt, Enter, Alt+Left gives table:true, cursor null. View kept by keepView holds only table and sort (table-model.ts).
- Severity: S3 wrong result
- Fix hint: keep the cursor name in View, or give the remade page a pick for the file just opened.
- Checked by: verifier XPL, 2026-12-18

### XPL-03 verdict
- Verdict: CONFIRMED
- Proof: probes/XPL/xpl-all.verify.mjs, variant sub: table in sub (here "sub", cursor inner.txt, tab path still marxy:files:/Users/ada/T); Enter, Alt+Left gives here "T", cursor null. enterFolder/goUp never update the tab address. Docs (using-marxy.md:343) promise the table as it was.
- Severity: S2 wrong result
- Fix hint: have enterFolder/goUp report the new folder to the tab (as a jump does), or keep the current folder in the saved view.
- Checked by: verifier XPL, 2026-12-18

### XPL-04 verdict
- Verdict: PLAUSIBLE
- Proof: code reading: page.ts:378 compares basename(row.path) === pick with ===, and columnsAddressFor (commands/columns.ts:17) passes the tab path's basename; no case folding in explorer/page.ts. The memory shell lists no Windows paths, so I could not drive it. Needs the real window on Windows: open d:\docs\readme.md for README.md, press Mod+Shift+O.
- Severity: S3 wrong result
- Fix hint: match the pick with the core's Windows case-insensitive file-name comparison (fileKey/sameFilePath).
- Checked by: verifier XPL, 2026-12-18

### UNO-01 verdict
- Verdict: CONFIRMED
- Proof: probes/UNO/uno.verify.mjs, 2 of 2 runs (output probes/UNO/uno.verify.out): column page in pane 0, B in pane 1 with typed Source, showInColumns from pane 1 leaves panes = [B.txt], tabs = [A, B] (column tab closed), no notice and no Dismiss button. Same result on both variants. Cause as named: columns.ts:24-26 closes the old column tab right after the open resolves at the prompt.
- Severity: S3 (agrees)
- Fix hint: showInColumns should close the old column tab only once the open has landed (not when it resolved at the question); test: browser test with the column tab in the other pane, typed Source, run the command, expect the question up and both tabs kept after Dismiss.
- Checked by: verifier UNO, 2026-12-18

### UNO-03 verdict
- Verdict: CONFIRMED
- Proof: probes/UNO/uno.verify.mjs, 2 of 2 runs (output probes/UNO/uno.verify.out): Source "aaa\nTYPED0" unfolded, showVersionChanges(store.snapshot(), "aaa\n") as versions.ts:294 and scopes-rows.ts:447 call it gives "No difference"; control after leaving Source (typing folded) opens a diff scratch document. Callers pass an unfolded snapshot with no foldWholeStore, unlike compare.unsaved.
- Severity: S2 (agrees)
- Fix hint: fold the store (foldWholeStore, as compare.ts's compare.unsaved does) before taking the snapshot in versions.ts copyRow and scopes-rows.ts, or inside showVersionChanges; browser test: type in Source, Compare an earlier copy, expect the typed text in the diff.
- Checked by: verifier UNO, 2026-12-18

### UNO-02 verdict
- Verdict: BY-DESIGN (behaviour reproduced 3 of 3, but docs/architecture.md:254 says it is meant)
- Proof: probes/UNO/p6.verify.mjs (own variant: typing 1.2 s into a 2.5 s read), output probes/UNO/p6.verify.out: all three runs end on C.txt with no notice and the late text gone. Cause is as named: open.ts:220 sets `answered` true on the reopening, so open-read.ts:204 and open-viewer.ts:65 skip `typedSinceAsked` altogether. docs/architecture.md:254 states "Typing after the reader's answer, during the reopening's own read, is not asked about again".
- Severity: S1 data loss if the doc's rule is judged wrong (narrow window: typing during a slow read after "Open without saving"); otherwise none
- Fix hint: if the owner rules the doc wrong, drop the `answered` skip and compare Source text/change count with the count at the answer, not at open start; update architecture.md:254.
- Checked by: verifier UNO-S1, 2026-12-18
