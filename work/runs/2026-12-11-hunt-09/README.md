# Bug hunt 09

**Goal.** The owner asked for another bug catch (11 Dec, a session the owner drove, right after hunt 08). The budget gate
(`--job now`) allowed it under the owner's boost, so this hunt takes the full shape again.

**Owner reports.** None new. B110 (a wheel over a rail panel scrolls the page; #916) is known.

**Base.** `origin/main` at 07294f2f. Hunt 08 (#914) and B110 (#916) were still open pull requests when this hunt started, so
their findings and rows are copied into `known/` and every catcher and verifier treats them as known.

## Round 1

Six axes (PAG, VRB, TXT, HID, CPY, SAN): 48 findings. SAN found no script, request or file past the boundaries.
Round 2 takes the next five by rank (TRF, SCL, LOC, IDX, WRD). WIN is left out of this hunt: its lens needs the real
WebView2 window (`check:tauri`), which catchers may not run.

| Axis | Findings | S1 | S2 | S3 |
| --- | --- | --- | --- | --- |
| PAG | 10 | 0 | 2 | 8 |
| VRB | 9 | 0 | 7 | 2 |
| TXT | 10 | 0 | 3 | 7 |
| HID | 7 | 0 | 3 | 4 |
| CPY | 10 | 0 | 5 | 5 |
| SAN | 2 | 0 | 0 | 2 |

Severities are the catchers'.

**Incident.** Verifier F cleared a hung probe with `taskkill` on `python.exe`, which killed every Python process on the
machine, including the hub's Apple TV remote service. The orchestrator restarted it (its scheduled task, then a 200 from
its port). Later briefs say: stop only a process you started, by its PID.

## Round 2

Five axes (TRF, SCL, LOC, IDX, WRD): 31 findings, 23 found by one axis alone. Round 3 (planner-r3) runs PRT, LEG, CMP and
LNC; LNS, MTH and WIN wait.

| Axis | Findings | S1 | S2 | S3 |
| --- | --- | --- | --- | --- |
| TRF | 6 | 0 | 4 | 2 |
| SCL | 6 | 0 | 4 | 2 |
| LOC | 8 | 0 | 0 | 8 |
| IDX | 7 | 0 | 0 | 7 |
| WRD | 4 | 0 | 1 | 3 |

(The "23 alone" was counted while CPY-03 to 10 and SCL-01 to 06 had no verdict; with every verdict in, the yield below
gives 29 for round 2 and 46 for round 1.)

## Round 3

The planner, sent a third time with the yield, took the cursor's parts on the pages VRB never touched (PRT), the
legacy-encoding cause of LOC-03 and TXT-03 (LEG), Compare and the Changes pages, ground no hunt had reached (CMP), and the
line-counting cause of LOC, TXT-09 and TRF (LNC). It dropped `changes/part-edits.ts` (VRB's one cause, covered), CPY and
SCL (their causes sit in `copy-text.ts` and `export/page.ts`, one fix each), HID, IDX, WRD, TXT and SAN (reasons in
`axes.md`, "Round 3 notes").

| Axis | Findings | S1 | S2 | S3 |
| --- | --- | --- | --- | --- |
| PRT | 9 | 0 | 4 | 5 |
| LEG | 6 | 0 | 4 | 2 |
| CMP | 5 | 0 | 1 | 4 |
| LNC | 4 | 0 | 0 | 4 |

## Verify

Thirteen Sonnet verifiers, none of them a catcher: A (CPY-01, 02), B (TXT), C (PAG), D (VRB), E (HID, SAN), F (TRF, WRD),
G (IDX), H (LOC), I (SCL), J (LNC, CMP), K (LEG), L (PRT), M (CPY-03 to 10). No S1, so no S1 proof to read. Verifiers
lowered TRF-02 (only mixed-ending files; the row's count shows the lines it changed), CPY-05 (it needs a damaged PDF and
the page left out was unreadable anyway) and LEG-03 (documented) from S2 to S3, and IDX-03 to S4. Three by design:
TXT-01 (a complete CSI sequence, as a terminal reads it), IDX-03 (the credential list matches its doc), LEG-03 (the
content search is documented as byte for byte). Two duplicates of known findings: HID-06 of hunt-08 IDN-04 (B95), LOC-04
of hunt-08 UND-02 (dropped then as plausible; reproduced here on UTF-16). Several verifiers named a shared cause or a
case the catcher missed (`triage.md`, "Shared causes the verifiers named"); WRD-01's verifier found a third place with
the plural (`cannotPlayWords`), PRT-08's found `v` dead on a notebook cell and a transcript turn as well.

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision | Rows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CPY · copy out and Export at ordinary sizes, read as wider or narrower than asked | 1 | 10 | 8 | 2 | 10 | 0 | 0 | 0 | 0 | 100% | B114, B115, B118, B151 |
| PAG · an ordinary Markdown page against what the doc says it draws | 1 | 10 | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 100% | B122, B123, B138 to B143 |
| PRT · the cursor's parts on every page that is not Markdown | 3 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% | B116, B125, B133, B134 |
| TXT · the text readings against file-kinds.md | 1 | 10 | 9 | 0 | 9 | 0 | 0 | 0 | 1 | 90% | B112, B124, B128, B130, B152, B153, B154 |
| VRB · the cursor's verbs and the operations on an ordinary page | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% | B113, B120 |
| LOC · a line, column or byte the app names to the reader | 2 | 8 | 7 | 0 | 7 | 0 | 1 | 0 | 0 | 88% | B130, B131, B157 |
| HID · two rules for one heading anchor | 1 | 7 | 5 | 1 | 6 | 0 | 1 | 0 | 0 | 86% | B115, B121, B126, B132; adds to B95 |
| IDX · what the Line and the Search panel search, and what they skip | 2 | 7 | 6 | 0 | 6 | 0 | 0 | 0 | 1 | 86% | B144 to B148 |
| SCL · what #909 and #915 rewrote, and find and select all on every page kind | 2 | 6 | 6 | 0 | 6 | 0 | 0 | 0 | 0 | 100% | B114, B117, B149, B150 |
| TRF · the transforms against their promises | 2 | 6 | 5 | 1 | 6 | 0 | 0 | 0 | 0 | 100% | B119, B127, B130 |
| CMP · the Compare and Changes pages against what they say they show | 3 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% | B112, B135, B136, B137 |
| LEG · a file not in UTF-8 read as UTF-8 by a second path | 3 | 6 | 4 | 1 | 5 | 0 | 0 | 0 | 1 | 83% | B112 |
| LNC · a line counted by its own rule | 3 | 4 | 3 | 1 | 4 | 0 | 0 | 0 | 0 | 100% | B130 |
| WRD · numbers turned into words outside the sheet | 2 | 4 | 4 | 0 | 4 | 0 | 0 | 0 | 0 | 100% | B129, B158; adds to B104 |
| SAN · a file that reaches a script, the network or a file outside its place | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% | B155, B156 |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 6 | 48 | 46 |
| 2 | 5 | 31 | 29 |
| 3 | 4 | 24 | 23 |

No finding was found by two axes. The run folder keeps text only: the pictures LEG-04's finding cites
(`probes/LEG/out10/`) are not in it, and its verifier's text probe (`leg04.verify.out`) stands in for them.

## Rounds: stopped after three

Round 3 still found 23 bugs alone, so by the skill's rule this is reported as a structural problem, not answered with a
fourth round. **Marxy has no single owner for a file's text as the reader sees it.** Each feature reads the bytes or the
DOM again and applies its own rule for what a line is, what the encoding is and what a part holds:

- **Line breaks.** B130: ten confirmed findings (two more plausible) across at least 15 line cutters in core, the
  desktop and the Rust search, each with its own rule for a lone CR, against the one rule `docs/file-kinds.md` states.
- **Encodings.** B112 and B131: seven callers decode a file's raw bytes as UTF-8 beside the one open path that detects
  the encoding (the index, the Line's preview, Compare, Export, a reading's plain-text test, the Links peek), and the
  Source frame measures the decoded text as if it were the file.
- **What a part or a copy holds on each page kind.** B113, B114, B116, B117, B125, B133, B134: copy and select all read
  the DOM (the gutter, the page's note, a fold and a filter leak in), a part is the hull of what was drawn, one line, or
  an address made of header text, and a part move never reads its result back.

Ten rows and 43 confirmed findings sit on this root. One fix per reader leaves the next reader wrong, as hunt 08 found
for "unsaved". What holds is three owners, each with a check: one line-start rule in core (a `pnpm check` rule on line
cuts outside it; Q8 already counts the splitters), one helper for a path's text and one for its bytes on disk (a check on
`new TextDecoder().decode` of file bytes outside them), and one "text of a part or range as shown" for `copy-text.ts`
and `parts/`, with a browser test per page kind. Each is structure, so it lands alone after the narrow fixes.

## Triage

103 findings, 103 verdicts: 92 confirmed, 6 plausible, 3 by design, 0 not reproduced, 2 duplicates of known findings. 47
rows, B112 to B158 (B111 is taken by the open #919): eleven S2 in Next (B112 to B122), seven S2 placed in Later because
Next is long and they touch no promised behaviour (B123 to B129), 29 S3 in Later (B130 to B158). Sixteen cause rows. Two
findings go into hunt 08's rows, which are still in #914: HID-06 into B95 and WRD-03 into B104 (`triage.md`, "For rows
not yet on main"). Four plausible S3 findings are named in a row without one of their own (HID-05 in B121, LEG-05 in
B112, TRF-06 and LNC-04 in B130); CPY-05 and CPY-09 are dropped. Every outcome is in `triage.md`.

## Axes proposed

### TXO · one owner for a file's text, after B112, B114 and B130 land
- Round:
- Type: invariant
- Source: hunt-09 rounds 1 to 3 (LEG, LNC, LOC, SCL, PRT, CPY); this hunt's structural finding
- Lens: Once the owners land, assume a caller still decodes file bytes itself, cuts lines by its own rule or reads a copy's text from the DOM. Grep `new TextDecoder(`, `split('\n')`, `indexOf('\n')`, `0x0a`, `.textContent` and `readHead(` outside the owners, and drive each with a UTF-16, a Shift_JIS, a CR-only and a mixed-ending file.
- Start in: packages/core/src/reading/, packages/core/src/index-model/, apps/desktop/src/selection/copy-text.ts, apps/desktop/src/parts/, apps/desktop/src/left/panels/, apps/desktop/src/index/
- Model: sonnet

### MTH · a pass over the text that does not skip maths, raw HTML or code
- Round:
- Type: pattern
- Source: this hunt's round-3 rank 6, not run; PAG-01, PAG-04, PAG-05, TRF-01, TRF-03 (B119, B122, B123)
- Lens: Assume other passes that walk a page's text or a block's inline nodes step around code spans but not inline or display maths, raw HTML or front matter: the smart typography, find and its typographic folding, word counts, Copy as Slack, Jira and plain text, the heading slug, the spine's ticks, the index's titles. Feed each a heading, a paragraph and a list item holding `$x^2$`, `$$…$$`, `<kbd>`, `<span>` and code, and find maths or HTML rewritten, counted as words or matched.
- Start in: packages/core/src/render/typography.ts, packages/core/src/operations/copy-as.ts, apps/desktop/src/find/, apps/desktop/src/left/doc-model.ts, packages/core/src/render/heading-ids.ts
- Model: sonnet

### LNS · the lenses and every count the app gives of what a file holds
- Round:
- Type: spec
- Source: this hunt's round-3 rank 5, not run; PAG-04 (the lens code meets parts it does not know); `docs/using-marxy.md` "Lenses", the Metadata panel's counts, the Outline's word counts
- Lens: Assume a lens and the count beside it disagree with each other and with the file. On small Markdown files with nested tasks, fences of every guess, footnotes cited twice, reference links, raw HTML links and odd characters, apply each lens from `%` and compare its count, the Metadata panel's and the Outline's with the file.
- Start in: apps/desktop/src/depths/lens.ts, apps/desktop/src/commands/depths.ts, apps/desktop/src/line/scopes-rows.ts, apps/desktop/src/left/panels/metadata.ts, apps/desktop/src/left/doc-model.ts
- Model: sonnet

## For the next hunt

- **Extend**: TXO once B112, B114 and B130 land (the structural finding seen from three sides); MTH and LNS, ranked and
  never run; WIN, still waiting for a catcher allowed to drive the real window (it would also settle SAN-01 and TRF-06).
  PRT's lens on the parts it did not reach (archive entries, verse stanzas, a terminal session's commands); CMP's on the
  Versions copies and the other pane, which it reached least.
- **Drop**: none for yield; every axis found bugs alone. VRB, CPY, SCL, LEG and LNC need no further pass until their cause
  rows (B113, B114, B117, B112, B130) land. SAN found no script, request or file past the boundaries in headless
  Chromium; a second browser pass would add little before WIN.
- **Converged**: none by two axes. Hunt 08's list stands (Source edit, undo and save byte-faithful over every line ending,
  BOM, UTF-16 and empty file; the Rust readers on tiny files; MIME parsing; the save and quit walk). Single-axis clean,
  for a stronger model or the real window: the sanitiser's script and handler removal, the file scheme's scope and the
  remote fetch held back before Trust (SAN); the Markdown and `.html` pages' Select all copy (SCL); CSV rows and log
  lines copied on CRLF (PRT); go-to-line over LF, CRLF, CR, UTF-16 and Shift_JIS files (LOC).
