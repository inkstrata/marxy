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

### HTX-05 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htx-b.verify.mts (output htx-b.verify.out): `[r](file_2020-2021.pdf)` becomes `file_2020–2021.pdf`, `<http://x.com/a...b>` becomes `a…b`, `<!-- see 1-2 -->` becomes `1–2`. Not a duplicate of NBR-06 (quotes in tags); no doc says destinations may change.
- Severity: S2 wrong result
- Fix hint: have smartPunct step around link destinations, autolinks, HTML comments and tags, as case.ts does with LOCATOR.
- Checked by: verifier HTX-B, 2026-12-18

### HTX-06 verdict
- Verdict: CONFIRMED
- Proof: htx-b.verify.out: `wiki/Foo–Bar` becomes `Foo-Bar` and `<https://x.com/a…b>` becomes `a...b`, while prose quotes change as meant.
- Severity: S2 wrong result
- Fix hint: same protected-span fix as HTX-05, shared by both punctuation transforms.
- Checked by: verifier HTX-B, 2026-12-18

### HTX-07 verdict
- Verdict: CONFIRMED
- Proof: htx-b.verify.out: Title case gives `# Fish &Amp; Chips {#My-id}`; Sentence case gives `{#setup}` while `[x](#Setup)` stays. Same family as NBR-03 and NBR-04 but a different transform (headingText in case.ts), so not a duplicate; one fix in case.ts could cover all.
- Severity: S2 wrong result
- Fix hint: in headingText skip entities and the trailing `{#id}`.
- Checked by: verifier HTX-B, 2026-12-18

### HTX-08 verdict
- Verdict: CONFIRMED
- Proof: htx-b.verify.out: `<pre>` with three blank lines becomes one blank line; a fenced code block with the same lines is kept, so only the raw HTML block is unprotected. A CommonMark type-1 HTML block runs to `</pre>` blank lines included, so they render.
- Severity: S3 wrong result
- Fix hint: treat html nodes for pre, script, style and textarea as protected spans in collapseBlank.
- Checked by: verifier HTX-B, 2026-12-18

### HTX-09 verdict
- Verdict: CONFIRMED
- Proof: htx-b.verify.out: Strip bold gives `http://x.com/abc` and `title="x"`; Strip citations gives `href="x"` and `![alt](u)` (the alt text is prose, so only the href is wrong); Strip emoji gives `{#-x}` and `http://x/`.
- Severity: S3 wrong result
- Fix hint: run the three through the same destination, attribute and id guard as HTX-05.
- Checked by: verifier HTX-B, 2026-12-18

### HTX-01 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htxA.verify.mts (output htxA.verify.out): Slack gives `&lt;!-- TODO: private note --&gt;` and `More &lt;!-- inline secret --&gt; text`; Jira gives `{noformat}<!-- TODO: private note -->{noformat}`; HTML and plain copies omit the comment. No doc says comments are meant to be sent. Not in todo or other findings.
- Severity: S2 wrong result (private notes leak into a shared message)
- Fix hint: in markup.ts, have `inlineHtml` and `raw` return '' for a value that is only a comment (`/^<!--[\s\S]*-->$/`), so Slack and Jira treat it as to-html does.
- Checked by: verifier HTX-A, 2026-12-18

### HTX-02 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htxA.verify.mts: plain copy of `<details><summary>Hi</summary>` + Body text + `<div align="center"><b>Centered</b> title</div>` gives only `Body text`; `<p align="center">Title Words</p>` gives nothing; HTML copy of the same keeps the words. `plain-text.ts:64` returns '' for every `htmlBlock`; inline `<img alt>` leaves a double space. No doc or test says this is meant.
- Severity: S2 wrong result
- Fix hint: for an `htmlBlock`, take its visible text (strip tags and comments, decode entities, as to-html's clean path does), instead of ''.
- Checked by: verifier HTX-A, 2026-12-18

### HTX-03 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htxA.verify.mts: Jira copy of `line<br>two` gives `linetwo`; a table cell `x<br>y` gives `|xy|z|`. Slack gives `line&lt;br&gt;two` in a paragraph. `JIRA.inlineHtml` returns '' for every tag (markup.ts:96), and the comment on the Dialect says only that tags are dropped, which does not cover joining words.
- Severity: S3 wrong text
- Fix hint: in the inline walker, map `<br>` to the dialect's line break (Jira `\\`, Slack newline) before calling `inlineHtml`.
- Checked by: verifier HTX-A, 2026-12-18

### HTX-04 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htxA.verify.mts: Jira copy of `<a href="https://x.com">site</a> <img src="p.png" alt="pic">` gives `site ` (link and picture gone); Slack gives the tags as escaped text. The dropping of tags is stated in the Dialect comment (markup.ts:20) but no doc in docs/ promises or excuses it, so BY-DESIGN does not hold; it is a limitation more than a defect.
- Severity: S3 wrong result
- Fix hint: map a simple `<a href>` and `<img>` inline node to `d.link` / `d.image`; leave other tags as now.
- Checked by: verifier HTX-A, 2026-12-18

### HTX-10 verdict
- Verdict: CONFIRMED
- Proof: probes/HTX/htxA.verify.mts: path `/docs/C# notes 100%.md` gives `(/docs/C#%20notes%20100%.md)`, so `#` starts a fragment and the lone `%` is invalid; title `<b>e` / `&amp;` come out as `a_b c d & e` (the label is rendered text, so `<`, `*`, `_` in a title that is literal text would be unescaped; `label` at copy-as.ts:87 escapes only `[ ] \`). The `<T>` example from the finding shows `Array generics` (title already drops the raw tag), so the label half only bites for text with `*`, `_`, backtick or `<` that reaches the title as literal; the path half is solid.
- Severity: S3 wrong result
- Fix hint: `destination` should percent-encode `#`, `%`, `?`, `<`, `>` as well as space and parentheses; `label` should escape `*`, `_`, backtick, `<`, `&`.
- Checked by: verifier HTX-A, 2026-12-18

### BAK-01 verdict
- Verdict: CONFIRMED
- Proof: probes/BAK/hidden.verify.mjs (+ .out): pressed=true after `.`; after another tab and return to the same address pressed=false (also true again only when pressed again). `showHidden` is page-local (page.ts:101) and the kept view holds only table and sort.
- Severity: S3 wrong but with a workaround
- Fix hint: keep showHidden in the kept view beside table and sort.
- Checked by: verifier BAK, 2026-12-18

### BAK-02 verdict
- Verdict: DUPLICATE of XPL-03
- Proof: probes/BAK/cols.verify.mjs (+ .out): the columns tab is transient, so after clicking the note's tab it leaves the strip (tabs=pg16 only) and cannot be clicked back to; the repro's tab-click step does not exist. The page is remade from the opened address only via Back or a re-open, which is XPL-03's cause (sync never tells the tab its address; XPL-03 itself says the same holds for columns). Stale tab title `demo` while crumbs read `demo > data` is the same unrecorded-address cause.
- Severity: S2 wrong result
- Fix hint: same repair as XPL-03: record the folder the page stands in as the tab's address.
- Checked by: verifier BAK, 2026-12-18

### BAK-03 verdict
- Verdict: CONFIRMED
- Proof: probes/BAK/zoom.verify.mjs (+ .out): image in slot 1 zoomed to 300 %, close left pane, zoom reads 100 % with slots=0. Key is `${pane.slot}:${tab.id}` (tab-state.ts:66) and paneClosed (window-tabs.ts:276) moves history without re-keying. Only the zoom was driven; remote images and mail part share the code path.
- Severity: S3 wrong but with a workaround
- Fix hint: key state by tab id alone, or re-key byTab entries when a pane closes.
- Checked by: verifier BAK, 2026-12-18

### BAK-04 verdict
- Verdict: CONFIRMED
- Proof: probes/BAK/html.verify.mjs (+ .out), fresh files per case: no keys in Source keeps 2000/7028; one PageDown in Source returns to Read at 0/7028.
- Severity: S3 wrong but with a workaround
- Fix hint: keep the page's fraction apart from Source's place, or do not overwrite it with a non-scroll stamp.
- Checked by: verifier BAK, 2026-12-18

### CHD-04 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/held-keys.verify.mjs (output held-keys.verify.out) holds a real d with Playwright keyboard.down repeated: 5 pieces become 1 after 4 events. tray/page.ts:136-138 has no e.repeat check; docs/keys.md:25 says a held d removes one part, so this is a violation, not design
- Severity: S1 (was S2): collected pieces and their typed notes are lost with no undo, data loss by format.md
- Fix hint: return early on e.repeat for d (and any destructive verb) in the tray column handler; same check in left/frame.ts verb rows; test: hold d on a focused piece, one piece goes
- Checked by: verifier CHD-S1, 2026-12-18

### CHD-05 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/held-keys.verify.mjs (output held-keys.verify.out): 5 tabs, a real held Delete of 3 events leaves 2. tab-row.ts:658-669 has no e.repeat check; docs/keys.md:25 says a held key runs once
- Severity: S3 (agrees); clean tabs only, reopenable
- Fix hint: ignore e.repeat for Delete (and Enter/Space) in the tab strip keydown handler; test holds Delete on the tab row and counts tabs
- Checked by: verifier CHD-S1, 2026-12-18

### CHD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/held-keys.verify.mjs (output held-keys.verify.out): a real held "." flips Show hidden once per event: after holds of 1,2,3,4 events the state is true,true,false,false. explorer/page.ts:798 checks modifiers and isComposing, never e.repeat
- Severity: S3 (agrees)
- Fix hint: return on e.repeat for the toggle keys (. v Space c + o f) in the columns keydown; navigation keys may keep repeating
- Checked by: verifier CHD-S1, 2026-12-18

### CHD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/fit.verify.mjs (output fit.verify.out): keydown 1 and 2 with repeat:true advance "Comparison 1 of 3" to 2 then 3; Ctrl+1 and Meta+1 each answer a round. Alt+2 did not visibly advance. Synthetic events on .marxy-studio; keyOwner (fit.ts:363-392, studio.ts:564) checks only e.key
- Severity: S3 (agrees)
- Fix hint: in the key owner return false on e.repeat and on ctrl/meta/alt; test: browser test that sends a repeat 1 and a Ctrl+1 and asserts the step is unchanged
- Checked by: verifier CHD, 2026-12-18

### CHD-03 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/altgr.verify.mjs (output altgr.verify.out): in the columns body keydown "~" with shift is prevented (heard), the same key with ctrlKey+altKey (how Windows Chromium reports AltGr) is not. Code: explorer/page.ts:798 returns on ctrl/meta/alt before case '~'. Real German keyboard not used. Not a duplicate of KEY-04 (Mod+/ in the Line) or KEY-05 (Mac Control)
- Severity: S3 (agrees)
- Fix hint: let AltGr text through using isAltGraphText from pane/keys.ts instead of the blanket modifier return; test: ctrl+alt "~" keydown runs compare
- Checked by: verifier CHD, 2026-12-18

### CHD-06 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/verbmenu.verify.mjs (output verbmenu.verify.out): with the menu open, a repeat Enter, Ctrl+Enter, Alt+Enter and Meta+Space each close it and run the first row (notice "Copied code"). Synthetic events on window; a real held Enter was not driven but the repeat flag is the only difference. verb-menu.ts:309-312 reads no repeat or modifier
- Severity: S3 (agrees)
- Fix hint: in onKey ignore ev.repeat for Enter/Space and treat a modifier chord as "not the menu's key"; test: open the menu, send repeat Enter, menu still open
- Checked by: verifier CHD, 2026-12-18

### CHD-07 verdict
- Verdict: CONFIRMED
- Proof: probes/CHD/linepin.verify.mjs (output linepin.verify.out): Line open on "pg16", Ctrl+. pins the file; repeat 1 unpins it; repeat 2 pins again (session.pinned toggles per repeat). This is the typed-hits branch (view.ts:1903-1915); the content-phase branch at :1892 has the same missing check but was not driven. The Ctrl+Shift+. probe toggled the pin too, so the missing Shift/Alt check is also real
- Severity: S3 (agrees)
- Fix hint: return early on event.repeat and require no shift/alt in both branches; test: repeat Ctrl+. leaves pinned unchanged
- Checked by: verifier CHD, 2026-12-18

### CHD-08 verdict
- Verdict: PLAUSIBLE
- Proof: code read: left/frame.ts:559 `if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.isComposing) return;` precedes verb lookup, and an AltGr event has ctrlKey true (shape shown for CHD-03 in probes/CHD/altgr.verify.out). Not driven in a Versions or Places panel; would need a German/Spanish/Italian layout in the real window, or a synthetic ctrl+alt "~" keydown on a focused Versions row. Same cause as CHD-03 at a second site; not a duplicate of KEY-04
- Severity: S3 (agrees)
- Fix hint: shared AltGr test (isAltGraphText) in onKey, fixed together with CHD-03
- Checked by: verifier CHD, 2026-12-18

### SNP-01 verdict
- Verdict: CONFIRMED
- Proof: Code at kind-tools.ts:50-58 reads snapshot() with no fold; catcher probe probes/SNP/kind.out shows copied 1.0.0 with 2.0.0 typed in Source, unfolded edits true. Not a duplicate of UNO-03 or B89 (different command).
- Severity: S3 wrong result
- Fix hint: Fold the store (foldWholeStore) at the start of the copy commands, or read the editor text; same fix as SNP-02.
- Checked by: verifier SNP, 2026-12-18

### SNP-02 verdict
- Verdict: CONFIRMED
- Proof: kind-tools.ts:14-20 takes store.snapshot().buffer.text. Own probe probes/SNP/all.verify.mjs (all.verify.out): terminal.copy-output offered in Source, unfolded true, copied 'clean\na b' with the typed command's output missing; kind.out shows Copy commands the same. Same cause as SNP-01 but a separate code path.
- Severity: S3 wrong result
- Fix hint: Fold before reading in focusedTerminal and focusedChangelog together.
- Checked by: verifier SNP, 2026-12-18

### SNP-03 verdict
- Verdict: CONFIRMED
- Proof: go.ts:18-22 paneText reads store bytes. Catcher probe line.out: landAtLine(5) leaves the caret on editor line 4 with unfolded true. Own probe (all.verify.out): after typing 5 lines above a 3-line file, landAtLine(14) is refused (false) though the editor has 9 lines and 14 is checked against the store; the in-range line 2 only lands right by coincidence.
- Severity: S3 wrong result
- Fix hint: Fold the store in landAtLine/scopeRows when the pane is in Source with unfolded edits, or count lines from the editor.
- Checked by: verifier SNP, 2026-12-18

### SNP-04 verdict
- Verdict: CONFIRMED
- Proof: ladder.ts:149-173 records setBytesChosen before reopen, and open.ts:353 returns only on hasUnsavedChanges (false while Source is unfolded). Own probe (all.verify.out): readAs(bytes) with typed Source gives chosen true, mode still source, unfolded true, no notices. Sibling of B89 (show-rendered), not the same site.
- Severity: S3 wrong state
- Fix hint: Fold first or refuse with the unsaved notice before setBytesChosen/setArchiveChosen; route through src/unsaved.ts as B89 plans.
- Checked by: verifier SNP, 2026-12-18

### SNP-05 verdict
- Verdict: CONFIRMED
- Proof: clip.ts:78-81 uses store.snapshot().buffer. Own probe (all.verify.out): Source with typed paragraph, labels 'as Source holds it' and '10 bytes', copied text '# H\n\nbody\n' without the typed paragraph. The section-position half was not probed.
- Severity: S3 wrong result
- Fix hint: Fold the store when the Clip panel is drawn or read the editor text for the This file and This section rows.
- Checked by: verifier SNP, 2026-12-18

### BRW-01 verdict
- Verdict: CONFIRMED
- Proof: probes/BRW/places.verify.mjs (output places.verify.out) runs the real appendRoot: Notes, notes and Notes. give three [[root]] entries (a trailing slash is folded, case and dot are not); the own-folder guard in commands/collection.ts:53 compares raw strings, so the catcher's probe shows Marxy./c:/users spellings ADDED. The compare is certain; that Go to folder hands the typed spelling to + (goto.ts reach returns the typed path) was read, not driven in the real window
- Severity: S2 (agrees; Windows and macOS volumes ignore case)
- Fix hint: fold case on a case-insensitive volume and strip trailing dots/spaces (or use the canonical path files.mark returns) in appendRoot and the own-folder guard; unit tests over the three spellings
- Checked by: verifier BRW, 2026-12-18

### BRW-02 verdict
- Verdict: CONFIRMED
- Proof: probes/BRW/places.verify.mjs (places.verify.out): readTyped("C://") and readTyped("C:\\\\") give path "C:", while "C:/" and "C:\\" give "C:/". Cause as named: plainPath's root test /^[A-Za-z]:\/$/ misses "C://" so the trailing-slash strip leaves "C:" before the // collapse at model.ts:271
- Severity: S3 (agrees)
- Fix hint: collapse repeated slashes before plainPath in readTyped; test C://, C:\\, C:\\\ give C:/
- Checked by: verifier BRW, 2026-12-18

### BRW-03 verdict
- Verdict: PLAUSIBLE
- Proof: code read on this commit: kits/context.ts inPlace compares spellings as text (no canonicalisation), allowPictures then calls allow_asset_scope, whose command (fs.rs scope_directory) only checks absolute and is_dir, and served::open_folder canonicalises and records the link target as a served folder. Not driven: needs a real junction and the Tauri window (check:tauri on Windows, junction inside a place to an outside folder of images, then fetch a marxy-file:// URL for a file there)
- Severity: S3 (agrees; the reader did browse the folder themselves)
- Fix hint: have allowPictures (or open_folder) refuse when the canonical path is not under a place's canonical path; a Rust test with a symlinked folder
- Checked by: verifier BRW, 2026-12-18

### BRW-04 verdict
- Verdict: PLAUSIBLE
- Proof: code read: page.ts:855-856 sends only r.path to compareBeside; context-folder.ts compareBeside and compareTwoFiles never look at onlineOnly, and sideOf reads with peekFile/readFile, which recalls a placeholder. No doc promises ~ spares kept-online files (using-marxy.md:353 only says it compares); docs say opening one fetches it, so only the silence is at fault. Not driven: needs a real OneDrive/iCloud placeholder; the memory shell's keepOnline probe did not reach the read
- Severity: S3 (agrees)
- Fix hint: in the '~' case, say or refuse when row.entry.onlineOnly; test with the memory shell's keepOnline
- Checked by: verifier BRW, 2026-12-18

### STL-01 verdict
- Verdict: CONFIRMED
- Proof: probes/STL/hide.verify.mjs (+ .out), own folder /demo/v: after the second ".", the /demo/v column lists only a.txt with no cursor row, the /demo/v/.hid column is still open, and Enter does nothing. Not a duplicate of BAK-01 (hidden flag lost on Back) or CHD-02 (key repeat); different cause, toggleHidden in explorer/page.ts:779 never re-checks cursors or later columns. No todo row found.
- Severity: S3
- Fix hint: in toggleHidden, after rebuilding rows, move each column's cursor to a listed row or close the columns after one whose cursor row is gone.
- Checked by: verifier STL, 2026-12-18

### STL-02 verdict
- Verdict: CONFIRMED
- Proof: probes/STL/rule.verify.mjs (+ .out): with no off kit, toggleRule removes the rule (["A","B"]); with off kit H between, order becomes ["A","-","H","-","B"], two rules, ruleAbove still true. Code arrange.ts:62-69 checks only order[at-1]. docs/keys.md:152 and using-marxy.md:254 say "-" takes a rule away, so not by design. No duplicate in findings or todo.
- Severity: S3
- Fix hint: in toggleRule, scan back past kits not shown (pass shown, as ruleAbove does) to find the rule and remove it.
- Checked by: verifier STL, 2026-12-18

### NBE-01 verdict
- Verdict: CONFIRMED
- Proof: probes/NBE/notes-dup.verify.mjs (own case: three sections, A moved last, note on A's "- todo") prints `[[1,3]]` where `[[7,9]]` is right, 2 of 2 runs; the unique-key control follows correctly (`[[8,9]]`). Output in probes/NBE/notes-dup.verify.out. Cause as named: `nearestKey` picks the twin nearest the old line.
- Severity: S2 (agrees)
- Fix hint: `followOne`/`nearestKey` in notes/anchor.ts should match the key within the moved run by order or by the following lines, not by distance to the old line; test is a followLines case with repeated first lines.
- Checked by: verifier NBE, 2026-12-18

### NBE-02 verdict
- Verdict: CONFIRMED
- Proof: code read on this commit: viewers/index.ts RTF branch and office branch call createOfficeViewer with `place` only, while the HTML, mail and book branches pass `remember`; office.ts never reads `remember`. The catcher's probes/NBE/rtf-place.out shows the page back at 0 after return. Not re-driven for .docx (same branch).
- Severity: S3 (agrees)
- Fix hint: pass `remember` into createOfficeViewer and use createPagePlace there; test is page-place.test.mjs with an RTF.
- Checked by: verifier NBE, 2026-12-18

### NBE-03 verdict
- Verdict: CONFIRMED
- Proof: probes/NBE/state-silent.verify.mjs opens LayoutPersistence over a layout.json holding `{not json`: it writes layout.json.bad-<ms> and a fresh layout.json, with no console output and no report hook in the io (output in probes/NBE/state-silent.verify.out). trust.ts:199-203, frame-storage.ts:204 and kind.ts:53 follow the same pattern by reading; docs/data-on-disk.md line 61 promises an in-app notice. The "retried at next change" half was not driven.
- Severity: S3 (agrees)
- Fix hint: route the four files through position/state-file.ts's set-aside and reporter; test: corrupt each file and expect the notice.
- Checked by: verifier NBE, 2026-12-18

### LND-01 verdict
- Verdict: CONFIRMED
- Proof: probes/LND/launch-scroll.verify.mjs (WebKit, scroll plus a synthetic wheel event at the first paragraph), output in probes/LND/launch-scroll.verify.out. Two runs: run 2 reproduced it (scroll to 700 at 7733 ms, then a scroll to 767866 at 9375 ms, byte 1441144 = the stored place, and it stays); run 1 stayed at 700 because the scroll landed after the place was restored. So it is a race, and fires when the reader moves before `restorePersistedPosition` runs. Code matches: open-finish.ts:36 guards only `view.landedSinceOpen()`, which counts `landOn` calls (rendered-view.ts:3150), and `listenForReaderScroll` starts only inside `landOn` (:1799), so no reader input is heard before it.
- Severity: S3 wrong result (the lost scroll only on a big page, about 1 s at launch); not a duplicate, not by design (no doc found)
- Fix hint: listen for reader input (READER_INPUT) from the first paint of the launch document and count it as a landing, or have `restorePersistedPosition` skip when the scroll offset moved since the page was shown.
- Checked by: verifier LND, 2026-12-18
