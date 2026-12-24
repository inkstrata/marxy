# Bug hunt 11

**Goal.** The owner asked for a bug catch (19 Dec, a session the owner drove: "Marxy bug catch"). Budget at the start: 5-hour 35%, weekly 14%. The owner is at the machine, so four catchers at most at once.

**Owner reports.** None.

**Base.** `origin/main` at 9ac67008, rebased onto ca0d0a64 before landing.

**Axes.** No Opus planner (a targeted hunt): the orchestrator took hunt 10's proposed HKY (B174 had landed) and added three axes aimed at what merged since hunt 10, FMN (file menu, rename-follow), VCD (viewer cards, the kinds table, sizes) and GEO (the spliced geometry table). Round 2 extended what found bugs alone into what round 1 did not reach: IME (from HKY-04), REN (from FMN-01, FMN-04, FMN-05), CRD (from VCD). PRS and FLD, also proposed, were left out: B175 and B177 are open rows.

**Catch.** Round 1: 15 findings (FMN 7, HKY 4, VCD 3, GEO 1). Round 2: 19 findings (IME 5, REN 4, CRD 10). No catcher ran out of budget; every verifier was a fresh Sonnet.

**Verify.** 34 verdicts: 23 confirmed, 7 plausible (REN-01 to REN-04, IME-03, IME-05, CRD-08: they need the real Windows watcher, a WebKit IME or the real shell), 2 not reproduced (FMN-02, FMN-03: the real watcher diffs two snapshots, so the memory shell's one-batch delete and re-create never happens), 2 duplicates (FMN-07 of FMN-06, CRD-10 of CRD-04).

## Result

10 tracker rows, B216 to B225 (`triage.md` has every finding's outcome):

- **S1, top of Next:** B216, the IME composition keys act as plain keys: Escape in a margin note throws the whole note away (IME-01; raised to S1 by the owner's ruling on B195 that silent loss of typed text is S1), Enter adds a transform step, runs a go-to, steps Find.
- **S2 in Next:** B217 (held keys on the left drawer's rows: Transforms undo, the Notes panel's `d`, Kits; `check-listeners` misses named handlers), B218 (a rename by another program leaves the encoding choices, notes, a background tab, its pin and its Recent line under the old name), B219 ("Open all" in Places opens only one file).
- **S2 in Later:** B220 (a `.gz` card's unpacked size comes from the last four bytes).
- **To try in a real window:** B225 (Windows case spellings and a renamed folder).
- **S3 in Later:** B221 to B224 (the cards say more than their source: durations, dates, MP3 length, archive totals, unreadable files; Back after an outside change).

**Reported as structural.** None: round 2 found bugs, but each was found by one axis alone and round 3 was not run, so the skill's third-round rule does not apply. Two causes are one rule kept by a copy at every site: the composing key (B216: every text field decides for itself, one helper at the keymap's side would end it) and "every holder of a path key moves on a rename" (B218, B225: no list says which holders there are).

### Yield, final, with rows

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision | Rows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CRD · the cards and listings VCD did not reach: PDF, media, fonts, tar, 7z, gz | 2 | 9 | 8 | 1 | 9 | 0 | 0 | 0 | 0 | 100% | B220, B221, B222, B223 |
| IME · text fields and keys that act on composition, a repeat or AltGr outside the keymap | 2 | 5 | 3 | 2 | 5 | 0 | 0 | 0 | 0 | 100% | B216 |
| FMN · the one file menu and what follows a file renamed or moved, against its writing rule | 1 | 6 | 4 | 0 | 4 | 0 | 0 | 0 | 2 | 67% | B218, B219 |
| HKY · every keydown handler outside the keymap, after the held-key fix | 1 | 4 | 4 | 0 | 4 | 0 | 0 | 0 | 0 | 100% | B216, B217 |
| REN · what a rename, a folder move or a case change leaves under the old name | 2 | 4 | 0 | 4 | 4 | 0 | 0 | 0 | 0 | 100% | B225 |
| VCD · the new viewer cards, the one kinds table and sizes, against what the guide says | 1 | 3 | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 100% | B222, B223 |
| GEO · the page's geometry table after a splice, a fold, a moved section and a late landing | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 100% | B224 |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 14 | 12 |
| 2 | 3 | 18 | 18 |

## Axes proposed

### IME · the fields and keys still outside the one composing helper
- Round:
- Type: pattern
- Source: hunt-11 IME (3 of 5 confirmed, alone), HKY-04
- Lens: Assume B216's helper missed a text field or key handler; after it lands, list every `keydown` that reads `Enter`, `Escape` or an arrow and drive each with a composing event and keyCode 229; take the sites hunt 11 did not read (`commands/log.ts`, `look/pop.ts`, notices, `studio/shelf.ts`, the Source editor), in a WebKit window.
- Start in: apps/desktop/src/
- Model: sonnet

### REN · every path-keyed holder, after B218
- Round:
- Type: pattern
- Source: hunt-11 FMN-01, FMN-04, FMN-05, REN-01 to REN-04
- Lens: Assume B218's list of holders is short by one; take `kinds`, `trust`, `positions`, "Reopen closed tab", the saved tab sets in `frame.json`, `layout.json` and a dirty background tab, rename the file, rename its folder, and change its case, on Windows.
- Start in: apps/desktop/src/files/, apps/desktop/src/document/
- Model: sonnet

### PRS · every core operation that walks Markdown text, against what is prose
- Round:
- Type: pattern
- Source: hunt-10 NBR, HTX (carried: waits for B175)
- Lens: as hunt 10 proposed it; run it once B175 lands.
- Start in: packages/core/src/operations/
- Model: sonnet

### FLD · every reader of a store, after B177
- Round:
- Type: invariant
- Source: hunt-10 SNP (carried: waits for B177)
- Lens: as hunt 10 proposed it; run it once B177 lands.
- Start in: apps/desktop/src/frame/, apps/desktop/src/kits/
- Model: sonnet

## For the next hunt

- **Extend:** IME, REN (above) once B216 and B218 land; CRD's lens on the PDF read failing after open and on zst, xz and bz2 sizes; PRS and FLD when B175 and B177 land.
- **Drop:** GEO: 60 tool calls under the main lens, random edit, undo, move, fold, scroll and resize sequences on 400 to 2,500 block pages against a fresh build, matched every time. Closed unless the splice changes again.
- **Converged:** none by two axes. Clean under one axis each: `view/mounted-set.ts` `spliceTable`, `depths/depth-maths.ts` `mapRange` on moved sections, `landOn` after edits (GEO); `files/menu.ts`, `files/commands.ts`, `explorer/goto.ts` (FMN); `packages/core/src/viewer/size.ts`, the kinds table against `docs/file-kinds.md`, Metadata Facts for CR, CRLF, UTF-16 and Shift_JIS files (VCD); `tab-row.ts`, `explorer/page.ts` `ONCE_KEYS`, `tray/page.ts` `d` (HKY).
