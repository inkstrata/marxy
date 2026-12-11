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
