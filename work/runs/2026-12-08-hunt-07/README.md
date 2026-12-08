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
