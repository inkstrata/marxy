# Hunt 08: Verification

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### VWR-01 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/sheet-media.verify.mjs (output .verify.out): real serials 0,1,2,59,60 with `yyyy-mm-dd` give 1899-12-30, 1899-12-31, 1900-01-01, 1900-02-27, 1900-02-28; 61 and 45000 are right. `clockOf` (tables.ts:625-627) subtracts 25569 days with no 1900 leap-bug correction. Reference: Excel's documented 1900 system (serial 1 = 1900-01-01, 60 = the fake 1900-02-29), from Microsoft's published description; no Excel here to show it. Whether calamine ever sends a date-coded cell in this range as a float was not driven
- Severity: S3 (agrees); serials under 61 are rare in real files
- Fix hint: in the `real` branch, for 1 <= serial < 61 add one day to the epoch offset; 60 has no real date (show 1900-02-29 or leave unapplied). Test: sheetValue on 1, 59, 61
- Checked by: verifier D, 2026-12-10

### VWR-02 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/sheet-media.verify.mjs (.verify.out): a top-level `Content-Type: message/rfc822` message parses with text null and one attachment `message/rfc822` with 0 children. docs/file-kinds.md:452 only says an attached rfc822 part opens as its own mail; no doc says a top-level one should show an empty page. The page-level text was read from code, not driven in the viewer
- Severity: S3 (agrees)
- Fix hint: in `bodies`/root handling (mime.ts:559-575, 624-626) parse a top-level rfc822 root's body as the message; test with the probe's input expecting the inner body
- Checked by: verifier D, 2026-12-10

### VWR-03 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/sheet-media.verify.mjs (.verify.out): `yyyy\-mm\-dd;@` -> "2023-03-15;@", `m/d/yy;@`, `dd/mm/yyyy;@`, `mm-dd-yy;@` and `h:mm:ss;@` (0.5 -> "12:00:00;@") all carry the suffix, because `isDateCode` reads section one but `formatDate` is handed the whole code. Reference: Excel's format rule that the later section of a date code only governs text cells (Microsoft's number-format documentation; no Excel run here)
- Severity: S2 (agrees); these codes are what Excel writes for Short Date and locale picks
- Fix hint: in sheetValueIn pass `splitSections(code)[0]` to formatDate (both the date and number branches); test: sheetValue with `m/d/yy;@`
- Checked by: verifier D, 2026-12-10

### VWR-04 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/sheet-media.verify.mjs (.verify.out): `0.00` gives 1.005 -> 1.00, 2.675 -> 2.67, 0.615 -> 0.61, 1.255 -> 1.25, 0.285 -> 0.28, plus my own 1.115 -> 1.11 and 10.235 -> 10.23, from `x.toFixed(decimals)` at tables.ts:~704 on the binary double. Reference: Excel's displayed-value rule (rounds half up on the 15 significant digits, so 2.675 shows 2.68); from Microsoft's description of 15-digit precision, not an Excel run here
- Severity: S3 (agrees)
- Fix hint: round via toPrecision(15) first (e.g. `Number(x.toPrecision(15)).toFixed(d)` or a decimal-string round); test the six values above
- Checked by: verifier D, 2026-12-10

### VWR-05 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/sheet-media.verify.mjs (.verify.out): durationWords(119.6) "1 min 60 s", 3599.6 "59 min 60 s", 7199 "1 h 60 min", 59.96 and 59.99 "60.0 s"; 5 and 125 are right
- Severity: S3 (agrees)
- Fix hint: round to whole seconds (or minutes) first, then split; for the under-60 case a value that rounds to 60.0 goes to "1 min 0 s". Test on the values above
- Checked by: verifier D, 2026-12-10

### PGS-02 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs.verify.mjs V02 (output pgs.verify.out): edit inside a two-line noted part leaves the reply text `Alpha line.\nBeta line.` while the document holds `CHANGED line.`; notes unchanged (`2-4:Alpha line.`); only a later note change redraws it with the new text. Code: tray/page.ts `refresh` is called only from `onNotes`
- Severity: S3 (agrees)
- Fix hint: mountReply should also refresh on the file's store change (or on a text-version event), not only onNotes; test: edit line 2 of a noted part with the reply open, expect the page text to change
- Checked by: verifier C, 2026-12-10

### PGS-03 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs03.verify.mjs calls the real `followLines` (note on Two., delete it, restore): 4-5:"Two." -> 3-4:"" -> 3-4:"", and reanchor on the restored text stays 3-4:"". probes/PGS/pgs.verify.mjs V03 in the browser, note on Three., store delete then undo: 6-7:Three. -> 5-6: -> 5-6: (outputs pgs03.verify.out, pgs.verify.out). Cause as named: anchor.ts followOne clamps and rewrites key to the blank line
- Severity: S3 (agrees)
- Fix hint: in followOne keep the old key when the line is deleted (or leave a tombstone) so a restored line is found by reanchor; or let undo restore the note list. Test: followLines delete-then-restore returns the original note
- Checked by: verifier C, 2026-12-10

### PGS-04 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs.verify.mjs V04 (own address :3#b in a csv, panel row `cell note :3#b`, press y): tray is `{"path":"/r/t.csv","first":1,"last":1,"text":"","note":""}`, no address. Code: notes.ts pieceOfNote falls to `{first: n.l0+1, text: n.key}` for an address note
- Severity: S2 (agrees)
- Fix hint: pieceOfNote should carry `address` (and the part's text, as `y` on the cell does); test: y on an address note, expect the tray piece to have the address
- Checked by: verifier C, 2026-12-10

### PGS-05 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs.verify.mjs V04/V05, file already open and focused, Enter on the address-note row: the only open call is `["/r/t.csv",{"at":0}]`, no address passed. That the cursor then is not on the part is from code (notes.ts goTo passes line only; partsSeek is used only in tray/page.ts), not seen in a drawn cell
- Severity: S3 (agrees)
- Fix hint: goTo/go and trayRows go take the note's or piece's address and seek it as tray/page.ts goTo does
- Checked by: verifier C, 2026-12-10

### PGS-06 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs.verify.mjs V06: `open('marxy:reply:')` gives a tab `marxy:reply:` over an empty page (no text), while `marxy:no-such-page` shows "This file could not be opened" with the reason. Code: app-pages.ts reply returns undefined with no subject
- Severity: S3 (agrees)
- Fix hint: throw in the reply page entry when subject is empty so the failed-page path runs
- Checked by: verifier C, 2026-12-10

### PGS-07 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs.verify.mjs V07: scratch with a note, reply beside it, Save As /r/hi2.md: tabs `/r/hi2.md` and `marxy:reply:untitled`; notes of /r/hi2.md hold the note; reply page reads "Reply to untitled / No notes on untitled yet"
- Severity: S3 (agrees)
- Fix hint: have the reply viewer follow the pane's path rename (or listen to the notes' move from `follow`) and redraw for the new path
- Checked by: verifier C, 2026-12-10

### PGS-08 verdict
- Verdict: DUPLICATE of PGS-03
- Proof: same cause (anchor.ts followOne clamp and key rewrite); probes/PGS/pgs03.verify.mjs reproduces delete-then-restore through `followLines` itself, which both the undo and the outside-change path use, giving 3-4:"" and staying there. The outside-change route was not driven separately
- Severity: S3 (agrees)
- Fix hint: as PGS-03; add an outside-change case to its test
- Checked by: verifier C, 2026-12-10

### PGS-01 verdict
- Verdict: CONFIRMED
- Proof: probes/PGS/pgs01.verify.mjs (output pgs01.verify.out), a shots scenario with real key presses: `e` on the note row opens the field, typed " EDITED" (field "on two EDITED"), then a store edit inserting a line at the top (what an outside change/reload does), then real Enter. The field kept its text, the note stayed `6-7:Two.:on two`, and the panel said "Kept the note". Code agrees: notes.ts keepEdit matches `n === e.note` by identity (line 98-107) while anchor.ts followOne returns a new object for a moved note, so no match and the typed text is dropped silently. The control step at the end of the probe timed out in my scenario (focus handling of my own script), so not used as proof. The outside change was a store apply, not a key in the document.
- Severity: S1 data loss (text typed by the reader is discarded with a success message; needs the file's lines to move while the field is open)
- Fix hint: keep the note's identity by its place (path plus current l0/key, or re-find via the store at Enter) instead of object identity; or have onNotes re-point `st.editing.note` at the followed copy; say "Note no longer there" instead of "Kept" when nothing matched.
- Checked by: verifier B, 2026-12-10

### UNS-02 verdict
- Verdict: CONFIRMED
- Proof: probes/UNS/cap-held-ui.verify.mjs (output probes/UNS/cap-held-ui.verify.out), 2 of 2 runs, through the UI: a replace staged into /demo/f1.txt (no pane shows it, its tab appears), the tab dragged by mouse to the front of the row, 50 more files opened; the row ends at 48 tabs, the held tab is gone, the notice reads "Closed f3.txt · the window holds 48 tabs" (the notice names an unshown tab that is not the held one only because the cap loop's last closure is f3; the held tab was among those closed earlier), and `heldStores()` still lists /demo/f1.txt, so the unsaved mark and its Save/Discard menu are lost while the store is held. window-tabs.ts:297-306 `trim` never looks at held state; docs/using-marxy.md:183 says "closes the oldest tab no pane shows" with no carve-out, and Close/Close others/Close to the right do spare held tabs (tab-row.ts:190,343,356), so it is not by design. Needs the held tab ahead of other unshown tabs (a drag or a Reopen).
- Severity: S2 (agrees; reachable only after a drag or reopen, so rare)
- Fix hint: `trim` needs the held check (pass a `isHeld(path)` into WindowTabs like `shownIn`) and to skip held tabs; test: stage, drag to front, open 48 more, assert tab still present.
- Checked by: verifier F, 2026-12-10

### VWR-06 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/fmt.verify.mjs (output fmt.verify.out): 1048575 -> "1024.0 KB", 1073741823 -> "1024.0 MB", 1099511627775 -> "1024.0 GB"; 1048523 gives "1023.9 KB". Cause is as named: the `v >= 1024` promotion test in shortSize (archive.ts:19) runs before toFixed(1) rounds
- Severity: S3 (agrees)
- Fix hint: promote while `Number(v.toFixed(1)) >= 1024`; test in core viewer tests with the boundary sizes
- Checked by: verifier E, 2026-12-10

### VWR-07 verdict
- Verdict: CONFIRMED
- Proof: Rust test (copy in probes/VWR/xiph.verify.rs, output xiph.verify.out, removed from the tree) builds a FLAC with ARTIST=Ana, ARTIST=Bo, GENRE=Rock and reads it through facts::media::read: tags are [artist Ana, genre Rock, software]; "Bo" is dropped. Same function serves Vorbis and Opus (xiph.rs:295-299)
- Severity: S3 (agrees)
- Fix hint: dedupe only the software key (vendor vs ENCODER), or join repeats of one key with ", "; extend the flac test in facts/media/tests.rs
- Checked by: verifier E, 2026-12-10

### VWR-08 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/fmt.verify.mjs (fmt.verify.out): 987654321 with `000\-00\-0000` -> "987654321-00-0000", 5551234567 with `(###) ###-####` -> "(5551234567) ###-####", both reported applied. No todo row or other finding covers placeholder runs split by literals (B49 is trailing commas and optional decimals only)
- Severity: S3 (agrees)
- Fix hint: formatNumber integer path in tables.ts should fill digit placeholders right to left across all runs; test via sheetValue with SSN, ZIP+4 and phone codes
- Checked by: verifier E, 2026-12-10

### VWR-09 verdict
- Verdict: DUPLICATE of todo row B49
- Proof: B49 (work/todo.md:145) is exactly "trailing commas (`0.0,,"M"`, `#,##0,`) show the full number", from an earlier hunt's VWR findings. Reproduced anyway in probes/VWR/fmt.verify.out: 1234567 with `#,##0,` -> "1,234,567", 2500000 with `0.0,,"M"` -> "2500000.0M", reported applied
- Severity: S3 (was S3; B49 rates it S2)
- Fix hint: see B49
- Checked by: verifier E, 2026-12-10

### VWR-10 verdict
- Verdict: CONFIRMED
- Proof: probes/VWR/fmt.verify.mjs (fmt.verify.out): Accounting code with 0 -> " $-0 " (expected "$ -"), `#.##` with 0 -> ".00", `#,###` with 0 -> "0" (Excel shows empty). Partly overlaps todo row B49 ("optional # decimals padded with zeros", the `#.##` case), but the Accounting `??` zero and the hidden-zero `#,###` are not in it, so it is not a pure duplicate
- Severity: S3 (agrees)
- Fix hint: in formatNumber, `#` and `?` placeholders print nothing/space for a leading or trailing zero digit; fix together with B49; test with the built-in Accounting code at 0
- Checked by: verifier E, 2026-12-10

### UND-01 verdict
- Verdict: CONFIRMED
- Proof: probes/UND/undo-fuse.verify.test.ts (own variant: an older edit, then the delete of the x between C3 and A9) fails; undo and a second undo both throw "byte offset 2 is a UTF-8 continuation byte", canUndo stays true, the older edit is unreachable (output in probes/UND/undo-fuse.verify.out). Same throw when an insert goes between a lead and its continuation (apply itself throws), so redo of such an edit fails too. The cause is as named: store.ts step() splices the inverse into the post-edit bytes and buffer.ts validateSpliceRange refuses it.
- Severity: S2 (agrees); needs a file with invalid UTF-8, so rare
- Fix hint: let undo/redo splice without the boundary check (the edit was legal when made), or store the inverse range checked against the pre-edit bytes; test: this probe's first case, then undo twice and compare bytes.
- Checked by: verifier G, 2026-12-10

### UND-02 verdict
- Verdict: PLAUSIBLE
- Proof: not driven in the window. Code reading: encoding.ts holds the map from the first read and fileOffset passes edited text with it; the catcher's probes/UND/sjis-stale.mjs shows the stale numbers at core level. I did not re-run it or drive the status line and persistence wiring; those would need a shots scenario over a planted Shift_JIS file.
- Severity: S3 (agrees)
- Fix hint: rebuild or splice the held map on each edit (as splice-decode does for UTF-8), or fall back to a fresh decode in fileOffset when the bytes differ from the held map's.
- Checked by: verifier G, 2026-12-10

### UND-03 verdict
- Verdict: BY-DESIGN
- Proof: docs/using-marxy.md:304 says "Every change is one step in the document's history (100 steps ...)"; store.ts:243 HISTORY_DEPTH = 100 and store.test.ts:669-675 asserts exactly HISTORY_DEPTH undos after HISTORY_DEPTH+5 edits. My own probes/UND/depth.verify.test.ts reproduces the behaviour (270 edits, 100 undone, still dirty; output depth.verify.out) but it is the documented cap. The finding's claim that the doc "says nothing of a limit" is wrong (the catcher cited other lines).
- Severity: S3 at most (was S2)
- Fix hint: none; see UND-04 for the missing notice.
- Checked by: verifier G, 2026-12-10

### UND-04 verdict
- Verdict: CONFIRMED
- Proof: probes/UND/depth.verify.test.ts: after 270 edits Undo stops at 100 with dirty still true (probes/UND/depth.verify.out). The cap is documented (using-marxy.md:304) but nothing at the limit tells the reader: pushed() (store.ts:408-411) drops silently and undo returns false with no notice. A UX gap, not a defect in the cap.
- Severity: S3 (agrees)
- Fix hint: when pushed() drops, or undo finds past empty on a dirty document, show a notice ("Older changes are no longer undoable; Discard returns to the saved file"); test: a browser test that makes 101 edits, undoes 100 and checks for the notice.
- Checked by: verifier G, 2026-12-10

### EMP-01 verdict
- Verdict: CONFIRMED
- Proof: probes/EMP/emp2.verify.mjs (output emp2.verify.out): zero-byte .pem says "0 % of the first 0 bytes are outside printable text, so it is not text." while its Encoding row says "empty"; a .pem holding `\n` says "0 % of the first 1 bytes ... so it is not text."; probes/EMP/emp.verify.out repeats the file card path. The BOM-only .svg is from the catcher's cards.out (my regex missed it). file.ts:114-117 has no n===0 / odd===0 check.
- Severity: S3 (agrees)
- Fix hint: in `whyLines` skip the "not text" line when `t.n === 0` or `t.odd === 0`; unit test on `whyLines`/`encodingWords` for empty, LF-only and BOM-only heads.
- Checked by: verifier F, 2026-12-10

### EMP-02 verdict
- Verdict: CONFIRMED
- Proof: probes/EMP/emp.verify.out: a 1-byte .csv's Metadata Size reads "1 bytes · 1 line · 0 words"; probes/EMP/emp.verify.out and emp2.verify.out: the empty .json's panel says "It does not read as JSON: at line 1, expected a value." while its Size row says "Empty: 0 bytes"; an empty .xml says "It does not read as XML: at line 1, expected an element." Metadata.ts:406 has no singular.
- Severity: S3 (agrees)
- Fix hint: use the shared byte-count words (`sizeFact`) at metadata.ts:406; skip the `failed` hero for a zero-byte file; test on the Metadata panel with a zero-byte .json and a one-byte .csv.
- Checked by: verifier F, 2026-12-10

### EMP-03 verdict
- Verdict: CONFIRMED
- Proof: probes/EMP/emp.verify.mjs, driven through the palette on a zero-byte .md (output emp.verify.out): "Copy as Markdown" gives the notice "Copied as Markdown, 0 B"; "Copy as quote" gives "Copied as Quote with source, 47 B" (an attribution with no quote). My clipboard spy captured nothing (the write goes through the shell), so that the clipboard is emptied rests on copy-write.ts reading, which the notice agrees with.
- Severity: S3 (agrees)
- Fix hint: `targetCommand.run` in copy-as.ts should say "Nothing to copy" for empty input and not write; test through the palette on an empty file.
- Checked by: verifier F, 2026-12-10

### EMP-04 verdict
- Verdict: CONFIRMED
- Proof: probes/EMP/emp.verify.mjs (output emp.verify.out): a .csv and a .tsv holding `\n` give an article 195 px high with no text and `data-marxy-empty` absent, while a zero-byte .md has it set; no word is shown.
- Severity: S3 (agrees)
- Fix hint: set the empty mark (or a "only a line ending" sentence) when the file has no content line, in rendered-view.ts:781; browser test with a `\n` .csv.
- Checked by: verifier F, 2026-12-10

### EMP-05 verdict
- Verdict: CONFIRMED
- Proof: probes/EMP/emp.verify.out: a file of `\n` gives an empty article for .md (165 px), .log, .ts (195), height 0 for .html and .eml; .json, .xml and .ipynb say "at line 2, expected ..." for a one-line file. Same cause as EMP-04 for the blank pages (same axis, so confirmed rather than duplicate); the "line 2" wording is a separate reading-position cause in core.
- Severity: S3 (agrees)
- Fix hint: fix with EMP-04; for the readers, count the failed line against the last non-empty line or report "empty" before parsing.
- Checked by: verifier F, 2026-12-10

### UNS-01 verdict
- Verdict: CONFIRMED
- Proof: probes/UNS/typed-keys.verify.mjs (output typed-keys.verify.out), a shots scenario with real key presses: X (/demo/x.txt) clean in Source, B's readFile delayed 4 s, `handle.open(B)` started, then Control+Home and `keyboard.type("TYPED ")` in the CodeMirror editor. The editor shows "TYPED x line" while B reads; B then lands (pane path /demo/b.txt), `notices: []`, no prompt; reopening X shows the original "x line\nsecond\n", the typing gone. Run 3 times, same each time. Real typing differs from the catcher's `store.apply`: Source text is not in the store (`dirty:false`; the control probe typed-keys-control.verify.mjs with no open also reads dirty:false). It counts as unsaved only through `sourceHasUnfoldedEdits()` (open.ts:398, 417-419), which `open()` asks only at call time (open.ts:1202). `openReplacing` then calls `teardownDocument(true, ...)` (open.ts:725) without asking again, so the unfolded Source text is dropped with the page. The cause the catcher names is right; the typing reaches the guard through `unfoldedAnywhere`, not store.dirty.
- Severity: S1 data loss (silent loss of typed text; needs a slow read or a queued open and typing in that window, so rare on a local disk)
- Fix hint: re-check `hasUnsavedChanges()` (including `unfoldedAnywhere`) just before `teardownDocument` in `readAndShow`; if unsaved, fold Source and ask via `confirmLeaveDocument` or abandon the open. Or make the page read-only/inert from `beginOpen`. Test: this probe's steps, asserting a prompt or that "TYPED" survives.
- Checked by: verifier A, 2026-12-10

### FMT-01 verdict
- Verdict: CONFIRMED
- Proof: probes/FMT/fmt.verify.mjs (.verify.out): `"$"#,##0.00` of -5 -> "$-5.00", `"€"0.00` of -1234.5 -> "€-1234.50", `(0)` -> "(-5)". Cause at tables.ts:718-719: `sign` is emitted after `unq(head)`. Reference: Excel's documented rule that a one-section format puts the minus at the very start (-$5.00); Microsoft number-format documentation, no Excel run here. No doc calls this meant; not a duplicate of VWR-10 or B49
- Severity: S2 (agrees)
- Fix hint: emit `sign` before `unq(head)`; test sheetValue(-5, '"$"#,##0.00') === "-$5.00"
- Checked by: verifier H, 2026-12-10

### FMT-02 verdict
- Verdict: CONFIRMED
- Proof: probes/FMT/fmt.verify.mjs (.verify.out): `hh:mm:ss.00` of 43831.123456 -> "02:57:46.00" (fraction dropped, `.0+` token prints literal zeros at tables.ts:655); 43831.9999999 with `yyyy-mm-dd hh:mm:ss` -> "2020-01-01 23:59:59" (clockOf uses getUTCSeconds, no rounding/carry). Reference: Excel rounds the time to the displayed precision and carries into the date (Microsoft documentation of time display); no Excel run here, so the exact half-second edge is medium
- Severity: S2 (agrees); S3 for ordinary sheets, since sub-second times are uncommon
- Fix hint: round the serial to the code's precision (0, or n fractional digits) before building the Clock, and format the fraction from it
- Checked by: verifier H, 2026-12-10

### FMT-03 verdict
- Verdict: CONFIRMED
- Proof: probes/FMT/fmt.verify.mjs (.verify.out): a `date` value with `[h]:mm` -> "1900-01-01 12:00" applied=false, while the same number as `real` -> "1.5". The Rust half is real: calamine 0.38 formats.rs:32 detects `[h]`/`[m]`/`[s]` as TimeDelta and formats.rs:173 hands it back as DataRef::DateTime, which sheets.rs:162/149 turns into Value::Date and :571 keeps the format index. tables.ts:769-772 then falls to the calendar fallback. Excel shows 36:00 for the cell. Not driven through a real xlsx (none built); the calamine behaviour is from its source
- Severity: S2 (agrees)
- Fix hint: in the `date` case, when the code has `[h]`/`[m]`/`[s]` (formatDate returns null), show generalNumber(v.v) with applied=false (better: format elapsed hours); or have date_value mark time deltas
- Checked by: verifier H, 2026-12-10

### FMT-04 verdict
- Verdict: CONFIRMED
- Proof: probes/FMT/fmt.verify.mjs (.verify.out): `"ID-"@` and `@" kg"` on text "abc" -> "abc" applied=true (tables.ts:759-760 returns v.v). Rust: sheets.rs:567-572 skips every cell that is not Float/Int/DateTime, so a text cell never gets a format index, and the viewer could not apply it anyway. Reference: Excel applies the text section (`@`) to text cells, per Microsoft's format-code documentation; no Excel run here. Not covered by VWR-01..10 or B49
- Severity: S3 (agrees)
- Fix hint: let text cells carry a format index (sheets.rs:571) and apply the text section (the last, or the 4th) in sheetValueIn; test with `"ID-"@`
- Checked by: verifier H, 2026-12-10

### FMT-05 verdict
- Verdict: CONFIRMED
- Proof: probes/FMT/fmt.verify.mjs (.verify.out): 0.1+0.2 with 18 zeros -> "0.300000000000000044"; 1234567890123456789 with `0` -> "1234567890123456768"; `0.0E-0` of 1234 -> "1.2E+3"; `##0.0E+0` of 12345 -> "1.2E+4" (no engineering exponent); 1e21 with `0` -> "1e+21". Reference: Excel shows 15 significant digits then zeros and uses a multiple-of-3 exponent for `##0`, per Microsoft's documentation of number precision and scientific formats; no Excel run here. Distinct cause from VWR-04 (rounding of halves) and B49 (trailing commas, # padding), though the 15-digit fix can share one pass with VWR-04
- Severity: S3 (agrees); the digits past 15 are rare, E-/engineering rarer
- Fix hint: `Number(x.toPrecision(15))` before toFixed, expand exponent form for >=1e21 by string; honour `E-` (no plus) and the `##0` exponent step
- Checked by: verifier H, 2026-12-10

### ASK-01 verdict
- Verdict: DUPLICATE of UNS-01
- Proof: probes/ASK/reread-keys.verify.mjs (output reread-keys.verify.out, 2 of 2 runs): X open in Source, `open(X,{reread:true})` with X's readFile delayed 4 s, real key presses ("TYPED ") show in the editor, then the reread lands: new store (sameStore false), text back to the disk text, no notice, no dialog. It is real and S1, but it is the same cause as UNS-01: the only dirty check is at call time (open.ts:1174/1202) and `teardownDocument` (open.ts:725) does not re-check once the bytes are read. Only the entry differs (same path, reread:true, from reopen.ts / kind.ts)
- Severity: S1 (agrees)
- Fix hint: UNS-01's fix must sit at landing (before teardownDocument, re-check hasUnsavedChanges for the store being replaced, ask or abandon), not only in the call-time guard at open.ts:1202, which skips file === currentPath(); add a test for the reread route with typing during the read. Fixing only the 1202 guard would leave this open
- Checked by: verifier I, 2026-12-10

### ANC-03 verdict
- Verdict: CONFIRMED
- Proof: probes/ANC/anc3.verify.mjs (own variant: three notes, one edit deletes all three lines; real click on the first margin box) reproduces 2 of 2 runs, in three ways of leaving: click away, Escape, Ctrl+Enter unchanged. All end `[3-4:- b:on c]`; `on d` and `on e` are gone (output in probes/ANC/anc3.verify.out). Cause as named: followOne clamps all onto one line, putNote's sameSpot filter drops the others. Not a duplicate of PGS-03/PGS-08: same clamping, but those displace a note, this one destroys others
- Severity: S1 (agrees)
- Fix hint: fix PGS-03's followOne (keep distinct lines or key) and make putNote replace only the note being edited (identity, not sameSpot); also skip the write when finish() leaves the text unchanged or on Escape. Test: apply the delete, click a box, leave, expect all notes kept
- Checked by: verifier L, 2026-12-10

### IDN-05 verdict
- Verdict: CONFIRMED
- Proof: probes/IDN/idn6.verify.mjs (output idn6.verify.out), my own layout: five tabs a..e, other pane on b, focus on e, right-click c, "Close the tabs to the right". Pairs on leaves the row as ['c.md'] with one pane; Pairs off leaves pg16, a, b, c with both panes. Code agrees: tab-row.ts:350 `right()` uses `indexOf(tab)` on an object the show's pairShown replace has swapped, giving -1.
- Severity: S2 (agrees)
- Fix hint: closeRight should recompute the index from `id` (model.byId(id)) after the await, not hold the object; a browser test with Pairs on that closes to the right and checks the row.
- Checked by: verifier O, 2026-12-10

### UNF-01 verdict
- Verdict: CONFIRMED
- Proof: probes/UNF/all.verify.mjs (output all.verify.out): five spaces typed in Source, `hasUnfoldedSource()` true, Export "Plain text", Copy instead: the notice reads "Copied v: 15 bytes of text" with the typing absent (same size as the catcher's untyped control, export-copy.out); the editor still holds the typing afterwards. Code: export.ts:324-341 reads `store.snapshot().buffer.bytes` and the `raw`/`text` paths, and export.ts has no `foldSource`
- Severity: S2 (agrees)
- Fix hint: `handle.foldSource()` at the start of the build (as search.ts:387, transforms.ts:204), or in the Export panel's run; test: type in Source, Copy, compare the clipboard
- Checked by: verifier N, 2026-12-10

### UNF-02 verdict
- Verdict: CONFIRMED
- Proof: probes/UNF/all.verify.mjs (all.verify.out): with `hasUnfoldedSource()` true and 600 ms after the last key the tab row lists the file with no `data-marxy-dirty` ("clean"), and Versions' Now reads "Nothing unsaved." (versions.ts:207 and :330 read `snap.dirty` alone). The tab does gain its "Unsaved changes" title once something redraws the row (seen after switching panels), so the sign is late, not absent
- Severity: S3 (agrees)
- Fix hint: have the unfolded-edit signal (or a fold on idle) drive the tab redraw and Versions' dirty read; not a duplicate of ASK-03/05 (those are writers that skip the fold, this is readers)
- Checked by: verifier N, 2026-12-10

### UNF-03 verdict
- Verdict: CONFIRMED
- Proof: unfolded half reproduced: probes/UNF/all.verify.mjs, Places row for the file in Source with unfolded typing has class "marxy-l-row marxy-l-open marxy-l-at marxy-l-prow" and title "/demo/v.txt", no `dirty`, no "(unsaved changes)" (all.verify.out). Held half: catcher's probes/UNF/places2.out plus places.ts:220 (`dirty` built from `handle.panes().panes` only; `heldStores()`/`unseenHeld` not consulted)
- Severity: S3 (agrees)
- Fix hint: places.ts:220 union with `heldStores()` and the unfolded-Source check; test: stage into an unshown file, open Places, expect the dirty class
- Checked by: verifier N, 2026-12-10

### UNF-04 verdict
- Verdict: CONFIRMED
- Proof: probes/UNF/all.verify.mjs: after typing in Source and searching "unsaved" in the palette only "Read the unsaved changes as a patch" is offered; "Show unsaved changes" and "Discard all unsaved changes" are missing (all.verify.out). Code: compare.ts:289 and changes.ts:203 `when` read `snapshot().dirty === true` alone. Different site from ASK-05 (that is `discardAll` run with typing; this is the offer), so not a duplicate
- Severity: S3 (agrees)
- Fix hint: make `when` count unfolded Source (ctx has the handle), or fold in `run`; one owner for "has unsaved changes" would also cover UNF-02/03
- Checked by: verifier N, 2026-12-10

### UNF-05 verdict
- Verdict: PLAUSIBLE
- Proof: code reading confirms the cause: export.ts:191-197 `storeOf` iterates `handle.panes().panes` only, and `bundleFiles` (:218-227) and the count at :502 take `dirty`/`patch` from it, so a held store (left/held.ts `heldStores`) gives dirty false and patch null; the unfolded-Source half is the same read of `snap.dirty`. Not driven: ticking an unshown held file in Places and building the zip needs a stable Places row, which the catcher's probe also could not reach (export-held.out stalls)
- Severity: S3 (agrees)
- Fix hint: `storeOf` falls back to `heldStores()`; test: stage into an unshown file, tick it, build the bundle, expect patches/<name>.patch
- Checked by: verifier N, 2026-12-10

### UNF-06 verdict
- Verdict: CONFIRMED
- Proof: probes/UNF/all.verify.mjs: file "v line\nsecond", five spaces typed after line 1 in Source (unfolded true), Transforms shows "Trim trailing spaces nothing to change" (all.verify.out); the catcher's transforms-stale.out shows "1 line" after `foldSource()`. Counts come from `docOf(ctx)` (transforms.ts:199-227) without the fold only the action does
- Severity: S3 (agrees)
- Fix hint: fold before drawing counts, or count from the Source text; test: type trailing spaces in Source, open Transforms, expect "1 line"
- Checked by: verifier N, 2026-12-10

### IDN-04 verdict
- Verdict: CONFIRMED
- Proof: probes/IDN/idn4.verify.mjs (output idn4.verify.out), 2 of 2 runs, my own file with three `## Same` and distinct bodies, cursor on same-3: after Alt+Up the order is one,three,two and the cursor stays `h:same-3` (now the section that moved down); the second Alt+Up restores one,two,three.
- Severity: S2 (agrees)
- Fix hint: after a move, re-point the cursor and `st.shut` at the moved section (key by heading start/ordinal after the edit); test: Outline with repeated headings, Alt+Up twice, assert the moved section is first.
- Checked by: verifier O, 2026-12-10

### IDN-01 verdict
- Verdict: CONFIRMED
- Proof: probes/IDN/idn1.verify.mjs (output idn1.verify.out), 2 of 2 runs, a reorder variant: note typed on Two. (index 1), then movePiece(1,-1), Enter: pieces become ["Two.:","One.:NOTE FOR TWO",...], the note on One. Code at notes.ts keepEdit/notePiece(e.i) agrees. This is the earlier of the pair: ANC-02 (appended later, same cause) is the duplicate of IDN-01. Piece twin of PGS-01, which is a different bug (note identity), not a duplicate.
- Severity: S2 (agrees; ANC-02 rated S2 data loss)
- Fix hint: hold the piece object (or a stable id) in `Editing` and look its index up at Enter; test: type, drop/move a piece, Enter, assert the note is on the original piece.
- Checked by: verifier O, 2026-12-10

### IDN-02 verdict
- Verdict: CONFIRMED
- Proof: probes/IDN/idn1.verify.mjs (idn1.verify.out), 2 of 2: note typed on piece 2, one click on its Up leaves the order One,Two,Three:n3,Four (the note kept, nothing moved); the second click moves it. Cause as stated (change blur redraws rows under the pointer, page.ts:56/152).
- Severity: S3 (agrees)
- Fix hint: do not rebuild the page for a note change (notePiece without tell, or update in place); test: type a note, click Remove/Up once, assert it acted.
- Checked by: verifier O, 2026-12-10

### IDN-03 verdict
- Verdict: CONFIRMED
- Proof: probes/IDN/idn1.verify.mjs (idn1.verify.out), 2 of 2: with "ab" typed in piece 2's note field, a collect from outside moves focus to `marxy-piece` (the row); typing "cd" then makes the row's `d` remove the piece: pieces are One,Three,Four,Five, Two gone. The key-removal that was code reading in the finding is now seen; confidence high, and it loses a whole piece (S2 arguably, undo not offered).
- Severity: S2 (was S3; a stray keystroke deletes a piece)
- Fix hint: in `draw`, when the active element is a note field keep it (and caret/value) across the rebuild, or restore focus to the same field not the row.
- Checked by: verifier O, 2026-12-10

### ASK-04 verdict
- Verdict: DUPLICATE of UNS-01
- Proof: reproduced with real keys, 3 of 3 runs: probes/ASK/rename-keys.verify.mjs (output rename-keys.verify.out). Clean /demo/x.txt in Source, y.txt's readFile delayed 4 s via h.shell, `shell.emit` of a `renamed` x->y, then Control+Home and keyboard.type("TYPED ") in CodeMirror: the editor shows "TYPED x line", pane path still /demo/x.txt; y then lands (sameStore false, text "x line\nsecond\n", dirty false, notices [], no prompt). The bug is real and the catcher's cause is right (live-reload.ts:349 asks hasUnsavedChanges before the await; open.ts:725 teardownDocument has no second look). It is the same defect as UNS-01 (verifier A, CONFIRMED): the open's teardown never re-checks, found through another entry (the watch's rename follow, `follow` = openReplacing). ASK-01 is the third entry of it. One fix at the teardown covers all three, but this entry needs its own test. Note: probes must patch `window.marxy.handle.shell.readFile`, not `window.marxy.shell` (that copy is not the one the open reads).
- Severity: S1 data loss (agrees; needs a slow read of the new name plus typing in that window)
- Fix hint: re-check hasUnsavedChanges (incl. unfolded Source) before teardownDocument in readAndShow; for the follow, if it turns dirty meanwhile, call `retarget(effect.path)` instead of landing the open. Test: this probe's steps asserting "TYPED" survives under y.txt.
- Checked by: verifier J, 2026-12-10

### ANC-02 verdict
- Verdict: DUPLICATE of IDN-01
- Proof: my own probe probes/ANC/anc02.verify.mjs (output anc02.verify.out) shows the same cause and fix site as IDN-01: field on piece 2 of 3, dropPiece(0), Enter gives `two:` / `three:NOTE FOR TWO`; label stays "Note on piece 2"; field on piece 3 with two drops leaves one piece and the note is lost; a move under the field puts the note on the other piece; no-change control is right. Cause is `Editing {kind:'piece', i}` + `notePiece(e.i)` (notes.ts:18,103; tray.ts:45), the same lines IDN-01 names. Not a duplicate of PGS-01 (that is note-object identity in `keepEdit`'s note branch, a different line and fix)
- Severity: S2 (was S2 data loss; a wrong or lost piece note, nothing in a file)
- Fix hint: as IDN-01: hold the piece (or a stable id) in `Editing`, look up its index at Enter
- Checked by: verifier M, 2026-12-10

### ANC-06 verdict
- Verdict: CONFIRMED
- Proof: probes/ANC/anc06.verify.mjs (output anc06.verify.out), real store.ts over a fake shell: a truncated notes.json and a `version: 2` file each leave the note in memory, 0 writes after setNotes + flushNotes + 600 ms, only a console.warn; the valid-file control writes once. No `.bad-` set-aside exists for notes (docs/data-on-disk.md:47 lists it as done by "the modules above"). The store header says a file it cannot read is left as is on purpose, but nothing tells the reader notes are not saved. Quit-and-reopen loss follows from the zero writes; not driven in the window
- Severity: S2 (agrees); needs a damaged notes.json, rare
- Fix hint: in `load`'s parse catch, set the file aside as `notes.json.bad-<ms>` (as kind.ts/history.ts do) and clear `readOnly`; test in store.test.ts: truncated file, setNotes, flush, expect a write and a set-aside
- Checked by: verifier M, 2026-12-10

### ANC-04 verdict
- Verdict: CONFIRMED
- Proof: probes/ANC/anc04.verify.mjs (output anc04.verify.out): scratch path `untitled`, note set, Alt+W closes it; `allNotes()` still `untitled:1`, the Notes panel lists "Untitled · not saved yet" and the note; clicking it opens a new empty tab "Untitled" on path `untitled` and the note stays `1-2:world` there
- Severity: S3 (agrees)
- Fix hint: drop the notes of an untitled path when its document closes (no other tab on it); test: close a scratch with a note, expect allNotes() empty
- Checked by: verifier M, 2026-12-10

### ANC-05 verdict
- Verdict: CONFIRMED
- Proof: probes/ANC/anc02.verify.mjs part B (output anc02.verify.out): piece collected at line 5 of a.md, two lines inserted above; the piece stays `5:Two.`, `pieceRef` writes `/r/a.md:5` while Two. is on line 7. The source button and go-to read `first` the same way (code read, not clicked). docs/using-marxy.md:338-340 says only that a piece has "its file and lines" and lasts the session, so a snapshot reading is possible; no doc says the numbers go stale
- Severity: S3 (agrees)
- Fix hint: either re-anchor pieces with followLines or label the reference as of collection; owner decision first
- Checked by: verifier M, 2026-12-10

### ANC-01 verdict
- Verdict: CONFIRMED
- Proof: probes/ANC/anc01.verify.mjs (output anc01.verify.out) runs the real Outline operation (`applyOutlineAction` 'move-up' on `# B`, one store.apply): notes `6-7:beta one:on beta` become `6-7::on beta` (key rewritten to the blank line now there), while `beta one` is now on line 3; a control note on `gamma` below the swap stays correct; undo restores `6-7:beta one`. The Alt+Up keypress itself was not pressed. Not a duplicate of PGS-03/PGS-08: same function (anchor.ts followOne) but a different branch (same-size changed region, "edited in place") and a different trigger (a reorder, not a deletion); PGS-03's fix (keep the old key on deletion) would not fix this, which needs the swap detected. docs/using-marxy.md:342 says notes follow their lines through edits
- Severity: S2 (agrees); the note ends on unrelated text with an empty key, and nothing says so
- Fix hint: in followLines, when head/tail trimming leaves a same-size region whose old lines reappear reordered in the new region, move each note to its key's new line (or stop treating an equal-count region as in place when the note's key no longer sits at its line); test: followLines on a section swap
- Checked by: verifier M, 2026-12-10

### ASK-02 verdict
- Verdict: CONFIRMED
- Proof: probes/ASK/readas-versions-restore.verify.mjs (output .verify.out, ASK02 lines): the same command on a clean file changes the page (article to log, no notice); with one edit applied the page stays article, the store stays dirty, kinds.json is written and the notice says "This file is shown as log". Cause at document/open.ts:1174 (`file === currentPath() && opts.at === undefined && hasUnsavedChanges()` returns before the `reread` check at 1176); kind.ts passes `reread: true` but it is never consulted. docs/architecture.md:212 describes `reread` as applying a kind choice, with no exception for unsaved edits. Not in todo.md or other findings.
- Severity: S3 (agrees)
- Fix hint: refuse in kind.ts when the store is dirty (as show-rendered.ts:33 does) and do not write kinds.json, or let `reread` fold and carry the edits; browser test: edit, Read as log, expect the kind attribute or a refusal notice.
- Checked by: verifier K, 2026-12-10

### ASK-03 verdict
- Verdict: CONFIRMED
- Proof: probes/ASK/readas-versions-restore.verify.mjs (ASK03 lines), driven through the real Versions panel: save once (a copy is kept), Source typed "TYPED " unfolded, j/k to the copy row, Enter, menu item Restore. Result 2 of 2 runs: store "# Title..." (copy), editor "TYPED EDIT # Title...", unfolded true, Mod+S "cancelled", notices "The copy of ... is staged over the file" then "Source in the other pane changed this file...", console error "Source held unfolded text at a repaint". No other pane exists. Cause as named: restore.ts:22-25 applies over the whole file with no foldSource.
- Severity: S2 (agrees)
- Fix hint: `await handle.foldSource()` (when it is the shown store) before the snapshot in the Versions `restore` and the compare card's call; test: type in Source, restore a copy, expect store, editor and Save to agree.
- Checked by: verifier K, 2026-12-10

### ASK-05 verdict
- Verdict: CONFIRMED
- Proof: probes/ASK/discard-stage.verify.mjs (ASK05 lines, output .verify.out), driven through the Versions panel's "Discard" button: edit applied, Source typed "TYPED " unfolded, click Discard. Store back to disk text, editor "TYPED EDIT # Title...", unfolded true, Mod+S "cancelled", notices "Back to what is on disk · u undoes that too" and "Source in the other pane changed this file...", console "Source held unfolded text at a repaint". Same landing state as ASK-03 but a different fix site (changes/page.ts discardAll vs versions/restore.ts restoreCopy), so not marked a duplicate: each needs its own foldSource, unless the repair adds one shared "fold then apply whole file" helper.
- Severity: S2 (agrees)
- Fix hint: fold Source first in `discardAll` (callers pass a store; fold when handle.document() === store), as commands/changes.ts:69 does; same test shape as ASK-03.
- Checked by: verifier K, 2026-12-10

### ASK-06 verdict
- Verdict: NOT-REPRODUCED
- Proof: probes/ASK/discard-stage.verify.mjs (ASK06 lines): Source open on /r/z.md, ticked with /r/a.md whose readFile is delayed 2.5 s (a.md sorts first), Stage clicked, then typed in Source during the wait (at the start, and with "X" inside the word "cat" being replaced; 2 runs each). The stage applied (store "dog two"), the editor kept the typing mapped through it ("dXog two"), no held-apart error, no refusal, and Mod+S answered "saved" with disk "dXog two..." (typing folded in at save). The catcher's held-apart state needs a whole-file replacement; stageInto uses minimalSplice, so typing is carried across. Only residue: text typed after Stage was clicked is not itself replaced, which is expected.
- Severity: n/a (was S2)
- Fix hint: none needed; ASK-03's landing does not follow for a minimal splice. A typed edit that deletes or replaces the very range being staged was not tried.
- Checked by: verifier K, 2026-12-10

### BAD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/BAD/history-order.verify.mjs (own probe, output history-order.verify.out): truncated history.json, the first `.bad-` write throws once, the disk then works; after load (rejects) and the quit flush the files are only history.json, holding a one-entry session history, and the original bytes exist nowhere. history.ts:257 sets `historyRead = true` before the `.bad-` write at :260; positions/layout/readings/trust set nothing before it. Not in ANC-06 (that is notes.json, never written) or todo.md; docs/data-on-disk.md:49 promises the set-aside copy.
- Severity: S2 data loss (trigger is a transient write failure on an already-corrupt file; recoverable only by hand)
- Fix hint: set `historyRead = true` only after both quarantine writes succeed (or set `historyReadOnly = true` in a catch); add a test with a `.bad-` write that throws once.
- Checked by: verifier P, 2026-12-10

### BAD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/BAD/quarantine-fail.out (catcher's, code read by me): positions.json:44-56 awaits both quarantine writes, `ensurePositions` caches the rejected promise (reading-persistence.ts:209-217) so history is never loaded and scroll persistence is never installed; no notify call on these paths. The file-not-overwritten part is deliberate (comment at persistence.ts:30 "the reader's file is never written over"); the missing notice and the extra `.bad-<ms>` on every launch when the main write is refused are the defects. Same family as ANC-06 (silent no-save), not the same code, so not a duplicate. Real window and a read-only folder not driven.
- Severity: S3 silent no-save
- Fix hint: catch the open failure, start session-only and notify once; write the `.bad-` copy only if none with identical bytes exists.
- Checked by: verifier P, 2026-12-10

### BAD-03 verdict
- Verdict: BY-DESIGN
- Proof: packages/core/src/layout/storage.test.ts:57 ("columns of the wrong shape yield an empty layout without throwing") pins the behaviour; docs/data-on-disk.md:49 promises a set-aside only for "a state file that did not parse", and these files parse. Marxy never writes such shapes, so only a hand-edited or foreign file reaches it. The inconsistency with readings.json (which sets aside a wrong `parts`) is real but cosmetic.
- Severity: S4 (hand-made files only)
- Fix hint: if wanted, treat a wrong-typed main container as quarantine in each parser, as parsePartChoicesFile does, and change the layout test.
- Checked by: verifier P, 2026-12-10

### BAD-04 verdict
- Verdict: CONFIRMED
- Proof: part-choices.ts:150-153 returns readOnly true for any non-not-found read failure; readings-file.ts:147 maps readOnly to 'newer'; settings.ts:635-637 prints "written by a newer Marxy". The catcher's probes/BAD/readings-unreadable.out shows readOnly true, quarantined false, 0 writes for an `io` error. Read-only-on-unreadable is deliberate (part-choices.ts:140 comment); the false wording and the lack of any notice are the defect. Not a duplicate of BAD-02 (different symptom, wrong message).
- Severity: S3 wrong notice
- Fix hint: carry a reason ('newer' | 'unreadable') on PartChoicesFile and give the forget refusal its own text.
- Checked by: verifier P, 2026-12-10

### FLD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/FLD/fld.verify.mjs (output fld.verify.out), own variants: two panes on one .md, left Source typed "TYPED " unfolded, click the right pane's second checkbox at once: store "TYPED # Title...- [ ] two", box unticked, no notice. Variant that first clicks the right pane's body (letting the blur fold finish), then the box: "- [x] two" ticks. So it is the race between the async blur fold and the click's baseVersion read at click.
- Severity: S3 (agrees)
- Fix hint: fold the store's Source (or re-read the version) inside the task toggle before applying, or notify when applyDocumentMutation refuses; not a duplicate of ASK-03/05 (different cause).
- Checked by: verifier Q, 2026-12-10

### FLD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/FLD/fld.verify.mjs (FLD02 lines): one pane, one staged edit, Source typed "ONE " and "TWO" unfolded, Transforms drawer menu "Undo the last change to this file": store back to old bytes, editor keeps typing, held true, notice "Source in the other pane changed this file..." in a one-pane window; Ctrl+S in the editor and h.save() both "cancelled", disk unchanged.
- Severity: S2 (agrees)
- Fix hint: route transforms.ts:315, search.ts:745, outline.ts:313 through undoDocumentEdit (which folds) instead of store.undo(); test: type in Source, panel undo, expect store, editor and Save to agree. Different fix site from ASK-03/05, so no DUPLICATE.
- Checked by: verifier Q, 2026-12-10

### FLD-03 verdict
- Verdict: CONFIRMED
- Proof: probes/FLD/fld.verify.mjs (FLD03 lines): A.md (left, Source typed unfolded) and B.md (right, focused); Search colour to color, Stage 2 places: A store "the color red", editor "TYPED # Athe colour red", held true, notices blame "the other pane", Save "cancelled", disk unchanged. Control with the typed pane focused: foldFirst folds, store "TYPED # A ...color", Save "saved". So the gap is that foldFirst folds the focused pane only. Distinct from ASK-06 (NOT-REPRODUCED: a typed pane that is focused, typing during the loop, minimal splice carries it) and from UNF-01..06 (those are readers of the unfolded text, not whole-store writers).
- Severity: S2 (agrees)
- Fix hint: in search.ts stageAll/replaceHit fold the Source of each pane whose store is a target (not just the focused handle), or refuse such a file with a word; test: two files, type in the unfocused one, Stage, expect Save to write both.
- Checked by: verifier Q, 2026-12-10

### FLD-04 verdict
- Verdict: CONFIRMED
- Proof: probes/FLD/fld.verify.mjs (FLD04 lines): A has one staged edit, Changes page in the other pane, A's Source typed "ZZ " unfolded, click the page's "Undo the last change": store at the pre-edit bytes, editor "ZZ # A...COLOUR", held true, notice "Source in the other pane...", Save "cancelled", disk unchanged. Cause as named: stepHistory (commands/edits.ts:68) folds only when the focused pane shows that store, and the page's pane does not.
- Severity: S2 (agrees)
- Fix hint: in stepHistory fold the Source of whichever pane shows `store` (find it by store, not by the focused pane); the same change would cover the page's Discard (ASK-05) only if discardAll also folds, so not marked a duplicate.
- Checked by: verifier Q, 2026-12-10

### PLC-01 verdict
- Verdict: CONFIRMED
- Proof: probes/PLC/txt.verify.mjs (output txt.verify.out): a 300-line and a 3000-line `plain text line N here` .txt scroll to 3000 and come back at 0 after open-other-file then Mod+[; a 400-line differently worded .txt (probes/PLC/all.verify.mjs) keeps 3000, so it depends on how the page's blocks come out. docs/using-marxy.md:28 promises the kept place with no exception for text files. Not in todo or other findings.
- Severity: S2 (agrees)
- Fix hint: `buildBlocksByRange` (render/post.ts:111) drops carriers whose display is not block-like (the per-line carriers are probably inline), leaving an empty list so `currentPosition` returns byte 0; fall back to the carriers' own boxes. Test: open such a .txt, scroll, Back.
- Checked by: verifier R, 2026-12-10

### PLC-02 verdict
- Verdict: CONFIRMED
- Proof: probes/PLC/all.verify.mjs (tail, all.verify.out): two panes on one file scrolled apart [9000,3000]; the reopen calls (focused first, then the others, as read-as/reopen.ts does) give [3000,3000]. Not in todo or other findings; hunt-07's B64 is not a place row.
- Severity: S2 (was S2; S3 is arguable, the reread is a rare gesture)
- Fix hint: the reread of each pane should take that pane's own current place as `at` (read it before reopening), not storedFor's single entry; test: split on one file, scroll apart, Read as, compare.
- Checked by: verifier R, 2026-12-10

### PLC-03 verdict
- Verdict: CONFIRMED
- Proof: probes/PLC/all.verify.mjs, 2 runs each: an HTML page and an .eml scrolled to 3000 come back at 0 by Back and by reopening; .txt files and the Markdown page keep 3000. docs/using-marxy.md:28 promises the kept place for every file, and nothing in docs/ exempts HTML or mail viewers (the book viewer does keep its place, via rememberFor).
- Severity: S3 (agrees)
- Fix hint: give html-page.ts and mail.ts the book viewer's `remember` route (open.ts:858-870); test: scroll, open another file, Back.
- Checked by: verifier R, 2026-12-10

### PLC-04 verdict
- Verdict: PLAUSIBLE
- Proof: probes/PLC/keys.verify.mjs (output keys.verify.out) runs `upsertStoredPosition` with `D:/Dev/x.md` and `d:/dev/x.md`: two separate entries, though `fileKey` gives both `D:/DEV/X.MD`; `..` and backslash spellings are also not the same key in the store. The storage half is shown; whether launch args, drops and links hand the app these spellings needs the real Windows window (check:tauri, not run here). Side note: `fileKey('//?/D:/Dev/x.md')` (forward-slash verbatim) returns `/?/D:/Dev/x.md` because `isWindowsPath` does not take it, so a fix keyed on fileKey needs that case too.
- Severity: S3 (agrees)
- Fix hint: key positions.json (parse, upsert, positionForOpen) by `fileKey`; unit test over the spellings above.
- Checked by: verifier R, 2026-12-10
