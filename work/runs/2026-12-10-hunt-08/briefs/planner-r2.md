You are the axis planner of Marxy bug hunt 08, round 2. Your round-1 brief is `D:\Dev\marxy-wt\hunt-08\work\runs\2026-12-10-hunt-08\briefs\planner.md`: read it, and follow it, with these changes.

**State.** `axes.md` holds your round-1 plan. UND, UNS, PGS, VWR and EMP ran in round 1 (`Round: 1`); KEPT was sent but its catcher is held on a permission prompt and is still running, so treat KEPT as taken. CRX, SLG, RNG, NBR and YLD wait with `Round:` empty. Read `findings.md`, `verification.md` and the README's "Round 1" sections in the run folder for what was found and what each catcher found clean and did not reach.

**Last round.** The yield table of round 1 is below. Extend what found bugs alone: a narrower scope, the same cause in a sibling area, the invariant from another side. Drop axes that found nothing alone, and do not propose an axis whose lens repeats a dropped one in other words. List under "Converged" the areas two or more axes covered and found clean: they go to a stronger model or to the real window, not to another cheap round.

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

Causes worth extending, from the verdicts: an open's unsaved guard checked only when the open is asked, not when it lands (UNS-01); a note matched by object identity after its lines moved (PGS-01); notes not following undo or an outside change (PGS-03, PGS-08); the 48-tab cap ignoring held tabs (UNS-02); a stray-byte splice that later throws (UND-01); number and date formats in `packages/core/src/viewer/tables.ts` and the size and length helpers (VWR); "empty" meaning only zero bytes (EMP-04, EMP-05).

**Output.** Edit `axes.md` only: append round-2 axes with `- Round:` empty and new prefixes (no prefix already in the file, never `OWN`), ranked, and you may re-rank the five waiting ones among them. Five catchers will run this round, so rank the top five with care. Add a short "## Round 2 notes" section at the end with what you dropped, what extends what, and "Converged". Do not change the round-1 blocks.

**Final report** (under 150 words): the top five in rank order with one line each, and the rest.
