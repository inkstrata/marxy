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
