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
