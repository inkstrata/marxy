# Hunt 08: triage

One row per finding, in id order. Rows B85 to B97 are in `work/todo.md` under Next (S1 first, then S2); B98 to B109 under Later; the format findings went into the existing cause row B49 (Later: a formatting gap, not a promised behaviour). Next held 16 rows before this hunt; every S2 row placed there touches a promised behaviour (unsaved work, saving, notes, kept place, tabs, undo).

| Id | Title | Catcher | Verdict | Outcome |
| --- | --- | --- | --- | --- |
| ANC-01 | Moving a Markdown section (or sorting lines) leaves its notes behind, on other text | S2 | CONFIRMED | merged into B86 |
| ANC-02 | A note typed on a tray piece in the Notes panel lands on another piece, or nowhere, if the tray changes under the field | S2 | DUPLICATE of IDN-01 | merged into B87 (duplicate of IDN-01) |
| ANC-03 | Two notes that end up on one line: opening one in the margin and leaving deletes the other | S1 | CONFIRMED | B86 |
| ANC-04 | Notes on a scratch document outlive it: the Notes panel keeps listing them, and clicking one opens an empty Untitled | S3 | CONFIRMED | B101 |
| ANC-05 | A tray piece keeps the line numbers it was taken at: after an edit above it, its source button, its go-to and the copied reference point at other lines | S3 | CONFIRMED | B102 |
| ANC-06 | A notes.json that does not parse: every note written this session is silently never saved, and the file is not set aside like the other state files | S2 | CONFIRMED | B90 |
| ASK-01 | Typing in a file while Read as reads it again: the reread lands over the typing, nothing asked | S1 | DUPLICATE of UNS-01 | merged into B85 |
| ASK-02 | Read as on a file with unsaved changes says "shown as X" and changes nothing on the page | S3 | CONFIRMED | B100 |
| ASK-03 | Restoring a Versions copy while Source holds typed text: the copy is staged, Source keeps the typing, Save refuses, and the notice blames "the other pane" | S2 | CONFIRMED | B88 |
| ASK-04 | The open file is renamed outside Marxy: typing made while the follow reads the new name is dropped, nothing asked | S1 | DUPLICATE of UNS-01 | merged into B85 |
| ASK-05 | Discard all unsaved changes with text typed in Source: says "Back to what is on disk", Source keeps the text, Save is refused for a pane that is not there | S2 | CONFIRMED | merged into B88 |
| ASK-06 | "Stage N places in M files" folds Source once, then reads file after file: typing in the open file meanwhile is held apart and the replacement misses it | S2 | NOT-REPRODUCED | dropped: not reproduced (Stage's minimal splice carries typing made during the read across) |
| BAD-01 | A history.json that did not parse is written over with no copy kept when the first attempt to set it aside fails | S2 | CONFIRMED | merged into B90 |
| BAD-02 | A state file that did not parse, with the folder or file refused for writing, switches positions, layout, frame, readings and trust off for the session with nothing said | S3 | CONFIRMED | merged into B90 |
| BAD-03 | A layout, frame, history or trust file whose container has the wrong type is replaced at the next write, never set aside | S3 | BY-DESIGN | dropped: by design (`storage.test.ts:57` pins the empty layout; `docs/data-on-disk.md:49` promises a set-aside only for a file that did not parse). The finding's `trust.json` case (an array under `documents` read as a grant for the path "0") needs a hand-made file and grants nothing a reader can reach; noted here, not filed |
| BAD-04 | Settings says readings.json "was written by a newer Marxy" when it was only unreadable, and the session's reading choices are never saved | S3 | CONFIRMED | merged into B90 |
| EMP-01 | The card for an empty, newline-only or BOM-only .pem or .svg says "not text" about text | S3 | CONFIRMED | B108 |
| EMP-02 | Metadata says a one-byte file is "1 bytes", and an empty .json "does not read as JSON" while the page says it is empty | S3 | CONFIRMED | merged into B108 |
| EMP-03 | Copy as on an empty file empties the clipboard and says "Copied", and "Copy as quote" copies a bare attribution | S3 | CONFIRMED | B109 |
| EMP-04 | A .csv or .tsv holding only a line ending (or blank lines, or a BOM and a newline) reads as a blank page with an empty bar and no word | S3 | CONFIRMED | B107 |
| EMP-05 | The same blank page for every whitespace-only file: .md, .log, .diff, code, .html, .eml say nothing; .json/.xml/.ipynb blame "line 2" | S3 | CONFIRMED | merged into B107 |
| FLD-01 | A task checkbox clicked in one pane, while the other pane of the file has typed Source text, does nothing and says nothing | S3 | CONFIRMED | merged into B88 |
| FLD-02 | Undo from the Transforms panel's menu, with Source text typed, locks that Source and Save refuses, blaming "the other pane" in a window with one pane | S2 | CONFIRMED | merged into B88 |
| FLD-03 | Search "Stage" over files stages into the other pane's file without folding its Source: the replacement is invisible there and Save of that file is refused | S2 | CONFIRMED | merged into B88 |
| FLD-04 | "Undo the last change" on the Changes page, while the file's Source holds typing, leaves the typing held apart and unsavable | S2 | CONFIRMED | merged into B88 |
| FMT-01 | A negative number in a one-section currency or bracket format shows its minus inside the symbol: "$-5.00", "(-5)" | S2 | CONFIRMED | adds to B49 |
| FMT-02 | Fractional seconds (`ss.00`) always read zeros, and seconds are cut, not rounded, so a time just under midnight shows 23:59:59 on the old day | S2 | CONFIRMED | adds to B49 |
| FMT-03 | A duration cell (`[h]:mm`, `[h]:mm:ss`) falls back to a calendar date: 36 hours reads "1900-01-01 12:00" | S2 | CONFIRMED | adds to B49 |
| FMT-04 | Text cells ignore the text section of their format (`"ID-"@`, `@" kg"`) | S3 | CONFIRMED | adds to B49 |
| FMT-05 | Digits past the 15th show the binary expansion (Excel shows zeros), and engineering and `E-` scientific codes are wrong | S3 | CONFIRMED | adds to B49 |
| IDN-01 | A note typed on a tray piece in the Notes panel lands on the wrong piece when the tray changed meanwhile | S2 | CONFIRMED | merged into B87 |
| IDN-02 | On the tray page, Remove, Up or Down pressed right after typing a note does nothing the first time | S3 | CONFIRMED | B96 |
| IDN-03 | A change to the tray while a note is being typed on the tray page throws the field away and the rest of the typing goes to the page's keys | S3 | CONFIRMED | merged into B96 |
| IDN-04 | Outline: moving a section whose heading text repeats leaves the cursor on the other section, so the next move undoes it | S2 | CONFIRMED | B95 |
| IDN-05 | With Pairs on, "Close the tabs to the right" closes every tab, the ones to the left and the other pane included | S2 | CONFIRMED | B94 |
| PGS-01 | A note edited in the Notes panel is silently dropped if the file's lines move while the field is open | S1 | CONFIRMED | B87 |
| PGS-02 | A reply page's quoted lines go stale when a line inside the noted part is edited | S3 | CONFIRMED | B98 |
| PGS-03 | Undoing the deletion of a noted line does not bring the note back to it | S3 | CONFIRMED | merged into B86 |
| PGS-04 | `y` on a note on a cell or other part (a note by address) in the Notes panel collects an empty piece from line 1 | S2 | CONFIRMED | B97 |
| PGS-05 | `o`/Enter on a note by address (a cell, a page) in the Notes panel opens the file at its top and leaves the part alone | S3 | CONFIRMED | merged into B97 |
| PGS-06 | An address `marxy:reply:` with no file opens a blank page under a raw-address tab | S3 | CONFIRMED | B99 |
| PGS-07 | A reply page open beside an unsaved document says "No notes" once the document is saved under a name | S3 | CONFIRMED | merged into B98 |
| PGS-08 | An outside change that deletes a noted line moves its note onto the blank line above, with an empty key, and the line coming back does not bring it back | S3 | DUPLICATE of PGS-03 | merged into B86 (duplicate of PGS-03) |
| PLC-01 | A plain text file shown as written always comes back at the top, by every route | S2 | CONFIRMED | B92 |
| PLC-02 | Read as (a reread) in a split moves the unfocused pane to the focused pane's place | S2 | CONFIRMED | B93 |
| PLC-03 | A scrolled HTML page or e-mail message comes back at the top by every route | S3 | CONFIRMED | merged into B92 |
| PLC-04 | On Windows a file reached under another spelling of its path (drive letter case, `..`, a verbatim prefix) has no kept place | S3 | PLAUSIBLE | dropped: plausible and S3 (a second spelling of a Windows path is a second entry; whether launches and links hand the app one needs the real window). Proposed below for the next hunt |
| UND-01 | Undo stops working for good after a delete that joined two stray bytes into one character | S2 | CONFIRMED | B91 |
| UND-02 | In a Shift_JIS (or other table-mapped) file, the byte readout and saved reading place go wrong after the first unsaved edit | S3 | PLAUSIBLE | dropped: plausible and S3 (the stale Shift_JIS byte map is in the code, the status line and saved place were not driven) |
| UND-03 | Undo all the way stops after 100 edits, silently; the first 170 of 270 edits can never be undone | S2 | BY-DESIGN | dropped: by design (`docs/using-marxy.md:304` states the 100-step limit; the missing notice is B106) |
| UND-04 | Reaching the 100-step undo limit gives the reader no sign that older edits are no longer undoable | S3 | CONFIRMED | B106 |
| UNF-01 | Export (Copy, Save, one file) leaves out Source text that has been typed and not yet folded | S2 | CONFIRMED | B89 |
| UNF-02 | While Source text is typed and not folded, the tab, Versions and the panel badge all say nothing is unsaved | S3 | CONFIRMED | merged into B89 |
| UNF-03 | Places marks no unsaved dot on a file staged by Replace that no pane shows, nor on one with unfolded Source text | S3 | CONFIRMED | merged into B89 |
| UNF-04 | "Show unsaved changes" and "Discard all unsaved changes" are not offered while the edit is typed Source text not yet folded | S3 | CONFIRMED | merged into B89 |
| UNF-05 | A zip bundle of ticked files leaves out the patch of a file with staged changes that no pane shows, and the manifest note that unsaved changes exist | S3 | PLAUSIBLE | dropped as a row (plausible, S3); named in B89, whose one owner covers the bundle |
| UNF-06 | Transforms says "nothing to change" for text typed in Source that the row would change | S3 | CONFIRMED | merged into B89 |
| UNS-01 | Typing in the open document while another file is still being read: the new file lands over the typing, nothing asked | S1 | CONFIRMED | B85 |
| UNS-02 | The 48-tab cap closes the tab of a file with staged changes, which Close itself refuses to do | S2 | CONFIRMED | merged into B89 |
| VWR-01 | A spreadsheet date cell holding serial 1 to 60 shows a day early | S3 | CONFIRMED | adds to B49 |
| VWR-02 | A message whose top level is message/rfc822 shows "no text part" instead of the message it wraps | S3 | CONFIRMED | B103 |
| VWR-03 | A date cell in Excel's own "yyyy-mm-dd;@" style shows the `;@` on the page, in the Cell card and in the copied CSV | S2 | CONFIRMED | adds to B49 |
| VWR-04 | A number format with decimals rounds the binary value, so 1.005, 2.675, 0.615 and 1.255 show a cent low where the workbook shows it up | S3 | CONFIRMED | adds to B49 |
| VWR-05 | A clip's length reads "1 min 60 s", "1 h 60 min" or "60.0 s" when the rounding carries | S3 | CONFIRMED | B104 |
| VWR-06 | A file just under a unit boundary reads "1024.0 KB" or "1024.0 MB" | S3 | CONFIRMED | merged into B104 |
| VWR-07 | A Vorbis, Opus or FLAC file with two ARTIST (or GENRE, PERFORMER) comments shows only the first | S3 | CONFIRMED | B105 |
| VWR-08 | Social-security, ZIP+4 and similar digit-pattern formats pour every digit into the first run | S3 | CONFIRMED | adds to B49 |
| VWR-09 | A format that scales by thousands (`#,##0,` or `0.0,,"M"`) is shown unscaled, as if applied | S3 | DUPLICATE of todo row B49 | adds to B49 (its duplicate) |
| VWR-10 | The zero of an Accounting-format cell reads "$-0" and a hidden-zero `#,###` reads "0" | S3 | CONFIRMED | adds to B49 |

## Proposed axes, taken or not

| Proposal | From | Outcome |
| --- | --- | --- |
| UND | now run, 9 Dec (review of #897) | ran in round 1: 3 alone, B91 and B106 |
| KEPT | hunt 07 | sent in round 1; its catcher was held on a tool-permission prompt for the whole hunt and stopped with nothing appended; run again in round 3 as PLC: B92, B93 |
| SLG | night run, 8 Dec | sent in round 3; held on a tool-permission prompt and stopped with nothing appended. Not run: proposed again below |
| NBR | hunt 07 | not run: ranked below the extensions of round 1's S1 causes in rounds 2 and 3; left waiting in `axes.md` |
| CRX | hunt 07 | not run: UND and EMP both found plain Source edit, undo and save byte-faithful on CR and CRLF; left last in `axes.md` |
| RNG | day run, 8 Dec | not run: ranked fifth in round 3, where four catchers ran; left waiting in `axes.md` |

## Not reached by any catcher

The real window and Windows shutdown; `layout/restore.ts` run for real and a restart's landing; a watch-triggered reload
over typed Source; PDF, Office and media place memory; Rust-side write-failure reporting and `window_state.rs` (a damaged
`window.json` resets with no copy kept, which `docs/data-on-disk.md` does not cover); `formats.rs` (xls, ods) and CSV
quoting; deeper 7z and tar cases; UTF-16 edit checkpoints; the Outline drag-drop over a stale `dragover`; Places `st.sel`
never pruned; `store.resolveConflict` "mine" with typing meanwhile; `kits/context.ts` `textOf` reading the store without
the unfolded Source.
