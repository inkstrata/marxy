# Bug hunt 08

**Goal.** The owner asked for a bug catch (10 Dec, a session the owner drove). The budget gate (`--job now`) allowed it
under the owner's boost (10-15 Dec: uncapped weekly), so this hunt takes the full shape: an Opus planner, up to six
Sonnet catchers a round, verification on the other model, rounds while they keep finding bugs alone, then triage.

**Owner reports.** None.

**Base.** `origin/main` at 6fa943bb.

**Proposed axes taken into account.** From hunt 07: NBR, KEPT, CRX. From run summaries: UND (now, 9 Dec), RNG (day,
8 Dec), SLG (night, 8 Dec).

## Axes

Round 1: UND, UNS, KEPT, PGS, VWR, EMP (the planner's top six). Waiting: CRX, SLG, RNG, NBR, YLD. Details in `axes.md`.

## Round 1: catch

| Axis | Findings | S1 | S2 | S3 | Tool calls | Not reached |
| --- | --- | --- | --- | --- | --- | --- |
| UND | 4 | 0 | 2 | 2 | 43 | UTF-16 edit checkpoints and saves, Source-mode commits, live reload over a deeply edited buffer |
| UNS | 2 | 1 | 1 | 0 | 58 | `layout/restore.ts`, the real window and Windows shutdown, staging with the unfocused pane's Source unfolded |
| KEPT | – | – | – | – | – | held on a tool-permission prompt; still out when round 1 was verified |
| PGS | 8 | 1 | 1 | 6 | 43 | Mod+Shift+T and the tab cap for app pages, the real window, the tray-piece edit index |
| VWR | 10 | 0 | 1 | 9 | 74 | WAV with a zero `data` chunk, `.xlsb`/`.docm` (open as archives), deeper 7z and tar; no `cargo` run by the catcher |
| EMP | 5 | 0 | 0 | 5 | 71 | Export run for real, Save As on a scratch document, Versions, Rust-side empty detection |

Clean under the lenses, by probe: the spliced buffer past the piece reset against a fresh decode (core fuzz, LF, CRLF,
stray bytes), rendered ranges after 270 edits and undo/redo-all, `close.ts` quit walk and pane guards, Save As onto a
staged file refused, warm stores clean only, Stage folds Source first, a Versions restore as one undo step, the tray
and reply listeners removed, `layout.json` ignores app pages, `notes` proposal off and on, about 40 extensions in 7
empty or tiny variants with no page error or stall, Source edit/undo/save byte-faithful on BOM, CRLF, CR, UTF-16 and
zero-byte files, `tables/sqlite.rs` on a zero-byte file, `font/mod.rs`, the media facts readers, `mail/mime.ts`.

## Round 1: verify

Seven Sonnet verifiers, none of them a catcher: A (UNS-01), B (PGS-01), C (PGS-02 to 08), D (VWR-01 to 05), E (VWR-06
to 10), F (UNS-02, EMP), G (UND). 25 confirmed, 1 plausible (UND-02), 1 by design (UND-03: `docs/using-marxy.md:304`
states the 100-step undo limit), 1 duplicate of a known row (VWR-09: B49), 1 duplicate within an axis (PGS-08 of PGS-03).
Both S1 proofs were read by the orchestrator: UNS-01 (`probes/UNS/typed-keys.verify.out`: real keys typed in Source,
the slow open of b.txt lands, X reopens with its original text, no notice; the guard at `open.ts:1202` asks only when
the open is asked) and PGS-01 (`probes/PGS/pgs01.verify.out`: the field's text is lost after the lines move while
"Kept the note" is said; `keepEdit` matches the note by identity, `notes.ts:108`).

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VWR · viewers for small files, the half hunt 06 did not reach | 1 | 10 | 9 | 0 | 9 | 0 | 1 | 0 | 0 | 90% |
| PGS · notes, the tray and the reply page as kits and `marxy:` pages | 1 | 7 | 7 | 0 | 7 | 0 | 0 | 0 | 0 | 100% |
| EMP · empty, tiny and unterminated files everywhere | 1 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| UND · many scattered edits, undo and redo to the end, then an outside change | 1 | 4 | 2 | 1 | 3 | 0 | 0 | 0 | 1 | 75% |
| UNS · unsaved work is never dropped, whatever takes the document away | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 5 | 28 | 26 |

## Round 2: catch

The planner, sent again with round 1's yield, extended the two S1 causes (ASK from UNS-01, IDN from PGS-01), the two
richest areas (FMT from VWR's format code, ANC from PGS's following) and UNS's other side (UNF). KEPT was still out.

| Axis | Findings | S1 | S2 | S3 | Tool calls | Not reached |
| --- | --- | --- | --- | --- | --- | --- |
| ASK | 6 | 2 | 3 | 1 | 55 | Places `removePlace` against a concurrent add, `narrow.ts` restore over Source typing, `resolveConflict` "mine" |
| ANC | 6 | 1 | 3 | 2 | 62 | notes by address on removed cells or pages, Rust-side write failures, `Y` on closed documents |
| FMT | 5 | 0 | 3 | 2 | 11 | `formats.rs` (xls, ods), `csvField` quoting, Japanese era codes |
| UNF | 6 | 0 | 1 | 5 | 46 | search result dirty mark, the Changes page live while typing, Show rendered with unfolded text |
| IDN | 5 | 0 | 3 | 2 | 57 | Places `st.sel` never pruned, Outline drag-drop over a stale `dragover` |

Clean under the lenses: `store.reload` re-asks at commit; `save.ts` and `save-as-guard.ts` have no await between the
fold and the snapshot; the quit walk re-checks after Save; staging into a store whose unfocused pane has unfolded Source
keeps the typing apart; narrowing folds first; percent, currency tags, AM/PM, colour sections, hidden sections, literals;
`followLines` under a 20k random-edit fuzz; fold mapping across swaps; Search replace following an edit above it; tab row
close, show and drag by id.

## Round 2: verify

Eight Sonnet verifiers, none a catcher: H (FMT), I (ASK-01), J (ASK-04), K (ASK-02, 03, 05, 06), L (ANC-03), M (ANC-01,
02, 04 to 06), N (UNF), O (IDN). ASK-01 and ASK-04 are UNS-01's cause through two other entries (Read as's reread, an
outside rename's follow), both reproduced with real keys; one guard at landing, before `teardownDocument` (`open.ts:725`),
covers all three, and each entry needs its own test. ANC-02 is IDN-01. ASK-06 not reproduced (Stage's minimal splice
carries typing across). UNF-05 plausible (the Places tick could not be driven). IDN-03 raised to S2 (a `d` after the
rebuild does remove a piece). The orchestrator read the one new S1 proof itself: ANC-03 (`probes/ANC/anc3.verify.out`: three
notes stacked by one delete; a click on the margin box and leaving, Escape or Ctrl+Enter leaves one, twice each).

Probe pictures (`*.png`) written by catchers were removed: the run folder keeps text only.

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VWR · viewers for small files, the half hunt 06 did not reach | 1 | 10 | 9 | 0 | 9 | 0 | 1 | 0 | 0 | 90% |
| PGS · notes, the tray and the reply page as kits and `marxy:` pages | 1 | 7 | 7 | 0 | 7 | 0 | 0 | 0 | 0 | 100% |
| UNF · every form of unsaved is honoured wherever "unsaved" is decided | 2 | 6 | 5 | 1 | 6 | 0 | 0 | 0 | 0 | 100% |
| ANC · what is pinned to lines, through a delete, undo and an outside change | 2 | 6 | 5 | 0 | 5 | 0 | 0 | 1 | 0 | 83% |
| EMP · empty, tiny and unterminated files everywhere | 1 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| FMT · the rest of the sheet's number and date formats | 2 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| IDN · an object held across a pass that replaces it | 2 | 5 | 5 | 0 | 4 | 1 | 0 | 0 | 0 | 100% |
| ASK · a check made when an action is asked, acted on when it lands | 2 | 6 | 3 | 0 | 3 | 0 | 0 | 2 | 1 | 50% |
| UND · many scattered edits, undo and redo to the end, then an outside change | 1 | 4 | 2 | 1 | 3 | 0 | 0 | 0 | 1 | 75% |
| UNS · unsaved work is never dropped, whatever takes the document away | 1 | 2 | 2 | 0 | 1 | 1 | 0 | 0 | 0 | 100% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 5 | 28 | 25 |
| 2 | 5 | 28 | 23 |

Overlaps (one finding, several axes):
- UNS-01: also ASK
- IDN-01: also ANC

## Round 3: catch

The planner, sent a third time with round 2's yield, aimed at ground no round had reached: the data folder (BAD,
extending ANC-06), navigation (PLC, KEPT's lens again), the whole-store writers of ASK-03 and ASK-05 elsewhere (FLD) and
heading anchors (SLG, proposed). KEPT was stopped first, so two catchers would not hold one lens.

| Axis | Findings | S1 | S2 | S3 | Tool calls | Not reached |
| --- | --- | --- | --- | --- | --- | --- |
| BAD | 4 | 0 | 1 | 3 | 44 | the real window, a truly read-only folder, `layout.json` past its 1 s read budget, Rust write-failure reports |
| PLC | 4 | 0 | 2 | 2 | 70 | restart and the layout restore, a watch-triggered reload, PDF, Office and media places, a link with a broken anchor |
| FLD | 4 | 0 | 3 | 1 | 68 | the block editor's fold racing the other pane, `commitEdit`, the Outline and Search `u` driven for real |
| SLG | – | – | – | – | – | held on a tool-permission prompt the whole round; stopped with nothing appended |

Clean under the lenses: `versions/store.ts` and `recorder.ts` report damaged and newer manifests; `look/store.ts`,
`index/service.ts`, `trust/controller.ts`; `atomic_write.rs` refuses unsafe destinations; Back, Forward and reopen over
Markdown, the data kinds, code, Source kinds, UTF-16, Latin-1, BOM and CRLF files and a 900k px page; the Outline section
move, the format commands, the transform chain and the Transforms stage all fold first.

## Round 3: verify

Three Sonnet verifiers, none a catcher: P (BAD), Q (FLD), R (PLC). 10 confirmed, 1 plausible (PLC-04), 1 by design
(BAD-03). No new S1.

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VWR · viewers for small files, the half hunt 06 did not reach | 1 | 10 | 9 | 0 | 9 | 0 | 1 | 0 | 0 | 90% |
| PGS · notes, the tray and the reply page as kits and `marxy:` pages | 1 | 7 | 7 | 0 | 7 | 0 | 0 | 0 | 0 | 100% |
| UNF · every form of unsaved is honoured wherever "unsaved" is decided | 2 | 6 | 5 | 1 | 6 | 0 | 0 | 0 | 0 | 100% |
| ANC · what is pinned to lines, through a delete, undo and an outside change | 2 | 6 | 5 | 0 | 5 | 0 | 0 | 1 | 0 | 83% |
| EMP · empty, tiny and unterminated files everywhere | 1 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| FMT · the rest of the sheet's number and date formats | 2 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| FLD · a whole-store writer that does not fold Source first | 3 | 4 | 4 | 0 | 4 | 0 | 0 | 0 | 0 | 100% |
| IDN · an object held across a pass that replaces it | 2 | 5 | 5 | 0 | 4 | 1 | 0 | 0 | 0 | 100% |
| PLC · every way a file comes back to a pane keeps its place | 3 | 4 | 3 | 1 | 4 | 0 | 0 | 0 | 0 | 100% |
| ASK · a check made when an action is asked, acted on when it lands | 2 | 6 | 3 | 0 | 3 | 0 | 0 | 2 | 1 | 50% |
| BAD · a state file that does not parse, or a write that fails, loses nothing silently | 3 | 4 | 3 | 0 | 3 | 0 | 0 | 0 | 1 | 75% |
| UND · many scattered edits, undo and redo to the end, then an outside change | 1 | 4 | 2 | 1 | 3 | 0 | 0 | 0 | 1 | 75% |
| UNS · unsaved work is never dropped, whatever takes the document away | 1 | 2 | 2 | 0 | 1 | 1 | 0 | 0 | 0 | 100% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 5 | 28 | 25 |
| 2 | 5 | 28 | 23 |
| 3 | 3 | 12 | 11 |

Overlaps (one finding, several axes):
- UNS-01: also ASK
- IDN-01: also ANC

## Rounds: stopped after three

Round 3 still found 11 bugs alone, so by the skill's rule this is reported as a structural problem, not answered with a
fourth round. Two structures stand behind most of what the hunt found:

- **"Unsaved" has no single owner.** Typed Source text lives outside the store until a fold, and each caller decides
  for itself when to fold and what counts as unsaved. Three rows are this one fault seen from three sides: B85 (an open
  lands without asking again: 3 findings, an S1), B88 (writers of a whole store that skip the fold: 6 findings), B89
  (readers that decide "unsaved" from `store.dirty` alone: 7 findings). Fixing them one caller at a time will leave the
  next caller wrong; the fix that holds is one owner for "fold this store's Source everywhere" and one for "has unsaved
  changes", with a check that fails on a direct write or a bare `.dirty` read.
- **Notes follow lines by line number and object identity.** B86 and B87 (both S1) and B96, B97, B98, B102 sit in
  `notes/anchor.ts`, the Notes panel and the tray page: a delete clamps, a reorder rekeys, an edit loses its object.

A process fault too: two catchers (KEPT in round 1, SLG in round 3) waited on a tool-permission prompt for their whole
round and found nothing, the same stall hunt 07's FOOT had. Background catchers need their commands allowed before they
start, or a brief that tells them to route round a held command (round 3's PLC brief did, and PLC ran).

## Triage

69 findings, 69 verdicts: 58 confirmed, 3 plausible, 2 by design, 1 not reproduced, 5 duplicates (1 of a todo row, 4 of
another finding). 25 rows: B85 to B97 under Next (3 S1, 10 S2), B98 to B109 under Later (S3); 11 format findings went
into the existing cause row B49, rewritten and resized to M. Five cause rows: B85, B86, B88, B89, B90. Every outcome is in
`triage.md`.

| Axis | Findings | Confirmed | Alone | Precision | Rows |
| --- | --- | --- | --- | --- | --- |
| VWR | 10 | 9 | 9 | 90% | B49, B103, B104, B105 |
| PGS | 8 | 7 | 7 | 100% | B86, B87, B97, B98, B99 |
| UNF | 6 | 5 | 6 | 100% | B89 |
| ANC | 6 | 5 | 5 | 83% | B86, B87, B90, B101, B102 |
| EMP | 5 | 5 | 5 | 100% | B107, B108, B109 |
| FMT | 5 | 5 | 5 | 100% | B49 |
| IDN | 5 | 5 | 4 | 100% | B87, B94, B95, B96 |
| ASK | 6 | 3 | 3 | 50% | B85, B88, B100 |
| FLD | 4 | 4 | 4 | 100% | B88 |
| PLC | 4 | 3 | 4 | 100% | B92, B93 |
| BAD | 4 | 3 | 3 | 75% | B90 |
| UND | 4 | 2 | 3 | 75% | B91, B106 |
| UNS | 2 | 2 | 1 | 100% | B85, B89 |

## Axes proposed

### HID · two rules for one heading anchor
- Round:
- Type: pattern
- Source: night run 8 Dec (row B59, #883; #900 fixed the Links panel's copy); sent in hunt 08 round 3 but held on a permission prompt
- Lens: Assume some code still derives or matches a heading's anchor on its own. Find every place that does (the Outline's `slugOf`, export, Read part, the incremental render's renumbering of duplicate ids, the heading scan of a page read as lines, the Line's `#`, a link from another file) and open a file where it disagrees with the rendered id: duplicate headings edited above each other, non-ASCII and emoji, an authored `{#id}`, a reserved `marxy-` id.
- Start in: packages/core/src/render/heading-ids.ts, apps/desktop/src/render/incremental.ts, apps/desktop/src/left/doc-model.ts, apps/desktop/src/export/, apps/desktop/src/commands/read-part.ts
- Model: sonnet

### WIN · Windows path spellings and the real window's opens
- Round:
- Type: environment
- Source: hunt-08 PLC-04 (plausible: `positions.json` keys by raw path, `fileKey` folds them), BAD "Not reached" (`window_state.rs`)
- Lens: Assume a path that reaches the app spelled two ways (drive-letter case, `..`, a `\\?\\` prefix, forward slashes) is two files to some store. Open one file by each spelling through a launch, a link, Places and a system open in the built window on Windows, and find the place, notes, history, trust or readings kept under one spelling and lost under the other.
- Start in: packages/core/src/position/storage.ts, apps/desktop/src/notes/store.ts, apps/desktop/src/palette/history.ts, apps/desktop/src/shell/tauri.ts
- Model: sonnet

### UNO · one owner for unsaved, after B85, B88 and B89 land
- Round:
- Type: invariant
- Source: hunt-08 rounds 1 to 3 (UNS, ASK, UNF, FLD); this hunt's structural finding
- Lens: Once the rows land, assume a caller still folds Source itself, writes a whole store without the owner, or reads `.dirty` directly. Grep every `store.apply`, `store.undo`, `store.redo`, `.dirty` and `sourceHasUnfoldedEdits` outside the owners and drive each with typing in the unfocused pane.
- Start in: apps/desktop/src/document/, apps/desktop/src/commands/, apps/desktop/src/left/panels/
- Model: sonnet

## For the next hunt

- **Extend**: UNO once B85, B88 and B89 land (the fault seen from three sides this hunt); WIN, which needs the real window
  that no catcher here used; HID (SLG's lens), never run. The axes still waiting in `axes.md` (RNG, XLS, POS, NBR, UNT, TAB, SPL, YLD,
  CRX) were ranked and left unrun.
- **Drop**: none for yield; every axis found bugs alone. ASK's landing guard, UNF and ANC are covered by their cause rows
  and need no third pass until those land. FMT's `tables.ts` codes: B49 rewrites the engine; a hunt there waits for it.
- **Converged**: Source edit, undo and save byte-faithful on LF, CRLF, CR, BOM, UTF-16 and zero-byte files (UND, EMP):
  closed. The Rust readers on zero-byte and tiny files (`tables/sqlite.rs`, `font/mod.rs`, media facts; VWR, EMP): closed.
  MIME parsing of ordinary and empty mail (VWR, EMP): closed, apart from B103. Back, Forward and reopen over the text kinds
  (PLC, and hunt 07 HIS): closed in the browser; the restart and layout restore go to the real window (WIN).

**Late note on PGS-01.** Its verdict says the control step timed out. The verifier's background rerun finished after the
verdict was written, and the control passed (`probes/PGS/pgs01.verify.out`): with no change to the file while the field
was open, the same typing saved the note. The only difference in the failing run is the line inserted while the field
was open, so the proof holds.
