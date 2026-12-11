# Hunt 09: Verification

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### CPY-01 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/jsonl.verify.mts (output jsonl.verify.out) runs the app's deriveTable rows through jsonLines on my own files: `k,v,k` / `1,2,3` gives {"k":"3","v":"2"} (value 1 gone); `a,,` / `1,2,3` gives {"a":"1","":"3"} (2 gone). model.ts:153-157 and export.ts:346-349 read on this commit are exactly these calls; copy-table.ts:67-79 `jsonOf` has the de-duplication. No doc says keys may be dropped (using-marxy.md:265 only lists JSON Lines for tables). Function level, panel click not driven
- Severity: S2 (agrees)
- Fix hint: route jsonLines through the key naming of jsonOf (extract one `keysOf(head)` owner); test: Export JSON Lines of a CSV with a repeated header keeps every value
- Checked by: verifier A, 2026-12-11

### CPY-02 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/jsonl.verify.mts (jsonl.verify.out): `a` / `1,2,3` gives {"a":"1"}; a TSV `a\tb` / `1\t2\t3` gives {"a":"1","b":"2"}; the extra cells are dropped, no notice. model.ts:156 maps over `head` only. Separate cause from CPY-01 (same function), though one rewrite of the key step fixes both
- Severity: S2 (agrees)
- Fix hint: take the widest row's width for the keys, naming extras `column N` as jsonOf does for empty ones
- Checked by: verifier A, 2026-12-11

### HID-01 verdict
- Verdict: CONFIRMED
- Proof: probes/HID/core.verify.mjs (output core.verify.out): headings `Notes`, `Notes`, `Notes 2` give page ids `notes notes-1 notes-2` but `sectionRows` keys `notes notes-2 notes-2`, so two rows share a key. The fold effect through `shutKey`/`st.starts` is read from outline.ts, not driven in a window. Same key scheme as hunt-08 IDN-04 (B95) but a different failure (collision, not drift); a B95 fix that changes the key rule may cover it, so check it then
- Severity: S2 (agrees; S3 is arguable, it needs a heading literally named "<x> 2")
- Fix hint: key rows by start offset or loop like the slugger (heading-ids.ts:39-42); test: Outline over those headings, fold the second, assert only it folds
- Checked by: verifier E, 2026-12-11

### HID-02 verdict
- Verdict: CONFIRMED
- Proof: copy-html.ts:22 `KEEP_ATTRIBUTES` = href, title, alt, colspan, rowspan, start (no `id`), and `partHtml` (export/page.ts:44) sanitises through it; the catcher's shots probe probes/HID/export.mjs (output export.out) lists page ids that the returned html lacks while every `href="#..."` stays. I did not re-drive the window; the cause is a one-line allow-list read directly
- Severity: S2 (agrees)
- Fix hint: keep `id` for Export only (not clipboard), unique per file in a bundle; test: export a file with `[x](#café-notes)` and assert the saved html has that id
- Checked by: verifier E, 2026-12-11

### HID-03 verdict
- Verdict: CONFIRMED
- Proof: probes/HID/core.verify.mjs (core.verify.out): `# A {#b}` / `# B` render ids `["b","b"]`; `# Foo`/`# Bar {#foo}`/`# Foo` render `["foo","foo","foo-1"]`; `# Hash \{#x}` renders id `x`. No doc promises authored ids stay unchecked
- Severity: S3 (agrees)
- Fix hint: heading-ids.ts:99-103, register the authored id with the slugger (`occurrences`); honour the escape; test in packages/core heading-ids tests
- Checked by: verifier E, 2026-12-11

### HID-04 verdict
- Verdict: CONFIRMED
- Proof: probes/HID/core.verify.mjs (core.verify.out): `# Forms` renders `user-content-forms`; `headingStartsById(...).get(fragmentId('#forms'))` is undefined (so does the Links panel and the click), `#setup` is found, `#Setup` is not. docs/using-marxy.md:103 promises an anchor lands on its heading as GitHub names it. Click path not driven in a window
- Severity: S2 (agrees)
- Fix hint: in `headingStartsById`/`fragmentId`, also try `user-content-<id>`, and the lowercase name; test: link `#forms` lands on `# Forms`
- Checked by: verifier E, 2026-12-11

### HID-05 verdict
- Verdict: PLAUSIBLE
- Proof: code read: doc-model.ts:337 `/^L(\d+)/` turns `#L12` into a line (and matches `#L2-cache`, no word boundary), while selection/view.ts:407-413 `landFragment` passes the fragment as a heading id and returns when none matches. Both halves are in the source as the catcher quotes. Not driven: needs a two-file window run with the Links panel and a click
- Severity: S3 (agrees)
- Fix hint: one splitter for the panel and the click; end the regex at `\d+$`; test: Links row and click for `b.md#L10` open the same place
- Checked by: verifier E, 2026-12-11

### HID-06 verdict
- Verdict: DUPLICATE of IDN-04
- Proof: IDN-04 (hunt-08-findings.md:445, tracker row B95) already says the same keys carry the fold state, so "a fold stays with the position, not the section ... after a new duplicate heading is added above". Same cause: doc-model.ts:193 key = slug plus ordinal, outline.ts:260 `shutKey`. The rename-drops-fold part is the same cause
- Severity: S3 (agrees)
- Fix hint: fix with B95's key rule
- Checked by: verifier E, 2026-12-11

### HID-07 verdict
- Verdict: CONFIRMED
- Proof: probes/HID/core.verify.mjs (core.verify.out): `# Intro {#a+b}`, `{#a/b}`, `{#a~b}` each render `<h1>` with no id, while `headingStartsById` still holds the id (`has` true), so Links draws the anchor as found and the page link has nothing to land on. The `{#a<b>c}` to `ac` part was not re-run
- Severity: S3 (agrees)
- Fix hint: heading-ids.ts:100-102, accept an authored id only if the sanitiser keeps it, else fall back to the slug; test: render + `headingStartsById` agree on ids
- Checked by: verifier E, 2026-12-11

### SAN-01 verdict
- Verdict: CONFIRMED
- Proof: probes/SAN/clean.verify.mjs (output clean.verify.out): `cleanPage` on `u\72l(https://e.test/x)` and on `image-set("https://e.test/x" 1x)` returns the css untouched with `left.images: []`, while plain `url(...)` becomes `none` and is counted. So the account line stays "nothing from the network". The frame CSP holding the request back is the catcher's shots result (html-css2.out), not re-run by me
- Severity: S3 (agrees; the second boundary holds)
- Fix hint: packages/core/src/page/clean.ts:165-186, decode CSS escapes before matching and treat `image-set(` strings and `-webkit-image-set` as urls; test in the page-clean tests
- Checked by: verifier E, 2026-12-11

### SAN-02 verdict
- Verdict: CONFIRMED
- Proof: html-page.ts:81 reads `joinPath(dirname(path), href.split(/[?#]/)[0]!)` with the raw href: no decode, no `.`/`..` collapse, then `shell.stat`; the refusal text is on the next lines. The catcher's shots probe probes/SAN/html-links.out saw four of five links refused in the browser build. The real-window `..` refusal is by reading scope/set.rs, not driven; the percent-encoded case needs no window
- Severity: S3 (agrees)
- Fix hint: route through `localLinkTarget` (link-target.ts); test: a page in a folder links `my%20file.md` and `../up.md`, both open
- Checked by: verifier E, 2026-12-11

### TXT-01 verdict
- Verdict: BY-DESIGN
- Proof: probes/TXT/all.verify.mjs (output probes/TXT/all.verify.out): `ESC[38;5;Error here` and `ESC[31 text` are well-formed CSI sequences under ECMA-48 (parameters, intermediate bytes, any @-~ final byte), so ansiRuns treats them as a terminal would; `ESC[31` with no final byte is left in the text as written. docs/file-kinds.md:171-173 says only a code "cut short" (no final byte) is kept; ansi.ts:150-157 states the same rule. A letter after an unfinished-looking code is a legal final byte, not a cut.
- Severity: S3 (agrees, cosmetic at most)
- Fix hint: none unless the owner wants stricter finals than a terminal; then a test in the ansi tests.
- Checked by: verifier B, 2026-12-11

### TXT-02 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: sniffFormat on the 54-byte windows-1252 XML gives null, the 300 KB copy gives xml; the small `{ // c }` gives null, the 300 KB one json. Cause in sniff.ts:26-30 (fatal decode when whole) and :43-48 (strict parseJson). docs/file-kinds.md:90 promises a declaration decides XML and `{ //` files sniff as JSON with comments.
- Severity: S3 (agrees)
- Fix hint: in the whole branch decode non-fatally for the declaration test and parse JSON with the comment-tolerant parser (or reuse framedJson); test: same text at 1 KB and 300 KB sniff alike.
- Checked by: verifier B, 2026-12-11

### TXT-03 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: for the same Markdown text, setsPlainReading is false in UTF-8 and true in UTF-16LE with a BOM while readingOf is null (Markdown page) for both. open.ts:687 and :714-718 use the answer to skip the sliced parse of a large file. The effect on a multi-MB UTF-16 file (a later whole parse on the main path) was not driven.
- Severity: S3 (agrees)
- Fix hint: setsPlainReading should decode through the same textOf as choose (reading/index.ts:1050 vs :1088); test with a UTF-16 case beside the UTF-8 one.
- Checked by: verifier B, 2026-12-11

### TXT-04 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: `PS C:\> dir C:\Windows\` after `PS C:\Users\i> cd C:\` is classed continuation, the blank line a continuation, and "Directory:" output only after it; the prompt is never a command of its own. Cause terminal-lines.ts:46,71-77.
- Severity: S2 (agrees)
- Fix hint: continuation by backslash only for $/# style prompts (PowerShell uses the backtick); test on a PS session with trailing-backslash paths asserting Copy commands.
- Checked by: verifier B, 2026-12-11

### TXT-05 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: a chat-completions session (assistant line with tool_calls, then role:tool result) yields a transcript with the assistant line absent and a tool node holding only the tool-output text; no name or arguments. The doc (file-kinds.md:196) names `role: tool` lines as results, so the call half of that shape is the gap; the doc does not name tool_calls, so this is a missing feature more than a regression.
- Severity: S3 (agrees)
- Fix hint: read assistant.tool_calls[].function (name, arguments) as tool blocks in jsonl-transcript.ts near :733; test with the four-line session.
- Checked by: verifier B, 2026-12-11

### TXT-06 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: logHead is null for a line with coloured time+level, coloured time, and coloured level; the same line uncoloured has a head. Cause head.ts mayOpen/anchored shapes reading the raw line. docs/file-kinds.md:166-171 says colour is drawn and codes stay in the text, implying the line keeps its role.
- Severity: S2 (agrees)
- Fix hint: strip SGR (via ansiRuns) before logHead and map offsets back, or let shapes skip leading codes; test: coloured and plain line give the same rank.
- Checked by: verifier B, 2026-12-11

### TXT-07 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: logStamp('Oct 11 22:14:15') and logStamp('10:23:45') give iso null and date null, while logHead gives them a time span; doc-model.ts:240 and lines.ts:439 push to the strip only when iso is non-null, so such logs get no strip. Docs file-kinds.md:151,158 list syslog and Serilog console as having a time, :137 says log gets the time strip. Pause and new-day display not driven.
- Severity: S3 (agrees)
- Fix hint: let the strip take clock-only stamps (ms alone) and carry a month/day for syslog; test on an auth.log excerpt.
- Checked by: verifier B, 2026-12-11

### TXT-08 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: logHead is null for `::1 - - [...] 502` and the `::ffff:` form, a head for the same line with 127.0.0.1. head.ts:72-74 mayOpen rejects a leading colon.
- Severity: S2 (agrees)
- Fix hint: allow `:` as an opening byte when followed by `:` (or a hex/IPv6 start) in mayOpen; test with ::1 and ::ffff access lines.
- Checked by: verifier B, 2026-12-11

### TXT-09 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: `{\r // c\r "a": 1\r}\r` as tsconfig.json reads `written` with failed {"line":5,"why":"expected a string"}; the LF version reads as a tree. Cause tree-jsonc.ts:31-33 (comment ends only at \n).
- Severity: S3 (agrees)
- Fix hint: end a // comment at \r (and U+2028/9 for JSON5); test with the CR-only file.
- Checked by: verifier B, 2026-12-11

### TXT-10 verdict
- Verdict: CONFIRMED
- Proof: probes/TXT/all.verify.mjs: `a\tb\n1\t"x\ny"\n2\tz\n` reads as rows ["1","\"x"], ["y\""], ["2","z"]. docs/file-kinds.md:190 says a field with a line break is one row (for CSV, TSV); delimited.ts:24 says TSV has no quoting by design, and no doc says so. A doc-versus-code gap; either side may change.
- Severity: S3 (agrees)
- Fix hint: either say in the Table row that TSV is unquoted, or read quoted fields in TSV when a field opens with a quote and closes before a tab or line end.
- Checked by: verifier B, 2026-12-11

### PAG-01 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts (output core.verify.out): `Total: $3 and $4.` renders `<p>Total: <code class="marxy-math">3 and </code>4.</p>`; `costs $100 or $200` the same. No doc says single-dollar maths is meant for prices
- Severity: S2 (agrees)
- Fix hint: turn single-dollar inline maths off, or apply the pandoc rule (no digit right after the closing `$`, no space after the opening one) in packages/core/src/parse/math-syntax.ts; test: render `$3 and $4` and assert the text is unchanged
- Checked by: verifier C, 2026-12-11

### PAG-02 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: `x[^a] y[^a]` gives two `<sup id="marxy-fnref-1">`; the unused `[^z]` is listed as `<li id="marxy-fn-2">` with back link `#marxy-fnref-2`, which has no target
- Severity: S3 (agrees)
- Fix hint: suffix the id per citation (`fnref-1-2`) and link the back link to the first; drop or unlink uncited definitions in render-html.ts
- Checked by: verifier C, 2026-12-11

### PAG-03 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: `The fence says `sh`, and line 2 begin with a prompt.` and `Line 2 begin with a prompt, and output follows.`; the plural case reads right. Cause is in parts.ts (now lines 206 and 215, not 170); the existing test only checks the plural
- Severity: S3 (agrees)
- Fix hint: choose "begin"/"begins" by count in the two reasons in parts.ts; add a one-line case to parts.test.ts
- Checked by: verifier C, 2026-12-11

### PAG-04 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/html.verify.mts (html.verify.out): htmlBlock output is a bare text node between two `<p data-marxy-s>`; probes/PAG/html.verify.mjs (html.verify.out, shots run): cursor on the list, `v` leaves "one two rawhidden html"; lens.ts topUnits skips children with no range, render-html.ts:196 returns node.value bare
- Severity: S2 (agrees)
- Fix hint: wrap the sanitised block in an element carrying data-marxy-s/-e (a div or p) in render-html.ts; test: j/k reach it and v hides it
- Checked by: verifier C, 2026-12-11

### PAG-05 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: `<details><summary>raw</summary>hidden</details>` -> `rawhidden`; `<div>a</div><div>b</div>` -> `ab`; `<center>Hello</center>` -> bare `Hello`, no block wrapper
- Severity: S3 (agrees)
- Fix hint: share the wrapper fix with PAG-04; keep a separator when the sanitiser drops a block element
- Checked by: verifier C, 2026-12-11

### PAG-06 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: `date: null` -> byline dd "null" (published left as a plain row); `date: 2026-09-14 # when` -> byline dd `2026-09-14 # when`, not set in words
- Severity: S3 (agrees)
- Fix hint: in frontmatter.ts strip a trailing ` #` comment and treat null/~/empty as absent before choosing the byline keys
- Checked by: verifier C, 2026-12-11

### PAG-07 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/notice.verify.mjs (notice.verify.out, shots run): with a `<div>` plus a remote and an http image the notice is "2 images from e.test were not loaded." with Dismiss only; the same page with details/summary gets "...HTML was simplified (details, summary). 1 image over plain http is never loaded." and "Show this document's HTML". Cause: trust-copy.ts hasStructureHtml omits div while htmlGrantWouldChange includes it
- Severity: S3 (agrees)
- Fix hint: add `div` to hasStructureHtml in htmlGrantWouldChangeForNotice; test: notice text for a div + image page offers the grant
- Checked by: verifier C, 2026-12-11

### PAG-08 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: `"'nested' quote"` -> “’nested’ quote”; `—"y"` -> —”y”; `'90s` -> ‘90s; `3"x5"` -> 3”x5”. No doc promises otherwise
- Severity: S3 (agrees)
- Fix hint: typography.ts isOpeningContext should treat an opening quote and dashes as opening; special-case apostrophe before digits and known elisions
- Checked by: verifier C, 2026-12-11

### PAG-09 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: revealMarks gives no marks for `$x^2$`, `[^1]` and its definition, or `  `/`\` hard breaks; for `> [!NOTE]` only `> `, never the `[!NOTE]` line. The doc says X shows a part with its markup put back (using-marxy.md:94); only tables are excluded on purpose
- Severity: S3 (agrees)
- Fix hint: add math, footnoteReference/Definition, break and the alert marker to reveal-marks.ts; test that the revealed text equals the file's bytes for the part
- Checked by: verifier C, 2026-12-11

### PAG-10 verdict
- Verdict: CONFIRMED
- Proof: probes/PAG/core.verify.mts: a bare fence of `@@ at` and one with `text`/`--- t`/`+++ u` both guess `patch` ("It holds diff headers."). The JSON half is BY-DESIGN: docs/file-kinds.md:92 says JSON with trailing commas reads as JSON with comments, so `{"a":1,}` as data is meant
- Severity: S3 (agrees)
- Fix hint: looksLikePatch in parts.ts should need a real hunk header (`@@ -a,b +c,d @@`) or a `diff --git` line
- Checked by: verifier C, 2026-12-11

### VRB-01 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; front matter + body, Alt+Up gives "body text\n\n---\ntitle: q\n---\n". No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: part-edits.ts movePart/removePart/trade write the splice without re-parsing; check the result keeps the same block types and counts (as outline.ts does) and refuse otherwise, test: plant the input, press the key, assert the reparsed block types are unchanged, or exclude a frontmatter sibling from byteSiblings for moves
- Checked by: verifier D, 2026-12-11

### VRB-02 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; "alpha\n> beta\n\ntail" Alt+Down gives "> beta\nalpha\n\ntail" (alpha now a lazy line of the quote). No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: part-edits.ts movePart/removePart/trade write the splice without re-parsing; check the result keeps the same block types and counts (as outline.ts does) and refuse otherwise, test: plant the input, press the key, assert the reparsed block types are unchanged
- Checked by: verifier D, 2026-12-11

### VRB-03 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; "9. a/10. b" with nested lists, Alt+Down gives "10. a\n   - x", nested list left at 3 spaces under a 4-wide marker. No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: re-indent continuation bytes by the digit-width change in trade, or refuse; part-edits.ts movePart/removePart/trade write the splice without re-parsing; check the result keeps the same block types and counts (as outline.ts does) and refuse otherwise, test: plant the input, press the key, assert the reparsed block types are unchanged
- Checked by: verifier D, 2026-12-11

### VRB-04 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; d on header cell h gives "| i |\n|---|---|\n| 1 | 2 |" (verbs offered on tableCell). No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: do not offer change verbs on tableCell, or refuse in hasPart/changeable
- Checked by: verifier D, 2026-12-11

### VRB-05 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; d on the list gives "para\nlazy\n\ntail"; d on thematicBreak gives "foo\nbar". No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: removePart should leave a blank line when the neighbours would merge; part-edits.ts movePart/removePart/trade write the splice without re-parsing; check the result keeps the same block types and counts (as outline.ts does) and refuse otherwise, test: plant the input, press the key, assert the reparsed block types are unchanged
- Checked by: verifier D, 2026-12-11

### VRB-06 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; task item para Alt+Up gives "- para in item\n\n  [x] t2" (checked box lost). No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: part-edits.ts movePart/removePart/trade write the splice without re-parsing; check the result keeps the same block types and counts (as outline.ts does) and refuse otherwise, test: plant the input, press the key, assert the reparsed block types are unchanged
- Checked by: verifier D, 2026-12-11

### VRB-07 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; quote with one paragraph, d gives "> \n\ntail" (empty quote left); the doubled blank-line part was not separately driven, the catcher fuzz.out shows it. No todo row, known file or other finding covers it; no doc promises it
- Severity: S3 (agrees)
- Fix hint: when the part is alone in a quote or item, remove the holder
- Checked by: verifier D, 2026-12-11

### VRB-08 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; click on h2 A1: d gives "...a text\n\nx\n\n## A2" (only the heading line), Alt+Down gives "x\n\n## A1"; after g g ] (section:heading) d removes heading and x. docs/using-marxy.md:88-89 says a heading stands for its section. No todo row, known file or other finding covers it; no doc promises it
- Severity: S2 (agrees)
- Fix hint: changes.ts:101 and :202 test sel.kind === 'section'; treat a node heading the same way (route through sectionRange/outline)
- Checked by: verifier D, 2026-12-11

### VRB-09 verdict
- Verdict: CONFIRMED
- Proof: probes/VRB/all.verify.mjs (output probes/VRB/all.verify.out), own inputs, fresh page per case; 2.b+Shift+J, Alt+Down gives "1. a\n2. d\n4. b\n3. c"; d on first of 3,4,5 gives "3. b\n5. c". No todo row, known file or other finding covers it; no doc promises it
- Severity: S3 (agrees)
- Fix hint: pass digits for every item of the run in trade and removePart, not only the first
- Checked by: verifier D, 2026-12-11

### IDX-01 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/idx.verify.mjs (output idx.verify.out): `kindQuery('ragged pdfs')` is null for pdfs, csvs, zips, jsons, yamls, docxs, markdowns, mds, audios, mails, sqlites; images, fonts, notebooks, archives work. docs/using-marxy.md:134 lists these words "with their plurals"
- Severity: S3 (agrees)
- Fix hint: kindQuery should fall back to the word without a trailing `s` (as answersKinds already does) when WORDS lacks it; test: `ragged pdfs` narrows as `ragged pdf` does
- Checked by: verifier G, 2026-12-11

### IDX-02 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/cap.verify.mjs (cap.verify.out): a scope of 60,000 files gives the shell 20,000 paths and the notice "Searched the first 20,000 files in scope"; docs/using-marxy.md:146 says a search stops early after "100,000 files", which the Line can never reach. The notice does say it, so the harm is a wrong doc number and a narrower scope than the index
- Severity: S3 (agrees; nearer S4)
- Fix hint: either raise CONTENT_FILE_CAP to the scope cap or correct the doc and drop Rust's unreachable Stop::Files path from the sentence
- Checked by: verifier G, 2026-12-11

### IDX-03 verdict
- Verdict: BY-DESIGN
- Proof: docs/file-kinds.md:69 lists the credential names exactly (`.env*`, `.npmrc`, `.netrc`, `.pgpass`, `.pypirc`, `.envrc`, `.git-credentials`, `*.pem/.crt/.cer/.der/.key/.ppk`, SSH `id_*`, `.aws/credentials`), and `isSecretName` matches that list line for line. probes/IDX/idx.verify.out shows the claimed names (`.docker/config.json`, `.yarnrc.yml`, `.htpasswd`, `.s3cfg`, `.boto`, `.my.cnf`, `.dockercfg`, `.asc`, `.vault_pass`) are searchable, so the observation is true; it is a list that could grow, not code departing from its doc. "and the like" in using-marxy.md:146 defers to that list
- Severity: S4 hardening (was S3)
- Fix hint: if wanted, add names to SECRET_NAMES in kind/registry.ts and to file-kinds.md:69 together
- Checked by: verifier G, 2026-12-11

### IDX-04 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/idx.verify.mjs (idx.verify.out): `headingsFromMarkdown` returns [] for a setext file (`Release notes` / `=====`, `Bugs` / `----`) and for `> # Quoted` / `- ## In a list`; the catcher's headings.out shows the parser reads them as headings. entry.ts:72 says "ATX headings only" on purpose, but docs/using-marxy.md:142 says only "title and headings"; no doc states the limit
- Severity: S3 (agrees)
- Fix hint: either add setext and container-nested ATX to the line scan, or state the limit in using-marxy.md; test: index of a setext file has its h1/h2
- Checked by: verifier G, 2026-12-11

### IDX-05 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/idx.verify.mjs: for `- ```\n  # in fence in list\n  ```\n# real\n` the index gives only [1:in fence in list] and no `real`; a second case `1. ```sh\n   # c\n   ```\n\n## after\n` gives [1:c] and loses `## after`. fenceMarker(line) in entry.ts:105 is tried on the whole line only, so a fence opened after a list marker never opens
- Severity: S3 (agrees)
- Fix hint: strip a list or quote prefix before fenceMarker, or track container indent; test with both inputs
- Checked by: verifier G, 2026-12-11

### IDX-06 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/idx.verify.mjs: rules `Notes.md` and `SecretDir/` give isIgnored true only for the exact-case paths (`notes.md`, `secretdir/x.md` false). The catcher's ignorecase.out compares against real git on this Windows machine: git lists [ok.md], collectFiles lists notes.md and secretdir/x.md as well. ignore.ts:103 builds the RegExp with no `i` flag. Not run on macOS (cause is platform-independent; git's default there is the same)
- Severity: S3 (agrees)
- Fix hint: compile with the `i` flag when the volume is case-insensitive (Windows, macOS), as isDeniedName already folds ASCII case; test: the two names above are left out
- Checked by: verifier G, 2026-12-11

### IDX-07 verdict
- Verdict: CONFIRMED
- Proof: probes/IDX/dot.verify.mjs (dot.verify.out) on the demo fixture: fixtures/demo/plans/.versions/*.md holds "Upgrade the primary in place"; the Line's `#` finds it ("2 matches in 2 files", row DEMO/PLANS/.VERSIONS/...), the Search panel over the same place says "1 match in 1 file" (pg16-plan-tldr.diff only) with no note. Cause is `inDot` at left/panels/search.ts:126, applied at :138 and :143; no doc mentions it
- Severity: S3 (agrees)
- Fix hint: drop inDot (the index already applies deny and ignore rules) or say it in the note and using-marxy.md; test: panel and `#` return the same files for a dot-folder file
- Checked by: verifier G, 2026-12-11

### LOC-01 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/core.verify.mjs (output core.verify.out), my own TOML and YAML: LF and CRLF read as trees, CR-only fails "line 1"; a TOML broken on line 4 is blamed on line 1 with CR (line 4 with LF/CRLF). Cause at packages/core/src/reading/tree.ts:206 (`text.split('\n')`) and :454, :494 (`indexOf('\n')`). file-kinds.md:204 says a line ends at CRLF, a CR alone or an LF. Related but a different site from TXT-09 (tree-jsonc.ts)
- Severity: S3 (agrees)
- Fix hint: cut lines at the shared LINE_BREAK in tree.ts (toml and yaml readers); test: readingOf on CR-only toml/yaml gives a tree, and a bad line 3 reports 3
- Checked by: verifier H, 2026-12-11

### LOC-02 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/all.verify.mjs (all.verify.out), my own file `a LF b CR c CRLF d LF e LF`: Source's lines are a, "b CR c", d, e; typing :3 lands "Ln 2, Col 3", :4 "Ln 3", :5 "Ln 4", so every number after the lone CR is one line off. Cause line/refs.ts:80 lineStarts ends a line at a lone CR; Source (frame-facts.ts:27) does not
- Severity: S3 (agrees)
- Fix hint: in a Mixed file count lines as Source does (one `lineStarts` owner shared by refs.ts, selection/cursor.ts, doc-model.ts); test: :N in a mixed file lands on Source's Ln N
- Checked by: verifier H, 2026-12-11

### LOC-03 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/all.verify.mjs (all.verify.out), my own UTF-16 BE file of 30 bytes: the bar says "14 bytes" (the catcher's LE and Shift_JIS files showed the same); after 2 typed characters "16 bytes". frame.ts:149 uses buffer.bytes.length, not fileBytesOf
- Severity: S3 (agrees)
- Fix hint: size from the file's encoded size (fileBytesOf plus delta in file units); browser test on a UTF-16 and a Shift_JIS file
- Checked by: verifier H, 2026-12-11

### LOC-04 verdict
- Verdict: DUPLICATE of UND-02
- Proof: probes/LOC/all.verify.mjs (all.verify.out) does reproduce it (UTF-16 BE, "QQ" typed at the top, caret at end reads "byte 30" where 34 is right), but the cause is UND-02's: frame.ts:231 passes the unedited buffer.bytes with an offset of the edited text to fileOffset (encoding.ts:333, byte-map.ts fileOffsetOf), capped at the old fileBytes. LOC-04 shows hunt-08's remark "UTF-16 (units) not affected" is wrong; one fix (give fileOffset the current text, or rebuild the map on edit) covers both
- Severity: S3 (agrees)
- Fix hint: same as UND-02; extend its test to a UTF-16 file
- Checked by: verifier H, 2026-12-11

### LOC-05 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/core.verify.mjs (core.verify.out): the same three-record JSON Lines reads `records` with LF and CRLF, `written` with CR only. Cause is a separate site from LOC-01 (rows.ts recordRows / index.ts recordsReading cut at LF)
- Severity: S3 (agrees)
- Fix hint: row indexing in rows.ts should treat a lone CR as a line end; test as above for .jsonl
- Checked by: verifier H, 2026-12-11

### LOC-06 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/all.verify.mjs (all.verify.out), my own line "emoji x ZWSP z": the rail mark says "U+200B ... at 1:4", the bar with the caret right before it says "Col 3". frame.ts:280 `lineColumn` counts UTF-16 units; readCaret counts characters
- Severity: S3 (agrees)
- Fix hint: have lineColumn count a surrogate pair once, the way readCaret does (one helper)
- Checked by: verifier H, 2026-12-11

### LOC-07 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/core.verify.mjs (core.verify.out): firstNotUtf8 on `a CR b CR E9 x` gives line 1, column 5 (Source: line 3, column 1); on `é é €` then E9 gives column 8 (bytes, Source counts 4). Cause decode.ts:111-121. The sentence shown in the window was not drawn (frame/encoding.ts:141 by reading)
- Severity: S3 (agrees)
- Fix hint: count lines at CRLF/CR/LF and the column in characters; unit test in decode tests
- Checked by: verifier H, 2026-12-11

### LOC-08 verdict
- Verdict: CONFIRMED
- Proof: probes/LOC/all.verify.mjs (all.verify.out), my own CRLF five-line file, Source, Mod+K, `:2-4`, Enter: the bar reads "Ln 2, Col 1 · byte 4" and no selection fact. go.ts:87-95 landAt calls jumpToSource(byte) and drops `length` in Source
- Severity: S3 (agrees)
- Fix hint: give jumpToSource a length (select from line start to end of the range); browser test checking the bar's selection count
- Checked by: verifier H, 2026-12-11

### TRF-01 verdict
- Verdict: CONFIRMED
- Proof: probes/TRF/core.verify.mjs (output core.verify.out), my own inputs through the core registry: `Let $x + y$ be a "sum" -- ok` Uppercase gives `LET $X + Y$ ...`; Smart punctuation on `$a -- "b"$` gives `$a—“b”$`; Remove bold on `$**a**$` gives `$a$`. Display `$$` blocks stay intact. docs/using-marxy.md:389 says code, maths and front matter are left alone; prose.ts:94 `protectedSpans` lists only codeBlock, mathBlock, frontmatter and `CODE_SPAN` only backticks
- Severity: S2 (agrees)
- Fix hint: make `mapInline` step around inline maths (the parser's mathInline spans) as it does code spans; test: each outsideCode transform over a file with `$x$` returns the maths bytes unchanged
- Checked by: verifier F, 2026-12-11

### TRF-02 verdict
- Verdict: CONFIRMED
- Proof: probes/TRF/core.verify.mjs (core.verify.out): on `a\r\nb\r\n\r\n\r\n\r\nc\n- x\n- y\n- x\n`, collapse-blank gives every ending CRLF (the LF lines `c`, `- x`... changed) and unwrap does the same; registry.ts:64-70 rewrites with the first ending whenever the line count moves. Narrower than the catcher says: `dedupe` is `raw` and keeps each line's own ending (the mixed dedupe output keeps LF on the lines it kept), so "Remove duplicate lines" is not affected on this commit. docs/using-marxy.md:389 says transforms keep line endings
- Severity: S3 (was S2): only mixed-ending files, and the row's count shows the lines that changed
- Fix hint: in the else branch, map line endings back by line (diff the LF text) instead of one ending for all; test: collapse-blank over a mixed file leaves untouched lines' bytes
- Checked by: verifier F, 2026-12-11

### TRF-03 verdict
- Verdict: CONFIRMED
- Proof: probes/TRF/sel.verify.mjs (output sel.verify.out), driven in the real Source editor of a planted .md: selected the two code lines inside a ```js fence, Control+/, Transform: Smart punctuation. The sheet's Before is `say("a" -- b);` / `x = "q"...` and After is `say(“a”—b);` / `x = “q”…` (25 to 20 characters); Uppercase is offered on the same selection the same way. commands/transform.ts:146-148 hands the sheet `sliceString(from, to)` only, so the parse sees no fence. docs/using-marxy.md:389 promises code is left alone
- Severity: S2 (agrees)
- Fix hint: give `sourceTarget` the fence/front-matter context (protected ranges of the whole document intersected with the selection) or refuse/skip when the selection lies wholly inside a protected span; test: select inside a fence, run Smart punctuation, After equals Before
- Checked by: verifier F, 2026-12-11

### TRF-04 verdict
- Verdict: CONFIRMED
- Proof: probes/TRF/model.verify.mjs (model.verify.out), my own 8-line colour list: LF and CRLF give "Remove duplicate lines" c 3, d -3, marks [2,4,5]; the CR-only copy gives c 1, d -3, marks [0]. `measure` and `changedOld` (transforms-model.ts:73-110) fall to `unifiedDiff`, which splits on LF only. Model level (the calls the panel makes), panel not driven
- Severity: S3 (agrees)
- Fix hint: diff the LF copy (or the pieces) for the count and the marks; test: the same list with CR endings gives the LF numbers
- Checked by: verifier F, 2026-12-11

### TRF-05 verdict
- Verdict: CONFIRMED
- Proof: probes/TRF/model.verify.mjs (model.verify.out): `txItem('tabs-to-spaces').fx` on `﻿\tx\n\tx\n` gives line 1 three spaces, line 2 four; `﻿ab\tx` gives one space where `ab\tx` gives two. `untab` (transforms-model.ts:195-200) counts the U+FEFF in `out.length`; the panel's text keeps the mark (panels/transforms.ts:62 decodes with ignoreBOM)
- Severity: S2 (agrees)
- Fix hint: set the mark aside on line 0 as `removingInvisible` does (:410); test: BOM file, both tabs become four spaces
- Checked by: verifier F, 2026-12-11

### TRF-06 verdict
- Verdict: PLAUSIBLE
- Proof: code reading, commands/transform.ts:300-302 on this commit: `if (target.eol === '\r\n') ... else if (target.eol === null && ...)`; for a CR file `sourceTarget` sets `eol: '\r'` (:155) so neither branch runs and the program's `\n` output goes to `openCommandSheet` as it is; the input was sent with CR (:288). Not driven: the memory shell has no `runCommand`, so the browser build refuses ("app only"). Would be driven by check:tauri-style real window with a [[command]] on a CR .txt (not run: forbidden here)
- Severity: S3 (agrees)
- Fix hint: add a `target.eol === '\r'` branch mapping `\r?\n` to `\r`; test: a stub shell runCommand printing LF over a CR document
- Checked by: verifier F, 2026-12-11

### WRD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/WRD/words.verify.mjs (words.verify.out): `mediaLine` gives "h264, 320 × 240, 1 frames a second"; with an average rate of 0.4, "about 0 frames a second"; `cannotPlayWords` (media.ts:212, a third place the catcher did not name) says "1 frames a second" too. The Media card row (:165-166) has the same ternary, not driven
- Severity: S3 (agrees)
- Fix hint: one `framesWords(rate, average)` for the three places, singular at exactly 1 and "under one frame a second" below it; test over rates 0.4, 1, 24
- Checked by: verifier F, 2026-12-11

### WRD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/WRD/words.verify.mjs (words.verify.out): my own TIFF with ExposureTime 3/5, 2/3, 4/5 through `readExif` reads "1/2 s", "1/2 s", "1/1 s"; 1/125 and 1/2 read correctly. image-facts.ts:161 rounds 1/et for every et < 1
- Severity: S2 (was S2; a wrong photo fact, but display only, S3 is also defensible)
- Fix hint: print 1/n only when 1/et is close to a whole number, else the decimal (`trimNumber(et)`); test: 0.6, 0.8, 1/125
- Checked by: verifier F, 2026-12-11

### WRD-03 verdict
- Verdict: CONFIRMED
- Proof: probes/WRD/words.verify.mjs (words.verify.out): left `sizeWords` and frame `sizeWords` both print "1024 KB" for 1,048,575 bytes (and 1.0 MB at 1,048,576); the range starts where KB rounds to 1024, from about 1,048,064 bytes, not 1,047,552 (1,047,552 reads "1023 KB"). Same cause as B104 (hunt-08 VWR-06, bytes.ts and archive.ts) but a different code copy, so not a duplicate: the two copies here should go through the same owner when B104 is repaired
- Severity: S3 (agrees)
- Fix hint: one size helper that promotes the unit after rounding, used by all four copies; test over 1023.5 KB to 1 MB
- Checked by: verifier F, 2026-12-11

### WRD-04 verdict
- Verdict: CONFIRMED
- Proof: probes/WRD/book-size.verify.mjs (book-size.verify.out), `readEpub` on a synthetic EPUB: a chapter of 16.4 MiB reads "is 16 MB unpacked, over the 16 MB a chapter is read up to"; 130 MiB total reads "unpack to 130 MB, more than the 128 MB" (fine), and any total between 128 and 128.5 MiB reads equal. Cause book/index.ts:127 and :194 (`Math.round` on the size)
- Severity: S3 (agrees)
- Fix hint: use `Math.ceil` or one decimal for the size; test: 16 MiB + 1 byte
- Checked by: verifier F, 2026-12-11

### SCL-01 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs (output scl.verify.out, "S1" lines): after click + Mod+A on the docx, eml and even the Markdown plan, window.getSelection() holds the rail ("Aa", "Places", "by name ▾", "26 prose..."); on the viewers Marxy writes nothing itself (viewers.out: marxy writes 0), so the browser copy takes the whole body. No Marxy select-all exists (grep of src: only selectsAll for a Markdown article, copy-text.ts:86). The Markdown page is clean only because its copy path rebuilds from the article. Headless Chromium, memory shell; real window not driven. No doc promises this for these kinds (using-marxy.md:273 speaks of long pages being drawn), so not by-design.
- Severity: S2 (agrees)
- Fix hint: scope Mod+A in a viewer pane to the viewer's own content (a select-all command that selects the page's node), with a browser test per kind that copies and checks no rail text.
- Checked by: verifier I, 2026-12-11

### SCL-02 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs (scl.verify.out, "S2" lines): "October" on the xlsx page and "notice" on the HTML page, both read off the page, answer "0 of 0"; the docx control "harbour" answers "1 of 3". docs/using-marxy.md:372-376 describes find for Markdown, PDF and passes and says nothing that exempts these pages. Matches catcher's zero.out.
- Severity: S3 (agrees)
- Fix hint: give sheet, mail, html-page, sqlite and archive viewers a `find` (viewers/types.ts:67), or have find/view.ts:362 say the page cannot be searched instead of "0 of 0".
- Checked by: verifier I, 2026-12-11

### SCL-03 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs ("S3" lines), CSV of 14 columns x 40 rows with one 30-wide row at different positions: row 2 says "19 more columns", rows 20 and 35 say "3 more columns" though scrollWidth is 2321 vs 1026 for no ragged row. So only the first four rows count; the cut at columnsOf's break (wide-tables.ts) is the cause. Same mechanism as catcher's wide.out.
- Severity: S3 (agrees)
- Fix hint: columnsOf (render/wide-tables.ts:62-69) should use the widest row the reading knows (a count kept by the reading's row scan) not the first four; test: ragged row 20 gives the same count as row 2.
- Checked by: verifier I, 2026-12-11

### SCL-04 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs ("S456 a.csv"): 5,000-row CSV, click, Mod+A, Mod+C writes 1734 chars holding 60 of 5000 "zeta", starting with the page note; cells and rows glued ("58name58note 58 zeta59name..."). Not covered by todo L33 (find/copy over Markdown model) nor by the known hunt-08 list as far as searched; docs/using-marxy.md:273 promises the whole document for long pages still drawn.
- Severity: S2 (agrees)
- Fix hint: a select-all in a windowed reading should produce the file's rows from its bytes (as Copy as markdown does); test: 5,000-row CSV, Mod+A Mod+C, clipboard has 5,000 rows.
- Checked by: verifier I, 2026-12-11

### SCL-05 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs ("S456 c.txt"): a three-line .txt copies "Plain textEvery line is shown as the file writes it, numbered...1line one2line two3line three": card note first, line numbers spliced in, no breaks between lines. Same as catcher's cp7.out on tide-table.txt.
- Severity: S2 (agrees)
- Fix hint: textFromFragment (selection/copy-text.ts:141) joins text nodes with no block breaks and does not skip the note card or gutter numbers; give lines pages the code-run treatment (source bytes) or skip display-only classes and break at line elements. SCL-05 and SCL-06 share this cause; one repair.
- Checked by: verifier I, 2026-12-11

### SCL-06 verdict
- Verdict: CONFIRMED
- Proof: probes/SCL/scl.verify.mjs ("S456 b.csv"): a 2-row CSV "a,b / 1,2 / 3,4" copies 560 chars starting with the page's note and ending "...never the file.ab1234" (no tabs or newlines between cells). cp8.out shows the YAML tree glyphs and notebook note the same way. Same cause as SCL-05 (textFromFragment); distinct page kinds, so kept separate.
- Severity: S2 (agrees)
- Fix hint: as SCL-05; the test copies a short CSV and expects the rows tab-separated, one per line, with no note text.
- Checked by: verifier I, 2026-12-11
