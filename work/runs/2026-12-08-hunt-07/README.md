# Bug hunt 07

**Goal.** The owner asked for a bug catch (8 Dec, a session the owner drove). The budget gate (`--job now`) allowed
it with about 5% weekly headroom, so this hunt takes the small shape: no planner, four Sonnet catchers over what
changed on `main` since hunt 06 landed (34 merges, 3f54752c..1e481bde), one round, verification on the other
model, then triage.

**Owner reports.** None.

**Base.** `origin/main` at 1e481bde.

## Axes

MOD (mods table, rail config, chords), FOOT (the foot strip), LFE (line ends, BOMs, the LF copy), HIS (history,
held keys, the Line, find, opening files). Details in `axes.md`.

## Round 1: catch

| Axis | Findings | S1 | S2 | S3 | Tool calls | Not reached |
| --- | --- | --- | --- | --- | --- | --- |
| MOD | 2 | 0 | 0 | 2 | 47 | panel commands absent from the Line until the idle panel load; live `rail` on a hand edit; the real window |
| FOOT | 2 | 0 | 0 | 2 | 41 | a notice pill over the foot; leaving split; rapid tab clicks; the real window |
| LFE | 3 | 0 | 1 | 2 | 47 | outline move, code-run copy offsets, the 4 KB byte map, non-UTF-8 encodings through copy and transform |
| HIS | 7 | 0 | 1 | 6 | 72 | `onOpenFiles` in `shell/tauri.ts`, held scroll keys in viewers, Source mode remembered per file |

14 findings, no S1. FOOT waited about eight hours on a tool-permission prompt; its work itself was short. Clean under
the lenses, by probe: duplicate command ids and chords (none), `rail = []`, the foot's listeners and resize observer,
the foot across kind changes and in a split, 4000-image strips, `lfParseOf` against a direct parse (4000-input
fuzz), `foldText`/`leaveSourceMode` saved bytes, `:N` on CRLF and CR files and wrapped paragraphs, history across a
split, a burst of system opens with a missing file, first open at the top.

## Round 1: verify

Three Sonnet verifiers (A: LFE, MOD; B: HIS-01 to 04 and 06; C: HIS-05, HIS-07, FOOT), none of them a catcher.
13 confirmed, 1 by design (HIS-03: `docs/keys.md` lists what a held key repeats), no duplicates. LFE-02 was lowered to
S3: the guard does widen an insertion at a CRLF line's end, but no reader gesture reaching it was found. No S1, so no
proof needed the orchestrator's own reading.

| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HIS · history, held keys, the Line, find and opening files | 1 | 7 | 6 | 0 | 6 | 0 | 0 | 0 | 1 | 86% |
| LFE · line ends, byte-order marks and the LF copy of the parse | 1 | 3 | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 100% |
| FOOT · the foot strip under the page | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% |
| MOD · the mods table, the rail config and the chords it now owns | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 100% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 14 | 13 |

## Rounds: stopped after one

Round 1 confirmed 13, which would allow a second round, but the budget gate left 2% weekly headroom with an allowance
of 0.3% per slot when verification started, so the hunt stops here. Every axis found bugs alone at high precision;
the next hunt should extend them (see triage.md, "For the next hunt").
