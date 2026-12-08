# Hunt 07 verification

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### LFE-01 verdict
- Verdict: CONFIRMED
- Proof: probes/LFE/copybom.verify.mjs (output .verify.out): for BOM+LF and BOM+CRLF files, `textOf(buffer, doc.src)` begins with U+FEFF and `copy.markdown()` too, while `copy.plain()` and a no-BOM file do not. doc.src starts at byte 0 so the whole-document range includes the mark. Not driven through the clipboard in a window
- Severity: S3 (agrees)
- Fix hint: strip a leading U+FEFF where the document-wide input is built (selection/input.ts `document` case or copy-as.ts), as transform/chain.ts `withoutBom` does; test: Copy as Markdown on a BOM file, clipboard text has no FEFF
- Checked by: verifier A, 2026-12-08

### LFE-02 verdict
- Verdict: CONFIRMED
- Proof: probes/LFE/guard.verify.mjs (output .verify.out): on `b\r\nx\r\na\n` with lineSeparator `\n`, a user-event insert of X at 2 (drop, type or paste) gives `bX\nx\r\na\n`: the guard widens the pure insertion to [1,2) and replaces the CR. Unguarded it would be `b\rX\n`; the right result is an insertion at 1. A click at the line end parks the caret at 1, so plain typing is safe, as the catcher says. A real gesture that names position 2 (drop onto a line end, a command using line.to) was not found or driven
- Severity: S3 (was S2; guard-level bug certain, reachable gesture unproven)
- Fix hint: line-ending-guard.ts:55, for an empty change at a split CRLF move the insertion point to from-1 with to=from-1 instead of widening to a replace; unit test over the transaction filter
- Checked by: verifier A, 2026-12-08

### LFE-03 verdict
- Verdict: CONFIRMED
- Proof: probes/LFE/replace.verify.mjs (output .verify.out): planReplace on `a  \r\nb \nc\r\n` with regexp `\s+$` gives `a  \r\nb\nc`, line 1 keeps its two blanks; `\s*$` with `!` also leaves line 1 alone while LF lines change; ` +$` and `[ \t]+(?=\r?$)` do trim it. The documented rule (replace.ts header: a match never starts or ends between CR and LF) drops the whole match instead of cutting it back. No doc in docs/ promises this outcome
- Severity: S3 (agrees)
- Fix hint: in eachMatch, when a match ends between CR and LF, shorten it by the CR instead of discarding; test in replace tests with a mixed-ending text
- Checked by: verifier A, 2026-12-08

### MOD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/MOD/held-alt-digit.verify.mjs (output .verify.out, run as a browser test then removed from the tree): one Alt+Digit2 keydown opens Metadata, then each keydown with repeat:true flips the drawer shut and open (places | metadata | - | metadata | - | metadata); synthetic events, so no dependence on Playwright's key repeat. Cause as named: keys.ts swallows repeats only for view.toggle-workspace
- Severity: S3 (agrees)
- Fix hint: in installPaneKeys swallow event.repeat for any chord whose command is a panel command (or all non-text chords); browser test holds Alt+2 and checks the drawer state is stable
- Checked by: verifier A, 2026-12-08

### MOD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/MOD/rail.verify.mjs (output .verify.out): `rail = ["Places"]` and `["places ", "x"]` give config.rail [] with warnings, the same value as the deliberate `rail = []`; `["places","x"]` keeps places. docs/using-marxy.md:223-228 says an unknown name is dropped with a warning, so each drop is documented, but parseRail's comment justifies [] only as the reader's choice. The empty-rail draw path was not re-driven
- Severity: S3 (agrees)
- Fix hint: parseRail (config.ts:531) returns null (app's own rail) when ids were given and none survived; test in packages/theme config tests
- Checked by: verifier A, 2026-12-08

### FOOT-01 verdict
- Verdict: CONFIRMED
- Proof: probes/FOOT/focus.verify.mjs (output focus.verify.out): after focusing a tab and pressing Enter, and after a click, document.activeElement is BODY; ArrowRight afterwards changes nothing (selected stays daily_high). `apply` removes the old and new current nodes (foot.ts:283-295), including the focused button, and only the keydown path refocuses.
- Severity: S3 wrong
- Fix hint: after a pick that came from a click or Enter, refocus the selected item the way the keydown path does (foot.ts:338), or keep the focused node instead of removing it.
- Checked by: verifier C, 2026-12-08

### FOOT-02 verdict
- Verdict: CONFIRMED
- Proof: probes/FOOT/focus.verify.mjs: after one pick the DOM order is surveys(3), tide_constants(4), ..., stations(1), readings(2); aria-posinset values are right but DOM order is not list order. Redrawn nodes are appended by `paint` (foot.ts:243-248).
- Severity: S3 cosmetic
- Fix hint: insert the new node at its index position (before the next drawn sibling) or reorder track children after paint.
- Checked by: verifier C, 2026-12-08

### HIS-05 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/reopen.verify.mjs (reopen.verify.out): a scrolled to 2500, closed; opening a by command shows y=2500 (kept place exists), Ctrl+Shift+T shows y=0. `reopen` opens with 'activate' and no landing (tab-row.ts:260), so show() zeroes scrollTop (rendered-view.ts:2837). docs/using-marxy.md:180 "at its old place" may mean only the tab slot (ClosedTab.index), so it is partly a doc gap, but the same file reopened by command keeps its place.
- Severity: S3 wrong result
- Fix hint: give the reopen open the stored place (positions.storedFor) as a landing, same cause family as HIS-02.
- Checked by: verifier C, 2026-12-08

### HIS-07 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/save-as.verify.mjs (save-as.verify.out), driving WindowTabs directly: landed X, A, B; renamed(B -> A) gives steps [X, A, A], at=2; three rounds of step(-1)/landed(.., 'back') leave at=2 each time, canBack stays true, X unreachable. Cause is landed's early return at leaving === path (window-tabs.ts:140) plus renamed not merging neighbours (:167). Model level only; the real Save As UI was not driven.
- Severity: S3 wrong result
- Fix hint: in renamed, collapse consecutive equal steps (adjusting at), or make the back/forward early return skip equal-path steps.
- Checked by: verifier C, 2026-12-08

### HIS-01 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/find1.verify.mjs (output find1.verify.out), own text: "here second" => 1 of 1 (spans two paragraphs), "Head first" => 1 of 1 (heading into paragraph), while the control "ends here" matches in-paragraph. Article is `<p>..</p>\n<p>..` so the inter-block whitespace text nodes are joined with no separator and SPACE (query.ts:7) matches them. Doc using-marxy.md:362 only promises a match for a line break inside a wrapped paragraph.
- Severity: S3 wrong result (a false match, never a missed one)
- Fix hint: skip or replace inter-block whitespace-only nodes in the index (text-index/walk) with a non-matching separator, or let SPACE match `\n` only inside one block.
- Checked by: verifier B, 2026-12-08

### HIS-02 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/hist2.verify.mjs, two runs, identical (hist2.verify.out). Fresh files c (2500) and d (1500): Back to c gives 2500, Forward to d gives 0 (expect 1500), Back to c again gives 0 (expect 2500). Control in the same run: Back then opening b by command restores 1500, so only Forward (and what follows it) loses the places. Cause not isolated; the catcher's pointer (show() zeroing scrollTop when no landing is passed, rendered-view.ts:2837) is consistent but untested.
- Severity: S2 wrong result (reading place lost for two files)
- Fix hint: compare how openAt(...,'back') and ('forward') hand the kept place to show(); give Forward the same landing, and do not let the zeroing scroll event overwrite a kept place.
- Checked by: verifier B, 2026-12-08

### HIS-03 verdict
- Verdict: BY-DESIGN
- Proof: probes/HIS/held1.verify.mjs (held1.verify.out): one press plus four event.repeat keydowns of Ctrl+Shift+K deleted one line (30 -> 29); distinct presses each delete one, so the drop is the repeat guard bind.ts:372 as the catcher says. But docs/keys.md:17 states "A held key runs its command once" and lists what repeats (cursor, Alt+arrows, undo/redo, text size, tab cycling); Source editing chords are not in it. The doc's rule "only what is reversible or only moves repeats" could be argued to cover delete-line (undo exists), so a owner choice, not a defect.
- Severity: S4 (enhancement)
- Fix hint: if wanted, set `repeats` on the Source line commands in commands/source-edit.ts and add them to the keys.md:17 list.
- Checked by: verifier B, 2026-12-08

### HIS-04 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/big1.verify.mjs (big1.verify.out): 50-line file of `rowN alpha beta gamma delta`, Mod+F "delta row2" => 1 of 11; same text at 60000 lines (1.9 MB, Lines page) => 0 of 0, while "delta" => 1 of 60000. Search panel and Line `/` not driven; code reading (refs.ts lineHits matches per line) says they cannot match across a break either. docs/using-marxy.md:362 says a space matches a line break; the doc mentions big-file lines find only as reading in passes, so the gap is undocumented rather than designed.
- Severity: S3 wrong result (missed match)
- Fix hint: for the Lines page find, match across the line join (or document that a typed space matches only within one line there).
- Checked by: verifier B, 2026-12-08

### HIS-06 verdict
- Verdict: CONFIRMED
- Proof: probes/HIS/page1.verify.mjs (page1.verify.out): on the /demo folder page (doc none) Alt+Left and Control+[ leave the pane on /demo; the head Back button then returns to /demo/a.md. historyAllowed (navigation.ts:30) returns false when openDocument() is null. BrowserBack could not be pressed by the driver (not a Playwright key), but it shares the same gate. docs/keys.md:17 says back/forward run once per press, nothing exempts pages.
- Severity: S3 wrong result
- Fix hint: drop the openDocument() test from historyAllowed; keep the editor and palette tests.
- Checked by: verifier B, 2026-12-08
