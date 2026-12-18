# Bug hunt 10

**Goal.** The owner asked for a bug catch (18 Dec, a session the owner drove: "marxy bug catch"). The budget gate
(`usage --job now`) allowed it under the owner's boost (5-hour 42%, weekly 62%, headroom 36%), with `lightOnly`
because the owner is at the machine, so this hunt runs at most four catchers at once to keep browser probes light.

**Owner reports.** None.

**Base.** `origin/main` at f3104402. Open pull requests whose areas count as in flight, not as new findings:
#1059 (menu shape), #1056 (glance read), #1055 (geometry table splice), #1047 (file words), #1006 (Source open
stall), #949 (palette hold on 2 MB pages).

**Axes.** The Opus planner proposed ten (`axes.md`); round 1 ran its top four, XPL, KEY, UNO and NBR, as four Sonnet
catchers at once, each verified by a fresh Sonnet verifier as soon as its catcher reported (UNO-02, the one S1,
on its own).

**Catch.** 21 findings: XPL 4 (S2 2, S3 2), KEY 5 (S2 2, S3 3), UNO 3 (S1 1, S2 1, S3 1), NBR 9 (S2 5, S3 4). No
catcher ran out of budget. Not reached: the narrow window's table, a real 10,000-entry image folder, Mac Option and
AltGr in real events, quitting with the new surfaces up, select-all copy over folds and windowed readings, the Outline.

**Verify.** 18 confirmed, 2 plausible (KEY-05 needs a Mac, XPL-04 the real window on Windows), 1 by design: UNO-02
(typing during the reopening's read after "Open without saving" is lost) is what `docs/architecture.md` says
("Typing after the reader's answer, during the reopening's own read, is not asked about again"); it goes to the
owner as a question, since the reader loses text. NBR-05 is superseded by NBR-06 and is one fix with it.

### Yield, round 1

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| NBR · the case beside each reading fix since hunt 09 | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% |
| KEY · one keymap: every chord, where the reader presses it | 1 | 5 | 4 | 1 | 5 | 0 | 0 | 0 | 0 | 100% |
| XPL · the column page and its table against what the guide promises | 1 | 4 | 3 | 1 | 4 | 0 | 0 | 0 | 0 | 100% |
| UNO · unsaved work is never left behind, through the one owner and the new surfaces | 1 | 3 | 2 | 0 | 2 | 0 | 0 | 0 | 1 | 67% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 21 | 20 |

## Round 2

**Axes.** The planner, sent again with round 1's yield, chose four that carry a confirmed round-1 cause into new
ground: HTX (every transform and copy out against raw HTML, from NBR), SNP (whole-document readers of unfolded
Source, from UNO-03), CHD (keys heard by their own rule, from KEY), BAK (page state the tab's address does not hold,
from XPL-02 and XPL-03). Four Sonnet catchers, each batch verified as it came in.

**Catch.** 27 findings: HTX 10 (S2 5, S3 5), SNP 5 (S3 5), CHD 8 (S2 1, S3 7), BAK 4 (S2 1, S3 3).

**Verify.** 24 confirmed, 2 plausible (CHD-08 not driven in a panel), 1 duplicate (BAK-02 of XPL-03). CHD-04
(a held `d` on the Tray removes piece after piece) was raised to S1 data loss: its probe took 5 pieces to 1 in one
hold, and `docs/keys.md` says a held key runs its command once; the orchestrator read the output.

### Yield after round 2

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTX · every transform and copy-out against raw HTML, entities, ids and link destinations | 2 | 10 | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 100% |
| NBR · the case beside each reading fix since hunt 09 | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% |
| CHD · a key heard or shown by its own rule, outside the keymap | 2 | 8 | 7 | 1 | 8 | 0 | 0 | 0 | 0 | 100% |
| KEY · one keymap: every chord, where the reader presses it | 1 | 5 | 4 | 1 | 5 | 0 | 0 | 0 | 0 | 100% |
| SNP · a whole-document reader that takes the store's bytes while typed Source is not folded | 2 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% |
| BAK · state a page holds that its tab's address does not, lost on Back, reopen or a move | 2 | 4 | 3 | 0 | 3 | 0 | 0 | 1 | 0 | 75% |
| XPL · the column page and its table against what the guide promises | 1 | 4 | 3 | 1 | 3 | 1 | 0 | 0 | 0 | 100% |
| UNO · unsaved work is never left behind, through the one owner and the new surfaces | 1 | 3 | 2 | 0 | 2 | 0 | 0 | 0 | 1 | 67% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 21 | 19 |
| 2 | 4 | 27 | 26 |

Overlaps (one finding, several axes):
- XPL-03: also BAK

## Round 3

Round 2 confirmed far more than two, and the gate allowed it (5-hour 31%, weekly 67%), so a third and last round
runs. No planner this time: round 3 takes the planner's ranked waiting axes in its order, minus BIG (long
measurement runs while the owner is at the machine, `lightOnly`) and COL (WebKit runs, same reason): NBE, LND, STL,
BRW.
