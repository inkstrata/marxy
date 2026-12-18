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

**Catch.** 10 findings: NBE 3 (S2 1, S3 2), LND 1 (S3), STL 2 (S3), BRW 4 (S2 1, S3 3).

**Verify.** 8 confirmed, 2 plausible (BRW-03 needs a real junction and the real window, BRW-04 a real file kept online).

## Result

58 findings over three rounds and twelve axes; 58 verdicts: 51 confirmed, 5 plausible, 1 duplicate (BAK-02 of
XPL-03), 1 by design (UNO-02). 22 tracker rows, B174 to B195 (`triage.md` has every finding's outcome):

- **S1, top of Next:** B195, after "Open without saving" the text typed during the new file's read is lost (UNO-02, by
  design until the owner ruled it wrong). B174, a held key repeats an action that should run once; a held `d` on the Tray removes piece
  after piece. A cause row over seven findings in six handlers that each read `e.key` without the keymap's repeat rule.
- **S2 in Next:** B177 (whole-document readers of unfolded Source), B179 (the column page keeps its place only in the
  page), B180 (hidden names and the cursor), B178 (chords shown that are not the chords that work), B181 (a log with
  no recognised head is one entry), B182 (a note on a repeated line after a section move), B183 (typed path spellings).
- **S2 in Later**, breaking no written promise while Next holds 41 rows: B175 (the transforms treat raw HTML, entities,
  ids and link destinations as prose; eleven findings), B176 (Copy as Slack, Jira and Plain text on raw HTML).
- **To try in a real window:** B184 (Control+letter on a Mac runs the bare page key).
- **S3 in Later:** B185 to B194.

**The owner's ruling (18 Dec).** UNO-02 was verified as by design but loses text: after "Open without saving", what the reader types
while the new file is still being read is gone with no question, which `docs/architecture.md:254` says is meant
("Typing after the reader's answer, during the reopening's own read, is not asked about again"). The owner
ruled the rule wrong, so it is B195, S1, and the fix rewrites that line of the doc.

**Reported as structural.** Round 3 still found bugs, each by one axis alone, so by the skill this is a structural
problem, not a fourth round. Three of this hunt's causes are one rule kept by a copy at every site instead of by
its owner: the held-key and layout rule (B174, B185: every keydown handler outside the keymap reads `e.key` itself;
Q2's one key router is the answer), "the document as the reader has it" (B177: each reader calls `store.snapshot()`
and only some fold Source first), and "what in Markdown is prose" (B175, B176: each transform and target decides
again, and only the case transforms guard links). Each cause row asks for a check that fails on the whole class.

### Yield, final, with rows

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision | Rows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HTX · every transform and copy-out against raw HTML, entities, ids and link destinations | 2 | 10 | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 100% | B175, B176, B191 |
| NBR · the case beside each reading fix since hunt 09 | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% | B175, B181, B189, B190 |
| CHD · a key heard or shown by its own rule, outside the keymap | 2 | 8 | 7 | 1 | 8 | 0 | 0 | 0 | 0 | 100% | B174, B185 |
| KEY · one keymap: every chord, where the reader presses it | 1 | 5 | 4 | 1 | 5 | 0 | 0 | 0 | 0 | 100% | B174, B178, B184, B185 |
| SNP · a whole-document reader that takes the store's bytes while typed Source is not folded | 2 | 5 | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 100% | B177 |
| BRW · a browsed folder gives names and first bytes, never more; typed paths and two spellings | 3 | 4 | 2 | 2 | 4 | 0 | 0 | 0 | 0 | 100% | B183 |
| BAK · state a page holds that its tab's address does not, lost on Back, reopen or a move | 2 | 4 | 3 | 0 | 3 | 0 | 0 | 1 | 0 | 75% | B179, B186, B187 |
| NBE · the case beside each editing and place fix since hunt 09 | 3 | 3 | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 100% | B182, B186, B193 |
| XPL · the column page and its table against what the guide promises | 1 | 4 | 3 | 1 | 3 | 1 | 0 | 0 | 0 | 100% | B179, B180 |
| STL · a row or target picked, acted on after its list was rebuilt | 3 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% | B180, B192 |
| UNO · unsaved work is never left behind, through the one owner and the new surfaces | 1 | 3 | 2 | 0 | 2 | 0 | 0 | 0 | 1 | 67% | B177, B188, B195 |
| LND · a landing started while the page mounts or sets ends where the newest asked | 3 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 100% | B194 |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 21 | 19 |
| 2 | 4 | 27 | 26 |
| 3 | 4 | 10 | 10 |

Overlaps (one finding, several axes):
- XPL-03: also BAK

## Axes proposed

### HKY · every keydown handler outside the keymap, against the held-key and modifier rule
- Round:
- Type: pattern
- Source: hunt-10 CHD (7 of 8 confirmed, alone), KEY-02, KEY-04; the verifiers' unprobed sites (the tab strip's Enter and Space, Versions and Places `d`)
- Lens: Assume every `keydown` listener that is not the keymap acts on a repeat, a stray Ctrl, Alt or Meta, or misses an AltGr character; list them all (`rg "addEventListener\('keydown'"`), drive each with a held key and with Ctrl+Alt, and find every one B174's helper has not reached. Run it after B174 lands, against its check.
- Start in: apps/desktop/src/
- Model: sonnet

### PRS · every core operation that walks Markdown text, against what is prose
- Round:
- Type: pattern
- Source: hunt-10 NBR (9 of 9), HTX (10 of 10)
- Lens: Assume every operation in `packages/core/src/operations/` and the extracts (`x-links`, `x-questions`, `slug`, the Jira and Slack labels and code macros) treats raw HTML, entities, `{#id}`, link destinations or code as prose, as the transforms did; find each one B175 and B176 do not cover.
- Start in: packages/core/src/operations/, packages/core/src/transforms/
- Model: sonnet

### FLD · every reader of a store, after B177
- Round:
- Type: invariant
- Source: hunt-10 SNP (5 of 5), UNO-03; SNP's not reached (the Facts card's "Line N of M", the Clip panel's section choice, a kit's `textOf`)
- Lens: Assume every `snapshot()` reader B177 did not route reads the bytes before typed Source; type in Source and take each panel, card, kit and command that reads the document.
- Start in: apps/desktop/src/frame/, apps/desktop/src/kits/, apps/desktop/src/left/panels/
- Model: sonnet

## For the next hunt

- **Extend:** HKY, PRS, FLD (above); BAK's lens on the pages not reached (the reply page after a rename, the
  Compare and Changes scratches, History's chosen commit); NBE's "case beside the fix" on whatever lands next.
- **Drop:** none: every axis found bugs alone. LND found one in 70 calls across every landing path: closed unless the
  geometry table's splice (#1055) changes the landing.
- **Converged:** none by two axes. Clean under one axis each and worth no cheap round: find's pattern per block
  (NBR), the buffer's `splice` and the CRLF guard under 70,000 fuzzed cases (NBE), the browsed-folder scope in
  `scope.rs` (BRW), landings queued back to back (LND). Waiting: BIG and COL (they need the machine quiet), and GIT
  (History never writes; it needs a catcher with `cargo test`).
