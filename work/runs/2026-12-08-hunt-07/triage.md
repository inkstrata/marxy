# Hunt 07: triage

Every finding has one verdict. Rows are in `work/todo.md` (B64 to B72). Severity is the verifier's. B58 is the
highest id used before this hunt, so it starts at B64. No proposed axes were taken: the small shape split the standard
"changes since the last hunt" axis four ways (`axes.md`), and no run summary since hunt 06 proposed an axis.

| Id | Title | Catcher | Verdict | Outcome |
| --- | --- | --- | --- | --- |
| FOOT-01 | Clicking a table in the Foot drops keyboard focus, so ← and → stop working | S3 | CONFIRMED S3 | B70 |
| FOOT-02 | After a pick the Foot's items are out of order in the DOM | S3 | CONFIRMED S3 | merged into B70 (same redraw) |
| HIS-01 | Find with a space matches across paragraphs, headings and list items | S3 | CONFIRMED S3 | B65 |
| HIS-02 | Alt+Right lands at the top of a file read before, and the place of the file left is lost | S2 | CONFIRMED S2 | B64 (cause row) |
| HIS-03 | A held Source editing chord runs once | S3 | BY-DESIGN | dropped: `docs/keys.md:17` lists the commands a held key repeats; the editing chords are not on it. A change of design, not a bug |
| HIS-04 | A phrase wrapped across lines is not found on a lines page, the Line's / or Search | S3 | CONFIRMED S3 | merged into B65 (what a typed space matches) |
| HIS-05 | A tab reopened with Mod+Shift+T comes back at the top | S3 | CONFIRMED S3 | merged into B64 (an open with no landing zeroes the place) |
| HIS-06 | Alt+Left does nothing on a folder page while the Back button works | S3 | CONFIRMED S3 | B71 |
| HIS-07 | After Save As onto a file in the history, Back is stuck on the doubled step | S3 | CONFIRMED S3 | B72 (model level only) |
| LFE-01 | Copy as Markdown of a whole BOM file puts U+FEFF on the clipboard | S3 | CONFIRMED S3 | B67 |
| LFE-02 | The line-ending guard turns an insertion after a CR into the loss of that CR | S2 | CONFIRMED S3 (was S2) | B66 (cause row: a position splitting a CRLF) |
| LFE-03 | Replace all with `\s+$` skips every CRLF line of a mixed file | S3 | CONFIRMED S3 | merged into B66 |
| MOD-01 | Holding Alt+N opens and shuts the drawer on every repeat | S3 | CONFIRMED S3 | B68 |
| MOD-02 | A rail setting with no valid id empties the whole rail | S3 | CONFIRMED S3 | B69 |

**Not reached by any catcher:** `onOpenFiles` in `shell/tauri.ts`; held scroll keys in viewers; outline move and
code-run copy offsets over BOM and CR files; the 4 KB byte map and non-UTF-8 encodings through copy and transform;
a notice pill over the foot; leaving split with the foot shown; rapid tab clicks; panel commands missing from the
Line in the first 1.5 s; a hand edit of `config.toml` applying `rail` live. Nothing ran in the real window.

**Seen by verifiers, not filed:** the SQLite foot strip shows an internal `\u0000schema` table as a tab (verifier C,
off its batch; worth a catcher's look next hunt); `\s+$` on a last line `c\r\n` also takes the file's final line
break (ordinary regex behaviour).
