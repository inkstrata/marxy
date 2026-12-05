# Marxy dashboard
Updated Dec 4, 18:18 PT. Week of 2026-11-27.

## Last runs
- night: night-20261204-0830: queue 1 unstarted, ready rows 20+, hunt yield 0 (no hunt), stopped: queue held (L27 waits for L21's merge), 2 of 3 pie... (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-night.md))
- day: day-20261204-0849: queue 1 unstarted (waits on scale-store), ready rows 25, hunt yield n/a, stopped: queue empty after one top-up (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-day.md))
- now: now-20261204-1727: queue 1 unstarted (L27 waits on #860), ready rows 25, hunt yield n/a, stopped: topped-up pieces done (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-now.md))
- friday: friday-20261204-1408: queue 1 unstarted (L27, waits on the scale-store PR), ready rows many, hunt yield 0, stopped: queue leftovers waiting... (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-friday.md))
- plan: plan-20261204-0819: week of 2026-12-04 planned in #862: six pieces (B56 tick and nightly task action, L27, B36 rest, B37, B23, B44); last w... (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-plan.md))

## Asks
none

## Next up
- 1 The geometry table's core as a pure byte model: one record per top-le... (M): merged #845
- 2 The rest of slice 4: `carriesMarkdown` linear per line, and lines cou... (S): PR #846 open (no finished ci run on main to judge)
- 3 The weekly clean keeps untracked, non-ignored work under `dist`, `tar... (S): merged #858
- 4 Mixed CRLF and LF endings: the caret never rests between a CR and its... (M): PR #853 open (no finished ci run on main to judge)
- 5 The byte map's checkpoints start at a character start in single-byte... (S): PR #854 open (no finished ci run on main to judge; merge state is DIRTY, not CLEAN)
- 6 The palette, the outline and Transforms read the store's parse instea... (M): merged #856
- 7 The merge gate reads markers strictly: run and model required, `>=` f... (S): PR #855 open (no finished ci run on main to judge; merge state is DIRTY, not CLEAN)
- 8 The scale record's store half: the store builds the record at open an... (M): merged #860
- 9 The node budget constant and the parse's node prediction wired into t... (S): not started
- 10 Find, select all and copy over the model's per-block text cache, fold... (M): PR #861 open (no approval of the current head; labelled hold)

## Changelog
**2026-12-04**
- #858 test(work): the weekly clean archives untracked files under target, node_modules and .venv
- #859 fix(desktop): keep parse-worker state in a closure and rename find's walk helper
- #860 feat(store): the snapshot carries the scale record
- #864 fix(nav): Alt+Left and Alt+Right step the same history as the head's buttons
- #867 fix(keys): a held page key runs its command once
- #868 fix(reading): read plain text the parse cannot cut as lines from 1 MiB
- #869 fix(find): a typed space matches a line break in the page text
**2026-12-02**
- #856 fix(parse): read the store's parse in the changelog tools, outline move and Transforms on a BOM file
**2026-11-28**
- #852 feat(auto): start a Marxy run now, by asking
- #848 docs(work): bug hunt 05: 12 findings, 7 rows
- #845 feat(core): the page as a byte model
- #849 docs(work): bug hunt 06: 32 findings, 14 rows
- #851 plan(week): re-plan 2026-11-27 for the hunts' data-loss rows
- #847 feat(theme): Indigo, an indigo night with warm text and periwinkle links, Chalk by day
- #850 feat(auto): the owner's asks: ad hoc issues built, reviewed and gate-merged alongside the queue
- #842 docs(work): bug hunt 04: 19 findings, 13 rows
**2026-11-27**
- #844 feat(auto): hold merges on a red main, plan decisions, nightly browser CI
- #843 feat(auto): never run dry, triage to root causes, targeted hunts that learn, and run summaries on the dashboard
- #841 fix(auto): gate, cleanup and presence safety; a Friday final sweep up to 90% of the 5-hour limit
- #840 feat(work): stand down while the owner uses the machine, merge at any hour, weekly cleanup, a research-now profile
- #838 feat(work): the standing automation: scheduled runs, merge gate, budget governor, device installs, dashboard

## Waiting for you
- Decisions to tick in the plan: #862
- PR #870 docs(work): mods, a design: one shape for Marxy's features,...: labelled hold
- PR #866 fix(auto): Osiris tasks start auto.mjs through run.cmd, so...: waits for the owner: CODEOWNERS paths scripts/auto/README.md, scripts/auto/osiris.ps1, sc...
- PR #862 plan(week): 2026-12-04: plan has no intake
- PR #861 fix(find): select all copies the whole file's bytes; find c...: labelled hold
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...

## Health
- main CI: pending, 37m ago
- windows: no data yet
- macos: ok, 3d ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup macos: 5d ago

## Budget
- last usage reading: 18m ago
- automation this week: 51% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
