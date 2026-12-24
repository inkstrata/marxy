# Triage, hunt 11

34 findings, 34 verdicts: 23 confirmed, 7 plausible, 2 not reproduced, 2 duplicates. Ten tracker rows, B216 to B225. B216, the hunt's S1, was mended on main by #1096 (merged 20 Dec) before this pull request merged, so it has no open row; B217 to B225 remain.

Proposed axes taken: HKY (hunt 10's proposal, once B174 had landed). Proposed and not taken: PRS and FLD, because their causes are still open rows (B175, B177), so a catcher would only find known bugs; they wait until those land.

| Id | Title | Severity | Verdict | Outcome |
| --- | --- | --- | --- | --- |
| CRD-01 | A recording's length reads "1 min 60 s", "59 min 60 s" or "1 h 60 min" | S3 | CONFIRMED | merged into B221 |
| CRD-02 | The line above an MP3's player gives an estimated length as plain fact, and the card's "data rate" is the same guess | S3 | CONFIRMED | merged into B221 |
| CRD-03 | A PDF's date field with an impossible day or time is printed as a date ("99 Feb 2025", "24:60 UTC", "UTC+25:00") | S3 | CONFIRMED | merged into B221 |
| CRD-04 | A lone .gz's card says "N unpacked" from the last four bytes, wrong for files over 4 GiB, joined members, padding and cut downloads | S2 | CONFIRMED | merged into B220 |
| CRD-05 | A valid empty .tar (two zero blocks, what `tar cf x.tar -T /dev/null` writes) is called "not an archive the app can list" | S3 | CONFIRMED | merged into B222 |
| CRD-06 | A tar holding only a folder says "0 files, all inside d/" and a "To scale by what each thing unpacks to" caption over an empty list | S3 | CONFIRMED | merged into B222 |
| CRD-07 | A tar cut short still gives a total "N unpacked", and the damage is explained in the crate's words | S3 | CONFIRMED | merged into B222 |
| CRD-08 | A media file whose facts could not be read says "Its container is not one the app reads" | S3 | PLAUSIBLE | merged into B223 (plausible) |
| CRD-09 | A font the webview refuses reads "Invalid font data in ArrayBuffer.." and a header-only TrueType is listed as "TrueType", "ITS TABLES0" | S3 | CONFIRMED | merged into B223 |
| CRD-10 | A .gz that is only a gzip header followed by junk states a 112 MB unpacked size, then says the archive is damaged | S3 | DUPLICATE | follows CRD-04 (B220) |
| FMN-01 | After another program renames a file, the encoding, "read as bytes" and "put in Source" choices are left under the old name | S3 | CONFIRMED | merged into B218 |
| FMN-02 | A file deleted and written again by another program (one watch batch) is shown as "not on disk" and never reloaded | S2 | NOT-REPRODUCED | dropped: not reproduced; the real watcher compares two snapshots, so a delete and re-create never arrives in one batch |
| FMN-03 | A file renamed to a backup name with a new file written at the old name: the tab follows the backup, not the file now there | S2 | NOT-REPRODUCED | dropped: not reproduced, same reason as FMN-02 |
| FMN-04 | A file renamed by another program while its tab is behind: the tab, its pin and its line in Recent stay on the old name and open to "could not be opened" | S2 | CONFIRMED | merged into B218 |
| FMN-05 | Margin notes stay under the old name when another program renames the file; the page shows none | S2 | CONFIRMED | merged into B218 |
| FMN-06 | "Open all" on ticked rows in Places opens only one of the files | S2 | CONFIRMED | B219 |
| FMN-07 | Cause of FMN-06: the same five opens, each awaited, give all five tabs | S2 | DUPLICATE | follows FMN-06 (B219) |
| GEO-01 | Back to a file that changed on disk while it was away lands several blocks above the place left | S3 | CONFIRMED | B224 |
| HKY-01 | Holding a letter on a row of the left drawer repeats the row's verb (held U undoes several edits) | S2 | CONFIRMED | merged into B217 |
| HKY-02 | Holding Space, - or s on a row of Kits flips the kit on and off again and loses its place on the rail | S3 | CONFIRMED | merged into B217 |
| HKY-03 | Holding d on a piece in the Notes panel removes piece after piece from the tray | S2 | CONFIRMED | merged into B217 |
| HKY-04 | Confirming or cancelling an IME composition in Find jumps to the next match or closes Find | S2 | CONFIRMED | merged into B216 |
| IME-01 | Cancelling an IME composition with Escape in a margin note throws away the whole note being written | S2 | CONFIRMED | merged into B216 (raised to S1: silent loss of typed text) |
| IME-02 | In the transform sheet, the Enter that confirms an IME candidate adds a transform step, and Escape closes the picker or the sheet | S2 | CONFIRMED | merged into B216 |
| IME-03 | In the Studio, an IME's Escape closes the Studio or ends Fit, and its Enter keeps the Fit look | S3 | PLAUSIBLE | merged into B216 (plausible, needs a WebKit IME) |
| IME-04 | The Enter that confirms an IME candidate in the hex, PDF page and database "go to" boxes acts as the go-to | S3 | CONFIRMED | merged into B216 |
| IME-05 | Fields guarded only by `isComposing` still act on the confirming Enter in a macOS (WebKit) window | S3 | PLAUSIBLE | merged into B216 (plausible, needs a WebKit IME) |
| REN-01 | On Windows one file opened under two spellings of its path gets two lines in Recent, and Pin pins it twice | S3 | PLAUSIBLE | merged into B225 (To try in a real window) |
| REN-02 | A rename that only changes the case of a file's name (Windows) is not followed: the tab, Recent and the rest keep the old spelling | S3 | PLAUSIBLE | merged into B225 |
| REN-03 | Margin notes are looked up by exact spelling: the same file reached by another case on Windows shows none | S2 | PLAUSIBLE | merged into B225 |
| REN-04 | A folder renamed by another program carries nothing: every file under it keeps its pin, Recent line, kind, trust and copies under the old folder name | S2 | PLAUSIBLE | merged into B225 |
| VCD-01 | An archive with an entry whose size is not said still states a total "unpacked" and ranks it as the whole | S3 | CONFIRMED | merged into B222 |
| VCD-02 | The file card of a certificate or RTF that cannot be read leads with "Unknown kind · from its name" | S3 | CONFIRMED | merged into B223 |
| VCD-03 | The Archive card's "By kind" bars: the "other kinds" row is scaled against the largest single kind and clipped | S3 | CONFIRMED | merged into B222 |

## Not reached

- Real IME and real WebKit for every IME finding; the real Windows watcher for FMN and REN (case-only rename, a renamed folder).
- Encrypted PDFs; a PDF read failing after it opens (`ShellRange` ignores `fail` once the document is open, so page fetches may hang); media in the real window (`lie.wav` rendered nothing in the browser build); zst, xz and bz2 sizes.
- Keydown sites not read: `commands/log.ts`, `look/pop.ts`, notices, `studio/shelf.ts`, the Source editor; `palette/view.ts:1903-1918` (Mod+. without an `altKey` check); `viewers/sandbox.ts:166`.
- Rename: whether `kinds`, `trust` and `positions` look up keys case-insensitively on Windows; "Reopen closed tab" and the saved tab sets in `frame.json` after a rename; `layout.json`; a dirty background tab on rename.
- The geometry table's readings and viewer geometry, and WebKit-only behaviour on macOS.
