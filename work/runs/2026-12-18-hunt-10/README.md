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
