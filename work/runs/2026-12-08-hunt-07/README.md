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
