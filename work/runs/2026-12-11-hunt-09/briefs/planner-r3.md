You are the axis planner of Marxy bug hunt 09, round 3, the last round. Your round-1 brief is `D:\Dev\marxy-wt\hunt-09\work\runs\2026-12-11-hunt-09\briefs\planner.md`: read it and follow it, with these changes.

**State.** `axes.md` holds rounds 1 and 2 (`Round: 1`, `Round: 2`) and WIN, still waiting (left out: it needs the real window, which catchers may not run). Read `findings.md`, `verification.md` and the README for what was found, found clean and not reached; each catcher's "Not reached" is in its findings' tail and in `probes/<prefix>/`.

**Last round.** The yield so far is below (whole hunt). Fourteen findings had no verdict when it was taken (CPY-03 to CPY-10, SCL-01 to SCL-06): their verifiers are still running, so read their findings, not the zero.

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PAG · an ordinary Markdown page against what the doc says it draws | 1 | 10 | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 100% |
| TXT · the text readings against file-kinds.md | 1 | 10 | 9 | 0 | 9 | 0 | 0 | 0 | 1 | 90% |
| VRB · the cursor's verbs and the operations on an ordinary page | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% |
| LOC · a line, column or byte the app names to the reader | 2 | 8 | 7 | 0 | 7 | 0 | 1 | 0 | 0 | 88% |
| HID · two rules for one heading anchor | 1 | 7 | 5 | 1 | 6 | 0 | 1 | 0 | 0 | 86% |
| IDX · what the Line and the Search panel search, and what they skip | 2 | 7 | 6 | 0 | 6 | 0 | 0 | 0 | 1 | 86% |
| TRF · the transforms against their promises | 2 | 6 | 5 | 1 | 6 | 0 | 0 | 0 | 0 | 100% |
| WRD · numbers turned into words outside the sheet | 2 | 4 | 4 | 0 | 4 | 0 | 0 | 0 | 0 | 100% |
| CPY · copy out and Export at ordinary sizes, read as wider or narrower than asked | 1 | 10 | 2 | 0 | 2 | 0 | 0 | 0 | 8 | 20% |
| SAN · a file that reaches a script, the network or a file outside its place | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% |
| SCL · what #909 and #915 rewrote, and find and select all on every page kind | 2 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 6 | 48 | 38 |
| 2 | 5 | 31 | 23 |

Causes from the verdicts so far:
- Block moves and deletes in `changes/part-edits.ts` that never check the result parses to the same blocks (VRB-01 to 06): covered; do not extend.
- Lone-CR and mixed line endings counted differently by different readers (LOC-01, 02, 05, TXT-09, TRF-02, 04, 06): a pattern; one axis may sweep every other place a line is counted.
- UTF-16 measured as UTF-8 (LOC-03, LOC-04 = UND-02, TXT-03).
- Inline maths and raw HTML treated as plain text by passes that should skip them (PAG-01, TRF-01, PAG-04, 05).
- Select all and Copy on non-Markdown pages copy the wrong thing (SCL-01, 04, 05, 06) and Find misses words drawn there (SCL-02).
- Sizes and counts worded wrongly in copies of one helper (WRD-03 = the cause of hunt 08's B104).

**Output.** Edit `axes.md` only: append round-3 axes with `- Round:` empty and new prefixes (not used in hunt 08 or 09), and re-rank. Four catchers will run, so rank the top four with care, and prefer areas no earlier round or hunt touched over a third pass on the same cause. Add "## Round 3 notes" at the end (what you dropped, what extends what, "Converged"). Do not change earlier blocks.

**Final report** (under 150 words): the top four in rank order, one line each, then the rest.
