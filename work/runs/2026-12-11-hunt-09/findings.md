# Hunt 09: Findings

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### PAG-01 · Two dollar amounts in one paragraph turn the text between them into maths
- Severity: S2 wrong output
- Domain: render
- Where: packages/core/src/parse/math-syntax.ts:3 (micromark-extension-math with single-dollar inline maths on), packages/core/src/parse/from-mdast.ts:721
- Repro: plant a .md file with `It costs $5 and $6 total.` (also `Pay $5, get $10 back.`, `echo $HOME and $PATH`); open it in Read
- Expected: the sentence reads as written; a `$` followed by a digit or a space-less closing `$` followed by a digit is a price, not maths (the pandoc rule)
- Actual: `$5 and $` becomes `<code class="marxy-math">5 and </code>` and is typeset by KaTeX as italic "5and"; the two dollar signs vanish and the page reads "It costs 5and6 total." `one $ two $ three` also becomes maths with the spaces trimmed. Escaping `\$` works; code spans and table cells/list items on their own lines are fine
- Evidence: probe probes/PAG/math.mts, output probes/PAG/math.out (`It costs $5 and $6 total.` -> `<p>It costs <code class="marxy-math">5 and </code>6 total.</p>`)
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### PAG-02 · A footnote cited twice gets two elements with one id, and an uncited footnote is listed with a back link to nowhere
- Severity: S3 wrong output
- Domain: render
- Where: packages/core/src/render/render-html.ts (footnote reference and list drawing; `footnoteNumbers`, `listedFootnotes` exported from packages/core/src/render/pipeline.ts:18)
- Repro: plant `a[^1] c[^1]\n\n[^1]: one\n\n[^unused]: u\n` and open it in Read
- Expected: each citation is its own anchor and the note's back link leads to one of them; a definition nothing cites is left out of the list (GitHub does) or at least has no dead back link
- Actual: both `<sup>` carry `id="marxy-fnref-1"` (duplicate ids in the DOM), so the back link `#marxy-fnref-1` only ever reaches the first citation; the unused definition is drawn as note 3 with a back link `#marxy-fnref-3` whose target does not exist
- Evidence: probe probes/PAG/md.mts, output probes/PAG/md.out, case `foot`
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### PAG-03 · The fence account says "line 7 begin with a prompt"
- Severity: S3 cosmetic
- Domain: reading
- Where: packages/core/src/reading/parts.ts:170 (`lineList(prompts).toLowerCase()` in the shell-fence reason; the same `lineList` in the unnamed-fence session and log reasons at parts.ts:200-208)
- Repro: plant a .md with a ```sh fence whose only prompt line is `$ ls` (or a bare ``` fence holding `$ ls` then `file`); open it; Metadata panel's fenced parts, or the part's "How this is shown"
- Expected: "line 7 begins with a prompt" for one line, "lines 7 and 8 begin" for several
- Actual: `The fence says `sh`, and line 7 begin with a prompt.` and, for a bare fence, `Line 2 begin with a prompt, and output follows.` (the verb is the plural one whatever the count)
- Evidence: probe probes/PAG/parts.mts, output probes/PAG/parts.out (cases `prompts`)
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### CPY-01 · Export as JSON Lines drops the columns of a table whose headers repeat or are empty
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/export/model.ts:153-157 (`jsonLines`), apps/desktop/src/left/panels/export.ts:346-349
- Repro: plant `/demo/d.csv` = `id,name,name\n1,Ann,Bob\n`; open it; Export panel, What: This file, As: JSON Lines; Save or Copy
- Expected: every value in the file reaches the output, as `copy-table-json` does (`jsonOf` names a repeat `name (2)` and an empty header `column N`)
- Actual: `{"id":"1","name":"Bob"}`; Ann is gone. A header row `id,,` with row `1,a,b` gives `{"id":"1","":"b"}`, `a` gone. `Object.fromEntries` keeps the last of equal keys; the line has fewer fields than the row with no notice
- Evidence: node probe probes/CPY/jsonl-derive.mts (output probes/CPY/jsonl-derive.out) runs the app's own `deriveTable` rows through `jsonLines`; probes/CPY/jsonl-probe.mts shows the same on plain grids. `packages/core/src/operations/copy-table.ts:67-79` already has the de-duplication Export lacks (a second copy of the same job)
- Confidence: high (function level; the panel path calls exactly these two)
- Found by: catcher CPY, 2026-12-11

### CPY-02 · Export as JSON Lines leaves out the cells of a row that is wider than the header
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/export/model.ts:156
- Repro: plant `/demo/r.csv` = `a,b\n1,2,3,4\n5\n`; Export, This file, JSON Lines
- Expected: the extra cells `3` and `4` appear (as `column 3`, `column 4`), or the reader is told they are left out
- Actual: `{"a":"1","b":"2"}` then `{"a":"5","b":""}`; `3` and `4` vanish with no word. The map runs over `head`, so a longer row is read as wide as the header only
- Evidence: probes/CPY/jsonl-derive.out ("ragged"), same probe as CPY-01; a different cause from CPY-01 (same function)
- Confidence: high
- Found by: catcher CPY, 2026-12-11

### HID-01 · Outline: a heading called "Notes 2" shares a row key with the second "Notes", so folding one folds both
- Severity: S2 wrong result
- Domain: left / outline
- Where: apps/desktop/src/left/doc-model.ts:183-193, apps/desktop/src/left/panels/outline.ts:260-273
- Repro: open a file with headings `# Notes`, `# Notes`, `# Notes 2` (each with a few lines); Outline panel; fold the second Notes (or the third) with its twisty
- Expected: only that section folds; each row keeps its own Line `@` / cursor identity
- Actual: `sectionRows` keys the second "Notes" `notes-2` (slug plus its ordinal) and the heading "Notes 2" also `slugOf` = `notes-2` with count 1, so two rows have the same key. Fold state (`shutKey` = path#key), `st.starts` (`h:notes-2`, the later start overwrites the earlier), `placeOf` and the row cursor key `h:notes-2` all collapse the two rows into one
- Evidence: probe probes/HID/keys.mjs prints `notes@0 notes-2@20 notes-2@40 plan@60 plan-2@80` (two rows `notes-2`). The collision is the same shape github-slugger avoids by looping (`heading-ids.ts:39-42`) but `sectionRows` does not loop. Effect on folds read from outline.ts, not driven in a window (confidence medium for the effect, high for the key collision). Rendered ids on the page are fine for the same file (`notes`, `notes-1`, `notes-2`, probes/HID/outline.mjs)
- Confidence: medium
- Found by: catcher HID, 2026-12-11

### CPY-03 · Export of one list item or table row as a web page writes it without its list or table
- Severity: S3 wrong output
- Domain: export
- Where: apps/desktop/src/export/page.ts:64-70 (the `innerRun` branch of `partHtml`), apps/desktop/src/selection/copy-text.ts:54 (the range's own container is replaced by the fragment root)
- Repro: open a file with `| a | b |` table rows and a list `3. three / 4. four / 5. five`; put the cursor on the row `3 | 4` or on the item `four` (a part); Export, What: the part, As: A web page; Save or Peek
- Expected: the part inside its container, as the page shows it (`<ol start="4"><li>four</li></ol>`, a row inside a `<table>`)
- Actual: html is `<li>four</li>` and `<tr>\n<td>3</td>\n<td>4</td>\n</tr>`, with no `ol`/`table`. A browser parser drops `tr`/`td` outside a table (cells read run together as text), and a bare `li` shows a bullet, not "4."; the list's `start` is lost. Plain text of the same part is right
- Evidence: probe probes/CPY/part.mjs calls the app's own `partHtml`/`partText` in the running page over a planted file (output probes/CPY/part.out, keys `row2`, `rows`, `li4`). What a browser does with the bare tags is HTML parsing as specified, not driven here
- Confidence: medium
- Found by: catcher CPY, 2026-12-11

### TXT-01 · A garbled colour code in a log swallows the first letter after it instead of being left as written
- Severity: S3 wrong output
- Domain: log, ANSI colour
- Where: packages/core/src/log/ansi.ts:150 (`SEQUENCE`: the CSI final byte `[@-~]` is any letter, so an unfinished code takes the next letter of the text as its final byte), :163-175 (`ansiRuns` then hides it as a "control")
- Repro: a .log holding the line `INFO ESC[38;5;Error here` (a 256-colour code cut after its last `;`, ESC is byte 0x1b), or `ESC[Hello world`, or `ESC[1;3 done`
- Expected: docs/file-kinds.md "ANSI colour in a log": "A code that is cut short or garbled is not swallowed: the log page marks it ESC, and Lines leaves its text as written"; the text after it reads whole
- Actual: `ansiRuns` takes `ESC[38;5;E` as one control sequence (and `ESC[H` of "Hello", `ESC[1;3 d` of "done") and hides it as "a terminal control"/"cursor movement"; the text reads "rror here", "ello world", "one". The page's fold also says the file asks for cursor movement. A real cut code that is followed by a space and a word (`ESC[31 text`) hides ` t` too.
- Evidence: probe probes/TXT/ansi.mjs (output: `"\u001b[31 text" -> ["\u001b[31 t","control"],["ext"]`, `"\u001b[Hello world" -> ["\u001b[H","control"],["ello world"]`, `"\u001b[38;5;Error here" -> ["\u001b[38;5;E","control"],["rror here"]`); the same function feeds the log page and Lines, so both lose the letter. Not driven in the window.
- Confidence: high (core function), medium (page)
- Found by: catcher TXT, 2026-12-11

### TXT-02 · A `.config` (or other unknown name) is read as XML or JSON with comments only when it is big enough
- Severity: S3 wrong kind
- Domain: detection from bytes
- Where: packages/core/src/kind/sniff.ts:26-30 (`whole` file: `fatal: true` UTF-8 decode, so one non-UTF-8 byte gives null), :43-48 (`whole` JSON goes through strict `parseJson`, so a comment gives null), :44-46 (above 256 KB `framedJson` accepts the same text)
- Repro: plant `app.config` as `<?xml version="1.0" encoding="windows-1252"?>\n<a>é</a>` with é as byte 0xE9 (54 bytes), and `tools.config` as `{\n // c\n "a": 1\n}`; open each; then plant the same texts padded past 256 KB (a long string value or element text)
- Expected: docs/file-kinds.md "Detection from bytes": XML "when the text opens with an XML declaration", and "a `{ //` file with comments sniffs as JSON with comments" (no size is named for either)
- Actual: probe probes/TXT/sniff.mjs: the 54-byte windows-1252 XML sniffs `null` (plain text), the 300 KB one `xml`; the small `{ // c ...}` sniffs `null`, the 300 KB one `json` (then read as JSON with comments). The same file changes kind (tree, with the "Read as XML from its text" note, against plain text) just by growing past 256 KB. UTF-16 XML with a BOM and a declaration is also `null` at any size (the `\0` test).
- Evidence: probe probes/TXT/sniff.mjs, rows "xml decl latin1 small/big", "small json+comment"/"big json+comment", "xml utf16le"
- Confidence: high
- Found by: catcher TXT, 2026-12-11

### TXT-03 · A big UTF-16 text file that carries Markdown is taken for plain text when the open decides whether to parse it
- Severity: S3 wrong result
- Domain: reading choice, open
- Where: packages/core/src/reading/index.ts:1050-1055 (`setsPlainReading` decodes with `new TextDecoder().decode(bytes)`, UTF-8 only), against :1088-1090 (`choose` reads `textOf(bytes)`, which honours the byte-order mark); caller apps/desktop/src/document/open.ts:687, :714-718
- Repro: probe probes/TXT/plain.mjs: a `.txt` in UTF-16LE or BE with a BOM holding `# Title\n\nSome \`code\` here and a [link](http://x.y) too.\n`; for the UTF-8 copy `setsPlainReading` is false, for the UTF-16 copies true, while `readingOf` returns null (the Markdown page) for all three
- Expected: the two agree (docs/file-kinds.md: UTF-16 by its byte-order mark is decoded as the memory shell decodes it); the open's check says "plain" only when Read will set a plain reading
- Actual: the UTF-16 text decodes to NUL-spread garbage that carries no marks, so `setsPlainReading` answers true; the open then skips the sliced Markdown parse a large file (`slices`, over SLICED_BYTES) gets, and the page's whole parse comes later in one piece on the main path
- Evidence: probe output `utf8 sets false reading null / utf16le sets true reading null / utf16be sets true reading null`. The reach (a large UTF-16 file) was not driven in the window; code reading for the open.ts side.
- Confidence: medium
- Found by: catcher TXT, 2026-12-11

### HID-02 · An exported HTML page keeps its `#anchor` links and footnote links but loses every heading id, so they go nowhere
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/selection/copy-html.ts:22 (`KEEP_ATTRIBUTES` has no `id`), apps/desktop/src/export/page.ts:46-77 (`partHtml` uses it), apps/desktop/src/render/export-file.ts:17
- Repro: open a Markdown file with `# Top`, a link `[below](#café-notes)`, `## Café notes` and a footnote; Export panel, What: This file, As: HTML; open the saved file in a browser and click the links
- Expected: `#café-notes` and the footnote's `#marxy-fn-1` land on their targets, as the page does ("an anchor lands on its heading")
- Actual: the saved markup has `<h2>Café notes</h2>` with no id, `<a href="#café-notes">` and `<a href="#marxy-fn-1">` still present; clicking does nothing. Same for a ticked file in a joined page or bundle (`fileHtml`)
- Evidence: probe probes/HID/export.mjs calls `partHtml` on the open page (output probes/HID/export.out): the page has ids `top, café-notes, end, marxy-fnref-1, marxy-fn-1`; the returned html has none of them but keeps every `href="#..."`. The clipboard path shares the function, where dropping ids is right; Export needs them kept (and, for a bundle of several files, made unique per file, since each file's ids restart at `intro`)
- Confidence: high
- Found by: catcher HID, 2026-12-11

### HID-03 · An authored `{#id}` can give two headings the same id, and an escaped `\{#x}` still counts as one
- Severity: S3 wrong result
- Domain: render / headings
- Where: packages/core/src/render/heading-ids.ts:99-103, :10 (`AUTHORED_ID`), :76-81
- Repro: file `# A {#b}` then `# B`; or `# Foo`, `# Bar {#foo}`, `# Foo`; or `# Hash \{#x}`; click a link `[go](#b)` / `#foo`
- Expected: ids unique on the page as the slugger promises (`foo`, `foo-1`, ...), the way a duplicate of a plain heading is numbered; an escaped `\{` is the reader's own text
- Actual: `headingIdsForDocument` never gives an authored id to the slugger, so `# A {#b}` / `# B` render `["b","b"]` and `# Foo / # Bar {#foo} / # Foo` render `["foo","foo","foo-1"]` (two elements with one id; a link lands on the first, the Links panel and `headingStartsById` keep the first too, so the authored heading is unreachable). Also the text `\{#x}` (escaped in the source) is read as an authored id: `# Hash \{#x}` gets id `x` and shows `{#x}` in its text. The id suffix is also left in the visible heading and in the Outline row (`Setup {#my-setup}`)
- Evidence: probe probes/HID/authored.mjs (output probes/HID/authored.out); render.out for the visible suffix. Code reading for the cause: the authored branch skips `slugger.slug`, so the occurrences table never sees it
- Confidence: high
- Found by: catcher HID, 2026-12-11

### CPY-04 · A PDF's text exported as Markdown turns rules, indents, pipes and entities in the text into markup
- Severity: S3 wrong output
- Domain: export
- Where: packages/core/src/viewer/pdf.ts:248-258 (`asMarkdownLine`, `pdfMarkdown`); used at apps/desktop/src/viewers/pdf.ts:811
- Repro: open a PDF whose text layer holds a line of `=====` or `-----` under a line of text, a line indented four spaces, a `|---|` row or `&copy;`; Export, Markdown, Save
- Expected: the file reads as the PDF's text ("a line of PDF text that Markdown would read as markup is written so it reads as itself")
- Actual: only `\ * _ [ ] < >`, a leading `#`, `>`, `+`, `-` or `N.` followed by space are escaped. `Total due\n=========` becomes a heading, `Item   5\n----------` a second heading, a four-space-indented line a code block, a `|---|` line a table, and `&copy;` reads as ©; the page rule `---` between pages is then not the only rule
- Evidence: probe probes/CPY/pdfmd.mts runs `pdfMarkdown` and parses its output with the app's `parseMarkdown`; output probes/CPY/pdfmd.out lists `heading heading heading codeBlock table thematicBreak paragraph` for a text of two paragraphs
- Confidence: high (function level; the viewer passes the page texts straight in)
- Found by: catcher CPY, 2026-12-11

### CPY-05 · A PDF page whose text fails to read exports as an empty page, with no word
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/viewers/pdf.ts:778-782 (`allText`)
- Repro: a PDF in which `getPage(n)` or `getTextContent()` rejects for one page (a damaged page tree entry, a worker error); Export, Plain text or Markdown, Save
- Expected: the export stops with "could not be read" (the dialog has that path for a rejected `build`), or says which page is missing
- Actual: `(await textOf(i).catch(() => null))?.text ?? ''` turns the failure into `''`; the file has an empty page between its form-feed (or `---`) separators and the preview shows nothing wrong. A scanned page with no text layer is the same empty string, so the reader cannot tell the two apart
- Evidence: code reading only (lines 778-782; `textOf` deletes the failed entry at line 196, so a later Export retries, but the export that met the error has already written the gap). Not driven: needs a damaged PDF
- Confidence: medium
- Found by: catcher CPY, 2026-12-11

### TXT-04 · In a PowerShell session, a command ending in a path's backslash makes the next prompt or output part of the command
- Severity: S2 wrong output
- Domain: terminal reading, Copy commands / Copy output
- Where: packages/core/src/highlight/terminal-lines.ts:46 (`continues`: any line ending in an unescaped `\` asks for the next line), :71-77 (`terminalLines`: the next line is a continuation whatever the prompt that opened the command), :112 (`terminalGroups` pushes it onto the command)
- Repro: plant `session.term` holding `PS C:\Users\i> cd C:\` / `PS C:\> dir C:\Windows\` / a blank line / `    Directory: C:\Windows` / ... / `PS C:\> echo done` / `done` (a directory path written with its closing backslash is ordinary on Windows); open in Read; use Copy commands and Copy output (probe probes/TXT/term.mjs)
- Expected: PowerShell's continuation is the backtick, and a backslash is part of the path: `PS C:\> dir C:\Windows\` is a command of its own, the blank line and "Directory:" lines are its output; Copy commands gives `cd C:\`, `dir C:\Windows\`, `echo done`
- Actual: `PS C:\> dir C:\Windows\` is drawn as a continuation of the first command (not as a prompt); Copy commands returns `cd C:\\\nPS C:\\> dir C:\\Windows\\\n\necho done` (the second prompt and a blank line inside one command, the `dir` never its own); in a second session `Get-ChildItem C:\Temp\` swallows its first output line `file1.txt` into the command and Copy output loses that line.
- Evidence: probe probes/TXT/term.mjs output (roles listed per line: `continuation "PS C:\\> dir C:\\Windows\\"`, `continuation "file1.txt"`; COMMANDS `"cd C:\\\nPS C:\\> dir C:\\Windows\\\n\necho done"`). A `$ ` session with a trailing backslash is a true continuation and reads right.
- Confidence: high
- Found by: catcher TXT, 2026-12-11

### VRB-01 · Alt+↑ on the block under front matter moves it above the front matter, which stops being front matter
- Severity: S2 wrong output
- Domain: cursor verbs, move
- Where: apps/desktop/src/changes/part-edits.ts:97-109 (`movePart`, `around`), apps/desktop/src/commands/changes.ts:101-117
- Repro: plant `---\ntitle: x\n---\n\npara\n`; select `para` (click it, or `j` from the top); Alt+↑
- Expected: Marxy refuses ("nothing before it to move past"), or the front matter stays first, as `moveSectionUp` does for headings (it only trades top-level headings)
- Actual: the file becomes `para\n\n---\ntitle: x\n---\n`; reparsed, that is paragraph, thematicBreak, setext heading: the metadata is gone and the `title:` line is a heading. One undo step restores it
- Evidence: probe probes/VRB/p2.mjs (output probes/VRB/p2.out, case fm-up); shape check probes/VRB/shape.mjs (shape.out: `frontmatter | paragraph` becomes `paragraph | thematicBreak | heading`). `movePart` trades any two byte siblings and never checks the result still parses as the same blocks
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-02 · Alt+↓ on a paragraph above a quote folds the paragraph into the quote
- Severity: S2 wrong output
- Domain: cursor verbs, move
- Where: apps/desktop/src/changes/part-edits.ts:97-109, apps/desktop/src/commands/changes.ts:101-117
- Repro: plant `text\n> q\n\ntail\n` (a paragraph directly followed by a quote, no blank line); select `text`; Alt+↓
- Expected: the two parts trade and stay two parts, or the move is refused
- Actual: `> q\ntext\n\ntail\n`: `text` is now a lazy continuation line of the quote; the part count drops by one, the paragraph is inside the quote. The same trade-with-the-gap-kept rule can glue any two blocks whose gap is one line ending (a paragraph and a list or quote)
- Evidence: probes/VRB/p2.mjs (p2.out, case quote-down); shape.mjs: `paragraph | blockquote | paragraph` becomes `blockquote(paragraph(text,softBreak,text)) | paragraph`. The Outline's section move checks its result before writing (changes.ts:92 comment); the part move does not
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-03 · Alt+↑/↓ between numbered items whose markers differ in width (9. and 10.) pulls nested lists out of their item
- Severity: S2 wrong output
- Domain: cursor verbs, move
- Where: apps/desktop/src/changes/part-edits.ts:53-60, :84-95 (`markerDigits`, `trade`)
- Repro: plant `9. a\n   - x\n10. b\n    - y\n\ntail\n`; select the item `9. a`; Alt+↓
- Expected: items trade with their nested lists inside them (as renumber-list and sort-list-items decline when a width change would move nested content)
- Actual: `9. b\n    - y\n10. a\n   - x\n\ntail\n`. `   - x` has 3 spaces under `10. ` (content column 4), so it no longer belongs to the item: the list ends and `- x` starts a separate list. Reparsed the shape goes from one list of two items with a sublist each to a list, then a second list, then the paragraph
- Evidence: probes/VRB/p2.mjs (p2.out, case ol-width); shape.mjs (shape.out, ol-width). `trade` keeps the digits in place but moves each item's continuation bytes verbatim with no re-indent and no re-parse check. Same cause class as VRB-01/02 (no structure check on the part move)
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-04 · `d` or Alt+↑/↓ on a table cell breaks the table into plain text
- Severity: S2 wrong output
- Domain: cursor verbs, remove and move
- Where: apps/desktop/src/changes/part-edits.ts:55-75 (`removePart`), :84-95 (`trade`), apps/desktop/src/commands/changes.ts:101-117, :202-216
- Repro: plant `| h | i |\n|---|---|\n| 1 | 2 |\n\ntail\n`; select the table, `l` (onto the first cell `h`); `d`. Or Alt+↓ on the same cell. On a body cell, `d` gives `| h | i |\n|---|---|\n| 2 |`
- Expected: a cell is not offered the part verbs (a table's cells cannot leave or swap without the delimiter row changing), or the change keeps the table a table
- Actual: `d` on the header cell leaves `| i |` over a two-column delimiter row; reparsed, the whole table is one paragraph. Alt+↓ writes `| i || h ` (pipes lost, cell text exchanged without its pipes), also not a table. Body-cell `d` leaves a short row. Each is one undo step, but nothing refuses, and the bar offers the verbs on a cell
- Evidence: probes/VRB/p3.mjs (p3.out: row-head-rm, row-head-down, row-body1-rm; `l` lands on tableCell@0-4); shape.mjs (shape.out: cell-rm and cell-swap reparse to `paragraph(text,softBreak,...)`). `removePart`/`movePart` treat cells as ordinary byte siblings
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### CPY-06 · Copy of a selection that crosses a folded section takes the text the fold hides
- Severity: S2 wrong output
- Domain: copy
- Where: apps/desktop/src/selection/copy-text.ts:6, 141-163 (`SKIP` and `textFromFragment` know no `.marxy-fold-out` / `.marxy-focus-out`), apps/desktop/src/selection/copy-html.ts:31-57 (`clean` keeps them); same gap in apps/desktop/src/export/page.ts:86-105 (`partText` ignores the panel's folds choice, while `partHtml` honours it)
- Repro: open a Markdown file with `## Secret` (two paragraphs under it) between two other paragraphs; put the cursor on the heading and press `z` (folds it); drag from the first paragraph to the last; Copy, or Copy as Plain text or Rich text
- Expected: what the reader sees and selected: the two outer paragraphs and the folded heading's own line, as the browser's own selection gives
- Actual: the clipboard holds "Hidden inside the fold.\nSecond hidden." too (text and HTML). Export with "Folded sections: as shown" omits them from a web page but writes them to Plain text
- Evidence: probe probes/CPY/fold.mjs (output probes/CPY/fold.out): after `z`, the two paragraphs have `display: none`; `textFromRange` over the same range returns them, `Selection.toString()` of that range does not ("Before para.\n\nSecret\nNext\nAfter"). Real keys drove the fold; the copy functions were called in the page, not through Mod+C
- Confidence: high (copy functions), medium (that Mod+C is not stopped earlier: `commands/copy-text.ts:41-51` calls exactly them)
- Found by: catcher CPY, 2026-12-11

### TXT-05 · In a chat-completions style session, the assistant's tool calls are dropped and their `role: tool` results show with no call
- Severity: S3 wrong result
- Domain: Conversation reading (JSON Lines agent session)
- Where: packages/core/src/derive/jsonl-transcript.ts:738 (a `role: tool` line is read as a result), :733-735 (an assistant line is read only through `content`; no `tool_calls` field is looked at anywhere in the file), :743-744 (a line with no text is dropped as a known record)
- Repro: plant `chat.jsonl` with the lines `{"role":"user","content":"q"}`, `{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"f","arguments":"{}"}}]}`, `{"role":"tool","tool_call_id":"c1","content":"out"}`, `{"role":"assistant","content":"done"}`; open in Read
- Expected: docs/file-kinds.md "Conversation": "turns of text, thinking and tool calls with results; a result that names no id answers the turn's first call that named none, whether it is ... a `role: tool` line". The `role: tool` shape is the one that goes with `tool_calls`, so the call (its name `f` and arguments) is drawn and `out` answers it
- Actual: probe probes/TXT/conv.mjs: the assistant line is dropped (`dropped [["assistant", true]]`, "known record, no text"), and the result is drawn as a tool block with only a `tool-output` leaf, no name and no input; the reader sees `out` with nothing saying what ran. (The Claude-Code `tool_use` blocks and a `tool_result` block in a prompt read right: same probe, sections 1, 3, 4.)
- Evidence: probe probes/TXT/conv.mjs, section "openai tool_calls"; the grep of the file for `tool_calls` finds nothing
- Confidence: high that the call is dropped; medium that the doc promises this shape
- Found by: catcher TXT, 2026-12-11

### SAN-01 · A page's or mail's style that hides a network address behind a CSS escape or `image-set()` is not cleaned, and the account above it still says "nothing from the network"
- Severity: S3 wrong account (the frame's own CSP holds the request back)
- Domain: html page, mail HTML part, export of the cleaned page
- Where: packages/core/src/page/clean.ts:165-186 (`CSS_URL`, `CSS_IMPORT` and `cleanCss` match the literal text `url(` and `@import` only), :356-366 (`leftOutLine` counts only what `cleanCss` saw)
- Repro: plant /demo/hostile.html whose `<style>` holds `background:u\72l(https://css-esc.example/a.png)`, `background:image-set("https://image-set.example/b.png" 1x)`, `-webkit-image-set("https://webkit-set.example/c.png" 1x)`, `list-style-image:\75rl(https://list-esc.example/d.png)` and `@font-face{src:u\72l(https://font-esc.example/f.woff2)}`; open it in Read (the same `cleanCss` runs for a mail's HTML part and for the "The page, cleaned" export)
- Expected: every address the page's styles would fetch is taken out and counted, so the line says "N images from the network not loaded (hosts)"; `docs/using-marxy.md` promises no scripts and nothing from the network
- Actual: the cleaner keeps all five declarations as written (probes/SAN/clean1.out: `css : ["a{background:u\\72l(https://evil.test/x)}"]`, `imgs: []`), and the account line reads "no scripts; nothing from the network". In the real engine the page does ask for them: probes/SAN/html-css.mjs (shots, Edge) logs requests to css-esc.example, image-set.example, webkit-set.example, list-esc.example and font-esc.example, each `requestfailed ... csp` (probes/SAN/html-css2.out), refused only by the frame's own `img-src data:` / `font-src data:` meta policy (sandbox.ts:23). So the first boundary leaks and the second one holds; the reader is told the first one held. The hosts these styles name are also missing from the "Loading them tells ..." offer, and after the reader loads a page's images the frame policy gains the `marxy-remote` source (sandbox.ts:41-51), which these uncleaned `url()`s could then name
- Evidence: probe probes/SAN/clean1.mts (output clean1.out) and the shots probe above (a real WebView2 or Safari build was not driven; the CSP is a meta tag in the frame's srcdoc, which both honour). `cleanedDocument` (mail.ts:776) writes the same css into an exported file whose own meta policy is `default-src 'none'; img-src data:`, so the export is held the same way
- Confidence: high
- Found by: catcher SAN, 2026-12-11

### TXT-06 · A log whose time or level is coloured with ANSI codes has no heads: no levels, no error rules, no counts, not detected as a log
- Severity: S2 wrong result
- Domain: log lines (`logHead`) against "ANSI colour in a log"
- Where: packages/core/src/log/head.ts:72-74 and :112-116 (`mayOpen` rejects a line opening with ESC, and every `SHAPES` regex is anchored at the line's start and reads the raw line, so an escape code before the time, between the time and the level, or inside brackets around the level breaks the match); the same raw line goes to packages/core/src/highlight/index.ts:92, packages/core/src/reading/lines.ts:327/383/432, packages/core/src/log/summary.ts:49, packages/core/src/kind/detect.ts:232, apps/desktop/src/kinds/log-filter.ts:95
- Repro: a `.log` of lines as `tracing-subscriber` or most coloured loggers write them: `ESC[2m2024-01-15T10:23:45.123456ZESC[0m ESC[31mERRORESC[0m ESC[2mappESC[0m: boom`, `ESC[32m2024-01-15 10:23:45ESC[0m ERROR boom`, or `2024-01-15 10:23:45 ESC[31mERRORESC[0m boom` (ESC = byte 0x1b); open in Read, or as Lines past 5 MiB; try the level filter and the Metadata level counts
- Expected: docs/file-kinds.md "ANSI colour in a log": colour is drawn in the theme's tones and "the codes are hidden but stay in the text"; "Log lines": a line opens as a log's lines do by its time and level, and "the log page, the level filter, the panel's counts" all ask `logHead`; a coloured ERROR line gets the error rule and counts as an error
- Actual: probe probes/TXT/ansihead.mjs: `logHead` is `null` for all 8 coloured shapes (time coloured, level coloured, both, brackets around a coloured level, a coloured `[ERROR]` at the line's start); `summariseLog` of six such lines counts `[0,0,0,0]`. So the colour is drawn but the line has no time column, no level, no error rule, the level filter and counts see nothing, and a `.txt` of them is not detected as a log (detect.ts needs three heads). Only a line that has no code before its level (`2024-01-15 10:23:45 ERROR ESC[31mmsg`) keeps its head (summary.test.ts's example).
- Evidence: probe probes/TXT/ansihead.mjs and its output (8 lines, all `null`, counts `[0,0,0,0]`); not driven in the window
- Confidence: high
- Found by: catcher TXT, 2026-12-11

### CPY-07 · A log filtered to Error exports every line as Plain text and as a web page; Copy as Rich text puts them in its HTML
- Severity: S3 wrong output
- Domain: export
- Where: apps/desktop/src/selection/copy-text.ts:6 (`SKIP` lacks `marxy-log-hidden-text`), apps/desktop/src/export/page.ts:86-105 and 46-83, apps/desktop/src/commands/copy-as.ts:95-99 (`plain` goes through `codeRunSourceText`, which drops hidden runs; `html` goes through `htmlFromRange`, which keeps them)
- Repro: plant a 40-line log with one `ERROR` line; Line, "Filter by level", Error; then Export, This file, Plain text (or A web page), Peek; or select all and Copy as Rich text
- Expected: what the page shows, as Copy of the same selection gives ("a copy reads the bytes and drops the wrapped runs", `kinds/log-view.ts:12-15`)
- Actual: with 2 hidden runs and 5 lines shown, `partText` returns all 41 lines and `partHtml` holds the INFO lines too. Copy as Rich text's text half omits the hidden lines but its HTML half has them, so a paste into a rich target and into a plain one differ
- Evidence: probe probes/CPY/log.mjs (output probes/CPY/log.out: `hiddenText: 2, shown: 5, textLines: 41, textHasInfo: true, htmlHasInfo: true`) calls the app's `partText`/`partHtml` after the filter was set with real keys. The Copy-as-Rich half is code reading only (copy-as.ts:95-99)
- Confidence: high (export), medium (rich copy)
- Found by: catcher CPY, 2026-12-11

### PAG-04 · A raw HTML block is not a cursor stop, and `v` ("only this") leaves it on the page beside the chosen part
- Severity: S2 wrong result
- Domain: render, depths
- Where: packages/core/src/render/render-html.ts:196 (`case 'htmlBlock': return node.value`, no `data-marxy-s`/`-e` wrapper), apps/desktop/src/depths/lens.ts:36 (`topUnits` skips any child with no range)
- Repro: plant `# T\n\nBefore.\n\n<details><summary>raw</summary>hidden html</details>\n\nAfter.\n\n<div>first</div>\n<div>second</div>\n\nEnd.\n`, open in Read; press `l`, then `k` from the last paragraph: the cursor goes End. (12) -> After. (7) -> Before. (3), never to line 9 or line 5. Separately, in a page with the same block after a table or list, put the cursor on the table and press `v`
- Expected: each block of the file is a part the cursor can stop on (x-ray, `c` copy, `n` note reach it) and `v` shows only the chosen part; a block that is held back or simplified still has its bytes
- Actual: the sanitised HTML of the block is a bare text node of `<article>` with no byte range (probe html2.out lists `TEXT:"\nrawhidden html\n"` between `P s=5` and `P s=68`), so it is skipped by `j`/`k`, cannot be x-rayed or copied exactly, and survives `v`: with the cursor on the list, table, JSON fence and diff fence, `v` leaves `rawhidden html` visible beneath the one part (vz2.out). The same holds for heading and headings-only lenses and folds, which decide by range
- Evidence: probes probes/PAG/html2.mjs (html2.out), probes/PAG/vz2.mjs (vz2.out), probes/PAG/html.mjs; sanitiser output in probes/PAG/san.out
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### PAG-05 · Removing a raw HTML block's tags runs its words together: `<summary>raw</summary>hidden html` reads "rawhidden html"
- Severity: S3 wrong output
- Domain: render
- Where: packages/core/src/render/pipeline.ts:203 (`mapBlock` passes an `htmlBlock` through `sanitizeHtml`), packages/core/src/sanitize/ (where a removed element's children are kept without a separator)
- Repro: plant `<details><summary>raw</summary>hidden html</details>` (or `<div>a</div><div>b</div>` on one line, `<center>Hello</center>`) in a .md without an HTML grant; open in Read
- Expected: words that sat in different block elements stay apart, and a block's text sits in a block of the page (a paragraph) so it has a place and a range
- Actual: `renderSafeHtml` returns `rawhidden html` for the details example, `first\nsecond` for two divs on separate lines (a bare text node, no `<p>`), and `ab`-style fusion for adjacent ones; the page shows it as loose text between paragraphs
- Evidence: probe probes/PAG/san.mts, output probes/PAG/san.out (cases 1, 3, 6)
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### VRB-05 · `d` on a block between two paragraphs joins the two paragraphs (or turns the next line into a setext heading)
- Severity: S2 wrong output
- Domain: cursor verbs, remove
- Where: apps/desktop/src/changes/part-edits.ts:55-75 (`removePart`: range is `first.start..after.start`, so the removed block takes its following gap and the preceding gap is one line ending)
- Repro: plant `para\n- a\n- b\n\nlazy\n\ntail\n`; `j` onto the list; `d`. Second case: `lazy\n> q\n\nHeading\n=======\n`, select the quote, `d`
- Expected: both neighbours stay separate parts (a blank line left between them), or the verb refuses
- Actual: `para\nlazy\n\ntail\n` (two paragraphs are one now); second case `lazy\nHeading\n=======\n` (`lazy` becomes part of a two-line setext heading). A list or quote that interrupts a paragraph with no blank line (common in pasted chat text) is the shape; a thematic break between two paragraphs does the same (`foo\n***\nbar` becomes `foo\nbar`)
- Evidence: probes/VRB/p4.mjs (p4.out: rm-list-merge, rm-quote-setext) driven by the key; probes/VRB/fuzz.mjs (fuzz.out) finds the same for thematicBreak and for the quote removal in a corpus of 11 hand-made docs and the demo files, using the same `removePart`
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-06 · Alt+↑ on the paragraph after a task's text puts it before the task, and the task stops being a task
- Severity: S2 wrong output
- Domain: cursor verbs, move
- Where: apps/desktop/src/changes/part-edits.ts:97-109 (`movePart` trades any two sibling blocks inside an item), apps/desktop/src/commands/changes.ts:101-117
- Repro: plant `- [ ] t1\n- [x] t2\n\n  para in item\n- [ ] t3\n`; select `para in item` (a part inside item t2); Alt+↑
- Expected: refused, or the `[x]` stays on the item's first paragraph
- Actual: `- [ ] t1\n- para in item\n\n  [x] t2\n- [ ] t3\n`: the item is no longer a task; `[x] t2` is plain text, a checked box is lost with no notice. One undo restores it
- Evidence: probes/VRB/p4.mjs (p4.out, task-para-up), driven by the key. Same cause class as VRB-01 to VRB-03: `movePart` never checks the result keeps each block's type
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-07 · `d` on the only part in a quote or list item leaves an empty marker; on a lone list item it leaves extra blank lines
- Severity: S3 wrong output
- Domain: cursor verbs, remove
- Where: apps/desktop/src/changes/part-edits.ts:55-75 (the "alone in its holder" branch removes only the block's own bytes)
- Repro: plant `> only\n\ntail\n`; select `only` (the paragraph in the quote); `d`. Also `- a\n  - c\n  - d\n` with `c`'s paragraph selected, `d`
- Expected: the quote or item goes with its only content, or the verb says it cannot
- Actual: `> \n\ntail\n` (an empty quote remains); the item case leaves `-` with nothing after it. Removing a lone list item (one-item list inside a section) leaves `\n\n\n\n` where `\n\n` stood: a doubled blank-line run, which the doc says does not happen ("no blank line left doubled", part-edits.ts header)
- Evidence: probes/VRB/p2.mjs (p2.out, quote-rm-only); probes/VRB/fuzz.mjs (fuzz.out: `rm listItem@401` and `@623` in the demo plans file leave `\n\n\n\n` and `\n\n\n`)
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### PAG-06 · A YAML `date: null` takes the byline, and `date: 2026-09-14 # when` shows its comment instead of the day in words
- Severity: S3 wrong output
- Domain: render
- Where: packages/core/src/render/frontmatter.ts:109 (`frontmatterRows` takes the raw rest of the line as the value), :152 (`headRows` picks the first date key whose row is one line), :178 (`bylineValue`)
- Repro: plant `---\ndate: null\npublished: 2026-03-03\n---\n# T\n`; and `---\ndate: 2026-09-14 # when\nauthor: A # me\n---\n# T\n`; open in Read
- Expected: `date`, else `published`, else `created` (docs/using-marxy.md "Read and Source"): a null date is no date, so the byline shows 3 March 2026; a trailing YAML comment is not part of the value, so the byline shows `14 September 2026` and `A`
- Actual: the byline reads `date null` and `published` is left to the head (Reveal) only; the second file's byline reads `2026-09-14 # when` and `A # me`, with the comment drawn as part of the value and its bytes carried (the date is not set in words because `bylineDate` needs the whole value to be the day). Related and as-designed-looking: `2026-02-30` and `2026-09-14T10:00:00Z` are shown as written
- Evidence: probe probes/PAG/fm.mts, output probes/PAG/fm.out (cases `nulldate`, `comment`); a `date:` with nothing after it and `date: "2026-09-14"` do fall through / set in words correctly
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### CPY-08 · A table copied or exported as plain text is one cell a line with blank lines between rows
- Severity: S3 wrong output
- Domain: copy
- Where: apps/desktop/src/selection/copy-text.ts:141-163 (`textFromFragment` joins the fragment's text nodes, markup whitespace included)
- Repro: open a Markdown file with a 2x3 table; drag across the table; Copy as plain text (or Export, This file, Plain text)
- Expected: rows and cells as a reader's selection copies them: a row a line, cells apart by a tab (what the browser's own Selection gives, and what the TSV form of the same table gives)
- Actual: `a\nb\n\n\n\n\n1\n2\n\n\n3\n4`: each cell on its own line, three to five empty lines between rows, so the text cannot be pasted back as a grid and cannot be told from cell-per-paragraph prose
- Evidence: probe probes/CPY/part.mjs (output probes/CPY/part.out, key `whole`: `"T\nIntro para.\n\n\n\na\nb\n\n\n\n\n1\n2\n\n\n3\n4\n\n\n\n\nthree\nfour\nfive..."`) calls `partText`, which is `textFromRange`; the drag Copy path calls the same function (`commands/copy-text.ts:49`). Not driven through Mod+C
- Confidence: medium
- Found by: catcher CPY, 2026-12-11

### TXT-07 · A syslog or a time-only log (Serilog console, .NET console) has no time strip, and its pauses and new days are lost
- Severity: S3 wrong result
- Domain: log times
- Where: packages/core/src/log/head.ts:150-176 (`logStamp` gives `iso: null` and `date: null` for `Oct 11 22:14:15` and for `10:23:45`; the month and day of a syslog stamp are read by nothing), apps/desktop/src/left/doc-model.ts:240 and packages/core/src/reading/lines.ts:439 (`if (stamp.iso !== null) timed.push(...)`: an entry with no year is left out of the time strip), apps/desktop/src/render/log-page.ts:180-182 (a pause is `entry.ms - before.ms`, and a new day is said only when both entries have a date)
- Repro: a `.log` of `/var/log/auth.log` lines (`Oct 11 22:14:15 host sshd[1]: ...`, `Oct 12 00:03:10 host sshd[1]: ...`) or of Serilog console lines (`[10:23:45 WRN] ...`); open in Read; open the Outline
- Expected: docs/file-kinds.md "Log lines" lists these writers as having a time, and "`log` gets level counts and the time strip" (using-marxy.md Outline: "logs: a time strip, levels, warnings and errors")
- Actual: probe probes/TXT/head.mjs: `logStamp('Oct 11 22:14:15')` is `{date:null, iso:null, ms:80055000}`; so `timed` stays empty for the whole file and the Outline has no strip; on the page a stretch across midnight (23:59 to 00:03) has `ms` going backwards, so no pause shows, and no day heading is drawn because `date` is null (a syslog stamp does name its month and day). Level counts and the error list still work.
- Evidence: probe probes/TXT/head.mjs (logStamp rows); code reading for the strip and the pause (not driven in the window)
- Confidence: medium
- Found by: catcher TXT, 2026-12-11

### PAG-07 · A page with a remote image and a `<div>` offers no way to allow its HTML, and counts an http image it will never load
- Severity: S3 wrong result
- Domain: notices, trust
- Where: apps/desktop/src/notices/trust-copy.ts:58 (`htmlGrantWouldChangeForNotice`: `hasStructureHtml` counts only `details`/`summary`, not `div`, `align` is the only other widening), apps/desktop/src/trust/controller.ts:145 (image-only notice when it is false)
- Repro: plant `# T\n\n<div style="color:red" onclick="x()">d <span>s</span></div>\n\n![r](https://e.test/a.png) ![h](http://e.test/b.png)\n`; open in Read
- Expected: the notice says what was held back as the doc does ("raw HTML ... held back until the reader allows"): the images, and that the div was simplified, with the offer to allow HTML (the grant does keep `div`: `htmlGrantWouldChange` returns true for it); the plain-http image is never loaded whatever is allowed, so it is not in the count a grant would fix
- Actual: the visible notice is `2 images from e.test were not loaded.` with only Dismiss: no word about the simplified `div`, no Allow HTML, no "1 image over plain http is never loaded" line. Called directly, `blockedTrustNoticeText` says `2 images from e.test were not loaded, and some HTML was simplified (div). 1 image over plain http is never loaded.` and `htmlGrantWouldChangeForNotice` returns false for the same removals, so the full text is never used for this page
- Evidence: probe probes/PAG/acct.mjs (acct.out, case `html`: the notice) and probes/PAG/notice.mts (notice.out: the removal reasons, the full text and the `false`); a page with `details`/`summary` instead of `div` gets the full notice
- Confidence: medium (the page shown is from the memory-shell browser build; same code path in the app)
- Found by: catcher PAG, 2026-12-11

### CPY-09 · Copy as Plain text or Rich text of a table writes tab-separated cells with no formula guard
- Severity: S3 wrong output
- Domain: copy
- Where: packages/core/src/operations/copy-plain.ts and copy-rich.ts (the text half of a table), against packages/core/src/operations/copy-table.ts:1-5, 28-33 (the guard the TSV and CSV forms apply)
- Repro: a Markdown table whose cell is `=1+1` (or `@SUM(A1)`, `-2+3`); Copy as Plain text (or Rich text) of the table; paste into Sheets or Excel
- Expected: the same guarded cell the "Copy table as TSV" form writes (`'=1+1`), since the text is tab-separated and pastes into cells; or a doc line saying only the TSV/CSV forms are guarded
- Actual: the plain text half is `a\tb\n=1+1\tx|y`; the HTML half has `<td>=1+1</td>`. Both are cell-per-column payloads with the live formula. `docs/using-marxy.md` Export says a CSV cell opening with `=`, `+`, `-`, `@` gets `'`; Copy table has the guard; Copy as plain and rich text have none and say nothing
- Evidence: probe probes/CPY/targets.mts (output probes/CPY/targets.out, targets `plain`, `rich`, `html`) over a CRLF document with a table whose cell is `=1+1`. Whether a given spreadsheet runs a pasted HTML or tab-separated cell as a formula is not driven here
- Confidence: low
- Found by: catcher CPY, 2026-12-11

### PAG-08 · Smart quotes close where they should open: `"'nested' quote"`, `—"y"`, `'90s`, `3"x5"`
- Severity: S3 wrong output
- Domain: render
- Where: packages/core/src/render/typography.ts:67 (`isOpeningContext`: only start, `(`, `[` and a space open a quote), :53-59 (`applyQuotes`)
- Repro: plant a .md with `He said "'nested' quote" and —"y" and in the '90s, 'tis, rock 'n' roll, ("a") and {"b"}`; open in Read
- Expected: a quote after an opening quote or a dash opens (“‘nested’ quote”, —“y”); an apostrophe that stands for dropped digits or letters is ’ (’90s, ’tis, ’n’)
- Actual: `“’nested’ quote”` (the inner opening single is drawn as a closing apostrophe), `—”y”` (closing double after a dash), `‘90s`, `‘tis`, `‘n’`; also `{"b"}` and `/"x"` close. Inch marks come out as closing quotes (`5’10”`, `3”x5”`, `12” pizza`). `("quoted")`, `["x"]`, quotes next to code and links, hard breaks, headings and table cells are right
- Evidence: probe probes/PAG/smart.mts, output probes/PAG/smart.out
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### CPY-10 · Export of a page with footnotes writes the notes as bare list items, with dead links and no numbers
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/export/page.ts:28-33 (`topBlocks` takes each footnote `li` as a top block, because the `ol.marxy-footnotes` and the `hr` before it carry no `data-marxy-s`) and :70; apps/desktop/src/selection/copy-html.ts:23 (`id` is not kept), apps/desktop/src/export/page.ts:103 (text)
- Repro: open a Markdown file with two footnote references and their two definitions; Export, This file, A web page, Peek or Save; also Plain text
- Expected: the notes in their list under a rule, numbered, each reference linking to its note and back (as the page draws them)
- Actual: html ends `<li><p>First note.</p><a href="#marxy-fnref-1">↩</a></li>\n<li><p>Second note.</p>...` with no `ol`, no `hr`; every `href="#marxy-fn-N"` and `#marxy-fnref-N` points at an id `clean` removed, so none works; a bare `li` shows a bullet, not "1.". The plain text reads `Claim1 and more2.` (the reference mark glued on, no brackets) and ends `First note.↩\nSecond note.↩`
- Evidence: probe probes/CPY/foot.mjs (output probes/CPY/foot.out) runs the app's `partHtml`/`partText` on the open page: `tops` lists the two `li`, `articleKids` shows `hr` and `ol.marxy-footnotes` as the article's own children. The browser's rendering of a bare `li` is HTML parsing as specified, not driven. Related cause with CPY-03 (a container outside any `data-marxy` block is lost), a different place
- Confidence: high (markup), medium (how it looks)
- Found by: catcher CPY, 2026-12-11

### HID-04 · A link to a heading called "Forms", "Location" or "Cookie" goes nowhere, and the Links panel says there is no such heading
- Severity: S2 wrong result
- Domain: links / render
- Where: packages/core/src/render/heading-ids.ts:16-19 and :36 (the id is written as `user-content-<slug>`), :108-115 and :118-124 (`fragmentId`, `headingStartsById` look the plain name up only); consumers apps/desktop/src/selection/view.ts:387-413, apps/desktop/src/left/panels/links.ts:55, :284-290
- Repro: open a file with `# Forms`, `# Location`, `[forms](#forms)`, `[where](#location)`; click each link; open the Links panel, "Within this file"
- Expected: the anchor lands on its heading, "named as GitHub names it" (docs/using-marxy.md:103); GitHub gives every heading the `user-content-` prefix and its page script finds `#forms` by it
- Actual: the heading is rendered `id="user-content-forms"` / `user-content-location`, nothing maps `#forms` to it, so a click does nothing and Links draws the anchor red as "no such heading". A link written in the heading's own words, which is how every README writes it, fails; only headings with the three names `cookie`, `forms`, `location` are affected. Adds: `#Setup` for `# Setup` (id `setup`) also finds nothing (the lookup is case-exact), where GitHub's script also tries the lowercase name (from memory, not checked here)
- Evidence: probe probes/HID/clobber.mjs (output probes/HID/clobber.out): ids `user-content-forms`, `user-content-location`, `setup`; `headingStartsById(...).get(fragmentId('#forms'))` and `'#location'` and `'#Setup'` are undefined, `'#setup'` is 64. Not driven in a window, but click and Links both read exactly this map (architecture.md:75-78)
- Confidence: high
- Found by: catcher HID, 2026-12-11

### TXT-08 · An nginx or Apache access line from a client `::1` or `::ffff:…` is no log line, so its 5xx is no error
- Severity: S2 wrong result
- Domain: log lines, access logs
- Where: packages/core/src/log/head.ts:72-74 (`mayOpen` lets a head open only with `[`, `<`, a digit or a letter; an IPv6 address that starts with `::` opens with a colon), applied at :112 before the access-log shape at :89 is tried
- Repro: an `access.log` of `::1 - - [10/Oct/2024:13:55:36 +0000] "GET / HTTP/1.1" 502 157` lines (what a server answering localhost over IPv6 writes; IPv4-mapped clients are `::ffff:10.0.0.1 - - …`); open it and use the level filter and the Metadata level counts; or plant the same lines in a `.txt` and look at its kind
- Expected: docs/file-kinds.md "Log lines": nginx and Apache access (common, combined), time in brackets, level the status, 5xx an error
- Actual: probe probes/TXT/head3.mjs (output head3.out): `::1 - - [...] "GET / HTTP/1.1" 304 -` and `::ffff:10.0.0.1 - - [...] ... 500 5` give `null`, while `127.0.0.1 - - …` and `2001:db8::1 - - …` give a head. A 502 from `::1` is not an error line: no time column, no error rule, not counted, not in the level filter; a file mostly from `::1` is not detected as a log by content. Probe probes/TXT/head2.mjs adds two more access lines that give `null`: Apache's `vhost_combined` (`example.com:80 127.0.0.1 - - [...]`, Debian's default `other_vhosts_access.log`) and a request holding an escaped quote (`"GET /?q=\"x HTTP/1.1" 400 226`, the shape `[^"\r\n]*` cannot pass), which the table does not name but which come from the same two servers.
- Evidence: probe outputs above; head.ts regex at :89 reads `^\S+ \S+ \S+ \[`, so only `mayOpen` rejects the `::1` line (the same line with `127.0.0.1` in place has a head)
- Confidence: high
- Found by: catcher TXT, 2026-12-11

### TXT-09 · A `//` comment in a JSON-with-comments file with CR line endings runs to the end of the file, and the file is shown as written
- Severity: S3 wrong result
- Domain: data tree, JSON with comments
- Where: packages/core/src/reading/tree-jsonc.ts:31-33 (`skip`: a `//` comment stops only at `\n`; JSON5 and JavaScript also end it at `\r`, U+2028 and U+2029)
- Repro: plant `tsconfig.json` as `{\r // c\r "a": 1\r}\r` (CR alone, an old Mac line ending the rest of the app reads as a line end: file-kinds.md "A line ends at CRLF, a CR alone or an LF") or a `.json5` with a U+2028 after a `//` comment; open in Read
- Expected: the comment ends at the CR; the tree shows `a`
- Actual: probe probes/TXT/jsonc.mjs ("lone CR comment"): the comment swallows `"a": 1}`, the reading is `written` with `failed {"line":5,"why":"expected a string"}`, a line number past the end of a 4-line file
- Evidence: probe output above; the CRLF and LF cases of the same file read as trees
- Confidence: high (low reach: CR-only files are rare)
- Found by: catcher TXT, 2026-12-11

### TXT-10 · The docs promise a TSV field with a line break is one row; a quoted TSV field is split into two rows with the quote marks in the cells
- Severity: S3 wrong result (doc gap)
- Domain: Table reading, TSV
- Where: docs/file-kinds.md:190 ("Table | CSV, TSV | ... a field with a line break in it one row"), against packages/core/src/data/delimited.ts:24 ("TSV: no quoting at all"), packages/core/src/reading/rows.ts (`tableRows(bytes, '\t')`)
- Repro: plant `export.tsv` as `a<TAB>b\n1<TAB>"x\ny"\n2<TAB>z\n` (what Excel and Google Sheets write for a cell with a line break); open in Read
- Expected: per the doc row, two data rows; the first with `x\ny` in its second cell
- Actual: probe probes/TXT/tsv2.mjs: three data rows `["1","\"x"]`, `["y\""]`, `["2","z"]` (quotes kept in the cells, a one-cell row). The code comment says TSV has no quoting by design, so either the doc line or the reading is wrong; real exports quote, so the reading is what a reader of those files meets
- Evidence: probe probes/TXT/tsv2.mjs output; delimited.ts comment
- Confidence: high that they disagree; which side is the bug is the owner's call
- Found by: catcher TXT, 2026-12-11

### HID-05 · `other.md#L12` is a line in the Links panel and a heading name on a click
- Severity: S3 wrong result
- Domain: links
- Where: apps/desktop/src/left/doc-model.ts:337-341 (`splitTarget` reads `#L<digits>` as a cited line), apps/desktop/src/left/panels/links.ts:55 and :261; apps/desktop/src/selection/link-target.ts:56-58 and apps/desktop/src/selection/view.ts:407-413 (a click passes the fragment on as a heading id)
- Repro: file `a.md` with `[ten](b.md#L10)` and `[self](a.md#L3)`, and a `b.md` of 20 lines; Links panel (To files here), then click the link in the page
- Expected: both say the same: the Links panel's own row for the link goes where the click goes
- Actual: the panel opens `b.md` at line 10; a click opens `b.md` at the top (no heading has the id `L10`, `landFragment` returns without a move). Within one panel, `[x](#L3)` is listed under "Within this file" as the anchor `L3` (doc-model.ts:386-388) while `[x](a.md#L3)` is listed under "To files here" as a line cite; and a heading `# L2 cache` (id `l2-cache`) linked as `a.md#L2-cache` is taken for line 2 and its anchor dropped (the regex has no word boundary)
- Evidence: code reading alone (the two split rules quoted above; a click never calls `splitTarget`), not driven in a window
- Confidence: medium
- Found by: catcher HID, 2026-12-11

### HID-06 · A folded Outline section is remembered by its title and ordinal, so a new heading above moves the fold to another section
- Severity: S3 wrong result
- Domain: left / outline
- Where: apps/desktop/src/left/doc-model.ts:180-193 (key = `slugOf` plus occurrence number), apps/desktop/src/left/panels/outline.ts:260, :714-733
- Repro: file with `## Notes` (twice, the second with kids), fold the second Notes in the Outline; type a new `## Notes` above both (or delete the first)
- Expected: the section the reader folded stays folded
- Actual: the fold is stored as `path#notes-2`; after the insert `notes-2` names the section that was `notes` first (or the fold is gone after a delete), so another section shuts. Likewise renaming a heading drops its fold. With the same file name held under two panes the shut set is shared by path
- Evidence: code reading of `sectionRows` and `shutKey`; the key rule shown in probes/HID/keys.mjs. Not driven in a window
- Confidence: medium
- Found by: catcher HID, 2026-12-11

### HID-07 · An authored `{#a+b}` heading ends up with no id on the page, while the Links panel says the anchor is fine
- Severity: S3 wrong result
- Domain: render / links
- Where: packages/core/src/render/heading-ids.ts:100-102 (the authored id is trusted, the slug is not tried as a fallback); the sanitiser's id rule in packages/core/src/sanitize/policy.ts decides what survives; apps/desktop/src/left/panels/links.ts:284-291
- Repro: file `# Intro {#a+b}` and `[go](#a+b)` (also `{#a/b}`, `{#a~b}`, `{#a(b)}`, `{#a%20b}`, `{#a&amp;b}`); open it, click the link; open the Links panel
- Expected: the heading has an id a link can name, or none is promised: the heading still answers to its own words (`#intro-a+b`-style slug) and the Links panel agrees with the page
- Actual: `<h1>` is rendered with no `id` attribute at all (probes/HID/weird2.out; `a"b` and `a%20b` the same in weird.out), and the slug id is not given instead, so the heading cannot be reached by any link. Links reads `headingIdsForDocument`, which still holds `a+b`, so it draws the anchor as found (not red) and "go" lands at the heading's byte, while a click on the page link does nothing (`scrollToFragment` finds no element). `{#a<b>c}` is worse: the inline `<b>` is dropped and the id becomes `ac`
- Evidence: probes probes/HID/weird.mjs and weird2.mjs (outputs weird.out, weird2.out) for the rendered ids; the Links/click split read from links.ts and selection/view.ts, not driven in a window
- Confidence: medium
- Found by: catcher HID, 2026-12-11

### PAG-09 · Reveal (`X`) puts back emphasis and fences but not maths, footnote marks, the alert marker or hard breaks, so the revealed block differs from its lines
- Severity: S3 wrong output
- Domain: depths
- Where: apps/desktop/src/depths/reveal-marks.ts:36 (`inline`: handles emphasis, strong, strikethrough, link, code, image, task marker only), :60 (`block` has no case for an alert's `[!NOTE]` line)
- Repro: plant `Math $x^2$ and $$y$$ end.\n\nNote[^1] x.\n\n> [!NOTE]\n> Heads up\n\nline  \nbreak\\\nhere\n\n[^1]: The note.\n`; open in Read; put the cursor on each block (`j`) and press `X`
- Expected: the part is drawn as the file has it (docs/using-marxy.md "The cursor": `X` sees a part "with its markup put back"; reveal-marks.ts: "what a node's range holds outside its children's ranges")
- Actual: `Math $x^2$ and` is revealed as `Math x 2 and` (no `$`), `Note[^1].` as `Note1.`, the footnote definition as `The note. ↩` (no `[^1]:`), the quote as `> Note Heads up` (the file's line is `> [!NOTE]`), and the two kinds of hard break show no `  ` or `\`. `revealMarks` returns no mark at all for these (marks.out); a list, a fence, a heading, an image and emphasis come back exactly (rv.out). Tables are left out on purpose (comment at reveal-marks.ts:34)
- Evidence: probe probes/PAG/marks.mts (marks.out: empty mark lists for the math, footnote, alert and break cases) and probes/PAG/rv.mjs (rv.out: the DIFF rows 2, 8, 11, 13); x-ray (`x`) of the same blocks matches the file exactly (xray.out)
- Confidence: high
- Found by: catcher PAG, 2026-12-11

### PAG-10 · An unnamed fence holding a line that starts `@@ ` is read as a patch, and one holding `{"a":1,}` as JSON
- Severity: S3 wrong result
- Domain: reading
- Where: packages/core/src/reading/parts.ts:106 (`looksLikePatch`: any line starting `@@ ` or `diff --git `, or any `--- ` line followed by a `+++ ` line), :198-199 (`decide`, unnamed fence), :150 (`readsAsJson`)
- Repro: plant a .md with three bare fences: ```` ``` ````+`@@ is at-at here`; `some text`/`--- title`/`+++ not diff`; `{"a":1,}`; open in Read, Metadata panel's fenced parts / the part's Reading card
- Expected: `fenceGuess` agrees with what the promise says (a fence that names no language is read from its text): prose that merely contains `@@ ` or `---`/`+++` stays as written; JSON that does not parse is not "JSON"
- Actual: both text fences guess `patch` with reason `It holds diff headers.` (no hunk header of the `@@ -a,b +c,d @@` form, no real file header), and the trailing-comma object guesses `data` with `It reads as JSON.`; the page then draws the first two as a patch (word marks, add/remove colours) and the third as a data tree
- Evidence: probe probes/PAG/parts.mts, output probes/PAG/parts.out (cases `patch` L7-11 and L13-15, `plainjson` L13-15). The tree reader accepting the trailing comma is the tolerant JSON reading shared with .json files; the part's reasons still say JSON
- Confidence: medium
- Found by: catcher PAG, 2026-12-11

### SAN-02 · A link in an HTML page to a file beside it is refused ("It is not.") when its name is percent-encoded, or climbs with `..`, or starts with `./`
- Severity: S3 wrong result
- Domain: html page links (the one rule for relative links)
- Where: apps/desktop/src/viewers/html-page.ts:81 (`joinPath(dirname(path), href.split(/[?#]/)[0]!)`: the raw href, never decoded and never held to the folder or repository), apps/desktop/src/selection/link-target.ts:1-5 and :41-89 (the one rule that "a Markdown page and every page of the app's own that follows links" is meant to use, which decodes once, refuses a share, a drive, a scheme, a NUL and `..` out of the image root, and collapses `.`/`..`), packages/core/src/index-model/paths.ts:102-111 (`joinPath` does not collapse `.` or `..`)
- Repro: plant /demo/sub/page.html with `<a href="my%20file.md">`, `<a href="caf%C3%A9.md">`, `<a href="../up.md">`, `<a href="./sub2/deep.md">`, `<a href="plain.md">` and the files `my file.md`, `café.md`, /demo/up.md, sub/sub2/deep.md, plain.md beside it; open the page, open the Links card (Alt+4 in this build), press each link
- Expected: each opens the file it names, as the same links do in a Markdown page (`localLinkTarget` decodes `%20` and `%C3%A9`, and takes `../up.md` as inside the repository)
- Actual: only `plain.md` opens; the other four each say "<href> is relative: it would open here if the file were beside this one. It is not." although the file is there (probes/SAN/html-links.out). Cause by reading: `my%20file.md` is looked up with the percent signs in it; `./sub2/deep.md` is looked up as `/demo/sub/./sub2/deep.md` (the memory shell compares the string, so this one fails in the browser build only: the Rust stat drops `.` in `scope::spelling`); `../up.md` reaches the shell as `/demo/sub/../up.md`, which the Rust scope refuses outright (`Component::ParentDir => return None`, scope/set.rs:48), so on the real window every `..` link in a page is refused with the same misleading words. The page's links also never meet the rule that stops a name such as `a/..//host/share/x` or a `%5C%5Chost` form: Rust is the only thing between them and the disk, where Markdown refuses them before anything is asked. Not driven in the real window
- Evidence: probe probes/SAN/html-links.mjs, output probes/SAN/html-links.out (browser build, memory shell); the joinPath outputs in probes/SAN/link1.out (`C:/docs/a/..//host/share/x.md`, `C:/docs/../../../x.md`, `C:/docs/..%5C..%5Cx.md` passed on unchanged)
- Confidence: high for the percent-encoded names (seen), medium for `..` and `./` on the real window (code reading of scope/set.rs)
- Found by: catcher SAN, 2026-12-11

### VRB-08 · After a click on a heading, `d` removes only the heading line and Alt+↓ trades it with one paragraph; after `]` the same keys act on the section
- Severity: S2 wrong output
- Domain: cursor verbs, headings
- Where: apps/desktop/src/commands/changes.ts:101-117 (move: only `sel.kind === 'section'` takes the Outline path), :202-216 (remove: same test); apps/desktop/src/selection/verbs.ts:68 (`verbKindOf` calls a `node` heading a `section` for the menu, so the bar and menu call it a section)
- Repro: open `# A\n\na text\n\n## A1\n\nx\n\n## A2\n\ny\n\n# B\n\nb text\n`; click the `A1` heading (selection `node:heading`); press `d`. Then, from a fresh page, Alt+↓. Compare with `g g ]` onto the same heading (selection `section:heading`)
- Expected: a heading stands for its section (docs/using-marxy.md "The cursor"), so `d` removes `## A1` and `x`, and Alt+↓ moves the whole section, however the heading was reached
- Actual: after a click, `d` gives `# A\n\na text\n\nx\n\n## A2\n...`: the heading goes, its text `x` is now under `# A`; Alt+↓ gives `x\n\n## A1\n\n## A2`: the heading swapped with its paragraph, `x` left above it. After `]` the same keys remove or move the whole section. The same verb does two different things by how the cursor got there; one undo step each
- Evidence: probe probes/VRB/p7.mjs (output p7.out: the `click [node:heading]` and `g g ] [section:heading]` rows); `d`/Alt+arrows test `sel.kind === 'section'` only
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### VRB-09 · Alt+↑/↓ on a run of numbered items leaves the moved items numbered out of order
- Severity: S3 wrong output
- Domain: cursor verbs, move
- Where: apps/desktop/src/changes/part-edits.ts:84-95 (`trade` with `digits` from `numbers(first, after)`), :97-109 (`movePart` passes only the run's first item)
- Repro: plant `1. a\n2. b\n3. c\n4. d\n\ntail\n`; select `2. b`, Shift+J (run b..c), Alt+↓. Also `3. c` + Shift+J, Alt+↑
- Expected: the items keep their numbers in place (`1. a\n2. d\n3. b\n4. c`), as a single item's move does (`1. a\n2. b\n3. c` with Alt+↓ on `1. a` gives `1. b\n2. a\n3. c`)
- Actual: `1. a\n2. d\n4. b\n3. c\n\ntail\n` (and `1. a\n2. c\n4. d\n3. b` for the up case): only the first number of the run is kept in place, the inner ones travel with their items, so the file reads 4 then 3. Related: `d` on the first of `3. a\n4. b\n5. c` leaves `3. b\n5. c` (a gap), because only the first item's digits are handed on. Both are one undo step; the file is readable as a list but the numbers the reader wrote are now wrong until Renumber list is run
- Evidence: probes/VRB/p11.mjs (p11.out: run-ol-down, run-ol-up, ol-first-rm), driven by the keys
- Confidence: high
- Found by: catcher VRB, 2026-12-11

### TRF-01 · Uppercase, Lowercase, Smart punctuation, Remove bold and Remove citation markers rewrite the inside of inline maths
- Severity: S2 wrong output
- Domain: transforms
- Where: packages/core/src/transforms/prose.ts:151 (`mapInline` steps around code spans only), packages/core/src/transforms/case.ts:12-14 (`proseOnly` comment says math is stepped around), packages/core/src/transforms/clean.ts (strip-citations, strip-bold, smart-punct use `mapInline`)
- Repro: a Markdown file `Say $"a" -- b...  c **x** [1]$ end and $$"q" -- z$$ ok`; Transforms: Smart punctuation, Uppercase, Lowercase, Remove bold, Remove citation markers (all flagged as leaving maths alone)
- Expected: `docs/using-marxy.md` "Transforms": those that leave code alone do so for code, maths and front matter; the maths `$...$` and `$$...$$` stay byte for byte
- Actual: Smart punctuation gives `$”a”—b…  c **x** [1]$` and `$$”q”—z$$`; Uppercase gives `$"A" -- B...  C **X** [1]$` (a formula `$x$` becomes `$X$`, which is another formula); Lowercase likewise; Remove bold gives `$... c x [1]$`; Remove citation markers gives `$... **x**$` (the `[1]` in the maths is dropped). Code spans and fenced and display maths blocks are untouched
- Evidence: probe probes/TRF/inl.mjs (output probes/TRF/inl.out), through `TRANSFORMS[i].fn` on the core registry; the parser makes `mathInline` nodes (markup.ts:150) but `protectedSpans` lists only codeBlock, mathBlock and frontmatter and `CODE_SPAN` only backticks. Only inline maths is affected
- Confidence: high
- Found by: catcher TRF, 2026-12-11

### IDX-01 · "ragged pdfs" does not narrow to PDFs: most kind words have no plural
- Severity: S3 wrong narrowing
- Domain: line / palette
- Where: apps/desktop/src/palette/kind-words.ts:15-35 (the `entries` table), `kindQuery` at :62
- Repro: open the Line; type `ragged pdfs`, then `ragged pdf`; also `csvs`, `zips`, `jsons`, `yamls`, `docxs`, `markdowns`, `mds`, `audios`, `mails`
- Expected: docs/using-marxy.md "Kinds" lists pdf, csv, zip, json, yaml, docx, markdown, md, audio, mail "with their plurals"; `pdfs` narrows as `pdf` does
- Actual: `pdfs` (and the other plural forms above) is not in `WORDS`, so `kindQuery` returns null: no narrowing, "pdfs" is fuzzy-matched as a name and lists non-PDFs (or nothing). Only words whose plural was typed into the table (images, sheets, logs, decks, epubs, fonts, videos, archives, notebooks) work
- Evidence: probe probes/IDX/kinds.test.ts (run: `node --test --experimental-strip-types` from apps/desktop) prints NOT-A-KIND for pdfs, csvs, zips, jsons, yamls, docxs, markdowns, mds, audios, mails and kind for the singular. The `answersKinds` plural step (:117) only helps the name-word half, not the kind recognition
- Confidence: high
- Found by: catcher IDX, 2026-12-11

### LOC-01 · A valid TOML or YAML file with CR-only line endings is "cannot draw as a tree: at line 1"
- Severity: S3 wrong output
- Domain: readings, failure line
- Where: packages/core/src/reading/tree.ts (`parseToml`, `parseYaml`: lines are cut at LF only; the key/value rule at :484-495 and the YAML line reader at :291-326), against `LINE_BREAK = /\r\n|\r|\n/` in packages/core/src/reading/index.ts:88 and Source, which both count a lone CR as a line break
- Repro: save `a = 1`, `b = "x"`, `[t]`, `c = 2` joined with lone CR as `a.toml` (and `a: 1`, `b:`, `  - x`, `  - y`, `c: z` with CR as `a.yaml`); open it in Read
- Expected: the file reads as a tree like the same text with LF or CRLF, as the CR-only `.xml` does; Source shows four or five lines
- Actual: "TOML that Marxy cannot draw as a tree: at line 1, the end of the line after the value" (YAML: "a key and a colon"); the page falls back to lines. The text is valid and the reported line is just where the parser lost its place, not where a fault is. The same file with CRLF or LF is fine.
- Evidence: probes/LOC/cr.mjs (output probes/LOC/cr.out): toml and yaml with `\r` FAILED line 1, with `\n` and `\r\n` ok, xml with `\r` ok. A truly broken third line with CR endings (probes/LOC/fail.mjs, fail.out rows "toml bad line3 CR", "yaml bad line3 CR") is also blamed at line 1, not 3. JSON and XML with CR report line 3 correctly.
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### TRF-02 · A transform that changes the number of lines rewrites every line ending of a mixed-ending file to the first one, and the Transforms row counts them as changed lines
- Severity: S2 wrong output
- Domain: transforms
- Where: packages/core/src/transforms/registry.ts:64-70 (the mixed-endings branch only keeps each line's own ending when the line count is unchanged; otherwise `out.replace(/\n/g, eol)` with the first ending), apps/desktop/src/left/transforms-model.ts:73-83 (`measure` counts lines whose ending differs)
- Repro: a Markdown file whose first lines end CRLF and later lines LF (`# T\r\n\r\n\r\n\r\npara one\r\nsecond\r\n\r\n- a\n- b\n- a\n\n"q" -- z\n`); Transforms panel, "Unwrap paragraphs" (or the palette's Collapse blank lines, Remove duplicate lines); stage it
- Expected: `docs/using-marxy.md` "Transforms": they keep line endings; each row says how many lines it would change. Only the paragraph (2 lines to 1) changes; the list and the last paragraph keep their LF
- Actual: unwrap gives `...para one second\r\n\r\n- a\r\n- b\r\n- a\r\n\r\n"q" -- z\r\n`: the five LF lines far from the paragraph are now CRLF, the row says "7 lines · −1", and the staged patch rewrites those bytes. Collapse blank lines and Remove duplicate lines do the same. The same file under Smart punctuation (line count unchanged) keeps every ending
- Evidence: probe probes/TRF/mixed.mjs (output probes/TRF/mixed.out) through the core registry and `txItem(...).fx`. The wrapper comment documents "first, when it mixes them", but that is a rewrite of lines the transform never touched; `minimalSplice` in `stage` then includes those bytes
- Confidence: high
- Found by: catcher TRF, 2026-12-11

### IDX-02 · `#` stops at 20,000 files, not the 100,000 the doc promises, so files 20,001 to 100,000 in scope are never searched
- Severity: S3 wrong promise
- Domain: line / content search
- Where: apps/desktop/src/palette/content.ts:73 (`CONTENT_FILE_CAP = 20_000`) and :125-133 (`paths.slice(0, CONTENT_FILE_CAP)`); docs/using-marxy.md "What it searches" (stops after 1 GB, 15 s or 100,000 files); collection/scope.ts:11 (`SCOPE_ENTRY_CAP = 100_000`); src-tauri/src/commands/search.rs:33 (`MAX_FILES = 100_000`)
- Repro: add places so the scope holds more than 20,000 searchable files (each root keeps up to 50,000), then `#` and a phrase that only occurs in a file past the 20,000th in scope order
- Expected: the search reads up to 100,000 files and says "Stopped after 100,000 files" past that
- Actual: the front end passes only the first 20,000 paths; Rust's own 100,000 cap and its `Stop::Files` notice can never be reached from the Line. The notice does say "Searched the first 20,000 files in scope", so it is a wrong number in the doc and a quiet narrowing of the scope the index (100,000) shows, not a silent skip
- Evidence: code reading alone (quoted lines above); `scopedEntries` admits 100,000 entries and `createContentSearch.run` then cuts to 20,000
- Confidence: medium
- Found by: catcher IDX, 2026-12-11

### IDX-03 · `#` and the Search panel read and show the text of token and key files the credential list does not name (`.docker/config.json`, `.yarnrc.yml`, `.htpasswd`, `.s3cfg`, `.boto`, `.my.cnf`, `.dockercfg`, armoured `.asc` keys, `.vault_pass`)
- Severity: S3 secret shown in a preview
- Domain: line / search, file kinds
- Where: packages/core/src/kind/registry.ts:355-357 (`SECRET_NAMES`, `SECRET_EXTENSIONS`, `SSH_KEY`), :363-371 (`isSecretName`); read by apps/desktop/src/palette/view.ts:1289 and apps/desktop/src/left/panels/search.ts:127
- Repro: in a place, plant `.docker/config.json` with `{"auths":{"x":{"auth":"TOKEN123"}}}`, `.yarnrc.yml` with `npmAuthToken: TOKEN123`, `.htpasswd`, `.s3cfg` with `secret_key = TOKEN123`; Line, `#TOKEN123`; also the Search panel (Mod+Shift+F) for TOKEN123
- Expected: docs/using-marxy.md says `#` skips "credential files (`.env`, `.npmrc`, keys and the like)"; a file that is by name a credential store is skipped as `.npmrc` is
- Actual: `isSecretName` says false for each of those names, `fileTypeFor(...).searchable` is true, so the file is searched and its line (the token) is the preview row; the palette's own no-preview guard (view.ts:1480) uses the same list, so its head is read too. Every name the registry lists (`.env*`, `*.env`, `.flaskenv`, `.npmrc`, `.netrc`, `_netrc`, `.pgpass`, `.git-credentials`, `.pypirc`, `.envrc`, `id_*`, `*.pem/.crt/.cer/.der/.key/.ppk`, `.aws/credentials`) is skipped correctly in both
- Evidence: probe probes/IDX/secrets.test.ts, output probes/IDX/secrets.out (`secret= false searchable= true` for each name above; `.pgpass.txt`, `.npmrc.bak` and `.envrc.local` too). Judgement call on "and the like": the list is what the doc defers to ("see file-kinds"), so this is a gap in the list, not a skip rule that fails
- Confidence: medium
- Found by: catcher IDX, 2026-12-11

### TRF-03 · A Source selection inside a fenced block or front matter is transformed as prose: Smart punctuation, Uppercase, Unwrap, Promote headings rewrite the code
- Severity: S2 wrong output
- Domain: transforms
- Where: apps/desktop/src/commands/transform.ts:130-165 (`sourceTarget` hands the sheet only `sliceString(from, to)`, with `fenceAt` used only for `[[command]]` runs via `part`), packages/core/src/transforms/prose.ts:101-121 (protected spans are found in the selected text alone); same for the Transforms panel's `core()` rows on a selection (apps/desktop/src/left/transforms-model.ts:143-147)
- Repro: Source on a Markdown file with a fenced `js` block; select two lines inside the fence (`say("a" -- b);` and `x = "q"...`); Mod+/ then Smart punctuation (or Uppercase, Unwrap paragraphs, Promote headings); Apply. Same inside front matter (`title: "T -- U"`)
- Expected: `docs/using-marxy.md` "Transforms": those that leave code alone do so for code, maths and front matter; the sheet's own note says they leave fenced code and front matter alone "wherever such lines are"
- Actual: the selected code is rewritten: `say(“a”—b);` `x = “q”…`, `CONST A = "X";`, two code lines joined into one, `# comment` promoted. Whole-file runs and selections that include the fence lines are safe, so the caution reads as a promise the sheet does not keep for a selection that lies inside the block
- Evidence: code reading plus probes/TRF/frag.mjs (output frag.out): `runTransform` on the exact text a Source selection gives returns the changes above (no fence in the text, so nothing is protected). Not driven through the Source editor (the WebKit sheet test harness was not run), hence medium
- Confidence: medium
- Found by: catcher TRF, 2026-12-11

### LOC-02 · In a file with mixed line endings, `:N` in the Line (and the verb bar's address) count a lone CR as a line break, so Source's caret lands on a different line than N
- Severity: S3 wrong output
- Domain: Line go, Source frame
- Where: apps/desktop/src/line/refs.ts:80-93 (`lineStarts`, ends a line at a lone CR), apps/desktop/src/selection/cursor.ts:174-185 (`lineStarts`) and apps/desktop/src/left/doc-model.ts:30-36 (`lineStartsOf`, the Metadata panel), against apps/desktop/src/source/frame-facts.ts:27-31 (`lineCountOf`: "a lone CR in a Mixed file is a character inside a line, as Source shows it") and the editor's line separator (source/buffer-commit.ts:28)
- Repro: a file `l1 LF l2 CRLF l3 CR l4 LF LF LF l7 LF LF` (mixed endings). Open it, Mod+3 (Source), Mod+K, type `:4`, Enter; then `:5`, `:7`
- Expected: `:4` puts the caret on line 4 of Source's own numbering (the empty line), the bar's "Ln" agrees with the number typed, and `:7` is a line Source counts
- Actual: `:4` lands at "Ln 3, Col 4" (in the middle of "l3 CR l4"), `:5` at Ln 4, `:6` at Ln 5, `:7` at Ln 6 (the "l7" line), `:8` at Ln 7. Source's lines bar says "7 lines"; the Line reaches a line number "8". Every `:N` after the lone CR is one line off, and the same count feeds the verb bar's `name:12–18` and Metadata's lines. For pure CR-only files (no mixed) all three agree, so the break is only in Mixed files.
- Evidence: probe probes/LOC/goline.mjs (output probes/LOC/goline.out), file g5.txt: "4->Ln 3, Col 4 | 5->Ln 4 | 6->Ln 5 | 7->Ln 6 | 8->Ln 7"; pure LF, CRLF, CR, UTF-16 and Shift_JIS files with the same text land on the right line.
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### IDX-04 · A Markdown file whose title or sections are underlined (setext) or sit in a quote or list has no title and no headings in the Line
- Severity: S3 wrong result
- Domain: index / Line headings
- Where: packages/core/src/index-model/entry.ts:76-141 (`headingsFromMarkdown`, "ATX headings only"), :107 (`/^( {0,3})(#{1,6})...`); title from the first h1 at :55-58
- Repro: plant `/demo/setext.md` = `Release notes\n=============\n\nBugs\n----\n\ntext\n` and `/demo/quote.md` = `> # Quoted\n\n- ## In a list\n`; Line, type the word `Bugs` or `Release`; also `#`-less heading search of other files, and the file's row title
- Expected: docs/using-marxy.md "What it searches": "title and headings from their first 256 KB"; the page's own parse (and Outline) show `Release notes` as h1 and `Bugs` as h2
- Actual: the index row's title is the file name (`setext`), the file has no headings, and a query for `Bugs` finds no heading row. A document the parser calls three headings is zero in the index
- Evidence: probe probes/IDX/headings.test.ts (output probes/IDX/headings.out): `setext` index [] vs parse [1:Title, 2:Sub]; `quote` index [] vs parse [1:in quote, 1:in list, 2:numbered]. The code comment says ATX only on purpose; the doc does not say so. README files written with `===` underlines are common
- Confidence: high
- Found by: catcher IDX, 2026-12-11

### IDX-05 · A fenced block opened on a list line (`- ```) turns the index upside down: a comment inside it becomes a heading and the next real heading is lost
- Severity: S3 wrong result
- Domain: index / Line headings
- Where: packages/core/src/index-model/entry.ts:105-107 (`fenceMarker(line)` is tried only on the whole line, so `- ```` opens no fence), :140-141 (the later `  ```` line then opens one)
- Repro: plant `/demo/fence.md` = `- ```\n  # in fence in list\n  ```\n# real\n`; Line, type `in fence`, then `real`
- Expected: one heading, `real`, as the parser reads it
- Actual: the index lists `in fence in list` as an h1 (title of the file) and has no `real`, because the closing line of the list item's fence is taken as the opening of a fence that runs on to the end
- Evidence: probe probes/IDX/headings.test.ts, case `fenceinlist`: index [1:in fence in list@8] vs parse [1:real@33]. A fence that starts on the bullet line is a common way to write a code sample under a step
- Confidence: high
- Found by: catcher IDX, 2026-12-11

### LOC-03 · The Source bar's "N bytes" for a UTF-16, Shift_JIS or other non-UTF-8 file is the page's UTF-8 size, not the file's
- Severity: S3 wrong output
- Domain: Source frame, legacy encodings
- Where: apps/desktop/src/source/frame.ts:149 (`bytes = buffer.bytes.length`), :488 (`bytes += delta` with `encodeSourceText`), :551 (`bytes = next.bytes.length`), :192 (title "The size of the file in bytes, as it would be written now"); the file's real size is `fileBytesOf(path)` (document/encoding.ts:385), which the bar never reads
- Repro: plant a UTF-16 LE file with BOM holding `abc CRLF def CRLF ghi` (28 bytes on disk) and a Shift_JIS file `82 A0 82 A2 0A 82 A4 0A 61` (9 bytes); open each, Mod+3 (Source); read the size on the bar
- Expected: "28 bytes" and "9 bytes" (what the file is and what a save would write; the encoding fact beside it says "UTF-16 LE" and its title promises "offsets are the file's bytes")
- Actual: "13 bytes" and "12 bytes": the UTF-8 length of the decoded text. In the first run's UTF-16 file of 42 bytes the bar said "24 bytes". After typing three ASCII letters the bar says 16 and 15; a save writes 34 and 12. The caret's "byte N" in the same bar is in file bytes (it reads 28 at the end of the UTF-16 file), so the two numbers on one bar disagree: the bar names a caret at byte 28 in a file it calls 13 bytes long.
- Evidence: probes/LOC/u16.mjs (output probes/LOC/u16.out) and probes/LOC/frame.mjs (the u16.txt row: fileBytes 42, size "24 bytes", end "byte 42"). UTF-8 files (BOM, CRLF, CR) show the right size before and after an edit.
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### LOC-04 · In a UTF-16 file, after one typed edit the status bar's byte number stops at the old file size and, after a save, jumps
- Severity: S3 wrong output
- Domain: Source frame, UTF-16
- Where: apps/desktop/src/source/frame.ts:214-231 (`byteOffsetAt` then `fileOffset(buffer.path, buffer.bytes, ...)`: the UTF-8 offset of the edited text is looked up in `buffer.bytes`, the text as first read), apps/desktop/src/document/encoding.ts:373-375, packages/core/src/encoding/byte-map.ts:312-314 (`units` case: `unitsBefore(text, at)` over the old text, then `Math.min(..., found.fileBytes)` the old file size)
- Repro: plant a UTF-16 LE file with BOM holding `abc CRLF def CRLF ghi` (28 bytes); Mod+3; Mod+Home, type `XYZ`; Mod+End; read "byte N"
- Expected: "byte 34" (28 plus three UTF-16 units), as the file will be written
- Actual: "Ln 3, Col 4 · byte 28" (capped at the file as it was); after Ctrl+S the same position reads "byte 34". In a longer file with an edit before the caret the number is also short by what the edit added (a caret at the end of line 2 after typing `é😀` at its end read "byte 42", the old file's size, instead of 38). The hunt-08 note on UND-02 says UTF-16 (`units`) is not affected: it is, whenever the edit changes the length, because the `text` argument is the unedited bytes while the offset passed in is the edited text's.
- Evidence: probes/LOC/u16.mjs (u16.out): end byte 28 before and after typing 3 characters, then 34 after save; probes/LOC/frame.mjs (u16.txt row): `afterEditL2` "byte 42", `afterEditEnd` "byte 42" for a 48-byte file. The same wiring feeds reading-persistence.ts:126 (the saved reading place).
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### WRD-01 · A video at one frame a second reads "1 frames a second", and one under half a frame reads "about 0 frames a second"
- Severity: S3 wrong words
- Domain: numbers into words (media)
- Where: packages/core/src/viewer/media.ts:90 and :212 (`mediaLine`: `rate()` and `Math.round` on the frame rate, no singular); packages/core/src/viewer/media.ts:165-166 (the Media card's video row, the same pattern, not driven)
- Repro: open a timelapse MP4 whose header frame rate is 1 (or an average rate of 0.4 or 1 fps); the Line and the Media card's video row read it.
- Expected: "1 frame a second"; a rate under one frame a second is not rounded to "about 0 frames"
- Actual: `MP4 · h264, 320 × 240, 1 frames a second · 10.0 s`; average 1 fps: "about 1 frames a second"; average 0.4 fps: "about 0 frames a second"
- Evidence: probes/WRD/words.mjs and probes/WRD/words.out (calls `mediaLine` on synthetic MP4 facts). Code reading: the frame-rate ternary takes `frames a second` with no `n === 1` branch, as `channelWords` and `copiesWords` do for their singulars.
- Confidence: high for the Line (driven through `mediaLine`); medium for the Media card row (code path certain, not driven)
- Found by: catcher WRD, 2026-12-11

### WRD-02 · A photo exposure of 0.6 s, 0.67 s or 0.8 s reads as 1/2 s or 1/1 s
- Severity: S2 wrong output
- Domain: numbers into words (image facts)
- Where: packages/core/src/viewer/image-facts.ts:161 (`exif.exposure = et < 1 ? \`1/${Math.round(1 / et)} s\``)
- Repro: a JPEG or HEIC whose EXIF ExposureTime is 3/5 s, 2/3 s or 4/5 s; the file card and the Metadata card show Exposure.
- Expected: the exposure as written: a fraction only when the fraction is the value (0.6 s, 0.8 s, or 3/5 s)
- Actual: 3/5 s -> "1/2 s" (0.5 s); 2/3 s -> "1/2 s"; 4/5 s -> "1/1 s"; 3/4 s -> "1/1 s"
- Evidence: probes/WRD/exposure.mjs and probes/WRD/exposure.out: a synthetic little-endian TIFF with an Exif IFD holding tag 0x829A, read by `readExif`. The control 1/125 reads "1/125 s"; 1 s and 1.2 s read "1 s" and "1.2 s", because only the `< 1` branch rounds 1/et to a whole number.
- Confidence: high
- Found by: catcher WRD, 2026-12-11

### WRD-03 · A file or copy of 1023.5 KB to just under 1 MB reads "1024 KB" in Versions and in the frame's large-file line
- Severity: S3 wrong words
- Domain: numbers into words (sizes)
- Where: apps/desktop/src/left/versions-model.ts:27-31 (`sizeWords`); apps/desktop/src/frame/model/versions.ts:12-16 (`sizeWords`, a second copy). The same cause in `viewer/bytes.ts` and `viewer/archive.ts` is VWR-06 (todo row B104).
- Repro: a copy of 1,048,550 bytes in the Versions panel's Earlier copies (its size); the frame's "larger than … the large-file limit" line uses the same helper for its limit.
- Expected: "1.0 MB" (the unit promoted once the rounded KB reaches 1024)
- Actual: "1024 KB" for every n from 1,047,552 up to 1,048,575 bytes
- Evidence: probes/WRD/words.mjs and probes/WRD/words.out: left and frame `sizeWords(1048550)` and `sizeWords(1048575)` print "1024 KB"; the `toFixed(0)` branch for n >= 10 KB rounds 1023.5 to 1024 before the MB test. Two copies of the helper exist, so a fix to bytes.ts alone would leave this one wrong. This is a different place with the same cause as VWR-06, not a duplicate of it.
- Confidence: high
- Found by: catcher WRD, 2026-12-11

### WRD-04 · An EPUB chapter of 16 MB or a book of 128 MB is refused with a sentence that says it is over its own limit
- Severity: S3 wrong words
- Domain: numbers into words (book sizes)
- Where: packages/core/src/book/index.ts:194 (`said(... ${Math.round(size / 1024 / 1024)} MB unpacked, over the ${...} MB ...)`); packages/core/src/book/index.ts:127 (the same rounding in the `listed > chapterBytes` message)
- Repro: an EPUB whose spine chapter's zip entry declares 16 MiB + 1 byte: the reader gets the note in place of the chapter. For the book limit, chapters that sum to 128 MiB + 1 byte.
- Expected: the size as it is, e.g. "16.0 MB" or "just over 16 MB", never a number equal to the limit it is said to exceed
- Actual: "OEBPS/ch1.xhtml is 16 MB unpacked, over the 16 MB a chapter is read up to." and "Its chapters unpack to 128 MB, more than the 128 MB a book is read from."
- Evidence: probes/WRD/book-size.mjs and probes/WRD/book-size.out: `readEpub` on a synthetic EPUB (container.xml, OPF, one spine chapter whose declared size the probe sets). The comparison is on the exact byte count; the words use `Math.round` of the same count, so 16 MiB + 1 reads as 16.
- Confidence: high
- Found by: catcher WRD, 2026-12-11

### IDX-06 · On Windows and macOS a `.gitignore` rule written in other letters than the file's name does not ignore it, though git does
- Severity: S3 ignored file listed and searched
- Domain: index / ignore rules
- Where: packages/core/src/index-model/ignore.ts:99-104 (`compile` builds `new RegExp(...)` with no `i` flag); the same rules gate `walk.ts:isIgnored` and `apply-events.ts:allowed`
- Repro: Windows (or macOS): in a git repo plant `.gitignore` = `Notes.md` and `SecretDir/`, files `notes.md` and `secretdir/x.md`; open one file of the repo; Line, type `notes`; `#` and a word held in `secretdir/x.md`
- Expected: docs/using-marxy.md "`.gitignore` and `.ignore` are honoured": on a volume where git ignores case (its `core.ignorecase` is true by default on Windows and macOS) the file is left out, as the deny list already is (`isDeniedName` matches any ASCII case for this reason, deny.ts:21-28)
- Actual: `notes.md` and everything under `secretdir/` are indexed, listed in the Line and searched by `#` and the Search panel
- Evidence: probe probes/IDX/gitdiff.test.ts against real git on this Windows machine (output probes/IDX/ignorecase.out): `git ls-files -o --exclude-standard` gives [ok.md]; `collectFiles` gives [notes.md, ok.md, secretdir/x.md]. Not tried on macOS (no Mac here); the cause is platform-independent. Also seen, minor: `[[:digit:]]` and `a**b` patterns are read differently from git (probes/IDX/gitdiff2.out)
- Confidence: high
- Found by: catcher IDX, 2026-12-11

### TRF-04 · In a file with CR line ends, a Transforms row that changes the line count says "1 line", marks line 1 and peeks the whole file as one changed line
- Severity: S3 wrong count
- Domain: transforms
- Where: apps/desktop/src/left/transforms-model.ts:73-83 (`measure`) and :87-110 (`changedOld`) call core's `unifiedDiff`, which splits on LF only; apps/desktop/src/changes/patch.ts:3 says so ("a CR stays on its line"), apps/desktop/src/left/panels/transforms.ts:301 (`peekRows`)
- Repro: plant a `.txt` of ten lines ending CR alone (`alpha beta beta gamma beta delta alpha epsilon zeta eta`, each followed by CR); Transforms panel, "Remove duplicate lines"
- Expected: `docs/using-marxy.md` "Transforms": each row says how many lines it would change; the same file with LF or CRLF endings says "3 lines · −3", marks lines 3, 5 and 7, and peeks three lines
- Actual: "1 line · −3"; the page marks line 1; `p` shows one removed line holding the whole file and one added line holding the whole file (`-one\rtwo  \r...\n\ No newline at end of file`). Rows that keep the line count are right (they compare piece by piece); every row that adds or removes lines (Unwrap, Wrap at 80, Remove duplicate lines, JSON formats) is wrong
- Evidence: probes/TRF/crcount.mjs (output crcount.out) shows lf and crlf `c 3 d -3`, marks [2,4,6], cr `c 1 d -3`, marks [0]; probes/TRF/crpatch.mjs (output crpatch.out) shows the one-line patch. Not driven through the panel UI (model and `changesOf` called directly, the same calls the panel makes)
- Confidence: high
- Found by: catcher TRF, 2026-12-11

### IDX-07 · The Search panel leaves out every file in a dot folder (`.github`, `.claude`, `.config`) without a word, where `#` searches them
- Severity: S3 silent skip
- Domain: search panel / scope
- Where: apps/desktop/src/left/panels/search.ts:126 (`inDot`), :138 and :143 (the scope filters); contrast apps/desktop/src/palette/view.ts:1289 (the Line's `#` scope has no such test)
- Repro: a place holding `.github/workflows/ci.md` and `.claude/notes.md` with the word `needle`; Line, `#needle` lists both; Search panel (Find across files), `needle` finds neither, and its note names no skipped files
- Expected: docs/using-marxy.md "What it searches" lists what is skipped (`.gitignore`/`.ignore`, `node_modules`, `target`, `.git`, credentials; over 4 MB "saying how many"); a skip rule that applies to one search and not the other, and is in no doc, is said or removed
- Actual: both searches read the same index entries but the panel drops any whose path below the root has a segment starting with `.`; `Result.note` (search.ts:279-290) counts only the 2,000-file cap and the 4 MB files
- Evidence: code reading alone (the two filters quoted above); not driven. Same cause also leaves a `.gitignore`d or `node_modules` file that is open in a tab in the panel's scope (search.ts:139, :144 add every open path that is `searchable`)
- Confidence: medium
- Found by: catcher IDX, 2026-12-11

### TRF-05 · "Tabs to spaces" on a file with a byte-order mark turns the first line's tab into three spaces, not four
- Severity: S2 wrong output
- Domain: transforms
- Where: apps/desktop/src/left/transforms-model.ts:195-200 (`untab` measures the column with `out.length`, and line 0 still carries U+FEFF), :259 (the row is `eachLine(t, s, untab)` with no BOM handling, unlike `removingInvisible` at :301 which sets the mark aside)
- Repro: plant a `.md` file starting with the byte-order mark, first line `\tcode`, second line `\tcode`; Transforms panel, "Tabs to spaces"; stage
- Expected: each tab goes to the next stop of four columns, so both lines get four spaces
- Actual: line 1 gets three spaces, line 2 four. In Markdown that turns the first line from an indented code block (four spaces) into a paragraph, and a list's continuation indent changes the same way; the count the row gave is right for what it did, so nothing warns
- Evidence: probe probes/TRF/tabs.mjs (output tabs.out): plain `"    x\n    x\n"`, with the mark `"﻿   x\n    x\n"`. Same input through the model's own `fx`, as the panel runs it (`docOf` decodes with `ignoreBOM: true`, so the text keeps the mark)
- Confidence: high
- Found by: catcher TRF, 2026-12-11

### LOC-05 · A JSON Lines file with CR-only line endings is not read as records
- Severity: S3 wrong output
- Domain: readings, line endings
- Where: packages/core/src/reading/index.ts:768 (`recordsReading`, records cut at LF only), against `LINE_BREAK` (index.ts:88) and Source, which count a lone CR as a break; the same cause as LOC-01 in another reading
- Repro: save `{"a":1}`, `{"a":2}`, `{"a":3}` joined by lone CR as `a.jsonl`; open it in Read
- Expected: a table of three records, as with LF or CRLF
- Actual: the "written" reading (JSON Lines with fewer than two records, shown line by line, as written)
- Evidence: probes/LOC/jsonl.mjs (jsonl.out): `\n` and `\r\n` give `records`, `\r` gives `written`
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### LOC-06 · The rail marks for invisible characters and find matches say "at line:column" in UTF-16 units, the bar beside them counts characters
- Severity: S3 wrong output
- Domain: Source frame
- Where: apps/desktop/src/source/frame.ts:280-283 (`lineColumn`: `pos - line.from + 1`), used for the titles at :377 and :415; the caret readout at :225-230 counts a surrogate pair as one character and its title says "column counted in characters"
- Repro: a file whose first line is `😀😀 a`, U+200B, `b`; Mod+3 (Source); hover the mark on the right edge; put the caret just before the U+200B and read the bar
- Expected: the mark and the bar name the same column
- Actual: the mark's title says "U+200B ZERO WIDTH SPACE at 1:7"; the bar, with the caret right before that character, says "Ln 1, Col 5". Each astral character earlier on the line (an emoji, a rare CJK character) adds one to the mark's column. A find match mark ("Find match at 3:12") is off the same way.
- Evidence: probe probes/LOC/marks.mjs (output probes/LOC/marks.out): marks "at 1:7", bar "Ln 1, Col 5 · byte 10"
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### LOC-07 · "It is not UTF-8: the byte E9 at offset N (line L, column C)" counts lines at LF only and the column in bytes
- Severity: S3 wrong output
- Domain: encodings, Metadata and Read as
- Where: packages/core/src/encoding/decode.ts:111-121 (`firstNotUtf8`: only 0x0a starts a line; the column is `at - start + 1`, bytes), shown by apps/desktop/src/frame/encoding.ts:141
- Repro: a file `a CR b CR` then the byte E9 then `x` (CR-only endings; or any file whose first non-UTF-8 byte follows an accented letter or emoji on its line, for example `é😀é` then E9); open it (no BOM, so it is guessed); Metadata (the Bytes row's explanation) or Read as › encoding
- Expected: the position Source gives the same byte: "line 3, column 1" for the first, "column 4" for the second (Source's Col counts characters, its title says so), with the caret on that byte reading "Byte E9, not UTF-8"
- Actual: "line 1, column 5" for the CR-only file (every CR-ended line is part of line 1); "column 9" for `é😀é` then E9, where Source's bar reads "Col 4". The sentence also says "offset", which agrees with Source's "byte N" only for files without a BOM.
- Evidence: probes/LOC/deciding.mjs (deciding.out): CR-only gives {"line":1,"column":5}, `é😀é`+E9 gives {"line":1,"column":9}; LF and CRLF files with an ASCII line give the right line and column
- Confidence: medium (the function is proved; the sentence is by code reading, not drawn in the window)
- Found by: catcher LOC, 2026-12-11

### TRF-06 · A `[[command]]` run on a file with CR line ends writes its output back with LF endings, and Apply makes the file mixed
- Severity: S3 wrong output
- Domain: transforms
- Where: apps/desktop/src/commands/transform.ts:300-302 (the output is made to follow the document's ending only for `\r\n`, and for LF; `target.eol === '\r'` has no branch), then `openCommandSheet` (transform/sheet.ts:636) shows and applies `result` as it is; a built-in transform's result goes through `settled` (transform/chain.ts:44-47), a command's does not
- Repro: config.toml `[[command]]` that sorts or reformats lines (any program that prints `\n`); open a `.txt` with CR-only line ends (`b\ra\r`); run the command on the file; Apply; save
- Expected: the comment above the branch says the output is "written in the document's line ending"; a CR file stays CR throughout, as it does for every built-in transform
- Actual: the program's `a\nb\n` is applied as it is, so the file holds LF endings (all of them, when the whole file was the input) or a mix of CR and LF (a selection)
- Evidence: code reading alone (no probe: needs a program to run, and the memory shell used by the browser build cannot start one); the three branches are `eol === '\r\n'`, `eol === null`, and nothing for CR
- Confidence: medium
- Found by: catcher TRF, 2026-12-11

### LOC-08 · In Source, the Line's "Go to line 2 and select to 4" places the caret on line 2 and selects nothing
- Severity: S3 wrong output
- Domain: Line go, Source
- Where: apps/desktop/src/line/go.ts:87-97 (`landAt`: in Source it calls `handle.jumpToSource(byte)` and never uses `length`), called by `landAtLine` (go.ts:110-118) with the range's length; the row's title is made at apps/desktop/src/line/scopes-rows.ts:177
- Repro: a six-line text file; Mod+3 (Source); Mod+K; type `:2-4`; the row reads "Go to line 2 and select to 4"; Enter
- Expected: lines 2 to 4 selected (the bar would say "9 characters, 9 bytes selected"), as the row says
- Actual: "Ln 2, Col 1 · byte 3", no selection. The same reference typed for a file that opens (`file.txt:2-4`, go-rows.ts:18) lands the same way. A range typed in Read selects the parts; in Source only the first line is reached.
- Evidence: probe probes/LOC/range.mjs (output probes/LOC/range.out): after Enter in Source the readout is "Ln 2, Col 1 · byte 3" and the selection fact is empty
- Confidence: high
- Found by: catcher LOC, 2026-12-11

### SCL-01 · Select all then Copy on a PDF, Word, deck, spreadsheet or mail page copies the Places panel's text, and a mail's own body is not in it
- Severity: S2 wrong output
- Domain: selection, viewers
- Where: apps/desktop/src/selection/copy-text.ts:81 (the select-all path is built for the Markdown article only); apps/desktop/src/viewers/office.ts and the PDF, mail pages (no Select all of their own; the key falls to the browser's)
- Repro: open fixtures/demo/documents/harbour-survey-2026.docx (also tide-gauge-upgrade.pptx, sheets/tide-log-2026.xlsx, reading/the-case-for-ragged-lines.pdf, mail/low-water-notice.eml) with the Places panel open; Mod+A then Mod+C; read the clipboard
- Expected: the file's text, as the Markdown page gives (docs/using-marxy.md "Select all then Copy ... copies the whole document")
- Actual: the clipboard starts with the rail's text ("Aa", "Places", "Filter files and folders by name ▾", "26 prose · 5 code · 18 data ...") and then the page. On the .eml page the copy holds that chrome plus the header facts and attachment list, but none of the message's body text (sandboxed body). Marxy's own copy path is not used (pasteboardNativeWrites stays 0), so it is the browser's select all of the whole body. On a Markdown page the same keys copy only the document.
- Evidence: probe probes/SCL/viewers.mjs (output probes/SCL/viewers.out) and probes/SCL/v2.mjs (v2.out): clip lengths 1509 (pdf), 2592 (docx), 1603 (pptx), 1787 (xlsx), 1492 (eml), each beginning "\r\n\r\n\r\n\r\nAa\r\n\r\nPlaces\r\n\r\nFilter files and folders"; the .html page (827 chars) is clean. The Markdown page: Marxy's copy of 2128 chars, no chrome. Headless Chromium over the memory shell; the real window not driven.
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### SCL-02 · Find on a spreadsheet, mail, HTML, database or archive page says "0 of 0" for words plainly on the page
- Severity: S3 wrong result
- Domain: find, viewers
- Where: apps/desktop/src/viewers/types.ts:67 (`find?` is optional; sheet.ts, mail.ts, html-page.ts, sqlite.ts, archive.ts define none); apps/desktop/src/find/view.ts:362 (the count line then reads "0 of 0")
- Repro: open fixtures/demo/sheets/tide-log-2026.xlsx, mail/low-water-notice.eml (find "Office"), site/harbour-notice.html (find "harbour"), data/gauges.sqlite (find "columns"), archives/vendor-drop.zip (find "scale"); Mod+F, type the word that is on screen
- Expected: a count and stepping as on a PDF or Word page, or a plain statement that this page cannot be searched
- Actual: the field opens, types, and answers "0 of 0" for a word read straight off the page (the mail and HTML bodies sit in an iframe; the sheet and database pages are grids/cards with no find). A reader concludes the word is not in the file. docs/using-marxy.md names only Markdown and PDF for Mod+F.
- Evidence: probe probes/SCL/zero.mjs (output zero.out): every one of the five answers `0 of 0`; html.mjs: "the" on the HTML page, 0 of 0, Enter does nothing. By contrast docx, pptx, PDF, notebook, text, CSV and log pages count (probes/SCL/find.out). Not a regression of #909/#915 as far as read; it is the page kinds #861 does not reach.
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### SCL-03 · A wide CSV's "N more columns" counts the header's columns only: a row further down with extra fields is not counted
- Severity: S3 wrong result
- Domain: tables, wide-tables
- Where: apps/desktop/src/render/wide-tables.ts:62-69 (`columnsOf` takes the row with most cells from the first four rows only and breaks at four), :83-90 (ends and figures come from that one row)
- Repro: a CSV of 14 columns and 20 rows where row 9 carries 26 fields (planted as /demo/b.csv by probes/SCL/wide.mjs); open it at a window narrower than the table
- Expected: the foot's count follows the columns the reader can scroll to (19 past the edge), as the doc for wide tables says every column past the edge is counted
- Actual: the note says "7 more columns →" at the start and the same 7 for a file whose scrollWidth is 2793 px against 1524 px for the same table without the long row; scrolling to the end shows 12 more columns that no count mentioned. The same file with every row 14 wide says 7, so the count ignores the row that decides the box's width.
- Evidence: probe probes/SCL/wide.mjs (output wide.out): a.csv (14 wide rows) `7 more columns →` sw 1524; b.csv (row 9 is 26 wide) `7 more columns →`, maxCells 26, sw 2793. Cause by reading: the loop `if (++seen >= 4) break` in columnsOf, which was bounded for big files (#909); "N more" and the cut points are the first four rows' view of the table.
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### SCL-04 · Select all then Copy on a long CSV, TSV or JSON Lines page copies the 60 rows drawn, not the file
- Severity: S2 wrong output
- Domain: selection, reading rows
- Where: apps/desktop/src/view/reading-rows.ts:120-263 (rows outside the window are not in the page; `put` replaces the tbody), apps/desktop/src/selection/copy-text.ts:81-100 (the select-all rule that fetches the rest is for a Markdown article's pending blocks only)
- Repro: plant a CSV of 5,000 rows (`id,name,note` / `0,name0,note 0 zeta` ...), open it; click the page, Mod+A, Mod+C; read what was written to the clipboard. Same for a TSV and a JSON Lines file of 5,000 records.
- Expected: docs/using-marxy.md "Select all then Copy ... copies the whole document": all 5,000 rows
- Actual: the plain text holds 60 rows (60 "zeta" in 1,734 characters for the CSV and TSV, 63 of 5,000 in 975 characters for JSON Lines); it begins with the page's own note ("How this is shown: The first row is read as the columns' names...") and cells and rows run together with no tab or newline ("note 57 zeta58name58note 58 zeta59name59..."). Find on the same page counts all 5,000 ("1 of 5000"), so the count and the copy disagree. A 5,000-line .log or .txt copies all lines, so only the windowed table kinds lose rows.
- Evidence: probe probes/SCL/cp6.mjs (output cp6.out). Adds to todo row L33 in spirit (its scope is Markdown windowed pages), not covered by it; CPY-08 is about the Copy as forms, not this key path.
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### SCL-05 · Select all then Copy on a .txt read as verse puts the page's note in front, joins every line to the next, and splices in the line numbers
- Severity: S2 wrong output
- Domain: selection, text pages
- Where: apps/desktop/src/selection/copy-text.ts (the text of a lines page is read from the DOM: its card, the numbered gutter, and lines with no break between them)
- Repro: open fixtures/demo/reading/tide-table.txt; click the page; Mod+A, Mod+C; read the clipboard
- Expected: the file's text, line breaks and all (the page says "every line and stanza break is kept where the file has it")
- Actual: "How this is shownRead as verse: every line ... Source shows the file as written.Tide tableLow water at six. The harbourgives back what it borrowed:a boot, a rope gone green,the ribs of a boat no one claims.5We walk out on the sandas if the sea ..." : the card heading and its text first, every line joined to the next with no break, and the margin numbers 5, 10, 15 spliced into the lines. A 5,000-line plain .txt shows the same with every line number ("...zeta5000plain line 4999 zeta"). The .log, source and Markdown pages copy cleanly.
- Evidence: probe probes/SCL/cp7.mjs (output cp7.out) on the demo file; cp6.out for the 5,000-line text (head "Plain textEvery line is shown as the file writes it, numbere...").
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### SCL-06 · Select all then Copy on a short CSV, YAML or JSON Lines page copies the page's explanation and the table as one run of glued text
- Severity: S2 wrong output
- Domain: selection, data pages
- Where: apps/desktop/src/selection/copy-text.ts (same cause as SCL-05, other page kinds)
- Repro: open fixtures/demo/data/p95-latency.csv, then ci.yaml, index-runs.jsonl, notebooks/tide-heights.ipynb; click the page, Mod+A, Mod+C
- Expected: the file's rows (or at least tab-separated cells and one row per line)
- Actual: the copy starts with the page's note ("How this is shownThe first row is read as the columns' names...") and carries the YAML tree's own drawn glyphs: `name “ci”on { } 2 keyspush { } 1 keybranches [ ] 1 item0 “main”...`; the notebook's copy opens with its three-paragraph note. No separators between cells or rows in the CSV/JSONL tables. The file's own text is never what is copied (CSV file is 210 bytes, copy 722 characters).
- Evidence: probe probes/SCL/cp8.mjs (output cp8.out). Related: SCL-04 (the same keys on a long table).
- Confidence: high
- Found by: catcher SCL, 2026-12-11

### CMP-01 · Comparing with a UTF-16 or other non-UTF-8 file that is not open diffs its raw bytes, so the page shows garbage and counts garbage lines
- Severity: S2 wrong output
- Domain: compare
- Where: apps/desktop/src/commands/compare.ts:145-149 (`bytesOf` reads `peekFile`/`readFile` raw when no pane holds the file), :30-31 and :84-85 (decoded as UTF-8 with U+FFFD); the open-file branch (:148) returns the store's text, which is already decoded (document/encoding.ts)
- Repro: open fixtures/demo/encodings/harbourmaster-1998.txt (Windows-1252); Ctrl+K, type `~tide-notes`, Enter (Another file: tide-notes-utf16.txt, not open anywhere). Same path from Places "compare them" and the tab menu "Compare with"
- Expected: the file is read as the reader reads it (as Versions' compare does with `textOfFileBytes`): the - lines are the readable text of tide-notes-utf16.txt
- Actual: the - lines are `-��F�i�e�l�d� �n�o�t�e�s�,...` (every other byte a NUL/U+FFFD), line breaks split into `�\n�`, and the summary counts "27 lines added, 25 removed" over that. If the same file is open in a pane the text is used, so the same two files give different diffs depending on whether a pane holds one
- Evidence: probe probes/CMP/enc2.mjs, output probes/CMP/enc2.out (the page text quoted above)
- Confidence: high
- Found by: catcher CMP, 2026-12-11

### LNC-01 · A Markdown file with CR-only or mixed endings names its code blocks "Lines 1 to 1" (or too early) in Info and in "Read lines N to M as"
- Severity: S3 wrong output
- Domain: readings, line endings
- Where: packages/core/src/reading/parts.ts:239-243 (`partsOf`'s `lineOf` counts 0x0a only); read at apps/desktop/src/left/panels/metadata.ts:383-387, apps/desktop/src/commands/read-part.ts:68, apps/desktop/src/frame/model/guess.ts:70
- Repro: plant `a.md` as `# t`, ``, `text`, ``, "```json", `{"a":1}`, "```" joined by lone CR; open it; Info panel's parts list, or the verb bar's "Read lines … as"
- Expected: "Lines 5 to 7", as the same file with LF or CRLF (and as Source counts)
- Actual: "Lines 1 to 1"; in a mixed file every lone CR before the fence is left out of the count, so the numbers run early. The same words are in a part's failure note ("at line N, why", parts.ts:191)
- Evidence: probe probes/LNC/parts.mjs (parts.out): LF [[5,7]], CRLF [[5,7]], CR [[1,1]]. The UI paths are code reading
- Confidence: high (core), medium (screens)
- Found by: catcher LNC, 2026-12-11

### LNC-02 · "Pointing here" in Links and every `searchContent` hit counts lines at LF only, so a CR-only or mixed file gives a wrong line and a whole-file preview
- Severity: S3 wrong result
- Domain: links, content search, line endings
- Where: packages/core/src/index-model/content-search.ts:141-148 (preview), :254 (line), mirrored step for step in apps/desktop/src-tauri/src/commands/search.rs:305-314, :509, :1056; used at apps/desktop/src/left/doc-links.ts:137-148 (`line: hit.line`, shown and opened by apps/desktop/src/left/panels/links.ts:322-331)
- Repro: plant `ref.md` as `a LF b CR c CRLF see [t](target.md) here LF z`, plus a CR-only twin; open target.md; Links panel, "Pointing here"; click the row
- Expected: line 4 (Source's rule: CRLF, CR or LF end a line), the click lands on that line
- Actual: reports line 3 for the mixed file and line 1 for the CR-only file; the click opens the wrong line. In the CR-only file the preview is the whole file's text (up to the window) with controls turned to spaces
- Evidence: probe probes/LNC/cs.mjs (cs.out) calls `searchContent` itself: cr.txt "line 1" with preview "alpha beta needle here delta"; mixed.txt "line 3" (Source: 4); LF file correct. My attempt to drive the Links panel in the memory shell showed 0 inbound rows (probes/LNC/links.out, the planted files were not found), so the panel step is code reading. The Search panel uses the call only as a prefilter and is clean
- Confidence: medium
- Found by: catcher LNC, 2026-12-11

### LNC-03 · The Outline panel of a log with CR-only or mixed endings counts its levels and time strip from a different set of lines
- Severity: S3 wrong output
- Domain: log, Outline, line endings
- Where: packages/core/src/log/summary.ts:79 (`summariseLog` splits at LF), apps/desktop/src/left/doc-model.ts:235 (`logShapeOf` splits at LF and steps `at` by length+1, so the time strip's offsets drift on a CRLF file too)
- Repro: plant `a.log` of three lines `2026-01-01 10:00:0N INFO|ERROR|INFO x` joined by lone CR; open; Outline
- Expected: counts 2 info, 1 error as for the LF file; the time strip has three entries
- Actual: the three entries are one line: counts differ from the LF file's
- Evidence: probes/LNC/cs.mjs (cs.out): CR text `counts [0,1,0,0]`, the same text with LF `[0,2,0,1]`. Whether the Outline reaches this path for a small log (not the big-file line index) is code reading (doc-model.ts:241-246)
- Confidence: medium
- Found by: catcher LNC, 2026-12-11

### LNC-04 · The Facts card says "Line 1 of 1", and Compare says "1 line", for a file with CR endings
- Severity: S3 wrong output
- Domain: frame cards, Compare, line endings
- Where: apps/desktop/src/frame/cards/index.ts:109-119 (`startsOf` cuts at 0x0a), :157; apps/desktop/src/commands/compare.ts:124-128 (`sizeWords` counts 0x0a)
- Repro: open a `.txt` of five lines joined by lone CR; the frame's Facts card (line row); or compare two such files and read each side's "N bytes, N lines"
- Expected: "Line 3 of 5" and "5 lines", the count the Source bar gives (the same card says "CR" for the endings two rows below)
- Actual: "1 of 1" and "1 line" (mixed files leave out their lone CRs)
- Evidence: code reading alone (the two helpers cut at 0x0a only; the CR-aware `lineStartsOf` in apps/desktop/src/left/doc-model.ts:30 exists beside them). Not driven
- Confidence: medium
- Found by: catcher LNC, 2026-12-11

### LEG-01 · A UTF-16 Markdown file has no title or headings in the Line, and a Shift_JIS or Latin-1 one shows them as mojibake
- Severity: S2 wrong output
- Domain: index
- Where: apps/desktop/src/index/walk.ts:146, apps/desktop/src/index/service.ts:723, packages/core/src/index-model/entry.ts:58-145 (`headingsFromMarkdown` / `splitLines` over raw bytes)
- Repro: plant `/demo/enc/r16.md` as UTF-16LE with BOM (`# Migration review`, `## Summary`...), `/demo/enc/bsj.md` as Shift_JIS (`# 日本語 notes`), `/demo/enc/blat.md` as Latin-1 (`# Café résumé title`); index them (walk, or a watch event); read `handle.index.entries()` or search the Line (Ctrl+K) for a heading word
- Expected: title and headings as the file's text, as the opened document shows them ("Migration review", "日本語 notes", "Café résumé title"); the palette finds the file and its headings
- Actual: the UTF-16 file gets the file name as its title and 0 headings (the UTF-8 twin gets title "Migration review", 5 headings); the Shift_JIS file's title is `���{�� notes` and the Latin-1 one's `Caf� r�sum� title`, headings likewise; so the Line cannot find them by what the reader sees, and shows replacement characters. The open document of the same file reads correctly (title "Migration review" in the breadcrumb)
- Evidence: probe probes/LEG/p5.mjs (output probes/LEG/p5.out) via `index.applyEvents` (patch path, `readHead` + `headingsFromMarkdown`) and probes/LEG/p6.mjs for the UTF-16 twin; the walk path (`walk.ts:146`) reads `readHead` raw bytes and gives them to the same scan, so it is the same. `readHead` returns the file's bytes, not the shell's decoded text (docs/file-kinds.md "Encodings"); the scan assumes UTF-8
- Confidence: high
- Found by: catcher LEG, 2026-12-11

### LEG-02 · Export "Markdown, as written / byte for byte" of an open UTF-16 file writes it as UTF-8, and a zip bundle does the same
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/left/panels/export.ts:312-313 (`raw` takes `snap.buffer.bytes`), :200-205 (`diskOf` returns `snap.disk ?? snap.buffer.bytes`, the store's decoded text) feeding `bundleFiles` (:222-229) and apps/desktop/src/export/model.ts:217 (`bytes: f.disk`)
- Repro: plant a UTF-16LE file with BOM `/demo/enc/e16.md` (`# Quarterly Notes ...`), open it, Export panel, choose "Markdown, as written", queue a save dialog to `/out/e16.md`, Save. For the zip: tick two files, one such an open file, and Save the bundle
- Expected: byte for byte, as the form's own label says: 158 bytes, `FF FE 23 00 ...`, the file's encoding and BOM (docs/using-marxy.md:265 "the file as written"; docs/file-kinds.md "Encodings")
- Actual: 78 bytes, `23 20 51 75 ...`: UTF-8 with the BOM gone, so the copy is another encoding than the file. A file in Shift_JIS or Latin-1 is exported as UTF-8 the same way. A closed file ticked in Places is written raw (through `peekFile`), so the same bundle holds some files in their own encoding and others re-encoded depending on whether they are open
- Evidence: probe probes/LEG/p7.mjs, output probes/LEG/p7.out ("orig 158 255,254,35,0..." against "exported 78 35,32,81,..."). The store's `snap.disk` is `buffer.bytes` (decoded), the file's real bytes are `heldEncoding(path).raw` (document/encoding.ts:20, used by frame/encoding.ts:68, not by export.ts)
- Confidence: high
- Found by: catcher LEG, 2026-12-11

### PRT-01 · `c` on a Markdown cell of a notebook copies a torn piece of the JSON, and `C` quotes it
- Severity: S2 wrong result
- Domain: cursor / notebook
- Where: apps/desktop/src/parts/reading-parts.ts:249-251 (`hullOf(el)` as the cell's range; `stored` decodes that range), :120-126 (`hullOf`)
- Repro: open fixtures/demo/notebooks/tide-heights.ipynb; click into the page; `j` to cell 3 (the Markdown cell "Low water"); press `c`, then `C`
- Expected: the cell copied exactly: its source as the notebook holds it (the whole cell object, as a code cell gives), or the Markdown text; a quote of it with `#cell=3`
- Actual: `c` puts `## Low water\n",\n    "\n",\n    "The lowest reading of the day is the one to compare with chart datum.` on the clipboard: it begins after the opening quote of the first source string, ends before the closing quote of the last, and holds the JSON escapes (`\n",` and the indent) between. `C` quotes the same text. A code cell on the same page copies its whole `{ "cell_type": ... "outputs": [...] ... }` object, so the two kinds of cell copy to two different shapes.
- Evidence: probes/PRT/walk.mjs (ONLY=tide-heights SEQ="g j j j" W=900), output probes/PRT/walk-tide-heights.out. A Markdown cell's range is the hull of its rendered blocks' ranges (the strings inside the `source` array), not the cell's own object.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### PRT-02 · `c` on a tool block of a transcript copies the end of one JSON line and the whole of the next
- Severity: S2 wrong result
- Domain: cursor / transcript
- Where: apps/desktop/src/parts/reading-parts.ts:249-251 (`hullOf` as a block's range; `stored` decodes it)
- Repro: open fixtures/demo/transcripts/2026-10-12-session.jsonl; click into the page; `k` to the assistant turn, `l` into it, `j` to the block "Tool · bash"; `c`, then `C`
- Expected: the tool call as the file holds it (`{"type":"tool_use",...}`), or the call with its result as whole values; the address of the part
- Actual: the clipboard holds `{"type":"tool_use","name":"bash","input":{...}}]},"timestamp":"2026-10-12T10:01:05Z"}` (the tail of line 2 with its closing `]}` and the line's own `"timestamp"`) then a newline and the whole of line 3 (the tool result). `C` quotes that as `:2–3`. The text starts as a value and ends in the middle of the enclosing message, so it parses as nothing; the "Running the auth tests now." block beside it copies as the quoted JSON string with its quotes.
- Evidence: probes/PRT/walk.mjs (ONLY=12-session SEQ="k l j" W=700), probes/PRT/walk-12-session.out. The block's range is the hull of rendered ranges; a block that pairs a call in one record with its result in the next gets a range that cuts the first record in two. Same cause as PRT-01 (hull of rendered pieces used as the stored bytes), a different reading.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### CMP-02 · "Copy the patch" on the Changes page gives a patch that plain `git apply` refuses: its headers are the file's absolute path, not a/ b/ names
- Severity: S3 wrong output
- Domain: changes
- Where: apps/desktop/src/changes/patch.ts:28 (`aLabel: path, bLabel: path`), apps/desktop/src/changes/page.ts:100 (Copy writes `c.patch` as is); packages/core/src/diff/unified.ts:43
- Repro: open any file, stage one change (a tick with t), Shift+R (Changes page), Copy the patch; paste to p.patch next to the file on disk; `git apply p.patch`
- Expected: the copied patch applies to the file on disk with `git apply` (the page's promise is "the patch saving would make"; docs/using-marxy.md "Pages that are not documents")
- Actual: the header reads `--- C:\Users\...\f.txt` / `+++ C:\...\f.txt` (Windows) or `--- /home/u/f.txt` (POSIX). On Windows `git apply` stops with `error: invalid path 'C:\Users\i\AppData\Local\Temp\ap\f.txt'` with and without -p0; on POSIX plain `git apply` strips the first component and says `tmp/zz/sub/f.txt: No such file or directory`. Only hand-editing the header makes it apply. The hunk bodies themselves are right: a 3,400-case fuzz (probes/CMP/fuzz.mts, fuzz2.mts; LF, CRLF, lone CR, BOM, no final newline, repeated lines) applied byte-exact with `git apply -p0` every time, so only the header is at fault
- Evidence: shell run of `git apply` on a patch made with the page's header form (output quoted above; Windows run on Osiris), and the patch text shown in probes/CMP/stale.out (`--- /r/s.txt`); fuzz output probes/CMP/fuzz.out, fuzz2.out
- Confidence: high
- Found by: catcher CMP, 2026-12-11

### LEG-03 · The Search panel never finds a word in a closed UTF-16 file, nor "café" or "日本語" in a Latin-1 or Shift_JIS one
- Severity: S2 wrong output
- Domain: search
- Where: apps/desktop/src/left/panels/search.ts:179-190 (`readTexts`: skips a file with a NUL in its first 8192 bytes, else `decoder.decode(bytes)` as UTF-8), :270-273 (the literal prefilter `shell.searchContent` scans raw UTF-8 bytes and drops the files that do not hold them), packages/core/src/index-model/content-search.ts:229 (same NUL skip; same in the Rust `search_content`)
- Repro: plant in one folder the same three lines ("the zebrafish line", "café au lait", "日本語") as UTF-8 `u8.md`, UTF-16LE+BOM `u16.md`; and `sj.txt` (Shift_JIS, with "zebrafish" and 日本語) and `lat.txt` (Latin-1, with "café"); none of them open; Search panel, scope grep (whole folder), query each word
- Expected: each file that holds the word is listed, as it is once the file is open (the store's decoded text is searched)
- Actual: "zebrafish": 3 files (u8, sj, lat), `u16.md` missing, though its text holds it; "café": only `u8.md` (Latin-1 and UTF-16 missed); "日本語": only `u8.md` (Shift_JIS and UTF-16 missed). The result says "1 match in 1 file" with no note that files were skipped, so the reader takes it for the whole truth. Opening `u16.md` first would make it appear, so the result depends on what is open
- Evidence: probe probes/LEG/p9.mjs, output probes/LEG/p9.out (probes/LEG/p8.mjs without the index step shows only the open file); code: the non-open path reads raw bytes and never calls `decodeText`
- Confidence: high
- Found by: catcher LEG, 2026-12-11

### CMP-03 · "Show what changed on disk" after the reader's own Save shows the reader's edit as an outside change
- Severity: S3 wrong output
- Domain: compare
- Where: apps/desktop/src/document/store.ts:794-795 (a save commits `{ ...state, disk: bytes }` and keeps `previousDisk`), apps/desktop/src/commands/compare.ts:274-278 (offered while `previousDisk !== null`, compares `previousDisk` with the new `disk`)
- Repro: open a .md file; change it from outside (the file reloads); type or stage a change and Save; Palette: "Show what changed on disk"
- Expected: docs/using-marxy.md "Compare": what changed on disk at the last reload; after the reader's own save the command is not offered, or compares the reload's two sides
- Actual: still offered; the page says "the file before it last changed on disk (the − lines) against the file on disk now (the + lines). 2 lines added, 1 removed" and its diff holds `+MY OWN EDIT` (the reader's own saved line) beside the outside program's `-line two +line TWO`. Every later save keeps adding to it until the file is closed
- Evidence: probe probes/CMP/prev-probe.test.mjs, output probes/CMP/prev.out (the page text; `listed: true` after the save with `dirty: false`); run as a browser test copied into test/ and removed after
- Confidence: high
- Found by: catcher CMP, 2026-12-11

### LEG-04 · The Line's preview of a UTF-16 file says "Not text, so there is nothing to show", and a Shift_JIS file previews as mojibake
- Severity: S3 wrong output
- Domain: palette
- Where: apps/desktop/src/palette/view.ts:1461 (`headOf` reads the file's raw head with `readHead`), then `filePreview` / `sectionPreview` (apps/desktop/src/palette/content.ts, render/palette-preview.ts:190 `decode` as UTF-8)
- Repro: plant `/demo/pv/tideutf16.md` (UTF-16LE with BOM, a heading and two paragraphs) and `/demo/pv/tidesjis.md` (Shift_JIS, `# 日本語 tide notes` and Japanese words); let the index take them; Ctrl+K, type `tideutf16`, then `tidesjis`; look at the preview column
- Expected: the preview shows the page, as Open does
- Actual: the UTF-16 file's preview column reads "Not text, so there is nothing to show" (chips "Article · 302 B"); the Shift_JIS file's row title and preview heading read `���{�� tide notes`, each Japanese word a run of U+FFFD. The same files open as normal text
- Evidence: probe probes/LEG/p10.mjs, pictures probes/LEG/out10/pv-tideutf16.png and pv-tidesjis.png. Same cause as LEG-01 (the index title is the first-line scan), but a separate path: the preview body comes from `readHead` bytes, not from the index. The demo's own `encodings/tide-notes-utf16.txt` row sits under the same query
- Confidence: high
- Found by: catcher LEG, 2026-12-11

### PRT-03 · A log's "entry" is one line: `c` on an ERROR drops its stack, and the stack's frames are entries of their own
- Severity: S2 wrong result
- Domain: cursor / log
- Where: apps/desktop/src/parts/reading-parts.ts:140-170 (`codeUnits`: one unit per `.marxy-line`, label `entry`); packages/core/src/highlight/line-classes.ts:54-65 (`logRanks`: a continuation line belongs to the head before it)
- Repro: open fixtures/demo/logs/build-2026-10-14.log; click into the page; `k` up to line 5 (the ERROR "codesign failed"); `c`; then `j` three times
- Expected: an entry is a head line with the continuation lines (stack frames, wrapped message) that follow it, as the log's filter and its level rules already treat them: `c` copies the ERROR and its three frames, the bar says `:5–8`, and `j` goes on to the next head
- Actual: the entry is line 5 alone (`c` = `2026-10-14T16:03:09.118Z ERROR sign: codesign failed for target/release/bundle/app`, bar `:5`); `j` stops three times on `    at sign::run (sign.rs:88)`, `    at bundle::finish ...`, `    caused by: ...`, each labelled "entry" with its own address and copy. A blank line is an entry too (`c` on it writes an empty string to the clipboard and says it copied 0 B). The Line's `=` filter hides or keeps the whole error with its stack; the cursor does not.
- Evidence: probes/PRT/walk.mjs (ONLY=build-2026 SEQ="k j j l l l j j h k"), probes/PRT/walk-build-2026.out; probes/PRT/plant.mjs app.log (blank line 2: `c=""`, bar `app.log:2`). `codeUnits` never calls `logHead`.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### PRT-04 · `c` on a record of a JSON Lines file with CRLF line ends carries the CR, and `C` quotes an empty line after it
- Severity: S3 wrong result
- Domain: cursor / records
- Where: apps/desktop/src/parts/reading-parts.ts:240-251 (a record's range is the hull of its rendered range, which ends after `\r`); compare `codeUnits` :163, which trims `\r`
- Repro: plant or open a JSON Lines file written with CRLF (`{"a":1}\r\n\r\n{"b":"x\ty"}\r\n{"c":[1,2]}\r\n`); `k`; `c`; `C`
- Expected: `{"c":[1,2]}`, and a quote of one line, as a CSV row and a log entry on CRLF files give (both trimmed)
- Actual: the clipboard holds `{"c":[1,2]}` followed by a CR byte; `C` gives `> {"c":[1,2]}` then `> ` (an empty quoted line) then the source line. Every record of a Windows-written .jsonl does this. Pasted into a terminal or a diff the CR shows or moves the caret.
- Evidence: probes/PRT/plant.mjs (ONLY=l.jsonl), probes/PRT/plant-l.jsonl.out. CSV rows on CRLF (q.csv) and log lines (app.log) on CRLF copy without the CR.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### CMP-04 · One changed word in an ordinary paragraph (about 150 words on one line) is not marked on any Compare or Changes page
- Severity: S3 wrong output
- Domain: compare
- Where: apps/desktop/src/render/word-diff.ts:40,54 (`whole()` skips a row the highlighter cut short), packages/core/src/diff/words.ts:32-33 (`MAX_TOKENS = 400`, a line over it is left whole), the highlighter's line cap (docs/file-kinds.md:468, 1,000 characters)
- Repro: a Markdown file with one line of 150 words (`word0 word1 ...`, 1,095 characters) in one paragraph; change `word5` to `CHANGED`; Show unsaved changes (or Shift+R)
- Expected: docs/using-marxy.md "Compare": the diff has "changed words marked" (it is what a reader of prose, where a paragraph is one line, wants most)
- Actual: the - and + lines are shown whole with no mark. 60 words (415 chars): 1 deleted-word span and 1 added-word span; 150, 210 and 300 words: 0 and 0. The page gives no hint that marking was skipped
- Evidence: probe probes/CMP/words-probe.test.mjs, output probes/CMP/words.out (`words=60 ... {"del":1,"add":1}`, `words=150 ... {"del":0,"add":0}`); the cut is the 1,000-character line cap (150 words = 300 tokens, below the 400-token cap), so a line above about 1,000 characters never gets a mark
- Confidence: high
- Found by: catcher CMP, 2026-12-11

### CMP-05 · After an open file with unsaved changes is renamed, the Changes page and Copy the patch still name the old path
- Severity: S3 wrong output
- Domain: changes
- Where: apps/desktop/src/changes/state.ts:31-35 (the cache is keyed by bytes and disk only; a rename keeps both, store.ts:872-878), apps/desktop/src/changes/patch.ts:28 (path goes into both headers)
- Repro: open a file, stage a change, Shift+R; rename the open file (Places rename or `store.rename`); the page and its Copy
- Expected: `--- /new/path` / `+++ /new/path`, as the page's title says ("Changes to <new name>")
- Actual: the title follows the file but the patch headers keep `--- /d/a.md`, so a copied patch names a file that no longer exists
- Evidence: probe probes/CMP/rename-probe.test.mjs, output probes/CMP/rename.out (`first` and `second` both `--- /d/a.md`, store path `/d/renamed.md`); driven through the store's `rename` and `changesOfStore`, not through Places' rename dialog
- Confidence: medium
- Found by: catcher CMP, 2026-12-11

### PRT-05 · In a patch of more than one file, the last hunk of each file swallows the next file's header, which the keys cannot reach
- Severity: S2 wrong result
- Domain: cursor / patch
- Where: apps/desktop/src/parts/reading-parts.ts:140-170 (`codeUnits`: a hunk stays open until the next `@@` line; `diff --git`, `index`, `---`, `+++` lines of the next file are pushed into `hunk.kids`)
- Repro: open (or plant) a two-file patch: `diff --git a/x.txt b/x.txt` / `--- a/x.txt` / `+++ b/x.txt` / `@@ -1 +1 @@` / `-one` / `+ONE` / `diff --git a/y.txt b/y.txt` / `--- a/y.txt` / `+++ b/y.txt` / `@@ -1 +1 @@` / `-a` / `+b`; `k` to the first hunk; `c`, `C`
- Expected: the first hunk is lines 4-6 and copies `@@ -1 +1 @@\n-one\n+ONE`; the second file's `diff --git`, `---` and `+++` lines are reachable as lines of their own before its hunk
- Actual: the bar says `m.patch:4–9`; `c` holds the hunk and then `diff --git a/y.txt b/y.txt\n--- a/y.txt\n+++ b/y.txt\n`; `j` from the first file's `+++` goes hunk, hunk and never lands on the second file's header lines (they are children of the first hunk, so `l` shows them as the hunk's own lines). The same on a CRLF patch (p.patch, with a `\ No newline` line too). Every hunk copy also ends in a newline, so `C` ends with an empty quoted `> ` line.
- Evidence: probes/PRT/plant.mjs (ONLY=m.patch SEQ="k k k k k k k k"), probes/PRT/plant-m.patch.out and plant-p.patch.out. `closeHunk` runs only on `data-marxy-hunk` lines.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### LEG-05 · The Links panel's peek `p` at `file.md#L3` shows a UTF-16 target as letters between NULs, and a Shift_JIS one as mojibake
- Severity: S3 wrong output
- Domain: links
- Where: apps/desktop/src/left/peek-read.ts:16-48 (`textThroughLine`: `readHead`/`readRange` chunks, `new TextDecoder().decode(all)`), used by apps/desktop/src/left/panels/links.ts:65
- Repro: in a folder, a UTF-8 `from.md` with `[the notes](notes16.md#L3)` and a UTF-16LE (BOM) `notes16.md` of five lines; open `from.md`, Links panel, walk to the place row `notes16.md#L3`, press `p`
- Expected: the lines around line 3 as the file reads (as Open's "go to line 3" shows them)
- Actual: by the function the peek calls, run on the raw bytes the shell gives, the text is `��l\0i\0n\0e\0 \0...`: every letter followed by a NUL, the BOM as two replacement characters on line 1, each later line starting with a NUL; a Shift_JIS target gives U+FFFD runs; CR-only UTF-16 files count lines by the wrong bytes
- Evidence: probes/LEG/peek.mjs, output probes/LEG/peek.out (unit level: `textThroughLine` over a fake shell returning the raw UTF-16 file). The panel's `p` verb itself could not be driven in the shots harness (a click on the row opens the file; a Tab/j/p sequence showed no peek: probes/LEG/p12.mjs, p13.mjs), so the panel step is code reading
- Confidence: medium
- Found by: catcher LEG, 2026-12-11

### LEG-06 · "One Markdown file", "One page" and a bundle's page, notes and linked files read a ticked file that is not open as UTF-8, so a UTF-16 or Shift_JIS one comes out as NULs or mojibake
- Severity: S2 wrong output
- Domain: export
- Where: apps/desktop/src/left/panels/export.ts:352 (`md1`: `new TextDecoder().decode(... ?? await diskOf(...))`), :281 (`pageHtmlOf` -> `fileHtml(await diskOf(...))`, apps/desktop/src/render/export-file.ts:9 decodes as UTF-8), :130 (`notesFeedOf`), :221 and :252 (`bundleFiles` text and `pointedFrom` read `f.disk` as UTF-8, so the links of a closed UTF-16 Markdown file are never found and its pointed-to files are left out of the zip)
- Repro: tick a UTF-8 file and a UTF-16LE (or Shift_JIS) Markdown file in Places, neither open (or the second one closed); Export, One Markdown file, Copy or Peek; likewise "One page" and the zip with "pages" and "files it links to"
- Expected: the second file's text as the reader sees it when it is open (`md1` and the pages use `snap.buffer.bytes` when a store holds the file, which is the decoded text)
- Actual: by reading, `diskOf` returns the file's raw bytes (`peekFile`) for a closed file and every one of these callers decodes them as UTF-8: letters between NULs and replacement characters in the joined Markdown and in the page, no `pointed` entries for its links. The same file open in a pane is read correctly through the store, so the output depends on what is open
- Evidence: code reading only: export.ts:200-205 (`diskOf` for a closed file is `shell.peekFile`/`readFile`), :352 and :281; the open-file side of the same inconsistency is proved in LEG-02 (probes/LEG/p7.mjs). Not driven: ticking files needs Places clicks the shots harness did not reach in the budget
- Confidence: medium
- Found by: catcher LEG, 2026-12-11

### PRT-06 · `x` on a log entry or a patch hunk or line is offered in the bar and does nothing
- Severity: S3 dead verb
- Domain: cursor / log, patch
- Where: apps/desktop/src/parts/reading-parts.ts:196-204 (`xray: r ? () => (i.xray(r), null) : undefined`), apps/desktop/src/parts/commands.ts (`depths.xray` answers when `head.xray` is defined), apps/desktop/src/depths/dress.ts:541 (`toggleXray` draws only next to a rendered block)
- Repro: open fixtures/demo/logs/build-2026-10-14.log (or a patch); click into the page; `k` to any entry (or a hunk, or `l` into its lines); the bar reads `c copy | C cite | x x-ray | \ source | ...`; press `x`
- Expected: the stored bytes of the entry drawn under it (as a row of JSON Lines or a CSV row does), or no `x` in the bar
- Actual: nothing is drawn (no `.marxy-xray` element, page text unchanged, no notice); pressing again does nothing either. The same `x` on a CSV row, a JSON Lines record, a JSON node and a notebook cell draws its box. (On a CSV or notebook-output cell the bar correctly leaves `x` out.)
- Evidence: probes/PRT/verbs.mjs (VERBS="x y"), probes/PRT/verbs.raw: app.log:3 and :2, m.patch:4–6 and :4 each `x: NOTHING CHANGED`; probes/PRT/xlog.mjs on the demo log: `.marxy-xray` 0 before and 0 after, notices empty.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### PRT-07 · Two columns with the same header give their cells the same address, and a cite of a cell names the header, not the place
- Severity: S3 wrong address
- Domain: cursor / table cells
- Where: apps/desktop/src/parts/reading-parts.ts:225-240 (`columnOf` names the column by header text; the cell's `address` is `:<line>#<header>` while its `id` is by place)
- Repro: plant `q.csv` = `id,name,note,name\r\n1,"Smith, J","line one\r\nline two",x\r\n2,"say ""hi""",,y\r\n`; `k` to row 2, `l`, then `j` across the row, `C` on the second and fourth cells
- Expected: each cell's address names where it is (`#B`/`#D`, `#2`/`#4`, or the header with its number), and a header with a comma or a `#` in it cannot be mistaken for a separator
- Actual: cell 2 (`say "hi"`) and cell 4 (`y`) both read `q.csv:4#name` in the bar and in `C`'s source line (`> y` — `/demo/q.csv:4#name`), so the address of the quote does not find the cell. A header `Smith, J` (a file with no header row, so the first record is the header) reads `q.csv:3#Smith, J`. The code's own comment says "By place, not header: a table may name two columns alike" for the id, but the address and the tray piece keep the header. `c` on a quoted cell copies the decoded value (`say "hi"`), while `c` on the row copies the stored bytes (`"say ""hi"""`).
- Evidence: probes/PRT/plant.mjs (ONLY=q.csv SEQ="k k l j j j j"), probes/PRT/plant-q.csv.cells.out; probes/PRT/verbs.raw line 7 (`q.csv:3#Smith, J`).
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### PRT-08 · `v` ("only this", documented for every part) does nothing on a CSV, a log, a patch, a JSON tree or a JSON Lines page, and says nothing
- Severity: S3 dead verb
- Domain: cursor / commands
- Where: apps/desktop/src/parts/commands.ts (`partsAware` has a branch for `cursor.copy`, `depths.xray`, `depths.fold`, `tray.collect`, `note.write` ... and none for `depths.focus`); apps/desktop/src/commands/depths.ts:143-160 (`when: hasPart(ctx)` reads the Markdown selection)
- Repro: plant or open a CSV, a log, a patch, a JSON file; click into the page; `k` to a part (the bar shows its address); press `v`
- Expected: only that part stays on the page (docs/keys.md: "`v` only this part on the page (again or Esc to show everything)"; docs/using-marxy.md: "show only it (`v`)"), or a refusal in words as `z` gives ("Folding works on a tree's nodes ...")
- Actual: nothing changes (no hidden elements, no notice) on every kind tried; the bar does not list `v` for these parts, and `z` on the same part says why it cannot act. A reader pressing `v` cannot tell whether the key is dead or the part is.
- Evidence: probes/PRT/verbs.mjs (NOFIX=1 VERBS="v z n Backslash"), probes/PRT/verbs2.raw: `v: NOTHING CHANGED` for q.csv:3, app.log:3, l.jsonl:2, m.patch:4–6, j.json:1; `z` on the same parts gives a notice.
- Confidence: high
- Found by: catcher PRT, 2026-12-11

### PRT-09 · On a one-line JSON file every node has the same address, and a copied node has lost its key
- Severity: S3 wrong address
- Domain: cursor / tree
- Where: apps/desktop/src/parts/reading-parts.ts:196-199 (`mk`: a node's address is only its lines, `:1`); the node's range is its value alone (`c` holds `1.0e3`, not `"n": 1.0e3`)
- Repro: plant `j.json` = `{"a\"b": "x\ny \u00e9", "n": 1.0e3, "arr": [1, [2, 3]], "é": {"k": null}, "dup": 1, "dup": 2}`; `k` or `j` across the nodes; read the bar; `c`, `C`
- Expected: the bar and the quote's source say which node (a path such as `.arr[1][0]`, or the key), as `#cell=7` and `#Sheet!F5` do for the other kinds
- Actual: `a"b`, `n`, `arr`, `é`, both `dup`s and (after `l`) their children all read `j.json:1`. `c` gives only the value (`1.0e3`, `[1, [2, 3]]`, `1`, `2`), `C` quotes it as `> 1` with source `j.json:1`; two `dup` nodes quote as `> 1` and `> 2` from the same place. Minified JSON (an API response, a package-lock, a .jsonl-less export) is the common shape; a pretty-printed file hides this because each node has its own line.
- Evidence: probes/PRT/plant.mjs (ONLY=j.json), probes/PRT/plant-j.json.out. Related to the tray's `partPiece`, which turns `:1` into first=last=1 for the tray as well.
- Confidence: high
- Found by: catcher PRT, 2026-12-11
