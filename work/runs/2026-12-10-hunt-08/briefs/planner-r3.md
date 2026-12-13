You are the axis planner of Marxy bug hunt 08, round 3, the last round. Your round-1 brief is `D:\Dev\marxy-wt\hunt-08\work\runs\2026-12-10-hunt-08\briefs\planner.md` and your round-2 brief is `planner-r2.md` beside it: read both and follow them, with these changes.

**State.** `axes.md` holds rounds 1 and 2 (`Round: 1`, `Round: 2`) and the axes still waiting (`Round:` empty: POS, SPL, NBR, UNT, YLD, RNG, SLG, CRX). KEPT (round 1) never ran: its catcher was held on a permission prompt the whole hunt; you may propose it again under a new prefix if it still ranks. Read `findings.md`, `verification.md` and the README's "Round 2" sections for what was found, found clean and not reached.

**Last round.** Round 2's yield is below (the counts are for the whole hunt). Extend what found bugs alone; drop what found none alone; list "Converged".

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

Round-2 causes, from the verdicts: one landing guard missing before `teardownDocument` (UNS-01, ASK-01, ASK-04: covered, do not extend further); writers that replace the whole store without folding Source first (ASK-03, ASK-05); readers that decide "unsaved" without the unfolded Source or held files (UNF); an index or object held across a rebuild (IDN-01 to 05, ANC-02); line anchors under reorders and multi-line deletes (ANC-01, ANC-03); a broken `notes.json` written over silently (ANC-06); Excel format codes (FMT: sign placement, sub-seconds, durations, text sections, 15 digits).

**Output.** Edit `axes.md` only: append round-3 axes with `- Round:` empty and new prefixes, and re-rank the waiting ones. Four catchers will run, so rank the top four with care, and prefer axes whose areas no earlier round touched over a third pass on the same cause. Add "## Round 3 notes" at the end (what you dropped, what extends what, "Converged"). Do not change earlier blocks.

**Final report** (under 150 words): the top four in rank order, one line each, then the rest.
