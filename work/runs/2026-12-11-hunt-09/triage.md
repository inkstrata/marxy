# Hunt 09: triage

One row per finding, in id order. 47 rows, B112 to B158 (B111 is taken by the open #919, so this hunt starts at B112).
No S1. Rows B112 to B122 are in `work/todo.md` under Next, the S2 rows that change what the reader's file, clipboard or
export holds against a written promise, or lose text on the page. Next held 16 rows before this hunt and hunt 08's
#914 adds 13 more, so by the skill's rule the S2 rows that touch no promised behaviour went to Later: B123 to B129 (a
raw HTML block as a cursor stop, log heads, a log entry and a patch hunk as parts, an Outline key that needs a heading
named "<x> 2", tabs on a BOM file, a PowerShell continuation, a photo's exposure); each says so in its Why. B130 to
B158 are S3, in Later. Sixteen rows are cause rows (`Covers:`): B112 to B119, B123 to B125, B130 to B132, B135 and B144.

| Id | Title | Catcher | Verdict | Outcome |
| --- | --- | --- | --- | --- |
| CMP-01 | Comparing with a UTF-16 or other non-UTF-8 file that is not open diffs its raw bytes, so the page shows garbage and counts garbage lines | S2 | CONFIRMED | merged into B112 |
| CMP-02 | "Copy the patch" on the Changes page gives a patch that plain `git apply` refuses: its headers are the file's absolute path, not a/ b/ names | S3 | CONFIRMED | B135 |
| CMP-03 | "Show what changed on disk" after the reader's own Save shows the reader's edit as an outside change | S3 | CONFIRMED | B136 |
| CMP-04 | One changed word in an ordinary paragraph (about 150 words on one line) is not marked on any Compare or Changes page | S3 | CONFIRMED | B137 |
| CMP-05 | After an open file with unsaved changes is renamed, the Changes page and Copy the patch still name the old path | S3 | CONFIRMED | merged into B135 |
| CPY-01 | Export as JSON Lines drops the columns of a table whose headers repeat or are empty | S2 | CONFIRMED | B118 |
| CPY-02 | Export as JSON Lines leaves out the cells of a row that is wider than the header | S2 | CONFIRMED | merged into B118 |
| CPY-03 | Export of one list item or table row as a web page writes it without its list or table | S3 | CONFIRMED | merged into B115 |
| CPY-04 | A PDF's text exported as Markdown turns rules, indents, pipes and entities in the text into markup | S3 | CONFIRMED | B151 |
| CPY-05 | A PDF page whose text fails to read exports as an empty page, with no word | S2 | PLAUSIBLE | dropped: plausible and S3 (its verifier lowered it: it needs a damaged PDF, and the page left out was unreadable anyway; only the silence is wrong). Proof would be a test with a stubbed `getPage` that rejects for one page |
| CPY-06 | Copy of a selection that crosses a folded section takes the text the fold hides | S2 | CONFIRMED | merged into B114 |
| CPY-07 | A log filtered to Error exports every line as Plain text and as a web page; Copy as Rich text puts them in its HTML | S3 | CONFIRMED | merged into B114 |
| CPY-08 | A table copied or exported as plain text is one cell a line with blank lines between rows | S3 | CONFIRMED | merged into B114 |
| CPY-09 | Copy as Plain text or Rich text of a table writes tab-separated cells with no formula guard | S3 | PLAUSIBLE | dropped: plausible and S3 (a policy question first: whether a whole block copied as plain or rich text is a spreadsheet payload; `docs/using-marxy.md:402` promises the guard for CSV exports only) |
| CPY-10 | Export of a page with footnotes writes the notes as bare list items, with dead links and no numbers | S2 | CONFIRMED | merged into B115 (its dead links are HID-02's cause; the missing list and rule are its own, in the same row) |
| HID-01 | Outline: a heading called "Notes 2" shares a row key with the second "Notes", so folding one folds both | S2 | CONFIRMED | B126 |
| HID-02 | An exported HTML page keeps its `#anchor` links and footnote links but loses every heading id, so they go nowhere | S2 | CONFIRMED | B115 |
| HID-03 | An authored `{#id}` can give two headings the same id, and an escaped `\{#x}` still counts as one | S3 | CONFIRMED | B132 |
| HID-04 | A link to a heading called "Forms", "Location" or "Cookie" goes nowhere, and the Links panel says there is no such heading | S2 | CONFIRMED | B121 |
| HID-05 | `other.md#L12` is a line in the Links panel and a heading name on a click | S3 | PLAUSIBLE | dropped: plausible and S3 (both split rules are in the source; the two-file click was not driven); named in B121 |
| HID-06 | A folded Outline section is remembered by its title and ordinal, so a new heading above moves the fold to another section | S3 | DUPLICATE of IDN-04 | adds to B95 (hunt 08, #914; see below) |
| HID-07 | An authored `{#a+b}` heading ends up with no id on the page, while the Links panel says the anchor is fine | S3 | CONFIRMED | merged into B132 |
| IDX-01 | "ragged pdfs" does not narrow to PDFs: most kind words have no plural | S3 | CONFIRMED | B145 |
| IDX-02 | `#` stops at 20,000 files, not the 100,000 the doc promises, so files 20,001 to 100,000 in scope are never searched | S3 | CONFIRMED | B146 |
| IDX-03 | `#` and the Search panel read and show the text of token and key files the credential list does not name (`.docker/config.json`, `.yarnrc.yml`, `.htpasswd`, `.s3cfg`, `.boto`, `.my.cnf`, `.dockercfg`, armoured `.asc` keys, `.vault_pass`) | S3 | BY-DESIGN | dropped: by design (`isSecretName` matches the credential list in `docs/file-kinds.md:69` line for line; the names found are a list that could grow, not code departing from its doc; S4 hardening) |
| IDX-04 | A Markdown file whose title or sections are underlined (setext) or sit in a quote or list has no title and no headings in the Line | S3 | CONFIRMED | B144 |
| IDX-05 | A fenced block opened on a list line (`- ```) turns the index upside down: a comment inside it becomes a heading and the next real heading is lost | S3 | CONFIRMED | merged into B144 |
| IDX-06 | On Windows and macOS a `.gitignore` rule written in other letters than the file's name does not ignore it, though git does | S3 | CONFIRMED | B147 |
| IDX-07 | The Search panel leaves out every file in a dot folder (`.github`, `.claude`, `.config`) without a word, where `#` searches them | S3 | CONFIRMED | B148 |
| LEG-01 | A UTF-16 Markdown file has no title or headings in the Line, and a Shift_JIS or Latin-1 one shows them as mojibake | S2 | CONFIRMED | B112 |
| LEG-02 | Export "Markdown, as written / byte for byte" of an open UTF-16 file writes it as UTF-8, and a zip bundle does the same | S2 | CONFIRMED | merged into B112 |
| LEG-03 | The Search panel never finds a word in a closed UTF-16 file, nor "café" or "日本語" in a Latin-1 or Shift_JIS one | S2 | BY-DESIGN | dropped: by design (`docs/desktop-shell.md:290`: the content search is byte for byte with no decoding, so a UTF-16 file is skipped and a legacy code page matches on its bytes). Left over, not filed: the result gives no count of skipped files |
| LEG-04 | The Line's preview of a UTF-16 file says "Not text, so there is nothing to show", and a Shift_JIS file previews as mojibake | S3 | CONFIRMED | merged into B112 |
| LEG-05 | The Links panel's peek `p` at `file.md#L3` shows a UTF-16 target as letters between NULs, and a Shift_JIS one as mojibake | S3 | PLAUSIBLE | dropped as a row (plausible, S3: the peek's decode was shown at unit level, the panel's `p` not driven); named in B112, whose helper covers it |
| LEG-06 | "One Markdown file", "One page" and a bundle's page, notes and linked files read a ticked file that is not open as UTF-8, so a UTF-16 or Shift_JIS one comes out as NULs or mojibake | S2 | CONFIRMED | merged into B112 |
| LNC-01 | A Markdown file with CR-only or mixed endings names its code blocks "Lines 1 to 1" (or too early) in Info and in "Read lines N to M as" | S3 | CONFIRMED | merged into B130 |
| LNC-02 | "Pointing here" in Links and every `searchContent` hit counts lines at LF only, so a CR-only or mixed file gives a wrong line and a whole-file preview | S3 | CONFIRMED | merged into B130 |
| LNC-03 | The Outline panel of a log with CR-only or mixed endings counts its levels and time strip from a different set of lines | S3 | CONFIRMED | merged into B130 |
| LNC-04 | The Facts card says "Line 1 of 1", and Compare says "1 line", for a file with CR endings | S3 | PLAUSIBLE | dropped as a row (plausible, S3: the two helpers' steps were copied and run, not the module-private functions); named in B130 |
| LOC-01 | A valid TOML or YAML file with CR-only line endings is "cannot draw as a tree: at line 1" | S3 | CONFIRMED | merged into B130 |
| LOC-02 | In a file with mixed line endings, `:N` in the Line (and the verb bar's address) count a lone CR as a line break, so Source's caret lands on a different line than N | S3 | CONFIRMED | merged into B130 |
| LOC-03 | The Source bar's "N bytes" for a UTF-16, Shift_JIS or other non-UTF-8 file is the page's UTF-8 size, not the file's | S3 | CONFIRMED | B131 |
| LOC-04 | In a UTF-16 file, after one typed edit the status bar's byte number stops at the old file size and, after a save, jumps | S3 | DUPLICATE of UND-02 | merged into B131 (the duplicate of hunt-08 UND-02, plausible and dropped then, now reproduced on UTF-16) |
| LOC-05 | A JSON Lines file with CR-only line endings is not read as records | S3 | CONFIRMED | merged into B130 |
| LOC-06 | The rail marks for invisible characters and find matches say "at line:column" in UTF-16 units, the bar beside them counts characters | S3 | CONFIRMED | merged into B131 |
| LOC-07 | "It is not UTF-8: the byte E9 at offset N (line L, column C)" counts lines at LF only and the column in bytes | S3 | CONFIRMED | merged into B130 |
| LOC-08 | In Source, the Line's "Go to line 2 and select to 4" places the caret on line 2 and selects nothing | S3 | CONFIRMED | B157 |
| PAG-01 | Two dollar amounts in one paragraph turn the text between them into maths | S2 | CONFIRMED | B122 |
| PAG-02 | A footnote cited twice gets two elements with one id, and an uncited footnote is listed with a back link to nowhere | S3 | CONFIRMED | B139 |
| PAG-03 | The fence account says "line 7 begin with a prompt" | S3 | CONFIRMED | merged into B138 |
| PAG-04 | A raw HTML block is not a cursor stop, and `v` ("only this") leaves it on the page beside the chosen part | S2 | CONFIRMED | B123 |
| PAG-05 | Removing a raw HTML block's tags runs its words together: `<summary>raw</summary>hidden html` reads "rawhidden html" | S3 | CONFIRMED | merged into B123 |
| PAG-06 | A YAML `date: null` takes the byline, and `date: 2026-09-14 # when` shows its comment instead of the day in words | S3 | CONFIRMED | B140 |
| PAG-07 | A page with a remote image and a `<div>` offers no way to allow its HTML, and counts an http image it will never load | S3 | CONFIRMED | B141 |
| PAG-08 | Smart quotes close where they should open: `"'nested' quote"`, `—"y"`, `'90s`, `3"x5"` | S3 | CONFIRMED | B142 |
| PAG-09 | Reveal (`X`) puts back emphasis and fences but not maths, footnote marks, the alert marker or hard breaks, so the revealed block differs from its lines | S3 | CONFIRMED | B143 |
| PAG-10 | An unnamed fence holding a line that starts `@@ ` is read as a patch, and one holding `{"a":1,}` as JSON | S3 | CONFIRMED | B138 |
| PRT-01 | `c` on a Markdown cell of a notebook copies a torn piece of the JSON, and `C` quotes it | S2 | CONFIRMED | B116 |
| PRT-02 | `c` on a tool block of a transcript copies the end of one JSON line and the whole of the next | S2 | CONFIRMED | merged into B116 |
| PRT-03 | A log's "entry" is one line: `c` on an ERROR drops its stack, and the stack's frames are entries of their own | S2 | CONFIRMED | B125 |
| PRT-04 | `c` on a record of a JSON Lines file with CRLF line ends carries the CR, and `C` quotes an empty line after it | S3 | CONFIRMED | merged into B116 |
| PRT-05 | In a patch of more than one file, the last hunk of each file swallows the next file's header, which the keys cannot reach | S2 | CONFIRMED | merged into B125 |
| PRT-06 | `x` on a log entry or a patch hunk or line is offered in the bar and does nothing | S3 | CONFIRMED | B133 |
| PRT-07 | Two columns with the same header give their cells the same address, and a cite of a cell names the header, not the place | S3 | CONFIRMED | B134 |
| PRT-08 | `v` ("only this", documented for every part) does nothing on a CSV, a log, a patch, a JSON tree or a JSON Lines page, and says nothing | S3 | CONFIRMED | merged into B133 |
| PRT-09 | On a one-line JSON file every node has the same address, and a copied node has lost its key | S3 | CONFIRMED | merged into B134 |
| SAN-01 | A page's or mail's style that hides a network address behind a CSS escape or `image-set()` is not cleaned, and the account above it still says "nothing from the network" | S3 | CONFIRMED | B155 |
| SAN-02 | A link in an HTML page to a file beside it is refused ("It is not.") when its name is percent-encoded, or climbs with `..`, or starts with `./` | S3 | CONFIRMED | B156 |
| SCL-01 | Select all then Copy on a PDF, Word, deck, spreadsheet or mail page copies the Places panel's text, and a mail's own body is not in it | S2 | CONFIRMED | B117 |
| SCL-02 | Find on a spreadsheet, mail, HTML, database or archive page says "0 of 0" for words plainly on the page | S3 | CONFIRMED | B149 |
| SCL-03 | A wide CSV's "N more columns" counts the header's columns only: a row further down with extra fields is not counted | S3 | CONFIRMED | B150 |
| SCL-04 | Select all then Copy on a long CSV, TSV or JSON Lines page copies the 60 rows drawn, not the file | S2 | CONFIRMED | merged into B117 |
| SCL-05 | Select all then Copy on a .txt read as verse puts the page's note in front, joins every line to the next, and splices in the line numbers | S2 | CONFIRMED | B114 |
| SCL-06 | Select all then Copy on a short CSV, YAML or JSON Lines page copies the page's explanation and the table as one run of glued text | S2 | CONFIRMED | merged into B114 |
| TRF-01 | Uppercase, Lowercase, Smart punctuation, Remove bold and Remove citation markers rewrite the inside of inline maths | S2 | CONFIRMED | B119 |
| TRF-02 | A transform that changes the number of lines rewrites every line ending of a mixed-ending file to the first one, and the Transforms row counts them as changed lines | S2 | CONFIRMED | merged into B130 (lowered to S3 by its verifier) |
| TRF-03 | A Source selection inside a fenced block or front matter is transformed as prose: Smart punctuation, Uppercase, Unwrap, Promote headings rewrite the code | S2 | CONFIRMED | merged into B119 |
| TRF-04 | In a file with CR line ends, a Transforms row that changes the line count says "1 line", marks line 1 and peeks the whole file as one changed line | S3 | CONFIRMED | merged into B130 |
| TRF-05 | "Tabs to spaces" on a file with a byte-order mark turns the first line's tab into three spaces, not four | S2 | CONFIRMED | B127 |
| TRF-06 | A `[[command]]` run on a file with CR line ends writes its output back with LF endings, and Apply makes the file mixed | S3 | PLAUSIBLE | dropped as a row (plausible, S3: code reading; the memory shell cannot run a program, the real window was not used); named in B130 |
| TXT-01 | A garbled colour code in a log swallows the first letter after it instead of being left as written | S3 | BY-DESIGN | dropped: by design (`ESC[31 t` and `ESC[38;5;E` are complete CSI sequences under ECMA-48, as a terminal reads them; `docs/file-kinds.md:171-173` keeps only a code cut short, and `ESC[31` with no final byte is kept) |
| TXT-02 | A `.config` (or other unknown name) is read as XML or JSON with comments only when it is big enough | S3 | CONFIRMED | B152 |
| TXT-03 | A big UTF-16 text file that carries Markdown is taken for plain text when the open decides whether to parse it | S3 | CONFIRMED | merged into B112 |
| TXT-04 | In a PowerShell session, a command ending in a path's backslash makes the next prompt or output part of the command | S2 | CONFIRMED | B128 |
| TXT-05 | In a chat-completions style session, the assistant's tool calls are dropped and their `role: tool` results show with no call | S3 | CONFIRMED | B153 |
| TXT-06 | A log whose time or level is coloured with ANSI codes has no heads: no levels, no error rules, no counts, not detected as a log | S2 | CONFIRMED | B124 |
| TXT-07 | A syslog or a time-only log (Serilog console, .NET console) has no time strip, and its pauses and new days are lost | S3 | CONFIRMED | merged into B124 |
| TXT-08 | An nginx or Apache access line from a client `::1` or `::ffff:…` is no log line, so its 5xx is no error | S2 | CONFIRMED | merged into B124 |
| TXT-09 | A `//` comment in a JSON-with-comments file with CR line endings runs to the end of the file, and the file is shown as written | S3 | CONFIRMED | merged into B130 |
| TXT-10 | The docs promise a TSV field with a line break is one row; a quoted TSV field is split into two rows with the quote marks in the cells | S3 | CONFIRMED | B154 (a doc row: the doc or the reading may change) |
| VRB-01 | Alt+↑ on the block under front matter moves it above the front matter, which stops being front matter | S2 | CONFIRMED | B113 |
| VRB-02 | Alt+↓ on a paragraph above a quote folds the paragraph into the quote | S2 | CONFIRMED | merged into B113 |
| VRB-03 | Alt+↑/↓ between numbered items whose markers differ in width (9. and 10.) pulls nested lists out of their item | S2 | CONFIRMED | merged into B113 |
| VRB-04 | `d` or Alt+↑/↓ on a table cell breaks the table into plain text | S2 | CONFIRMED | merged into B113 |
| VRB-05 | `d` on a block between two paragraphs joins the two paragraphs (or turns the next line into a setext heading) | S2 | CONFIRMED | merged into B113 |
| VRB-06 | Alt+↑ on the paragraph after a task's text puts it before the task, and the task stops being a task | S2 | CONFIRMED | merged into B113 |
| VRB-07 | `d` on the only part in a quote or list item leaves an empty marker; on a lone list item it leaves extra blank lines | S3 | CONFIRMED | merged into B113 |
| VRB-08 | After a click on a heading, `d` removes only the heading line and Alt+↓ trades it with one paragraph; after `]` the same keys act on the section | S2 | CONFIRMED | B120 |
| VRB-09 | Alt+↑/↓ on a run of numbered items leaves the moved items numbered out of order | S3 | CONFIRMED | merged into B113 |
| WRD-01 | A video at one frame a second reads "1 frames a second", and one under half a frame reads "about 0 frames a second" | S3 | CONFIRMED | B158 |
| WRD-02 | A photo exposure of 0.6 s, 0.67 s or 0.8 s reads as 1/2 s or 1/1 s | S2 | CONFIRMED | B129 |
| WRD-03 | A file or copy of 1023.5 KB to just under 1 MB reads "1024 KB" in Versions and in the frame's large-file line | S3 | CONFIRMED | adds to B104 (hunt 08, #914; see below) |
| WRD-04 | An EPUB chapter of 16 MB or a book of 128 MB is refused with a sentence that says it is over its own limit | S3 | CONFIRMED | merged into B158 |

## For rows not yet on main

Hunt 08's rows are in the open #914, so this file does not touch them in `work/todo.md`. Carry these over when #914
lands (or here, if this pull request lands second):

- **B95** (moving a section whose heading repeats): its Why gains `hunt-09 HID-06`: a folded Outline section is kept
  under the same key (`left/doc-model.ts:180-193`, slug plus ordinal; `left/panels/outline.ts:260`, `:714-733`), so a
  new heading with the same title above moves the fold to another section, and renaming the heading drops it. One
  acceptance test more: fold the second of two "Same" sections, add a third "Same" above, and the fold stays with its
  section. B126 (HID-01, a "Notes 2" heading colliding with the second "Notes") uses the same key; check it when B95's
  key rule changes.
- **B104** (sizes and lengths that read "1024.0 KB" when the rounding carries): its Why gains `hunt-09 WRD-03`: two
  more copies of the size helper, `left/versions-model.ts:27-31` and `frame/model/versions.ts:12-16` (`sizeWords`),
  read "1024 KB" from about 1,048,064 bytes up to 1 MB in Versions and the frame's large-file line (probe
  `probes/WRD/words.mjs`, `words.verify.mjs`); route them through B104's one size helper, with a test at 1,048,575
  bytes.
- Hunt-08 UND-02 (plausible, dropped, no row): LOC-04 reproduces it on a UTF-16 file; it is in B131.

## Shared causes the verifiers named

- VRB-01 to VRB-06: one cause in `changes/part-edits.ts` (no structure check on a part move or delete): B113, which
  also takes VRB-07 and VRB-09 (the same functions' lone-holder and run-numbering cases).
- SCL-05 and SCL-06: one cause in `textFromFragment`: B114, with CPY-06, CPY-07 and CPY-08 (the same function's skip
  list and joins).
- PAG-04 and PAG-05: one wrapper: B123.
- LEG-06: one "text as the reader sees it" helper, with CMP-01: B112, with LEG-01, LEG-02, LEG-04, TXT-03 and the
  plausible LEG-05.
- The lone-CR and LF-only line counts across LOC (01, 02, 05, 07), LNC (01 to 04), TXT-09 and TRF (02, 04, 06): B130.
- HID-02 with CPY-10's anchor half: B115, with CPY-10's list half and CPY-03 (all in `export/page.ts`).
- PRT-01 and PRT-02 (`hullOf` as stored bytes): B116, with PRT-04.
- CPY-01 and CPY-02 (one rewrite of the key step): B118.
- LOC-04 and hunt-08 UND-02 (one byte map): B131.
- WRD-03 and B104 (one size owner): carried over above.

## Structural problem

Round 3 still found 23 bugs by one axis alone, so by the skill's rule this is reported as structural, not answered with
a fourth round. The most rows share one root: **Marxy has no single owner for a file's text as the reader sees it.**
Each feature reads the bytes or the DOM again and applies its own rule for what a line is, what the encoding is and
what a part holds:

- Line breaks: B130 (10 findings, 2 more plausible), with at least 15 separate line cutters in core, the desktop and
  the Rust search, each its own rule for a lone CR.
- Encodings: B112 (6 findings, 1 more plausible) and B131 (3): seven callers decode raw bytes as UTF-8 beside the one
  open path that detects the encoding, and the Source frame measures the decoded text.
- What a part or a copy holds on each page kind: B114 and B117 (copy and select all read the DOM, so the gutter, the
  page's note, a fold and a filter leak in), B116, B125, B133 and B134 (a part is the hull of what was drawn, a line,
  or an address made of header text), B113 (a part move that never re-reads the result).

That is 10 rows and 43 confirmed findings (46 with the plausible ones). Fixing them one reader at a time will leave the next reader wrong, as hunt 08 found for
"unsaved". The fixes that hold are three owners with a check each: one line-start rule in core (a `pnpm check` rule on
`split('\n')`, `indexOf('\n')` and `0x0a` cuts outside it; Q8 already counts the splitters), one helper for a path's
text and one for its bytes on disk (a check on `new TextDecoder().decode` of file bytes outside them), and one "text of a
part or range as shown" in `copy-text.ts` and `parts/` with a browser test per page kind. Each is structure, so by
AGENTS.md it lands alone after the narrow fixes in flight.

## Proposed axes, taken or not

| Proposal | From | Outcome |
| --- | --- | --- |
| HID | hunt 08 README | ran in round 1: 6 confirmed (one a duplicate of B95's finding), rows B115, B121, B126, B132 |
| WIN | hunt 08 README | not run: its lens needs the real WebView2 window (`check:tauri`), which catchers may not drive; ranked 7 in round 1 and in round 3, left waiting in `axes.md` |
| UNO | hunt 08 README | not run: it waits for B85, B88 and B89 (#914) to land |
| RNG, POS, UNT | hunt 08 axes (waiting) | ran as CPY (round 1), LOC and WRD (round 2) |
| NBR | hunt 08 axes (waiting) | its #861 half folded into SCL (round 2): select all and find off Markdown, B117 and B149 |
| XLS, TAB, SPL, YLD, CRX | hunt 08 axes (waiting) | cut by the planner (reasons in `axes.md`, "Proposals and waiting axes") |
| LNS, MTH | this hunt's round-3 planner | not run: ranked 5 and 6 behind PRT, LEG, CMP and LNC; proposed again in the README |

## Not reached by any catcher

The real window (WebView2 or WKWebView): SAN-01's request was seen only in Edge through shots, and TRF-06's
`[[command]]` run needs a shell that runs programs; Windows path spellings (WIN); Places' tick-and-export driven by
Space (LEG-06 set the panel's state); the Links panel's peek `p` (LEG-05, LEG and its verifier both failed to drive it);
a damaged PDF (CPY-05); the lenses and their counts (LNS); passes over the text that may not skip maths or raw HTML
beyond the transforms (MTH: find's typographic folding, word counts, Copy as Slack and Jira, the slug, the spine);
the book, media and PDF place memory; macOS case folding for `.gitignore` (IDX-06 ran on Windows only).
