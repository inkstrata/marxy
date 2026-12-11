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
