# Hunt 08: Findings

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### VWR-01 · A spreadsheet date cell holding serial 1 to 60 shows a day early
- Severity: S3 wrong value
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:625-627 (`clockOf`, the `real` branch), used from `sheetValueIn` (tables.ts:778-782) and the CSV copy path
- Repro: open a workbook whose cell is the number 59 (or 1, 60) with a date format code the shell sends as a number (calamine did not flag it a date, so it reaches the grid as `real`/`int` with a format code); read the cell
- Expected: Excel's reading: serial 1 = 1900-01-01, 59 = 1900-02-28, 60 = the fake 1900-02-29 (shown as such), 0 = 1900-01-00
- Actual: `(v - 25569)` days from 1970 is exact only from serial 61 on: 1 shows 1899-12-31, 59 shows 1900-02-27, 60 shows 1900-02-28, 0 shows 1899-12-30. The Cell card and the copied value carry the same wrong day
- Evidence: probe probes/VWR/serial.mjs, output probes/VWR/serial.out (`sheetValue` with format `yyyy-mm-dd`: 1 -> 1899-12-31, 59 -> 1900-02-27, 60 -> 1900-02-28, 61 -> 1900-03-01). Cells calamine itself marks as dates go through `date_value` and are right; only the number-plus-code path is off. Not built as a real .xlsx, so how often calamine leaves a date-coded cell as a float is not measured
- Confidence: medium
- Found by: catcher VWR, 2026-12-10

### VWR-02 · A message whose top level is message/rfc822 shows "no text part" instead of the message it wraps
- Severity: S3 wrong page
- Domain: mail
- Where: packages/core/src/mail/mime.ts:559-575 (`bodies` returns at once for `message/rfc822`), :624-626 (root kept as an attachment); apps/desktop/src/viewers/mail.ts:348
- Repro: open a .eml whose own header block says `Content-Type: message/rfc822` and whose body is a complete message (`Subject: Inner subject`, body `Inner body text`)
- Expected: the inner message read as the page body (or at least a clear nested-message page), as a mail client shows a forwarded-as-attachment message opened alone
- Actual: subject shows the wrapper's; no body; the page says "The message has no text part to show."; the whole file is listed as one attachment `message 1.eml` with 0 children
- Evidence: probe probes/VWR/rfc822.mjs, output probes/VWR/rfc822.out (`text: null, html: false`, `attachments: [["message/rfc822", null, 0]]`). The multipart case (rfc822 as a second part) lists it as an attachment too, which is the intended shape; only the top-level case leaves the reader with an empty page. The inner text is reachable by opening the attachment, so the loss is a click and a surprise, not data
- Confidence: medium
- Found by: catcher VWR, 2026-12-10

### UND-01 · Undo stops working for good after a delete that joined two stray bytes into one character
- Severity: S2 wrong output
- Domain: document store, undo
- Where: apps/desktop/src/document/store.ts:578-582 (`step` splices `edit.range.start` .. `+from.length` into the current buffer), packages/core/src/buffer/buffer.ts:322-323 (`validateSpliceRange` refuses a range that starts or ends inside a well-formed character), apps/desktop/src/document/store.ts:641-648
- Repro: plant a file with bytes 61 C3 78 A9 62 (a Latin-1-ish file: two stray bytes with an x between them; Source shows each stray as its own unit); in Source delete the `x` (bytes 2..3), so C3 A9 is now one valid é and the page reads "aéb"; press Undo. Also reachable from a 1-edit session on any file where an edit's inserted or removed bytes sit between a lead byte and its continuation.
- Expected: the `x` comes back and the file is 61 C3 78 A9 62 again
- Actual: `undo()` rejects with `RangeError: byte offset 2 is a UTF-8 continuation byte`; the store keeps `past` unchanged, so every later Undo throws the same error and every older edit under it can no longer be undone (the whole history is stuck behind that entry). Redo of an edit whose range ends inside a joined character fails the same way.
- Evidence: probe probes/UND/undo-fuse.test.ts (run `node --test --experimental-strip-types` from apps/desktop): after the delete the text is "aéb"; `undo()` and a second `undo()` both throw the RangeError above. A core fuzz, probes/UND/fuzz.mjs (seeds 1-3, 700 edits, LF/CRLF/stray-byte files), hit the same throw 5-6 times per seed when undoing a whole history in reverse order, always at an inserted lone lead byte (C3, F0 9F) or continuation byte (98 80, 82) that had fused with a neighbour. The inverse of a splice is not always a legal splice because the legality rule looks at the post-edit bytes.
- Confidence: high
- Found by: catcher UND, 2026-12-10

### UNS-01 · Typing in the open document while another file is still being read: the new file lands over the typing, nothing asked
- Severity: S1 data loss
- Domain: document open, close guard
- Where: apps/desktop/src/document/open.ts:1202 (the only dirty check, at call time), apps/desktop/src/document/open.ts:725 (`teardownDocument` once the new file's bytes are read, no re-check), apps/desktop/src/document/open.ts:1170-1190 (the queued open's body)
- Repro: a document X is open and clean; open a file B that reads slowly (a large file, a network or synced folder, a file queued behind another open); while the page still shows X, type in X (Source); B's first text arrives
- Expected: the guard asks ("X has changes that are not saved": Save and open / Open without saving / Dismiss), as it does when X is dirty at the moment of the open
- Actual: B replaces X, X's store is closed with its edits (`dirty: true` at close), no notice; X's tab stays and reopens from disk without the typing
- Evidence: probe probes/UNS/typed-during-open.test.mjs (browser test over the memory shell, B's readFile delayed 1.5 s, an `apply` on X's store 300 ms into the read as typing does): RESULT paneNow=/r/B.txt, X store closed with `dirty:true` and text "TYPED line", `notices: []`, tabs `/r/X.txt`, `/r/B.txt`, no unsaved mark. `open()` calls `confirmLeaveDocument` only when `hasUnsavedChanges()` is true as the open is asked (open.ts:1202); `openReplacing` never asks again before `teardownDocument(true, …)` at 725. Typing is simulated with `store.apply`, the call an edit makes; a real key press in the real window was not driven.
- Confidence: high
- Found by: catcher UNS, 2026-12-10

### UND-02 · In a Shift_JIS (or other table-mapped) file, the byte readout and saved reading place go wrong after the first unsaved edit
- Severity: S3 wrong output
- Domain: legacy encodings, status line, reading position
- Where: apps/desktop/src/document/encoding.ts:19-37 (`held` keeps the map made for the text as first read; only a save, a reload or a re-read replaces it), apps/desktop/src/document/encoding.ts:333-335 (`fileOffset` passes the edited `text` with the old table), packages/core/src/encoding/byte-map.ts:322-325 (`table` case: `seekTable` over the old table, then `f0 + (at - u0)`, capped at the old `fileBytes`), callers apps/desktop/src/source/frame.ts:231, apps/desktop/src/position/reading-persistence.ts:126
- Repro: open a Shift_JIS file of mixed kana lines (bytes 82 A0 82 A2 82 A4 0A, three times); in Source type "abcdefgh" and Enter at the top; look at the status line's "byte N" at the start of line 4 or at the end of the file (also: scroll in Rendered, then reload the app: the saved position is written through the same `fileOffset`)
- Expected: "byte 23" at the start of line 4 and "byte 30" at the end, the file's bytes as it would be written
- Actual: "byte 20" and "byte 21": the table is the old text's, so a place after the edit is looked up as if the edit was not there, and the end is capped at the old file size. Nothing rebuilds the map until the next save. The status title says "offsets are the file's bytes".
- Evidence: probe probes/UND/sjis-stale.mjs (output probes/UND/sjis-stale.out) drives `decodeBytes` then `splice` then `fileOffsetOf` with the held map: 14 right before the edit, then 20 and 21 against 23 and 30. The status-line and persistence wiring is by code reading (they pass the store's current `buffer.bytes`), not driven in the window. UTF-16 files (`units` map) count the current text and are not affected.
- Confidence: medium
- Found by: catcher UND, 2026-12-10

### VWR-03 · A date cell in Excel's own "yyyy-mm-dd;@" style shows the `;@` on the page, in the Cell card and in the copied CSV
- Severity: S2 wrong value shown on a common file
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:603-606 (`isDateCode` looks at the first section only), :757-772 and :778-782 (`formatDate(c, code)` is given the whole code, every section)
- Repro: open an .xlsx whose date cells carry the custom code `yyyy\-mm\-dd;@`, `m/d/yy;@`, `dd/mm/yyyy;@` or `h:mm:ss;@` (what Excel writes for its Short Date and ISO choices and what a date column keeps after a locale switch)
- Expected: `2023-03-15`, `3/15/23`, `15/03/2023`, `12:00:00` (the text section `;@` only applies to text in the cell)
- Actual: `2023-03-15;@`, `3/15/23;@`, `15/03/2023;@`, `12:00:00;@`; the sheet's date column reads as if corrupt, and "Copy as CSV" carries the suffix into the copy
- Evidence: probes/VWR/fmt2.mjs (`yyyy-mm-dd;@` -> "2023-03-15;@") and fmt3.mjs (a `date` value, i.e. a cell calamine itself flagged a date: text "2023-03-15;@", CSV "3/15/23;@"); outputs fmt2.out, fmt3.out. `formatNumber` splits sections (the number path is right: `0;-0;zero` works) but the date path never does. `[$-F800]dddd, mmmm dd, yyyy` (one section) is right
- Confidence: high
- Found by: catcher VWR, 2026-12-10

### VWR-04 · A number format with decimals rounds the binary value, so 1.005, 2.675, 0.615 and 1.255 show a cent low where the workbook shows it up
- Severity: S3 wrong value
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:673 (`formatNumber`) and the fixed-decimals path it uses
- Repro: a workbook cell 2.675 with format `0.00` (Excel and LibreOffice show 2.68); likewise 1.005 (1.01), 0.615 (0.62), 1.255 (1.26), 0.285 (0.29)
- Expected: the number Excel shows: it rounds half up on the value's 15 significant digits, not on the binary double
- Actual: `0.00` gives 1.00, 2.67, 0.61, 1.25, 0.28 (the double sits just under the half, so a `toFixed`-style rounding goes down). 8.345 -> 8.35 shows the same code is right when the double happens to sit above
- Evidence: probes/VWR/fmt2.mjs, output fmt2.out. A reader checking a price or a total against the page sees one cent off; the number card shows the raw value so the discrepancy is visible only against the source application
- Confidence: medium (Excel's 15-digit rounding is its documented display rule; not compared against an Excel screenshot here)
- Found by: catcher VWR, 2026-12-10

### UNS-02 · The 48-tab cap closes the tab of a file with staged changes, which Close itself refuses to do
- Severity: S2 wrong result
- Domain: tabs, held (staged) files
- Where: apps/desktop/src/frame/window-tabs.ts:297-306 (`trim` picks the first tab in row order that no pane shows, held or not), apps/desktop/src/frame/tab-row.ts:186-202 (Close refuses a held tab: "save them or discard them first"), apps/desktop/src/frame/tab-row.ts:343,356 (Close the others / to the right also spare held tabs)
- Repro: Search, Stage a replace into a file no pane shows (its tab appears, marked unsaved); put that tab ahead of other unshown tabs (drag it to the front, or Reopen a closed tab at an earlier index); open files until the row passes 48
- Expected: the held tab stays like it does for Close, Close the others and Close the tabs to the right; the cap closes an unshown tab with nothing unsaved
- Actual: `trim` closes the held tab ("Closed <name> · the window holds 48 tabs"); the unsaved mark, the "Read its changes / Save / Discard its changes" menu and the way to Close-with-question are gone with it, while the store is still held (quit still asks). The tab comes back only on the next held change.
- Evidence: model probe probes/UNS/cap-held-model.mjs: `adopt(['/held'])`, `move` to index 0, 47 `landed` opens: `held still there: false closed by cap: [ '/held' ]`. In the browser build (probes/UNS/cap-held.test.mjs) the held tab at the end of the row survived 50 opens, because new tabs open beside the current one and the cap eats from the front; so the reader needs the held tab to sit early in the row. The UI path with a dragged tab was not driven.
- Confidence: medium
- Found by: catcher UNS, 2026-12-10

### VWR-05 · A clip's length reads "1 min 60 s", "1 h 60 min" or "60.0 s" when the rounding carries
- Severity: S3 wrong text (cosmetic)
- Domain: media facts
- Where: packages/core/src/viewer/media.ts:64-73 (`durationWords`), used by `mediaLine` (:84) and the card's length row (`mediaRows`, :154)
- Repro: open a WAV, MP3 or MP4 whose duration is 119.6 s, 59.96 s or 7199 s (any clip within half a second, or half a minute for hours, below a whole minute or hour)
- Expected: "2 min 0 s", "1 min 0 s", "2 h 0 min"
- Actual: "1 min 60 s", "60.0 s", "1 h 60 min"; 3599.6 s reads "59 min 60 s"
- Evidence: probes/VWR/dur.mjs, output dur.out (119.6 -> "1 min 60 s", 179.5 -> "2 min 60 s", 59.99 -> "60.0 s", 7199 -> "1 h 60 min"). The floor is taken before the remainder is rounded, so the remainder can round up to its own unit
- Confidence: high
- Found by: catcher VWR, 2026-12-10

### PGS-01 · A note edited in the Notes panel is silently dropped if the file's lines move while the field is open
- Severity: S1 data loss
- Domain: notes
- Where: apps/desktop/src/left/panels/notes.ts:97-107 (`keepEdit` matches `n === e.note` by object identity), notes.ts:15-16 and 138 (`Editing` keeps the `Note` object the row was drawn from), notes/anchor.ts:80 (`followOne` returns a new object for every note that moved)
- Repro: planted /r/a.md (`# A`, blank, `One.`, blank, `Two.`, ...) with `proposals = { notes = true }`; a note on `Two.`; open the Notes panel, put the cursor on the note, press `e`, type ` EDITED` in the field; now change the file above the note (insert a line at the top, or an outside change); press Enter
- Expected: the note keeps "on two EDITED" and the panel says "Kept the note"
- Actual: the field still holds the typed text, Enter closes it, and the note's text is unchanged ("on two"); the typed words are gone. `keepEdit` maps over `notesFor(path)` looking for the old object; the follow pass replaced it with a moved copy, so nothing matches, and `ctx.say('Kept the note')` still runs. The same stale object feeds the field's label ("Note on a.md:5" after the note is at line 7)
- Evidence: probe probes/PGS/pgs2.test.mjs test "P2b" (run with `node scripts/browser-tests.mjs test/pgs2.test.mjs`): active field value `on two EDITED`, notes after the insert `6-7:Two.:on two`, after Enter still `6-7:Two.:on two`. Also hits a removed-then-edited note (no match, same silent keep)
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### PGS-02 · A reply page's quoted lines go stale when a line inside the noted part is edited
- Severity: S3 wrong output
- Domain: reply page
- Where: apps/desktop/src/tray/page.ts:196-205 (`refresh` runs only from `onNotes`, only for this path), apps/desktop/src/tray/markdown.ts:56 (`replyPieces` quotes `text` read at the last refresh)
- Repro: planted /r/a.md with `One.` and `One more.` on consecutive lines; a note over both lines (l0 2, l1 4); open `marxy:reply:/r/a.md` beside the document; in the document change `One more.` to `EDIT more.`
- Expected: the page "follows the file's notes as they change" and what it quotes (and so what Copy as Markdown puts on the pasteboard) is the lines as they are now
- Actual: the page still shows `One. / One more.`; the notes did not change (an edit below a note's first line moves neither key nor lines), so nothing told the page to read the text again; Copy as Markdown pastes the old words. Only an edit of the first line (which rewrites the note's key) or a note change refreshes it
- Evidence: probe probes/PGS/pgs4.test.mjs "P9": reply text before and after the edit identical (`/r/a.md:3-4One.\nOne more.n1`), notes unchanged `[{"l0":2,"l1":4,"key":"One.","text":"n1"}]`
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### PGS-03 · Undoing the deletion of a noted line does not bring the note back to it
- Severity: S3 wrong result
- Domain: notes
- Where: apps/desktop/src/notes/anchor.ts:73-78 (`followOne`: first line among the changed ones, key not found, clamped to `newEnd - 1` and the key rewritten to that line's text), notes/store.ts:149-165
- Repro: planted file `# A`, blank, `One.`, blank, `Two.`, blank, `Three.`, blank, `Four.`; note on `Two.` (line 5); delete `Two.` and the blank after it; undo (Mod+Z)
- Expected: a note follows its lines through edits and undo: after undo it is on `Two.` again (or at worst on the line it was clamped to, with a key that finds it)
- Actual: the delete leaves the note on the blank line above the gap (l0 3, key rewritten to `''`, not on `Three.`); undo restores the text but the note stays on the blank line 4 (3-4, key ''), two lines away from `Two.`; the note's key is now empty so a later reload cannot find the line either
- Evidence: probe probes/PGS/pgs1.test.mjs "P1": start `4-5:Two.:on two`, after delete `3-4::on two`, after undo `3-4::on two`
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### VWR-06 · A file just under a unit boundary reads "1024.0 KB" or "1024.0 MB"
- Severity: S3 wrong text (cosmetic)
- Domain: archive and file cards
- Where: packages/core/src/viewer/archive.ts:15-25 (`shortSize`); the one helper for every archive row, entry size, "unpacked" and "on disk" line and font/mail card that names a size
- Repro: open a zip whose entry is 1,048,575 bytes (or a font, mail part or file of 1,073,741,823 bytes)
- Expected: "1.0 MB" (and "1.0 GB")
- Actual: "1024.0 KB" and "1024.0 MB"
- Evidence: probes/VWR/size.mjs, output size.out (1048575 -> "1024.0 KB", 1073741823 -> "1024.0 MB", 1048500 -> "1023.9 KB"). The loop promotes a unit when `v >= 1024` before the value is rounded to one decimal, so anything in the last 51 bytes per KB below a boundary rounds up to the boundary
- Confidence: high
- Found by: catcher VWR, 2026-12-10

### VWR-07 · A Vorbis, Opus or FLAC file with two ARTIST (or GENRE, PERFORMER) comments shows only the first
- Severity: S3 data not shown
- Domain: media facts
- Where: apps/desktop/src-tauri/src/facts/media/xiph.rs:61-73 (`vorbis_comments`: `if !tags.iter().any(|t| t.key == key)`)
- Repro: open a .ogg, .opus or .flac whose comment block holds `ARTIST=Ana`, `ARTIST=Bo` (the Vorbis comment spec allows any field to repeat, and taggers write one per artist and one per genre)
- Expected: both artists on the card (as the file holds them), or one row naming both
- Actual: one `artist` row, `Ana`; `Bo` is dropped with no note. The same dedupe is what stops `ENCODER` and the vendor string showing as two `software` rows, but it is keyed on the display key, so it also drops genuine repeats
- Evidence: code reading only (no cargo run: a probe needs a built Rust test; the loop at xiph.rs:49-73 pushes a tag only when no tag of that key exists). Existing test names in facts/media/tests.rs do not cover a repeated field
- Confidence: medium
- Found by: catcher VWR, 2026-12-10

### PGS-04 · `y` on a note on a cell or other part (a note by address) in the Notes panel collects an empty piece from line 1
- Severity: S2 wrong output
- Domain: notes panel, tray
- Where: apps/desktop/src/left/panels/notes.ts:99-106 (`pieceOfNote`: an address note skips the bytes branch and returns `{ first: n.l0 + 1, last: n.l0 + 1, text: n.key }`, with no `address`)
- Repro: planted /r/t.csv (`a,b` / `1,2` / ...) open; `proposals = { notes = true }`; a note by address (`{ l0: 0, l1: 0, key: '', text: 'cell note', address: ':4#b' }`, as `n` on a cell writes); Notes panel, cursor on that row, press `y`
- Expected: the tray gets the cell as `y` on the cell would (text and address `:4#b`), so Copy all as Markdown quotes it
- Actual: the tray holds `{"path":"/r/t.csv","first":1,"last":1,"text":"","note":""}`: an empty piece that says line 1; the tray row reads `t.csv:1`; Copy all as Markdown writes a citation of line 1 with no text; the piece's source button opens the file at line 1. The panel says "Collected /r/t.csv:1 · 1 in the tray"
- Evidence: probe probes/PGS/pgs8.test.mjs "P13" prints the tray above
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### PGS-05 · `o`/Enter on a note by address (a cell, a page) in the Notes panel opens the file at its top and leaves the part alone
- Severity: S3 wrong result
- Domain: notes panel
- Where: apps/desktop/src/left/panels/notes.ts:76-79 (`goTo` passes `line` only; the note's address is never given to `partsSeek`), 108-120 (`go` uses `n.l0 + 1`, which is 1 for an address note); the reply page's `goTo` (tray/page.ts:76-81) does seek the address
- Repro: as PGS-04, with the file open beside or elsewhere; Notes panel, cursor on the address note's row (shown as `cell note  :4#b`), press Enter (or `O`)
- Expected: "goes to a note": the file opens with the cursor on the part (`:4#b`), as the reply page's source button does
- Actual: `handle.open('/r/t.csv', { at: 0 })`: the file opens at byte 0, the cursor is not put on the part. Same for a tray piece with an address in the panel's tray section
- Evidence: probe probes/PGS/pgs6.test.mjs "P11" records `open calls ["/r/t.csv",{"target":"other"}] ["/r/t.csv",{"at":0}]`; that the cursor is not put on the part is from the code (no `partsSeek` call in the panel), not seen in a drawn viewer
- Confidence: medium
- Found by: catcher PGS, 2026-12-10

### PGS-06 · An address `marxy:reply:` with no file opens a blank page under a raw-address tab
- Severity: S3 cosmetic
- Domain: app pages
- Where: apps/desktop/src/viewers/app-pages.ts:22 (`reply: ... subject ? ... : undefined` draws nothing, no error), document/page-address.ts:34-40 (`appPageLabel` returns null for a reply with no subject, so the tab shows the raw address)
- Repro: `handle.open('marxy:reply:')` (a typed or restored address with the path missing)
- Expected: like `marxy:no-such-page`, a failed page that says so
- Actual: a tab named `marxy:reply:` over an empty page, no message
- Evidence: probe probes/PGS/pgs1.test.mjs "P3": row `["a.md","marxy:reply:*"]`
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### VWR-08 · Social-security, ZIP+4 and similar digit-pattern formats pour every digit into the first run
- Severity: S3 wrong value
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:673-730 (`formatNumber`, the integer-digits path), reached from `sheetValueIn` (:783-785)
- Repro: a workbook cell 123456789 with Excel's Special format `000\-00\-0000` (Social Security Number), 123456789 with `00000\-0000` (ZIP+4), 5551234567 with `(###) ###-####`
- Expected: `123-45-6789`, `12345-6789`, `(555) 123-4567`
- Actual: `123456789-00-0000`, `123456789-0000`, `(5551234567) ###-####`; the page marks the cell as formatted (`applied`), so nothing tells the reader the text is wrong, and a literal `#` leaks into the page
- Evidence: probes/VWR/fmt5.mjs and fmt4.mjs (outputs fmt5.out, fmt4.out). `00000` on 12345 and `0;-0;"-"` are right; only a placeholder run split by literals fails
- Confidence: high
- Found by: catcher VWR, 2026-12-10

### VWR-09 · A format that scales by thousands (`#,##0,` or `0.0,,"M"`) is shown unscaled, as if applied
- Severity: S3 wrong value
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:673 (`formatNumber`); the trailing commas after the last digit placeholder are not read as scaling
- Repro: a workbook cell 1234567 with `#,##0,` (Excel: 1,235), `#,##0,"K"` (1,235K), `0.0,,"M"` (1.2M); 1200000 with `0.0,,"M"` (1.2M)
- Expected: values divided by 1,000 per trailing comma, as Excel and LibreOffice show them
- Actual: `1,234,567`, `1,234,567K`, `1234567.0M`, `1200000.0M`; a figure in millions reads a thousand or a million times too large, and the cell is reported as formatted (`applied`), so there is no "shown a different way" hint
- Evidence: probes/VWR/fmt5.mjs, fmt4.mjs (fmt5.out: `0.0,,"M"` 1200000 -> "1200000.0M"). Financial sheets use these formats for reports in thousands and millions
- Confidence: high
- Found by: catcher VWR, 2026-12-10

### VWR-10 · The zero of an Accounting-format cell reads "$-0" and a hidden-zero `#,###` reads "0"
- Severity: S3 wrong value
- Domain: sheets
- Where: packages/core/src/viewer/tables.ts:673-730 (`formatNumber`: digit placeholders `?`, `#` beside the decimal point and the section choice for zero)
- Repro: a cell 0 with Excel's Accounting code `_("$"* #,##0.00_);_("$"* \(#,##0.00\);_("$"* "-"??_);_(@_)` (the built-in Accounting style), then a cell 0 with `#,###`, and 0 with `#.##`
- Expected: `$ -` for Accounting (third section's `-` and two blank placeholders), an empty cell for `#,###`, `.` for `#.##`
- Actual: ` $-0 `, `0`, `.00` (the `??` and `#` placeholders print digits, as `0` would)
- Evidence: probes/VWR/fmt4.mjs, output fmt4.out. The simpler `_(* "-"_)` zero section and `0;-0;"-"` come out right (fmt5.out); a placeholder after the dash is what breaks the Accounting one. The positive and negative Accounting sections are right
- Confidence: medium (Excel's output is from the format's documented rules, not a screenshot)
- Found by: catcher VWR, 2026-12-10

### PGS-07 · A reply page open beside an unsaved document says "No notes" once the document is saved under a name
- Severity: S3 wrong result
- Domain: reply page
- Where: apps/desktop/src/tray/page.ts:182-215 (`mountReply` is fixed to the path it was opened with), notes/store.ts:137-152 (`follow(path, movedFrom)` moves the notes to the new path and tells the old one)
- Repro: new scratch document (`openScratch`) with a note on a line; Shift+Y opens `marxy:reply:untitled` beside it; Save As /r/hi.md
- Expected: the reply (one tab for each file, "follows the file's notes") carries on with the saved file's notes, or at least does not claim there are none
- Actual: the document is now `/r/hi.md` with its note; the reply tab still reads "Reply to untitled" and its page says "No notes on untitled yet. Press n on any part of it"; the buttons are gone; Shift+Y on the saved file opens a second reply tab
- Evidence: probe probes/PGS/pgs10.test.mjs "P16": paths `['/r/hi.md','marxy:reply:untitled']`, notes of `/r/hi.md`: 1, page text "No notes on untitled yet"
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### PGS-08 · An outside change that deletes a noted line moves its note onto the blank line above, with an empty key, and the line coming back does not bring it back
- Severity: S3 wrong result
- Domain: notes
- Where: apps/desktop/src/notes/anchor.ts:73-78 (same cause as PGS-03: first line among the changed ones, key not found, clamp to `newEnd - 1`, key rewritten to that line)
- Repro: planted /r/a.md (`# A`, `One.`, `Two.`, `Three.`, blank lines between), a note on `Two.`; the file changes on disk to drop `Two.` (reload), then changes back
- Expected: the note is on a line it can be found by again when `Two.` returns
- Actual: after the delete the note is `5-6` with key `''` (a blank line); after `Two.` is written back it stays at `5-6` with key `''`, on the blank line before `Two.`
- Evidence: probe probes/PGS/pgs9.test.mjs "P14": `6-7:Two.` after an outside insert (follows), `5-6:` after the delete, `5-6:` after the restore. Adds to PGS-03 (outside changes, not only undo)
- Confidence: high
- Found by: catcher PGS, 2026-12-10

### UND-03 · Undo all the way stops after 100 edits, silently; the first 170 of 270 edits can never be undone
- Severity: S2 data loss
- Domain: document store, undo history
- Where: apps/desktop/src/document/store.ts:243 (`HISTORY_DEPTH = 100`), apps/desktop/src/document/store.ts:408-411 (`pushed` drops the oldest entry)
- Repro: open a Markdown file; make 270 separate edits in scattered places (each a store `apply`, or 270 Source commits / operations); press Undo until it does nothing
- Expected: the document returns to the bytes on disk (docs/architecture.md:192 "Undo splices the old bytes back"; docs/using-marxy.md:186 "Mod+Z still undoes an edit made before you left" say nothing of a limit)
- Actual: Undo stops after exactly 100 steps with no message; the buffer is still dirty and differs from disk by the 170 oldest edits, which only Discard or a reload from disk can remove. Redo then returns exactly 100.
- Evidence: probe probes/UND/scatter2.mjs (shots, Edge, memory shell): 270 scattered inserts on a 120-section LF file, then `undo-all` returned 100 and `redo-all` 100 (output lines "lf undo-all 2578 ms 100", "lf redo-all 1986 ms 100"). The cap is in the code as a memory bound; no doc or notice tells the reader, and nothing signals the oldest edits were forgotten.
- Confidence: high
- Found by: catcher UND, 2026-12-10

### UND-04 · Reaching the 100-step undo limit gives the reader no sign that older edits are no longer undoable
- Severity: S3 wrong output
- Domain: document store, undo history
- Where: apps/desktop/src/document/store.ts:408-411 (`pushed`), docs/using-marxy.md:304
- Repro: as UND-03: 101 or more edits, then Undo until nothing happens
- Expected: some signal (a message, a disabled Undo, a count) that the oldest edits fell off the history, or a Discard offered
- Actual: Undo does nothing, quietly, while the document is still dirty against disk. Supersedes UND-03: docs/using-marxy.md:304 does state "100 steps", so the cap itself is by design; what is missing is any notice at the limit, and the architecture doc (line 192) says only "Undo splices the old bytes back".
- Evidence: probes/UND/scatter2.mjs (undo-all returned 100 after 270 edits); no notify call on the `past` slice in `pushed` or in the undo command (code reading)
- Confidence: medium
- Found by: catcher UND, 2026-12-10

### EMP-01 · The card for an empty, newline-only or BOM-only .pem or .svg says "not text" about text
- Severity: S3 wrong words
- Domain: viewers (file card)
- Where: apps/desktop/src/viewers/file.ts:114-117 (`whyLines`), :107, :91-95 (`encodingWords` handles empty, `whyLines` does not)
- Repro: plant a zero-byte `x.pem` (or `x.svg`), or one holding only `\n` or only a UTF-8 BOM; open it (browser build, `shots` scenario probes/EMP/cards.mjs)
- Expected: an empty file says it is empty; a file of one newline or a BOM is text and is not called "not text"
- Actual: zero-byte .pem: "Its first bytes, (“”), match no format the app knows." and "0 % of the first 0 bytes are outside printable text, so it is not text."; `.pem` holding `\n`: "0 % of the first 1 bytes are outside printable text, so it is not text." and Encoding "not text · 0 %"; BOM-only `.svg`: titled "An image this system cannot draw", encoding "not text · 0 %". The first line of the card's own Encoding row says "empty" for the zero case, so the card contradicts itself.
- Evidence: probe probes/EMP/cards.mjs, output probes/EMP/cards.out. `whyLines` always pushes the "so it is not text" line when there is no magic, without checking `t.n === 0` or `t.odd === 0`; `encodingWords` checks `n === 0` but not `odd === 0`.
- Confidence: high
- Found by: catcher EMP, 2026-12-10

### EMP-02 · Metadata says a one-byte file is "1 bytes", and an empty .json "does not read as JSON" while the page says it is empty
- Severity: S3 wrong words
- Domain: panels (Metadata)
- Where: apps/desktop/src/left/panels/metadata.ts:406 (`${nf(size)} bytes` with no singular), apps/desktop/src/left/panels/metadata.ts (the reading's `failed` sentence is shown for a zero-byte file)
- Repro: plant a 1-byte `a.csv` (`\n`), open, Alt+2: Size reads "1 bytes · 1 line · 0 words". Plant a zero-byte `a.json`, open, Alt+2.
- Expected: "1 byte"; for an empty file, the same "empty" the page and the Size row already say
- Actual: "1 bytes" (the file card and `sizeFact` say "1 byte"); the empty .json's hero line is "It does not read as JSON: at line 1, expected a value. Set as written." and "Nothing in the file was changed. The line named above is where reading stopped", while the page itself says "This file is empty · 0 bytes" and the Size row "Empty: 0 bytes". An empty .xml and the empty .toml/.yaml (which read as a tree with "0 keys") disagree with it in the same way.
- Evidence: probe probes/EMP/meta.mjs, output probes/EMP/meta.out; core `readingOf` for json/xml with zero bytes returns `failed: {line: 1, why: 'expected a value'}` (probes/EMP/reading2.out)
- Confidence: high
- Found by: catcher EMP, 2026-12-10

### EMP-03 · Copy as on an empty file empties the clipboard and says "Copied", and "Copy as quote" copies a bare attribution
- Severity: S3 wrong result
- Domain: commands (Copy as)
- Where: apps/desktop/src/commands/copy-as.ts:122-135 (`targetCommand.run` has no empty check), apps/desktop/src/commands/copy-write.ts (`writeCopy` writes `''` and notices "Copied as X, 0 B"), packages/core/src/operations/copy-as.ts (the `quote` target)
- Repro: open a zero-byte `a.md`; Ctrl+Shift+P, "Copy as Markdown" (or any Copy as target)
- Expected: "Nothing to copy" (the notice the command already uses when there is no input), clipboard untouched
- Actual: the clipboard is overwritten with an empty string and the notice says "Copied as Markdown". For the `quote` target the text is `"\n\n— [a.md](/x/a.md)\n"`: an attribution with no quote.
- Evidence: unit probe probes/EMP/copyas.mjs (output probes/EMP/copyas.out: every target returns `""` for empty text, `quote` returns the attribution only); the command path read in copy-as.ts:122-135 and copy-write.ts:42-55. Not driven through the palette; code reading plus unit probe, so medium.
- Confidence: medium
- Found by: catcher EMP, 2026-12-10

### EMP-04 · A .csv or .tsv holding only a line ending (or blank lines, or a BOM and a newline) reads as a blank page with an empty bar and no word
- Severity: S3 blank page
- Domain: Read, tables
- Where: apps/desktop/src/view/rendered-view.ts:781 (the "This file is empty" mark is set only for zero bytes), packages/core/src/reading/index.ts (a table reading for a file with no row of content returns null for `\n`, `\r\n`, `\r`, BOM+`\n`, and draws no columns for `\n\n`), packages/theme/src/base.css:1622
- Repro: plant `a.csv` containing just `\n` (also `\r\n`, `\r`, `\uFEFF\n`, `\n\n`; same for `.tsv`); open it in Read
- Expected: a word, as a zero-byte file gets ("This file is empty · 0 bytes"), or the lines it has
- Actual: the page is a blank article with one empty shaded bar (screenshot probes/EMP/shots/csv-lf.png); for `\n\n` the page text is whitespace only. `data-marxy-empty` is false (file is not 0 bytes) and no reading note is drawn. The Metadata panel says "Lines 1".
- Evidence: probes/EMP/tables.mjs, output probes/EMP/tables2.out (`(none)` article text for `\n`, `\r\n`, `\r`, BOM+LF) and the screenshot; core `readingOf('x.csv', [10])` is null (probes/EMP/reading2.out), so the viewer shows a rendered article with nothing in it.
- Confidence: high
- Found by: catcher EMP, 2026-12-10

### EMP-05 · The same blank page for every whitespace-only file: .md, .log, .diff, code, .html, .eml say nothing; .json/.xml/.ipynb blame "line 2"
- Severity: S3 blank page
- Domain: Read (all readings), not only tables
- Where: apps/desktop/src/view/rendered-view.ts:781 (`data-marxy-empty` is set on `bytes.length === 0` only); packages/theme/src/base.css:1622 (the only empty-file sentence); packages/core/src/reading/index.ts (json/xml/notebook `failed.line` counts the empty line after the final newline)
- Repro: plant a file holding only `\n` (or three spaces) named `a.md`, `a.log`, `a.diff`, `a.ts`, `a.html`, `a.eml`; open in Read. Then `a.json`, `a.xml`, `a.ipynb` with `\n`.
- Expected: the file's own "empty" sentence (or "only a line ending"), as a zero-byte file gets
- Actual: md, log, diff, ts: an article of 165-225 px with no text at all; html and eml: article height 0, nothing; json with `\n`: "JSON that Marxy cannot draw as a tree: at line 2, expected a value" (a file whose only line is line 1), xml and ipynb likewise "at line 2". Adds to EMP-04, whose cause (empty means exactly zero bytes) is the same; this is a different set of readers.
- Evidence: probes/EMP/ws.mjs, output probes/EMP/ws.out (text and article heights per extension)
- Confidence: high
- Found by: catcher EMP, 2026-12-10

### IDN-01 · A note typed on a tray piece in the Notes panel lands on the wrong piece when the tray changed meanwhile
- Severity: S2 wrong result
- Domain: notes panel, tray
- Where: apps/desktop/src/left/panels/notes.ts:84 (`keepEdit`, the `piece` branch calls `notePiece(e.i, ...)`), :171 (`edit(ctx, { kind: 'piece', i }, ...)`), apps/desktop/src/tray/tray.ts:46 (`notePiece` by index)
- Repro: collect four pieces (One., Two., Three., Four.) with `y`; open Notes; cursor on the third tray row; `e`; type "MY NOTE FOR THREE"; before Enter, remove the first piece (the tray page's Remove or `d`, or a Collect from another file); Enter
- Expected: the note is kept on Three., the piece it was written for
- Actual: the field still says "Note on piece 3" and Enter writes the note onto Four. (index 2 of the shortened tray); nothing says which piece took it. A piece removed past the index makes `notePiece` return silently
- Evidence: probe probes/IDN/idn1.mjs (shots, output: pieces after Enter ["Two.:","Three.:","Four.:MY NOTE FOR THREE"]). The edit holds `{kind:'piece', i}` across the rebuild that `onTray` triggers; it is the piece twin of PGS-01 (the note kind is excluded from this axis, the piece kind is not)
- Confidence: high
- Found by: catcher IDN, 2026-12-11

### ASK-01 · Typing in a file while Read as reads it again: the reread lands over the typing, nothing asked
- Severity: S1 data loss
- Domain: read as, document open
- Where: apps/desktop/src/document/open.ts:1176 (the only dirty check, `open` call time, queued), apps/desktop/src/document/open.ts:725 (`teardownDocument` once the bytes are read, no re-check), apps/desktop/src/read-as/reopen.ts:11, apps/desktop/src/commands/kind.ts:114
- Repro: open a file; Read as another kind (or Show as, or Always open this folder as); the reread is slow (large file, network or synced folder, queued behind another open); type in the page or Source before it lands
- Expected: the typing survives, or the reader is asked
- Actual: the reread replaces the store (`sameStore:false`); the typed text is gone, `dirty:false`, no notice, no tab mark
- Evidence: probe probes/ASK/reread-typed.test.mjs (browser test, memory shell, the file's readFile delayed 1.5 s, an `apply` on the store 300 ms in as typing does; output probes/ASK/reread-typed.out): RESULT sameStore false, text "# Title..." (the "TYPED" edit gone), dirty false, notices []. Same cause as UNS-01 but a different entry: the same path (`file === currentPath()`), so UNS-01's fix at `open()` for another file may not cover it (the check at open.ts:1174 is also call-time). Typing simulated with `store.apply`.
- Confidence: high
- Found by: catcher ASK, 2026-12-10

### ASK-02 · Read as on a file with unsaved changes says "shown as X" and changes nothing on the page
- Severity: S3 wrong result
- Domain: read as
- Where: apps/desktop/src/document/open.ts:1174 (`open` returns silently for the current path when dirty), apps/desktop/src/commands/kind.ts:104-106 (writes kinds.json, says it, then reopens), apps/desktop/src/commands/kind.ts:5-7 (comment says unsaved edits "meet its own prompt")
- Repro: open any Markdown file, type a character, palette: "Read this file as log"
- Expected: the page is read as log, or the reader is told it waits for save/discard (as Read as Rendered refuses with dirty changes, read-as/show-rendered.ts:33)
- Actual: notice "This file is shown as log"; the page stays an article; the choice is stored and shows only after a later reopen. No prompt: `confirmLeaveDocument` is only for another file (open.ts:1202).
- Evidence: probe probes/ASK/readas.test.mjs: RESULT1 kind0 "article", kindAfterDirty "article", notices ["This file is shown as log"], dirty true.
- Confidence: high
- Found by: catcher ASK, 2026-12-10

### FMT-01 · A negative number in a one-section currency or bracket format shows its minus inside the symbol: "$-5.00", "(-5)"
- Severity: S2 wrong output
- Domain: viewer / spreadsheets
- Where: packages/core/src/viewer/tables.ts:718-719 (the sign is put between `head` and the digits)
- Repro: a workbook with -5 in a cell formatted `"$"#,##0.00` (or `$#,##0.00`, `"€"0.00`, `[$€-407] 0.00`, `(0)`); open it in the sheet viewer or copy the sheet as CSV
- Expected: Excel puts the minus first: `-$5.00`, `-€1234.50`, `-(5)`
- Actual: `$-5.00`, `€-1234.50`, `€ -5.00`, `(-5)`; the CSV copy carries the same text
- Evidence: probe probes/FMT/fmt2.mjs (output probes/FMT/fmt2.out, first lines) calls `sheetValue` with each code; `sign` is computed from `sections.length === 1` and is emitted after `unq(head)`. Distinct from VWR-10 (zero of Accounting). Single-section currency formats are the commonest custom format a reader meets
- Confidence: high
- Found by: catcher FMT, 2026-12-10

### FMT-02 · Fractional seconds (`ss.00`) always read zeros, and seconds are cut, not rounded, so a time just under midnight shows 23:59:59 on the old day
- Severity: S2 wrong output
- Domain: viewer / spreadsheets
- Where: packages/core/src/viewer/tables.ts:655 (`.0+` token emits literal zeros), :626-629 (`clockOf` keeps `getUTCSeconds()`, dropping the fraction), :621-622 (the date path keeps whole seconds from the ISO text)
- Repro: a cell 43831.123456 with `hh:mm:ss.00` (Excel shows 02:57:46.60); a cell 43831.9999999 with `yyyy-mm-dd hh:mm:ss` (Excel rounds to the second and carries: 2020-01-02 00:00:00); a cell 0.5 s past midnight with `hh:mm:ss` (Excel 00:00:01)
- Expected: Excel's rounding of the time to the displayed precision, with the carry into the date
- Actual: `02:57:46.00`, `2020-01-01 23:59:59`, `00:00:00`; any fractional-second code prints zeros whatever the value
- Evidence: probe probes/FMT/fmt.mjs and fmt2.mjs (outputs fmt.out, fmt2.out): `hh:mm:ss.00` of 43831.123456 gives `02:57:46.00`; `hh:mm:ss.0` gives `02:57:46.0`; 43831.9999999 gives `23:59:59` same day
- Confidence: high (fractions); medium on exact Excel carry rule at the sub-second edge
- Found by: catcher FMT, 2026-12-10

### FMT-03 · A duration cell (`[h]:mm`, `[h]:mm:ss`) falls back to a calendar date: 36 hours reads "1900-01-01 12:00"
- Severity: S2 wrong output
- Domain: viewer / spreadsheets
- Where: packages/core/src/viewer/tables.ts:769-772 (the `date` case, plain fallback), :636 (elapsed codes return null); apps/desktop/src-tauri/src/tables/sheets.rs:134-139 (`date_value` drops that calamine marked it a time delta)
- Repro: a timesheet cell 1.5 with `[h]:mm` that calamine reads as a duration (Date value); open the sheet
- Expected: per the code comment and the Cell card, shown as a plain number (General) with "not applied"; Excel shows 36:00
- Actual: a number cell with `[h]:mm` shows 1.5 (right), but a cell the reader turns into a `date` value shows "1900-01-01 12:00"; a time-only duration of 18 hours shows "1899-12-31 18:00" or "1900-01-00 18:00"
- Evidence: probe probes/FMT/fmt2.mjs lines with `k:'date'` and `[h]:mm` (fmt2.out). That calamine yields `Data::DateTime` for such cells in a real xlsx is from reading sheets.rs:162 and :685, not driven (no xlsx built), so medium
- Confidence: medium
- Found by: catcher FMT, 2026-12-10

### FMT-04 · Text cells ignore the text section of their format (`"ID-"@`, `@" kg"`)
- Severity: S3 wrong output
- Domain: viewer / spreadsheets
- Where: packages/core/src/viewer/tables.ts:759-760 (text returns `v.v` raw); apps/desktop/src-tauri/src/tables/sheets.rs:571-581 (only Float, Int and DateTime cells get a format index)
- Repro: a text cell "abc" with format `"ID-"@` or `0;0;0;"Text: "@`
- Expected: `ID-abc`, `Text: abc`
- Actual: `abc`; the Cell card does not say a format was skipped
- Evidence: probe probes/FMT/fmt2.mjs text cases (fmt2.out). Code reading for the Rust half: text cells never reach `formats.of`
- Confidence: high
- Found by: catcher FMT, 2026-12-10

### FMT-05 · Digits past the 15th show the binary expansion (Excel shows zeros), and engineering and `E-` scientific codes are wrong
- Severity: S3 wrong output
- Domain: viewer / spreadsheets
- Where: packages/core/src/viewer/tables.ts:704 (`toFixed` prints exact binary digits), :691-702 (scientific path)
- Repro: 0.1+0.2 with `0.000000000000000000` (Excel 0.300000000000000000); 1234567890123456789 with `0` (Excel 1234567890123460000); 1234 with `0.0E-0` (Excel 1.2E3, ours `1.2E+3`); 12345 with `##0.0E+0` (engineering, Excel 12.3E+3, ours `1.2E+4`); 1e21 with `0` shows `1e+21`
- Expected: Excel's 15 significant digits; exponent a multiple of 3 for `##0`; no plus sign for `E-`
- Actual: `0.300000000000000044`, `1234567890123456768`, `1.2E+3`, `1.2E+4`, `1e+21`
- Evidence: probe probes/FMT/fmt.mjs and fmt2.mjs (outputs beside them); the 15-digit rule is documented by Microsoft for number display. Adds to the area of VWR-04 but a different cause
- Confidence: high on the output, medium on the Excel side
- Found by: catcher FMT, 2026-12-10

### IDN-02 · On the tray page, Remove, Up or Down pressed right after typing a note does nothing the first time
- Severity: S3 wrong result (workaround: press again)
- Domain: tray
- Where: apps/desktop/src/tray/page.ts:56 (`rows` binds `change` to `notePiece(i, ...)`), :152 (`draw` replaces every row on each tray change), tray.ts:46 (`notePiece` calls `tell`)
- Repro: Tray with four pieces; click a note field (piece 3), type a note; click Remove on piece 1
- Expected: piece 1 is removed (and the note kept)
- Actual: the mouse press blurs the field, `change` runs `notePiece`, which tells the tray, `draw` rebuilds all rows, and the button under the pointer is replaced before the click lands. Nothing is removed and nothing is said; the note is kept. A second click works
- Evidence: probe probes/IDN/idn2.mjs part B: after the first click the pieces are still ["One.","Two.","Three.:note for three","Four."]; after the second ["Two.","Three.:note for three","Four."]. Same for Up and Down (same buttons)
- Confidence: high
- Found by: catcher IDN, 2026-12-11

### IDN-03 · A change to the tray while a note is being typed on the tray page throws the field away and the rest of the typing goes to the page's keys
- Severity: S3 wrong result
- Domain: tray
- Where: apps/desktop/src/tray/page.ts:140-156 (`draw` rebuilds and refocuses the row, not the field), :99-116 (row keys `d`, `n`, `j`, `k` on the column)
- Repro: Tray page open beside a file; click a piece's note field, type half a note; collect another piece from the other pane (`y`) or remove one in the Notes panel; keep typing
- Expected: the field keeps focus and its text
- Actual: the field is replaced (its text is committed by the blur) and focus moves to the piece's row; further characters are page keys: `d` removes that piece, `n` jumps to the note, `j`/`k` move. The label and caret are gone with no sign
- Evidence: probe probes/IDN/idn2.mjs part A: after `collect` from outside, active element class is `marxy-piece` (not the input), the next typed "X" went nowhere, and the piece kept "half-typed draft". That `d` then removes the piece is by code reading (page.ts:107)
- Confidence: medium
- Found by: catcher IDN, 2026-12-11

### ASK-03 · Restoring a Versions copy while Source holds typed text: the copy is staged, Source keeps the typing, Save refuses, and the notice blames "the other pane"
- Severity: S2 wrong result
- Domain: versions restore, Source
- Where: apps/desktop/src/versions/restore.ts:22-25 (reads the copy, then `store.apply` over the whole file with no `foldSource` first), apps/desktop/src/left/panels/versions.ts:122-129, apps/desktop/src/commands/compare.ts:258; the fallback it lands in: apps/desktop/src/view/rendered-view.ts:2060 (`holdApart()` after `console.error`)
- Repro: open fixtures/demo plan in Source, type a few characters (not folded: the chip is not yet "unsaved" in the store), Versions panel, Enter on an earlier copy (or the compare card's "Restore the copy")
- Expected: the typing is folded first (as undo, redo, save and rename do, see the comment at rendered-view.ts:2054), then the copy is staged over it as one undo step; or the reader is told the typing is in the way
- Actual: the store holds the copy ("staged" notice) but the Source editor still shows the typing over the old text, held apart; Mod+S answers `cancelled` with "Source in the other pane changed this file..." with no other pane open; disk unchanged
- Evidence: probe probes/ASK/restore-source.test.mjs (output probes/ASK/restore-source.out): after typing "TYPED " in Source, `store.apply` over the whole buffer exactly as `restoreCopy` does gives applied true, editor still "TYPED # Title...", store "# Older copy", `unfolded1:true`, save "cancelled", notice as above, console error "Source held unfolded text at a repaint; the editor keeps it, held apart". The Versions panel click itself was not driven (the apply was called directly, as `restoreCopy` does). Other whole-store writers that skip the fold would land the same way; `restoreCopy` is the one reached from two places.
- Confidence: medium
- Found by: catcher ASK, 2026-12-10

### IDN-04 · Outline: moving a section whose heading text repeats leaves the cursor on the other section, so the next move undoes it
- Severity: S2 wrong result
- Domain: outline panel
- Where: apps/desktop/src/left/doc-model.ts:193 (a row's `key` is its slug numbered by position, `same`, `same-2`), apps/desktop/src/left/panels/outline.ts:279 (`k: h:${r.key}`), :260 (`shutKey` folds by the same key), :105 (`moveOne`)
- Repro: a file with `## Same` twice (changelogs repeat Added, Fixed, Notes under every release); Outline; cursor on the second Same; Alt+Up; Alt+Up again
- Expected: the cursor follows the moved section, which moves up once more (or stops at the top)
- Actual: the move swaps the two sections, but the cursor stays on key `h:same-2`, which now names the section that moved down. The second Alt+Up moves that one back up and the file is as it began, with each press saying it moved a section. The same keys carry the panel's fold state (`st.shut`), so a fold stays with the position, not the section, after a move or after a new duplicate heading is added above
- Evidence: probe probes/IDN/idn4.mjs: cursor `h:same-2` before, after the 1st and after the 2nd Alt+Up; text after the 1st press has the sections swapped, after the 2nd it is back to the original. (A side note, off axis: the swapped text lost the blank line between the two sections and gained one at the end of the file.)
- Confidence: high
- Found by: catcher IDN, 2026-12-11

### ASK-04 · The open file is renamed outside Marxy: typing made while the follow reads the new name is dropped, nothing asked
- Severity: S1 data loss
- Domain: live reload, rename follow
- Where: apps/desktop/src/document/live-reload.ts:349-354 (`hasUnsavedChanges()` decided before the awaited `deps.open`, which replaces the store), apps/desktop/src/document/open.ts:1360 (`follow` = `openReplacing`, teardown at open.ts:725 with no second look)
- Repro: a clean file open; another program renames it; the new name's read is slow (synced or network folder, antivirus); type in the page or Source before the page changes name
- Expected: the typing survives (the `retarget` path, which keeps unsaved edits under the new name, is what a dirty buffer gets)
- Actual: the follow opens the new name over a new store; the typed text is gone, `dirty:false`, no notice
- Evidence: probe probes/ASK/rename-typed.test.mjs (output probes/ASK/rename-typed.out): readFile of the new name delayed 1.5 s, `shell.emit` of a `renamed` event, an `apply` on the store 300 ms later as typing does: RESULT pathMid /r/X.md, dirtyAfterEdit true, then path /r/Y.md, sameStore false, text "# Title...", dirty false, notices []. Same cause as UNS-01 (check before the await, act after), a different entry (the watch's rename follow, with two panes on the store it loops `await deps.open` per view with the check taken once at the top). Typing simulated with `store.apply`.
- Confidence: high
- Found by: catcher ASK, 2026-12-10

### UNF-01 · Export (Copy, Save, one file) leaves out Source text that has been typed and not yet folded
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/left/panels/export.ts:324-341, apps/desktop/src/left/panels/export.ts:348
- Repro: open a .txt file; switch to Source; click in the text and type a few characters; Export panel; The file or Plain text; Copy instead (or Save)
- Expected: the copy or the saved file holds what the reader sees in Source, as Transforms, Search, Save and Changes do (they fold first)
- Actual: the output is the store's bytes without the typed text (same 15 bytes with six characters typed as with none); the notice says "Copied x: 15 bytes", no hint that text was left out
- Evidence: probe probes/UNF/export-copy2.mjs (output probes/UNF/export-copy.out): with `NOTYPE=1` and with six characters typed the notice reads the same size. `exportOne` reads `store.snapshot().buffer.bytes` and never calls `handle.foldSource()` (grep: export.ts has no foldSource, unlike transforms.ts:204, search.ts:387, commands/transform.ts:56); `hasUnfoldedSource()` stayed true after the export, so the text was never folded
- Confidence: high
- Found by: catcher UNF, 2026-12-10

### ANC-01 · Moving a Markdown section (or sorting lines) leaves its notes behind, on other text
- Severity: S2 wrong result
- Domain: notes
- Where: apps/desktop/src/notes/anchor.ts:73-78 (`followOne`: a note whose first line is among the changed lines and whose changed region kept its line count is "edited in place": it stays at its line number and takes whatever text is there as its key), anchor.ts:55-62 (`followLines`: head and tail trimming makes a swap one same-size region), apps/desktop/src/notes/store.ts:149-165
- Repro: planted /r/a.md `# A`, blank, `alpha one`, blank, `# B`, blank, `beta one`, `beta two`, blank, `# C`, blank, `gamma`; `proposals = { notes = true }`; a note on `beta one` (line 7); swap sections A and B in one edit (what Outline "move section" does, `sectionSwapOf`; any Transform that reorders lines, such as sorting, has the same shape)
- Expected: "notes ... follow their lines through edits" (docs/using-marxy.md, tray, notes and the reply page): the note goes with `beta one`, now line 3
- Actual: the note stays at lines 7-8 and its key is rewritten to the text that now sits there (a blank line): `6-7:beta one:on beta` becomes `6-7::on beta`. It no longer quotes or sits on its text, and the empty key means a later reload cannot find the line either. The text it was written on is still in the file, three lines from the top. Undo puts it back only because the key is rewritten again
- Evidence: probe probes/ANC/anc1.test.mjs test "S1" (`node scripts/browser-tests.mjs test/anc1.test.mjs`): start `6-7:beta one:on beta`, after swap `6-7::on beta`, after undo `6-7:beta one:on beta`. The swap is applied as one `store.apply` splice, as a section move is; the command itself was not pressed
- Confidence: high
- Found by: catcher ANC, 2026-12-10

### ANC-02 · A note typed on a tray piece in the Notes panel lands on another piece, or nowhere, if the tray changes under the field
- Severity: S2 data loss
- Domain: tray, Notes panel
- Where: apps/desktop/src/left/panels/notes.ts:15-16 and :95 (`Editing` keeps the piece's index `i`; `keepEdit` calls `notePiece(e.i, ...)`), apps/desktop/src/tray/tray.ts:46-51 (`notePiece` by index), tray.ts:28-32 and :34-43 (`dropPiece`, `movePiece` shift indexes)
- Repro: `proposals = { notes = true }`; three pieces in the tray (`y` three times); Notes panel, cursor on the second piece, `e`, type a line of note; before Enter the tray changes (a piece dropped or moved from the tray tab or the panel's `d`, or a later `y` on another pane does not shift, but a drop or reorder does); Enter
- Expected: the note goes to the piece the field was opened on
- Actual: it goes to whatever piece now has that index: dropping piece 1 while the field is on piece 2 puts the text on piece 3's old neighbour; dropping the first of three with the field on the second puts "NOTE FOR TWO" on `three`; with the field on the last piece the index no longer exists and `notePiece` returns without a word. The field's label is also stale ("Note on piece 3" with two pieces left). Same family as PGS-01 (identity kept across a change), a different place: this is the tray-piece edit index the PGS catcher listed as not reached
- Evidence: probe probes/ANC/anc1.test.mjs test "S2" (edit piece 2 of `one,two,three`, `dropPiece(0)` while the field is open, Enter): pieces `two:` and `three:NOTE FOR TWO`; with the field on piece 3 (first run) the label reads "Note on piece 3" and pieces end `two:`, `three:` (note gone). The drop is a direct `dropPiece` call, what the tray tab's Remove or `d` calls
- Confidence: high
- Found by: catcher ANC, 2026-12-10

### ANC-03 · Two notes that end up on one line: opening one in the margin and leaving deletes the other
- Severity: S1 data loss
- Domain: notes
- Where: apps/desktop/src/notes/anchor.ts:73-78 (`followOne` clamps every note whose line was deleted onto the same line above, so they share `l0`), anchor.ts:88-91 (`putNote` drops every note with `sameSpot`, then adds the one), apps/desktop/src/notes/margin.ts:136-142 (`finish(true)` calls `putNote` even when the text is unchanged), margin.ts:147 (`beginNote` takes the first note on the spot)
- Repro: planted /r/a.md `# A`, blank, `- a`, `- b`, `- c`, `- d`, `- e`; notes on `- c` and `- d`; delete the lines `- c` and `- d` in one edit (or an outside change); in Read, click the first note's box, then click away
- Expected: both notes still there (each is the reader's text, kept in notes.json); at worst the first one unchanged
- Actual: both notes had moved onto `- b` (`3-4:- b:on c`, `3-4:- b:on d`), drawn as two boxes. After the click and leave only `3-4:- b:on c` is left: `on d` is gone, with no notice and nothing to undo (the file's undo does not bring a note back). Without any click the Notes panel also lists two rows with the same row key `n|/r/a.md|1` (duplicate `data-marxy-left-row`). Same cause as PGS-08 (clamping a deleted line's note onto a line above), but the harm is different: a note is lost, not displaced
- Evidence: probe probes/ANC/anc3.test.mjs "C3": before `[3-4:- b:on c, 3-4:- b:on d]`, boxes `3|on c`, `3|on d`, after click and leave `[3-4:- b:on c]`. probes/ANC/anc2.test.mjs "C1" shows the panel's duplicate keys and that on blank lines (a key-less carrier) the stacked notes are not drawn at all (`boxes []`) though they are listed and counted
- Confidence: high
- Found by: catcher ANC, 2026-12-10

### UNF-02 · While Source text is typed and not folded, the tab, Versions and the panel badge all say nothing is unsaved
- Severity: S3 wrong state shown
- Domain: frame, versions
- Where: apps/desktop/src/frame/tab-row.ts:159, apps/desktop/src/left/panels/versions.ts:207, apps/desktop/src/left/panels/versions.ts:330
- Repro: open a .txt file; switch to Source; type a few characters; look at the tab's close button; open the Versions panel
- Expected: the tab's close button is marked "Close (unsaved changes)" and Versions' Now offers the patch, Save and Discard (docs/using-marxy.md "An unsaved document is marked on its close button"; "Versions: what is unsaved now")
- Actual: the close button reads "Close", no `data-marxy-dirty`, no title "Unsaved changes", even 3.5 s after the last key; Versions says "Nothing unsaved." with Source showing "TYPED x line" and `hasUnfoldedSource()` true; the Versions rail badge is absent. Quitting and Close do ask (close.ts), so nothing is lost; only the signs are wrong
- Evidence: probes probes/UNF/tabmark.mjs and probes/UNF/panels.mjs: tab row lists "/demo/x.txt" with no `*DIRTY*`, Versions panel text "NOW not written until Ctrl+S Nothing unsaved.". `dirtyPath` is `p.content.hasUnsavedChanges()` (which does count unfolded text) but the row redraws only on store events, and typing in Source fires none; Versions reads `snap.dirty` alone and the badge `store.snapshot().dirty`. Also the pane head chip "Unsaved" does not appear (no head element mentions it). Related to UNS-01's verification, not UNS-02
- Confidence: high
- Found by: catcher UNF, 2026-12-10

### ASK-05 · Discard all unsaved changes with text typed in Source: says "Back to what is on disk", Source keeps the text, Save is refused for a pane that is not there
- Severity: S2 wrong result
- Domain: changes, Source
- Where: apps/desktop/src/changes/page.ts:114-132 (`discardAll` reads `store.snapshot()` and applies over the whole file with no `foldSource`), callers apps/desktop/src/commands/changes.ts:205, left/panels/versions.ts:211,233, frame/tab-row.ts:198,323, changes/page.ts:97
- Repro: edit a file so it is unsaved, open Source, type more (not yet folded), palette "Discard all unsaved changes" (or Versions `x`, the Changes page's "Discard them all")
- Expected: the unfolded typing is folded in first (so the discard covers it and the page shows disk), as Stage, transforms and the part commands do (`foldFirst`, commands/changes.ts:69)
- Actual: the store goes back to disk and the notice says so; the editor still shows the typed text and the old edit, held apart; Mod+S answers `cancelled` with "Source in the other pane changed this file...", with no other pane. The reader sees a document that is neither discarded nor savable.
- Evidence: probe probes/ASK/discard-source.test.mjs (output probes/ASK/discard-source.out): store dirty, "TYPED " typed in Source, `changes.discard` run: cm1 "TYPED X Title...", store "# Title\n\nsecond line\n", dirty1 false, unfolded1 true, save "cancelled", notices ["Back to what is on disk · u undoes that too", "Source in the other pane changed this file..."], console error "Source held unfolded text at a repaint". Same cause as ASK-03 (whole-store writers that skip the fold). Palette command driven, not the Versions panel click.
- Confidence: high
- Found by: catcher ASK, 2026-12-10

### ASK-06 · "Stage N places in M files" folds Source once, then reads file after file: typing in the open file meanwhile is held apart and the replacement misses it
- Severity: S2 wrong result
- Domain: search panel, Stage, Source
- Where: apps/desktop/src/left/panels/search.ts:437-441 (`foldFirst` once before the loop; each turn `await storeToStage` reads a file not yet open, left/held.ts:54-80), search.ts:407 (the same for one `replaceHit`), then `stageInto` at search.ts:446
- Repro: Source open on file A, which is ticked among many files; Stage; while the later files are read (a big set, slow folder), type in A's Source; A's turn comes
- Expected: A's typing is folded before A's text is worked out, or the stage refuses A with a word
- Actual: `replaceAll` is worked out on A's store text, which lacks the typing, and applied; the editor goes held apart (the ASK-03 state: typing kept, Mod+S refused with "Source in the other pane changed this file"), and the notice says "Staged ... each file its own undo"
- Evidence: code reading plus ASK-03's probe for the landing state (probes/ASK/restore-source.out: `store.apply` with Source unfolded). The Stage click and the slow read were not driven. `baseVersion: snap.version` is taken after the awaits, so it guards nothing here.
- Confidence: medium
- Found by: catcher ASK, 2026-12-10

### UNF-03 · Places marks no unsaved dot on a file staged by Replace that no pane shows, nor on one with unfolded Source text
- Severity: S3 wrong state shown
- Domain: left panels (places)
- Where: apps/desktop/src/left/panels/places.ts:220, apps/desktop/src/left/panels/places.ts:328, apps/desktop/src/left/panels/places.ts:335
- Repro: Search an indexed file's text and Stage a replacement into a file that is not open (or stage via held), then open Places and find it; also type in Source in another file without leaving Source
- Expected: its row carries the unsaved mark and the title "(unsaved changes)", as its tab does (docs/using-marxy.md line 246: Places' text includes "unsaved changes")
- Actual: the tab row marks the staged file unsaved, Places' row has no dirty class and no "(unsaved changes)"; same for the file whose Source text is typed and not folded
- Evidence: probe probes/UNF/places2.mjs (output probes/UNF/places2.out). `dirty` is `handle.panes().panes.filter(p => p.content.store()?.snapshot().dirty)`: only stores a pane shows, and `snapshot().dirty` alone, so `heldStores()` (left/held.ts:114) and `sourceHasUnfoldedEdits()` are both missed. search.ts:465 `unsavedCount` does add heldStores, so the two panels disagree
- Confidence: high
- Found by: catcher UNF, 2026-12-10

### ANC-04 · Notes on a scratch document outlive it: the Notes panel keeps listing them, and clicking one opens an empty Untitled
- Severity: S3 wrong result
- Domain: notes, scratch documents
- Where: apps/desktop/src/notes/store.ts:99-101 and :149-167 (`follow` does nothing when the store is gone but `seen`; no code removes the notes of an `untitled` path when its document closes; `load` and `formatNotesFile` only filter untitled paths on read and write), apps/desktop/src/left/panels/notes.ts:141-144 and `goTo`
- Repro: `proposals = { notes = true }`; open a file; open a scratch document (new document), write a margin note on it; close its tab (Alt+W; nothing unsaved asked); open the Notes panel
- Expected: a note goes with its document: a closed scratch document's notes are gone (they are "kept in memory only", store.ts header, and nothing can show their lines again)
- Actual: the panel still shows the group "Untitled · not saved yet" with the note, and the badge/subject count includes it for the rest of the session; clicking the row opens a new empty tab "Untitled" on the same path `untitled`, where the old note is attached to text it was never written on (its key `world` is not in the empty document, so the next follow clamps it onto line 1)
- Evidence: probe probes/ANC/anc4.test.mjs "D1": after Alt+W tabs `["a.md"]`, `allNotes()` still `untitled:1`, panel rows `f|untitled|Untitled…not saved yet1`, `n|untitled|1|scratch note`; after the click tabs `["a.md","Untitled"]`, focused path `untitled`. What the new tab's text is was not read
- Confidence: high
- Found by: catcher ANC, 2026-12-10

### IDN-05 · With Pairs on, "Close the tabs to the right" closes every tab, the ones to the left and the other pane included
- Severity: S2 wrong result
- Domain: tab row
- Where: apps/desktop/src/frame/tab-row.ts:350 (`closeRight` holds the `WindowTab` object across `await row.show(id)` and then calls `model.tabs.indexOf(tab)`), apps/desktop/src/frame/window-tabs.ts:330 (`pairShown` -> `replace` makes a new tab object), :346 (`replace`)
- Repro: Settings, Proposals: Pairs on. Open a, b, c, d in one pane and a in the other; focus the pane showing d; right-click the tab b, "Close the tabs to the right"
- Expected: c and d close; the row is the tabs up to and including b
- Actual: the row is left with b alone and both panes show b. The show lands a tab and `pairShown` replaces the object `closeRight` holds, so `indexOf(tab)` is -1 and `right()` becomes `slice(0)`, every tab. Without Pairs the same steps leave `pg16-upgrade-plan.md, a.md, b.md` as expected. Tabs with unsaved changes are protected by the close's prompt; the rest are closed (Reopen brings them back one at a time). The same replace-by-copy happens for a glance tab kept by an edit (tab-row.ts:682), which can also feed this
- Evidence: probe probes/IDN/idn6.mjs, run twice: Pairs on gives `row after [ 'b.md' ]`, `IDN_PAIRS=0` gives `[ 'pg16-upgrade-plan.md', 'a.md', 'b.md' ]`
- Confidence: high
- Found by: catcher IDN, 2026-12-11

### UNF-04 · "Show unsaved changes" and "Discard all unsaved changes" are not offered while the edit is typed Source text not yet folded
- Severity: S3 wrong state shown
- Domain: commands (compare, changes), line
- Where: apps/desktop/src/commands/compare.ts:289, apps/desktop/src/commands/changes.ts:203, apps/desktop/src/line/scopes-rows.ts:435
- Repro: open a .txt file; Source; type a few characters; Ctrl+K and type "unsaved"
- Expected: the same three commands that appear once the edit is in the document (Show unsaved changes, Read the unsaved changes as a patch, Discard all unsaved changes), as "Read the unsaved changes as a patch" already is
- Actual: only "Read the unsaved changes as a patch" is offered; the other two (and the Line's "The file on disk, against your unsaved changes" row, scopes-rows.ts:435) appear only after the Source text is folded by leaving Source or saving. Their `when` reads `snapshot().dirty === true` alone, and `run` itself (compare.ts:292) returns when `!snap?.dirty` with no fold first
- Evidence: probe probes/UNF/compare-offer.mjs, output probes/UNF/compare-offer.out: UNFOLDED lists 1 row, after `foldSource()` (store dirty true) FOLDED lists 3. Compare is the one reader that would show the reader what the typed edit is
- Confidence: high
- Found by: catcher UNF, 2026-12-10

### ANC-05 · A tray piece keeps the line numbers it was taken at: after an edit above it, its source button, its go-to and the copied reference point at other lines
- Severity: S3 wrong result
- Domain: tray
- Where: apps/desktop/src/tray/tray.ts:5-18 (a piece is a plain `{path, first, last, text}` kept in a module list; nothing subscribes to the file's store or `onChangesSummary`), apps/desktop/src/tray/page.ts:44-46 and :114 (`kit.open(p.path, { beside: true, line: p.first })`), apps/desktop/src/left/panels/notes.ts:156 (`goTo(ctx, p.path, p.first)`), apps/desktop/src/tray/markdown.ts:17-18 (`pieceRef` writes `path:first-last` into the copied Markdown)
- Repro: in a file with `One.` on line 3 and `Two.` on line 5, `y` on `Two.`; insert two lines at the top (or delete line 1, or change the file outside); open the tray (Shift+T); press the piece's source button, or Copy all as Markdown
- Expected: the doc says each piece "keeps the file and lines it came from, so what you gather can be checked" and notes "follow their lines through edits"; a piece of the same tray should either follow its lines the way a note does or say its lines are those of the file as it was
- Actual: the source button opens the file at line 5, which is now `One.` (or nothing, past the end after a delete); Copy all as Markdown writes `a.md:5` for text that is now on line 7; nothing on the page says the numbers are of an older text. The quoted text itself stays the old words, so a reader checking `a.md:5` against the quote finds a mismatch
- Evidence: code reading alone (the three call sites above read `first`/`last` as given; no code path rewrites a piece); the tray list is not a store, `collect`/`collectMany`/`notePiece`/`movePiece`/`dropPiece` are its only writers. Not driven in a browser. Whether the owner means pieces to be a snapshot is not stated in docs/using-marxy.md:338-340, which only says "It lasts for the session"
- Confidence: medium
- Found by: catcher ANC, 2026-12-10

### ANC-06 · A notes.json that does not parse: every note written this session is silently never saved, and the file is not set aside like the other state files
- Severity: S2 data loss
- Domain: notes, state files
- Where: apps/desktop/src/notes/store.ts:86-91 (a parse error sets `readOnly = true` and only `console.warn`s), store.ts:99-101 (`write` returns at once while `readOnly`), apps/desktop/src/notes/margin.ts:154-157 (`flushNotesAtExit` then writes nothing); docs/data-on-disk.md:47 ("`<file>.bad-<ms>`: a state file that did not parse, set aside, by the modules above") against store.ts, which never sets it aside
- Repro: put a truncated notes.json (`{"version":1,"files":{"/r/a.md":[`) in the data folder (a sync tool or a crash can leave one; any `version` other than 1 does the same); open a file; write margin notes; quit and reopen
- Expected: like positions.json, readings.json and the others, the unreadable file is set aside as `notes.json.bad-<ms>` and notes are kept in a fresh file; or at least the reader is told that notes are not being saved
- Actual: the notes show in the margin and the Notes panel all session, but no write ever happens (`readOnly` is never cleared) and no notice is shown; after a restart they are gone, and the broken file is still in place so it happens again next session. The only trace is a `console.warn` the reader never sees
- Evidence: code reading alone (the three places above); the existing unit test `store.test.ts:59` covers a read that *failed* (retried, merged later) but nothing covers one that *parsed badly*. Not driven
- Confidence: medium
- Found by: catcher ANC, 2026-12-10

### UNF-05 · A zip bundle of ticked files leaves out the patch of a file with staged changes that no pane shows, and the manifest note that unsaved changes exist
- Severity: S3 wrong output
- Domain: export
- Where: apps/desktop/src/left/panels/export.ts:191-197, apps/desktop/src/left/panels/export.ts:218-227, apps/desktop/src/left/panels/export.ts:502, apps/desktop/src/left/panels/export.ts:352
- Repro: Search, Stage a replacement into a file that is not open (it becomes held; its tab shows it unsaved); tick that file in Places; Export, "The files ticked in Places", zip bundle with "Unsaved changes, as patches"
- Expected: patches/<name>.patch for the staged file, "Unsaved changes, as patches" counting it, and export.ts's own "n files have unsaved changes" warning (model.ts:231) naming it
- Actual: `storeOf` looks only at stores some pane shows, so the held store is never found: `dirty` is false, `patch` null, the count at line 502 is 0, and the multi-file text forms (line 352) read the disk copy. The bundle carries no sign that the file has staged changes. Per the same code, a file whose Source text is typed and not folded is also reported clean (`snap.dirty`)
- Evidence: code reading alone (a probe of the real Places tick path stalled on an unstable row, probes/UNF/export-held.mjs): `storeOf` iterates `handle.panes().panes` and the held stores (left/held.ts `heldStores`) are not consulted, though search.ts:465 `unsavedCount` does add them; `docs/using-marxy.md` line 265 promises "unsaved changes as patches". Confirmed that the same file is marked unsaved in the tab row (probes/UNF/places2.out)
- Confidence: medium
- Found by: catcher UNF, 2026-12-10

### UNF-06 · Transforms says "nothing to change" for text typed in Source that the row would change
- Severity: S3 wrong state shown
- Domain: transforms
- Where: apps/desktop/src/left/panels/transforms.ts:199-206, apps/desktop/src/left/panels/transforms.ts:227
- Repro: open a .txt; Source; type five spaces at the end of line 1; open Transforms
- Expected: "Trim trailing spaces 1 line" (what it reads once the typing is in the document)
- Actual: "Trim trailing spaces nothing to change" (and every other row's count is for the store's text, not the Source text on screen); the row still works when pressed, because `freshDoc` folds first, so a reader who believes the label never presses it
- Evidence: probe probes/UNF/transforms-stale.mjs (output transforms-stale.out): unfolded shows "nothing to change", after `foldSource()` the same row reads "1 line"; probes/UNF/transforms-click.mjs shows the click still stages. The counts are drawn from `docOf(ctx)` without the fold that only the action does
- Confidence: high
- Found by: catcher UNF, 2026-12-10

### FLD-01 · A task checkbox clicked in one pane, while the other pane of the file has typed Source text, does nothing and says nothing
- Severity: S3 silent drop
- Domain: panes, tasks
- Where: apps/desktop/src/render/tasks.ts:52-58 (`baseVersion` is the page's version, read at the click), apps/desktop/src/commands/edits.ts:27-47 (`applyDocumentMutation` returns false with no notice), apps/desktop/src/selection/apply.ts:28-36 (a `false` just closes the palette), apps/desktop/src/pane/modes.ts:24 (the blur fold is `void`, started at mousedown)
- Repro: open one .md file with `- [ ] one` in two panes; left pane to Source, type a few characters (not folded); click the checkbox of the right (Read) pane
- Expected: the box ticks (the typing is folded first, as a click away from Source folds it), or a notice says why not
- Actual: the file keeps `- [ ] one`; no notice, nothing staged. The typing was folded by the blur (store reads `TYPED # Title...`), so the click's `baseVersion` is one behind and the store refuses it. A second click works.
- Evidence: probe probes/FLD/task-click.test.mjs (run `node --test` from the worktree root; imports `apps/desktop/test/support`). With typing: store `TYPED # Title\n\n- [ ] one`, notices `[]`. Control (`NOTYPE=1`, same clicks, no typing): `- [x] one`. Same shape for any writer whose version is read from the page at the click and whose store write has no fold of its own.
- Confidence: high
- Found by: catcher FLD, 2026-12-10

### BAD-01 · A history.json that did not parse is written over with no copy kept when the first attempt to set it aside fails
- Severity: S2 data loss
- Domain: state files, history
- Where: apps/desktop/src/palette/history.ts:257-265 (`historyRead = true` is set before the quarantine writes), :279-283 (`savePaletteHistory` writes whenever `historyRead && !historyReadOnly`), packages/core/src/position/persistence.ts:49-53 and the twins in layout, frame, readings, trust
- Repro: history.json holds truncated JSON; the write of `history.json.bad-<ms>` fails once (disk full, a lock, a sync client); open a file; quit
- Expected: nothing is written over history.json until its bytes are set aside (positions, layout, frame, readings and trust all leave the original alone when the `.bad-` write throws)
- Actual: `loadPaletteHistory` rejects, but the module is already marked read and not read-only; the debounced save and the quit flush then write a session-only history over the unparseable file. No `.bad-` file exists, no notice. Sibling modules are safe on this step (original intact in the probe)
- Evidence: probe probes/BAD/quarantine-fail.mjs, output probes/BAD/quarantine-fail.out: "history failBad REJECTED disk full ... history after flush: files /data/history.json | main now: { "version": 1, "opens": [ { "path": "/r/a.md"" and no `.bad-` file; the other five modules print "original intact: true". A truncated history.json is recoverable by hand (the opens, pins and recent roots), so the loss is real though the trigger is a transient write failure
- Confidence: high
- Found by: catcher BAD, 2026-12-10

### BAD-02 · A state file that did not parse, with the folder or file refused for writing, switches positions, layout, frame, readings and trust off for the session with nothing said
- Severity: S3 silent no-save
- Domain: state files
- Where: packages/core/src/position/persistence.ts:44-56 (`open` awaits both quarantine writes), layout/persistence.ts:44-70, layout/frame-storage.ts:195-205, reading/part-choices.ts:150-166, apps/desktop/src/trust/trust.ts:199-203; callers: position/reading-persistence.ts:208-218 and :221-232 (`ensurePositions` rejects for good, so history is never loaded and scroll persistence never installed), :270-281 (`loadLayout` swallows it), render/readings-file.ts:63-66 and frame/state.ts:83-86 (a `console.warn` and `null`)
- Repro: a data folder (or the state file itself) that refuses writes (read-only attribute, locked, full disk) and a positions.json, layout.json, frame.json, readings.json or trust.json that is truncated; launch, read, scroll, change the layout, quit
- Expected: the reader is told once that Marxy cannot keep its state (as kinds.json, readings.json's quarantine and look.toml tell), or at least a rejected open is retried
- Actual: `open` rejects, the module stays dead for the session (the rejected promise is cached), nothing is saved and nothing is shown; with a refused main write a new `.bad-<ms>` copy is also made on every launch. The valid-file case is the same: a refused write ends in `console.warn` only (positions.json at persistence.ts:70, layout.json at layout/persistence.ts:92, frame.json at frame/state.ts:93), so a reader whose data folder cannot be written loses place, layout, folds and saved sets on every launch and never learns why
- Evidence: probe probes/BAD/quarantine-fail.mjs (output .out): for each of positions, layout, frame, readings, trust, both failure modes print "REJECTED"; no notice call exists in position/, layout/ (restore.ts notifies only about files left out), palette/history.ts or frame/state.ts (grep for `notify`). Real window and a real read-only folder not driven
- Confidence: medium
- Found by: catcher BAD, 2026-12-10

### BAD-03 · A layout, frame, history or trust file whose container has the wrong type is replaced at the next write, never set aside
- Severity: S3 silent loss
- Domain: state files
- Where: packages/core/src/layout/storage.ts:83-92 (`columns` not an array is read as none), layout/frame-storage.ts:124-134 and :157-163 (`frame` of the wrong type gives DEFAULT_FRAME), apps/desktop/src/palette/history.ts:52-67 (`opens` not an array is none), packages/core/src/position/storage.ts:56-58 and trust/trust.ts (an array passes the "is an object" test and is read as keys "0", "1")
- Repro: plant `{"version":1,"columns":{"0":{"path":"/r/a.md"}},"ratio":0.5,"focused":0,"tabs":["/r/a.md"]}` as layout.json (or `{"version":1,"frame":[{"sets":[...]}]}` as frame.json, `{"version":1,"opens":{...}}` as history.json); launch and change a pane or the frame
- Expected: `docs/data-on-disk.md` says a state file that did not parse is set aside as `<file>.bad-<ms>`; readings.json and kinds.json set aside a wrong-shaped `parts` and positions an array only by accident. A file of the right version that holds the wrong shape for its main field is not Marxy's, and its bytes should be kept
- Actual: no `.bad-` file; the next write puts an empty layout, default frame or one-entry history in its place. In trust.json an array under `documents` becomes a grant for the path "0"
- Evidence: probe probes/BAD/wrong-shape.mjs, output probes/BAD/wrong-shape.out: "layout: set aside=false | file now: { "version": 1, "columns": [] ...", "frame: set aside=false ... "sets": []", "history: set aside=false ... opens: [ /r/c.md ]", "trust: set aside=false ... "0": { "html": true"", "positions: ... "0": {...}"; readings (`colour` aside, `parts` array) is the only one that sets aside. Wrong-typed single entries inside a good container are dropped on purpose and not counted here
- Confidence: high
- Found by: catcher BAD, 2026-12-10

### BAD-04 · Settings says readings.json "was written by a newer Marxy" when it was only unreadable, and the session's reading choices are never saved
- Severity: S3 wrong notice
- Domain: state files, readings
- Where: packages/core/src/reading/part-choices.ts:150-156 (a read that fails for any reason but not-found gives `readOnly` true), apps/desktop/src/render/readings-file.ts:147 (`readOnly` maps to 'newer'), apps/desktop/src/settings/settings.ts:635-637
- Repro: readings.json exists and its read fails at launch (locked by a scanner, a permission error); choose a part's reading (Read this part another way); Settings, Privacy, Forget how parts are read
- Expected: choices are kept, or the reader is told they are not; the forget refusal names the real reason
- Actual: nothing is written all session, with no notice at the time of the choices; the Forget button answers "readings.json was written by a newer Marxy and is unchanged", which is false
- Evidence: probe probes/BAD/readings-unreadable.mjs (output .out): `readOnly: true | quarantined: false | writes made: 0` for a read rejected with code `io`; the message mapping read from settings.ts:635
- Confidence: high
- Found by: catcher BAD, 2026-12-10

### FLD-02 · Undo from the Transforms panel's menu, with Source text typed, locks that Source and Save refuses, blaming "the other pane" in a window with one pane
- Severity: S2 wrong result
- Domain: left panels, undo, Source
- Where: apps/desktop/src/left/panels/transforms.ts:315-319 (`undo` calls `store.undo()` with no fold; menu item at :352, row verbs :450 and :476); the same bare call at apps/desktop/src/left/panels/search.ts:745 and apps/desktop/src/left/panels/outline.ts:313. Compare apps/desktop/src/commands/edits.ts:60-72 (`undoDocumentEdit`, which folds first)
- Repro: open a .md file with one earlier staged edit (any applied change, so Undo is live); Source; type a few characters; Transforms panel (drawer), its `⋯` menu, "Undo the last change to this file"; then Mod+S
- Expected: the typing is folded first and undone with the rest as its own step (as Undo from the palette or `u` does), or the typing stays; Save writes it
- Actual: the store is undone under the unfolded editor; Source keeps the typing ("TYPED # One...") but is held apart from the store, a notice says "Source in the other pane changed this file; your text here was not folded in..." (there is one pane), and Save returns `cancelled`, writing nothing. The reader must undo their own typing by hand to Save.
- Evidence: probe probes/FLD/panel-undo.test.mjs (browser, `node --test` from the worktree root): BEFORE `unfolded:true`; RESULT `held:true`, `save:"cancelled"`, store `# One\n\nalpha...` (typing not in it), cm `TYPED # OneALPHA...`; console "Source held unfolded text at a repaint". Same shape as ASK-03/ASK-05 with a different writer, in a single pane. The Outline row `u` and the Search row `u` are the same bare call by code reading (a click on an Outline row folded in my probe, so their keyboard route was not reached from Source).
- Confidence: high
- Found by: catcher FLD, 2026-12-10

### PLC-01 · A plain text file shown as written always comes back at the top, by every route
- Severity: S2 wrong result
- Domain: position
- Where: apps/desktop/src/position/position.ts:30-35 (`currentPosition` with an empty block list returns byte 0 / fraction 0 for a scrolled reader), apps/desktop/src/view/rendered-view.ts:3011 (`blockPosition` over `shown?.blocks ?? []`), apps/desktop/src/render/post.ts:111 (`buildBlocksByRange` finds only `[data-marxy-s]` elements)
- Repro: plant a `.txt` of 300 lines `plain text line N here` with single newlines and no blank line (a verse or as-written file; it gets `data-marxy-reading="written"`, one `div`, no `data-marxy-s` carriers); open it, scroll to 3000 px; open any other file; press Mod+[ (or open the .txt again from Places or the Line)
- Expected: the page comes back where it was left (docs/using-marxy.md, opening a file step 4: "The page is shown at the place it was last read")
- Actual: it opens at scroll 0. While scrolled, `view.position()` already reports `{byteOffset: 0, fraction: 0}`, so what positions.json keeps is the top, and Back, a tab click, Places, a restart and a reload all land there. A prose .txt with blank lines (blocks) keeps 3000.
- Evidence: probe probes/PLC/txt3.mjs prints scrolled 3000, Back 0, open 0; probes/PLC/txt2.mjs shows `position()` = byteOffset 0 fraction 0 at scrollY 3000 and `article.children` = one DIV without `data-marxy-s`; probes/PLC/txt.mjs: a.txt (3000 lines) and b.txt (300 lines) -> 0, c.txt (blank-line prose) -> 3000. The same probe on csv, json, log and diff files kept their place. Not driven: restart and disk reload (same stored place).
- Confidence: high
- Found by: catcher PLC, 2026-12-10

### FLD-03 · Search "Stage" over files stages into the other pane's file without folding its Source: the replacement is invisible there and Save of that file is refused
- Severity: S2 wrong result
- Domain: search panel, panes, Source
- Where: apps/desktop/src/left/panels/search.ts:383-385 (`foldFirst` asks `handle.hasUnfoldedSource()` and `handle.foldSource()`, both the focused pane's only), :426-450 (`stageAll`) and :406-420 (`replaceHit`) which then `store.apply` into every ticked file's store, the other pane's included; apps/desktop/src/pane/modes.ts:19-25 (the blur fold needs a store shared by two panes, so two panes on two files never fold on blur)
- Repro: two panes, `A.md` left and `B.md` right, both holding "colour"; left to Source and type a few characters; click the right pane (nothing folds: the files differ); Search panel, Find `colour`, Replace `color`, "Stage 2 places in 2 files"; then Save the left file
- Expected: A's typing is folded first (so the stage works on what the reader has) or A is refused with a word; Save writes
- Actual: A's store now reads "the color red", the left Source still shows "TYPED # A ... the colour red" (the replacement is not in the editor), the editor is held apart, the notice says "Source in the other pane changed this file..." right before "Staged 2 places in 2 files", and Save returns `cancelled`; disk unchanged. The typing is never lost, but neither text can be saved without undoing one by hand, and the notice blames the right pane, which did nothing to this file.
- Evidence: probe probes/FLD/search-stage.test.mjs (browser, `node --test` from the worktree root): BEFORE `focused:1, unfolded0:true`; RESULT store `# A\n\nthe color red\n`, cm `TYPED # Athe colour red`, `held:true`; SAVE `cancelled`, disk `...the colour red`; console "Source held unfolded text at a repaint". A different trigger from ASK-06 (no slow read or typing during the loop is needed: the typed pane is simply not the focused one), and a different gap in `foldFirst`: it folds the focused store only. The same `handle.hasUnfoldedSource()` gate (focused pane only) guards `left/panels/transforms.ts:204`, `commands/transform.ts:59`, which stage into the focused store only, so they are not affected here.
- Confidence: high
- Found by: catcher FLD, 2026-12-10

### FLD-04 · "Undo the last change" on the Changes page, while the file's Source holds typing, leaves the typing held apart and unsavable
- Severity: S2 wrong result
- Domain: changes page, undo, panes
- Where: apps/desktop/src/commands/edits.ts:63-75 (`stepHistory` folds only when `appHandle().document() === store`, i.e. the focused pane shows that very store), called from apps/desktop/src/changes/page.ts:96 and :104 with the page's `source`, a store the focused pane (the page's own) does not show
- Repro: file A with one unsaved edit; palette "Read what you have changed" (the Changes page opens in the other pane); in A's pane go to Source and type a few characters; click "Undo the last change" in the page's bar; then Save A
- Expected: A's typing is folded first and undone with the rest (as `u` in A's pane does), or the button says it cannot
- Actual: the store is undone under A's unfolded editor; A's Source keeps the typing over the old text, held apart; Save is `cancelled` ("Source in the other pane changed this file; your text here was not folded in..."); disk unchanged
- Evidence: probe probes/FLD/changes-undo.test.mjs (browser, `node --test` from the worktree root): panes `["/w/A.md","untitled"]`; RESULT `held:true`, `unfolded:true`, store back to the pre-edit bytes, cm `TYPED ...`; SAVE `cancelled`; console "Source held unfolded text at a repaint". Same family as ASK-05 (which is the page's "Discard them all"), a different button and file. The same `document() === store` test is why any history step on a store the focused pane does not show skips the fold; `changes/page.ts:114` `discardAll` has no fold at all.
- Confidence: high
- Found by: catcher FLD, 2026-12-10

### PLC-02 · Read as (a reread) in a split moves the unfocused pane to the focused pane's place
- Severity: S2 wrong result
- Domain: position
- Where: apps/desktop/src/read-as/reopen.ts:8-14, apps/desktop/src/document/open.ts:660-667 (`lands` taken from `persistence.storedFor` whenever `at` is undefined, with one stored place per path), apps/desktop/src/layout/restore.ts:28-31 (`writerFor`: only one pane's place is kept)
- Repro: open a long file, Open beside it (same file in both panes); scroll the left pane to 9000 px and the right to 3000 px (right is focused); choose Read as > another reading (or any `reopen(handle, path)` caller)
- Expected: each pane is read again and keeps its own place (docs say a reload keeps its place)
- Actual: both panes land at the focused pane's place: the left pane goes from A-P122 to A-P042
- Evidence: probe probes/PLC/twopane.mjs (runs reopen.ts's calls: `handle.open(path,{reread:true})` for the focused pane, then `pane.content.open(path,{reread:true})` for the others): "scrolled apart [9000 P122, 3000 P042]" -> "after reopen [3000 P042, 3000 P042]". The same single-place-per-path source also decides a pane's landing for Back or a tab click while another pane shows the file (the place is the writer's, not the pane's own).
- Confidence: high
- Found by: catcher PLC, 2026-12-10

### PLC-03 · A scrolled HTML page or e-mail message comes back at the top by every route
- Severity: S3 wrong result
- Domain: position
- Where: apps/desktop/src/viewers/html-page.ts:98-125 (keeps `scrollTop` only across its own redraws), apps/desktop/src/viewers/mail.ts (no `remember`), apps/desktop/src/document/open.ts:858-870 (`rememberFor`, which only the book viewer (viewers/book.ts:385) uses)
- Repro: plant a long `a.html` (1500 `<p>`) or a long `a.eml`; open it, scroll its page (the `.marxy-htmlpage` / `.marxy-mailpage` div) to 40%; open another file; Back (Mod+[) or open the file again from the Line or Places
- Expected: "The page is shown at the place it was last read" (docs/using-marxy.md, opening a file, step 4); Markdown, code, tables, logs, JSON and notebooks all do this
- Actual: both open at scrollTop 0. Their scroller is an inner div, and neither viewer reads or writes positions.json
- Evidence: probe probes/PLC/many2.mjs (output many2.out): a.html scrolled 22774 -> back 0; a.eml scrolled 28589 -> back 0; the .srt, .rst and .env files that open in Source come back within 1.5 k px of where they were left (line-height rounding). Same probe shape on csv, tsv, json, jsonl, yaml, toml, xml, ipynb and code files comes back at the same place (probes/PLC/many.mjs). Restart not driven (the same positions.json holds no entry). Could be judged by-design for viewers; the doc's step 4 does not say so.
- Confidence: high
- Found by: catcher PLC, 2026-12-10

### PLC-04 · On Windows a file reached under another spelling of its path (drive letter case, `..`, a verbatim prefix) has no kept place
- Severity: S3 wrong result
- Domain: position
- Where: packages/core/src/position/storage.ts:60-70 (the keys of positions.json are `normalizePath(path)` only), packages/core/src/position/storage.ts:92-100 (`upsertStoredPosition` keys by the raw `path`), apps/desktop/src/position/reading-persistence.ts:228-233 (`storedFor`); the owner of "one key every spelling of a file shares" is `fileKey` in packages/core/src/index-model/paths.ts:34-60, used for the shell's stale-write guard and encodings but not for places
- Repro: Windows real window only. Read `D:\Dev\x.md`, scroll to the middle, leave it; then launch `marxy d:\dev\x.md` (lower-case drive and folders), drop it, or follow a link that spells the path with `..` or `//?/D:/`; the place kept under `D:/Dev/x.md` is not found and the page opens at the top. The place noted while it is open there is kept under the second spelling, so the file has two entries.
- Expected: one place per file, as one stale-write fingerprint and one encoding choice per file (`fileKey`)
- Actual: positions.json keys on the spelling
- Evidence: code reading alone (storage.ts lines above; `storedFor` passes `path` as given). Not driven: the memory shell is case-sensitive and POSIX, so the browser build cannot show it; a real-window run would.
- Confidence: medium
- Found by: catcher PLC, 2026-12-10
