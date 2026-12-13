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

### LNC-01 verdict
- Verdict: CONFIRMED
- Proof: probes/LNC/lines.verify.mjs (lines.verify.out) on my own file (fence on line 3): LF [[3,5]], CR-only [[1,1]], mixed (CRLF, CR, CR, LF) [[2,3]]. parts.ts:239-243 counts 0x0a only; the screens (metadata.ts:383, read-part.ts:68, guess.ts:70) read firstLine/lastLine from it, not driven in a window. No doc makes LF-only counting intended (Source counts CR as a line end)
- Severity: S3 (agrees)
- Fix hint: share the CR-aware line counter of doc-model.ts `lineStartsOf` in core; unit test in packages/core over CR and mixed text
- Checked by: verifier J, 2026-12-11

### LNC-02 verdict
- Verdict: CONFIRMED
- Proof: probes/LNC/lines.verify.mjs (lines.verify.out): `searchContent` on a CR-only file gives line 1 with preview "one two see target here four" (whole file); a mixed file (CR, CRLF, LF) whose match is on line 4 gives line 3; the LF file is right. Links panel click not driven; the Rust twin (search.rs) was read, not run
- Severity: S3 (agrees)
- Fix hint: content-search.ts:141-148,254 and search.rs treat CR (not followed by LF) as a line end; core test over CR-only and mixed text, then the Rust test
- Checked by: verifier J, 2026-12-11

### LNC-03 verdict
- Verdict: CONFIRMED
- Proof: probes/LNC/lines.verify.mjs (lines.verify.out): the same three log lines give counts [0,2,0,1] with LF and CRLF, [0,1,0,0] with lone CR. The Outline reaches it for a small log: doc-model.ts:273 `logShapeFor` calls `logShapeOf` unless the log is read as big-file lines. The CRLF time-strip drift claim (offset steps by length+1) is read from doc-model.ts:235-246, not driven
- Severity: S3 (agrees)
- Fix hint: split on /\r\n|\r|\n/ in summariseLog and logShapeOf with real offsets; test with a CR-only log
- Checked by: verifier J, 2026-12-11

### LNC-04 verdict
- Verdict: PLAUSIBLE
- Proof: probes/LNC/lines.verify.mjs (lines.verify.out) runs the two helpers' steps verbatim (cards/index.ts:109-119 `startsOf`, compare.ts:124-128 `sizeWords`): five lines joined by LF give 5 and 5, by lone CR give 1 and 1. Copied, not the real functions (both are module-private), and the card and Compare card not driven in a window, so the screen words are inferred
- Severity: S3 (agrees)
- Fix hint: use the CR-aware lineStartsOf (doc-model.ts:30) in both; export a shared counter
- Checked by: verifier J, 2026-12-11

### LEG-01 verdict
- Verdict: CONFIRMED
- Proof: probes/LEG/leg14.verify.mjs with my own files (output probes/LEG/leg14.verify.out): UTF-8 control gets title "Ostrich ledger" and 2 headings; the UTF-16BE twin gets the file name as title and 0 headings; a Latin-1 file gets title "Caf� r�sum� vellum" and headings "D�j� heading". Matches the catcher's p5 for LE and Shift_JIS
- Severity: S2 (agrees)
- Fix hint: decode the head with the shell's encoding detection (as `decode_text` / document/encoding.ts does) before `headingsFromMarkdown` in index/walk.ts:146 and service.ts:723; test: plant a UTF-16 and a Latin-1 .md, index, assert title and headings
- Checked by: verifier K, 2026-12-11

### LEG-02 verdict
- Verdict: CONFIRMED
- Proof: probes/LEG/leg14.verify.mjs (output probes/LEG/leg14.verify.out) with a different file than the catcher's: an open Latin-1 file of 60 bytes (`...43,97,102,233...`) exported "as written" is 65 bytes (`...195,169...`, UTF-8). The catcher's probes/LEG/p7.out shows the same for UTF-16LE (158 to 78 bytes, BOM gone). The zip path (diskOf -> snap.buffer.bytes) was not driven, only read
- Severity: S2 (agrees)
- Fix hint: export.ts:312 and diskOf :200 should take the file's real bytes (heldEncoding(path).raw) or re-encode; test: open a Latin-1 file, export as written, compare bytes with the file
- Checked by: verifier K, 2026-12-11

### LEG-03 verdict
- Verdict: BY-DESIGN
- Proof: docs/desktop-shell.md:290 (Content search): "Literal, byte for byte ... there is no regular expression and no decoding, so a UTF-16 file (its NULs mark it binary) is skipped and a legacy code page matches on its bytes." The panel (search.ts:179-190) does exactly that, so the misses are the documented limit. Residual (not the finding's claim): the result gives no note that files were skipped, and a file found only when open is the open-versus-closed inconsistency the doc does not mention
- Severity: S3 (was S2)
- Fix hint: if wanted, a separate row: search decoded text of non-UTF-8 files, or say "N files skipped" in the result head
- Checked by: verifier K, 2026-12-11

### LEG-04 verdict
- Verdict: CONFIRMED
- Proof: probes/LEG/leg04.verify.mjs (output probes/LEG/leg04.verify.out): Ctrl+K "be16" (UTF-16BE+BOM twin of a UTF-8 control) lists "be16.md Article 136 B" and the preview column says "Not text, so there is nothing to show". Shift_JIS mojibake: catcher's pictures only (probes/LEG/out10), same cause as LEG-01 for the title
- Severity: S3 (agrees)
- Fix hint: decode headOf's bytes through the shell's encoding detection before filePreview (palette/view.ts:1461)
- Checked by: verifier K, 2026-12-11

### LEG-05 verdict
- Verdict: PLAUSIBLE
- Proof: probes/LEG/leg14.verify.out ("LEG-05 raw head decode"): the shell's readHead on a UTF-16BE file gives FE FF 00 23 ..., and `new TextDecoder().decode` of it (the last step of textThroughLine, peek-read.ts:48) gives `��\u0000#\u0000 \u0000O...`; catcher's probes/LEG/peek.out runs the function itself. links.ts:65 passes that text straight to the peek. The panel's `p` key was not driven (as the catcher also could not); what would drive it is a real-window or a shots scenario that focuses a Links place row and presses p
- Severity: S3 (agrees)
- Fix hint: peek-read.ts should decode through the shell's encoding detection; also counts lines on raw bytes (10/13) which are wrong for UTF-16
- Checked by: verifier K, 2026-12-11

### LEG-06 verdict
- Verdict: CONFIRMED
- Proof: probes/LEG/leg06.verify.mjs (output probes/LEG/leg06.verify.out): three files ticked in Places (state `sel` set, then Export with what ticked, as One Markdown file, Save), none open: the UTF-8 file comes out right, the UTF-16LE one as `��#\u0000 \u0000S\u0000i...` and the Shift_JIS one as `# ���{�� notes`. md1 (export.ts:352) confirmed; pages, notes and `pointedFrom` were not driven, only read (they share diskOf and a UTF-8 decode); ticking was set in the panel's state, not by Space
- Severity: S2 (agrees)
- Fix hint: one helper that gives a path's text as the reader sees it (store text, else decode the closed file with the shell's detection) used by md1, pageHtmlOf, notesFeedOf, bundleFiles and pointedFrom; related to CMP-01 (same cause in compare.ts), different code
- Checked by: verifier K, 2026-12-11

### CMP-01 verdict
- Verdict: CONFIRMED
- Proof: probes/CMP/enc.verify.mjs (enc.verify.out), the other direction from the catcher's: open the UTF-16 tide-notes, Ctrl+K `~harbourmaster` (the closed Windows-1252 file): its − lines read `HARBOUR MASTER'S OFFICE � NOTE...` and `�All vessels...` (dash and curly quotes become U+FFFD) while the open UTF-16 side reads right. compare.ts:145-149 `bytesOf` returns the store's decoded bytes for an open file, raw `peekFile` bytes otherwise, and `textOfFileBytes` (used at :247 for Versions) is not applied. Memory shell; the Tauri readFile is raw bytes too by the same call
- Severity: S2 (agrees)
- Fix hint: run the closed file's bytes through `textOfFileBytes(shell, path, bytes)` in `bytesOf`; test: compare a Latin-1 closed file with an open one, assert no U+FFFD
- Checked by: verifier J, 2026-12-11

### CMP-02 verdict
- Verdict: CONFIRMED
- Proof: changes/patch.ts:28 passes `aLabel: path, bLabel: path`; I wrote a patch with absolute-path headers beside a real file and ran git here: plain `git apply` gives `No such file or directory` (path read as relative, first part stripped), `git apply -p0` gives `error: invalid path 'C:/Users/...'` (rc 128), as the catcher says. No doc promises a git-applicable patch (using-marxy.md only says "the patch saving would make"), so it is a missing nicety more than a break, and `patch` accepts the form
- Severity: S3 (agrees)
- Fix hint: label `a/<basename or relative>` and `b/...` in changesOf; test: patch text starts with `--- a/`
- Checked by: verifier J, 2026-12-11

### CMP-03 verdict
- Verdict: CONFIRMED
- Proof: probes/CMP/prev.verify.test.mjs (prev.verify.out; run as a browser test copied to test/ and removed): after an outside change, two of the reader's own saves, `compare.since-reload` is still listed (`listed: true`, `dirty: false`) and its page holds the outside change plus `+MY OWN EDIT`, `+FIRST OWN`, `+SECOND OWN` ("4 lines added, 1 removed"), so own edits accumulate. Cause at store.ts:794-795 (save keeps `previousDisk`). docs/using-marxy.md:367 says the page is what changed on disk at the last reload
- Severity: S3 (agrees)
- Fix hint: a save clears `previousDisk` or the command compares the reload's two sides kept apart; test: reload, edit, save, assert the command is not offered
- Checked by: verifier J, 2026-12-11

### CMP-04 verdict
- Verdict: CONFIRMED
- Proof: probes/CMP/words.verify.test.mjs (words.verify.out), own prose-length words (6 chars each) and the unsaved-changes compare: 100 words (605 chars) and 160 (965) mark 1 deleted and 1 added word; 170 (1,025) and 190 (1,145) mark 0 and 0. The cut is the 1,000-character highlighter line cap (docs/file-kinds.md:468, which says nothing of word marks); word-diff.ts:40 `whole()` skips a cut row on purpose, but docs/using-marxy.md:367 promises "changed words marked" and the page says nothing when it skips. An ordinary prose paragraph on one line often exceeds 1,000 characters
- Severity: S3 (agrees)
- Fix hint: mark words from the row's source in `paint` even when the highlighter cut the row, or say on the page that marking was skipped; test: 200-word line, one word changed, expect one mark each side
- Checked by: verifier J, 2026-12-11

### CMP-05 verdict
- Verdict: CONFIRMED
- Proof: probes/CMP/rename.verify.test.mjs (rename.verify.out; browser test, copied and removed): after `store.rename('/d/renamed.md')` with unsaved changes, `changesOfStore(store).patch` still starts `--- /d/a.md`; after one more edit it reads `--- /d/renamed.md`, so the stale cache (state.ts:31-35 keyed by bytes and disk only) is the cause. Driven at store level, not through Places' rename dialog or the page's Copy button
- Severity: S3 (agrees)
- Fix hint: add `path` to the cache key in changesOfStore; test: edit, rename, assert the patch names the new path
- Checked by: verifier J, 2026-12-11

### CPY-03 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/export.verify.mjs (output export.verify.out), my own file: Export's `partHtml` for the row `r | s` returns `<tr>\n<td>r</td>\n<td>s</td>\n</tr>` and for `8. eight` returns `<li>eight</li>`, no `table`/`ol`; run through DOMParser the row becomes bare text `\nr\ns\n` (cells gone) and the item stays a bare `li` with no `start`. Cause as named: page.ts:64-70 builds the range around the inner run and copy-text.ts:54 replaces the range's own container with the fragment root. export.ts:331 passes the selection's part straight in
- Severity: S3 (agrees)
- Fix hint: in partHtml wrap an innerRun result in its container's shallow clone (ol with start, table/tbody); test: Export a part (row or item) as a web page and assert the saved html has the container
- Checked by: verifier M, 2026-12-11

### CPY-04 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/pdfmd.verify.mts (output pdfmd.verify.out), my own texts through core's `pdfMarkdown` then `parseMarkdown`: `Amount owed\n-----------\n$40` parses as heading + paragraph, a four-space-indented line as codeBlock, `a | b\n--|--\n1 | 2` as table. `asMarkdownLine` (core/viewer/pdf.ts:248-251) escapes only `\ ` * _ [ ] < >` and a leading marker. Entities (`&copy;`) not shown to differ by node type; read from the code, the `&` is not escaped. Function level; the viewer passes page texts straight in (viewers/pdf.ts:811)
- Severity: S3 (agrees)
- Fix hint: escape `&`, and a line made only of `=`/`-` or `|`/`-` runs, and indent by escaping the first space (or `&#32;`); test: pdfMarkdown then parseMarkdown yields only paragraphs for such lines
- Checked by: verifier M, 2026-12-11

### CPY-05 verdict
- Verdict: PLAUSIBLE
- Proof: code read on this commit: viewers/pdf.ts:778-782 `allText` is `(await textOf(i).catch(() => null))?.text ?? ''`, so a rejected `getPage`/`getTextContent` gives `''`, and `build()` for Plain text and Markdown (lines 802-814) then joins it as an empty page with no word; a scan with no text layer gives the same `''`. Not driven: needs a PDF whose text read rejects for one page (a damaged page-tree entry), which I have no file for. A real one, or a test with a stubbed `doc.getPage` that rejects for page 2, would drive it
- Severity: S3 (was S2; it needs a damaged file, and the data left out was unreadable anyway; the fault is only the silence)
- Fix hint: let `allText` collect failed page numbers and have `build` throw or append "page N could not be read"
- Checked by: verifier M, 2026-12-11

### CPY-06 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/export.verify.mjs (output export.verify.out), my own file: after Mod+... `z` on `## Secret` its two paragraphs are `display: none`; over a range from `Lead.` to `Tail.` the browser's `Selection.toString()` omits them, while `textFromRange` returns "Secret\nHidden one.\nHidden two.\nAfter", `htmlFromRange` contains "Hidden one", and `partText` (Export, Plain text) includes it though `partHtml(... 'shown')` leaves it out. Copy functions called in the page, not through Mod+C (commands/copy-text.ts calls the same function)
- Severity: S2 (agrees)
- Fix hint: have `textFromFragment`/`clean` skip `.marxy-fold-out` and `.marxy-focus-out`, and `partText` honour the panel's folds choice; test: fold a section, select across it, Copy, assert the clipboard lacks its text
- Checked by: verifier M, 2026-12-11

### CPY-07 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/log.verify.mjs (output log.verify.out), my own 30-line log with one ERROR, filtered to Error with real keys: the page holds 2 `.marxy-log-hidden-text` elements and shows 4 lines, yet `partText` has 29 INFO lines, `partHtml` 29, `textFromRange` over the article 29 and `htmlFromRange` 29. So Export (Plain text, web page) writes what the page hides, against log-view.ts:12-15 ("a copy reads the bytes and drops the wrapped runs"); `SKIP` (copy-text.ts:6) names `marxy-log-hidden-run` only. The Copy-as-Rich text/HTML split (copy-as.ts:95-99) is code reading, not driven
- Severity: S3 (agrees)
- Fix hint: skip `marxy-log-hidden-text`/`-piece` in `textFromFragment` and `clean`, or route partText/partHtml through `codeRunSourceText`; test: filter a log, Export Plain text, assert only shown lines
- Checked by: verifier M, 2026-12-11

### CPY-08 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/export.verify.mjs (output export.verify.out), my own 2x2 table: `partText` over the table is "\nx\ny\n\n\n\n\np\nq\n\n\nr\ns\n" (a cell a line, blank lines between rows), `textFromRange` over a wider range the same, while the browser's `Selection.toString()` of that range reads "x\ty\np\tq\nr\ts". Cause as named: `textFromFragment` joins text nodes with the markup whitespace. Mod+C itself not pressed; commands/copy-text.ts calls the same function
- Severity: S3 (agrees)
- Fix hint: in textFromFragment emit a tab between cells and one newline per row; test: select a table, Copy as plain text, expect tab-separated rows
- Checked by: verifier M, 2026-12-11

### CPY-09 verdict
- Verdict: PLAUSIBLE
- Proof: probes/CPY/targets.out (the catcher's, re-read; I did not re-run it) shows `copy-plain`/`copy-rich` give `=1+1\tx|y` and `<td>=1+1</td>` for a table inside a document, while copy-table.ts:3-5 guards the "spreadsheet payloads (TSV text, its HTML, CSV)". The payload is a whole block or document's text, not a table-copy form, so whether it counts as a spreadsheet payload is a judgement; docs/using-marxy.md:402 promises the guard only for CSV exports. No doc says plain/rich copy is unguarded. Whether Sheets/Excel evaluates a pasted HTML `<td>=...` cell was not driven (needs the app)
- Severity: S3 (agrees; low)
- Fix hint: decide the policy first: guard the table's cells in copy-rich's html half, or document that only the Copy table forms are guarded
- Checked by: verifier M, 2026-12-11

### CPY-10 verdict
- Verdict: CONFIRMED
- Proof: probes/CPY/export.verify.mjs (output export.verify.out), my own file with a note cited twice and a second note: the whole-page `partHtml` ends `<p>Tail.</p>\n<li><p>Note A.</p><a href="#marxy-fnref-1">↩</a></li>\n<li>...` with no `ol` and no `hr` (`wholeHasOlFootnotes: false`), zero `id` attributes while hrefs `#marxy-fn-1`, `#marxy-fnref-1` stay, and the plain text ends `Note A.↩\nNote B.↩` with the reference read as `cites1 twice1 and2`. Cause is topBlocks (page.ts:28-33) taking the footnote `li`s as tops. The dead-link half is the same as HID-02 (ids dropped by `KEEP_ATTRIBUTES`); the missing list and rule are this finding's own cause, so not a duplicate
- Severity: S2 (agrees)
- Fix hint: have topBlocks (or partHtml) include the article's `hr` and `ol.marxy-footnotes` whole when no range is given; test: export a file with footnotes, assert an `ol` holds the notes
- Checked by: verifier M, 2026-12-11

### PRT-01 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), my own planted notebook: md cell copies `# Title\\n",\n "\\n",\n "Body line...` (torn, with JSON escapes), `C` quotes it with #cell=1; the code cell beside it copies its whole object. Cause at reading-parts.ts:249-251 (hullOf of rendered blocks).
- Severity: S2 wrong result
- Fix hint: Give a Markdown cell the range of its whole cell object (as a code cell has), or decode the source strings to Markdown; not the hull of rendered blocks.
- Checked by: verifier L, 2026-12-11

### PRT-02 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L3.verify.mjs/.out on the demo transcript, keys k l j: c copies the tail of line 2 (`{"type":"tool_use"...}]},"timestamp":...}`) plus all of line 3; bar `:2–3`. A planted transcript of another shape did not reach a block with the same keys (turn unit only, :2–4 whole turn), so the torn range shows only for blocks that pair across records.
- Severity: S2 wrong result
- Fix hint: Same cause as PRT-01: do not use hullOf as stored bytes for a block that spans records; use whole lines or the block's own value.
- Checked by: verifier L, 2026-12-11

### PRT-03 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), planted log: ERROR head copies only its line (bar :2), each of its 2 frames is its own 'entry' (:3 copies `    at f (x:1)`). codeUnits ignores log heads (reading-parts.ts:140-170). Blank-line entry not re-run; catcher's probe shows it.
- Severity: S2 wrong result
- Fix hint: In codeUnits for a log, group continuation lines under their head (use logHead/logRanks) so an entry is head plus continuations.
- Checked by: verifier L, 2026-12-11

### PRT-04 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), planted CRLF jsonl: c on record 3 = `{"r":"s"}\\r` (10 B), C = `> {"r":"s"}\\n> \\n`. Record range includes the CR.
- Severity: S3 wrong result
- Fix hint: Trim a trailing CR from a record's range as codeUnits does.
- Checked by: verifier L, 2026-12-11

### PRT-05 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), planted 3-file patch: middle hunk bar :4–9, c = hunk then `diff --git a/b b/b\\n--- a/b\\n+++ b/b\\n`, C ends with an empty quoted line. Next file's header lines are children of the previous hunk.
- Severity: S2 wrong result
- Fix hint: Close the open hunk at a `diff --git` line (and header lines) in codeUnits; trim the hunk's trailing newline.
- Checked by: verifier L, 2026-12-11

### PRT-06 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out): on a log entry and a patch hunk and line the bar lists `x x-ray`, pressing x leaves .marxy-xray at 0 -> 0 with no notice. On notebook cell, JSON node and jsonl record the same key draws a box (0 -> 1).
- Severity: S3 dead verb
- Fix hint: Give code-piece units no xray, or make toggleXray draw for a line range.
- Checked by: verifier L, 2026-12-11

### PRT-07 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), planted csv with header id,tag,tag: second and third cells both read `v6.csv:3#tag` in the bar and in C's source line. Address built from header text at reading-parts.ts:225-240; id is by place.
- Severity: S3 wrong address
- Fix hint: Address a cell by column place (letter or number) or add the number to a repeated header; do not key by header text alone.
- Checked by: verifier L, 2026-12-11

### PRT-08 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out): v pressed on a csv cell, log entry, patch hunk, json node and jsonl record changes nothing (hidden-element count and notices unchanged), no refusal notice; docs/keys.md:45 says v is for the part. Also no-op on the notebook cell and transcript turn I tried (hidden unchanged), which the catcher did not list.
- Severity: S3 dead verb
- Fix hint: Add a depths.focus branch to partsAware, or say why in a notice as z does.
- Checked by: verifier L, 2026-12-11

### PRT-09 verdict
- Verdict: CONFIRMED
- Proof: probes/PRT/verify-L.verify.mjs (output verify-L.verify.out), planted minified {alpha,beta,delta}: both nodes read `v7.json:1`; c gives only the value (`{"g":2}`, `[3,4]`), C quotes it with source :1 and no key.
- Severity: S3 wrong address
- Fix hint: Address a node by its path (.beta, .delta[1]) and copy key and value, as the notebook uses #cell=N.
- Checked by: verifier L, 2026-12-11
