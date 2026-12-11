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
