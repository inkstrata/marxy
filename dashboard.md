# Marxy dashboard
Updated Dec 5, 00:31 PT. Week of 2026-11-27.

## Last runs
- night: night-20261205-0830: queue unknown (not read), ready rows unknown, hunt yield 0 confirmed, stopped: not allowed: owner is using this machine (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-05-night.md))
- day: day-20261204-0849: queue 1 unstarted (waits on scale-store), ready rows 25, hunt yield n/a, stopped: queue empty after one top-up (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-day.md))
- now: now-20261204-1727: queue 1 unstarted (L27 waits on #860), ready rows 25, hunt yield n/a, stopped: topped-up pieces done (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-now.md))
- friday: friday-20261204-1408: queue 1 unstarted (L27, waits on the scale-store PR), ready rows many, hunt yield 0, stopped: queue leftovers waiting... (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-friday.md))
- plan: plan-20261204-0819: week of 2026-12-04 planned in #862: six pieces (B56 tick and nightly task action, L27, B36 rest, B37, B23, B44); last w... (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-plan.md))

## Asks
none

## Next up
- 1 The geometry table's core as a pure byte model: one record per top-le... (M): merged #845
- 2 The rest of slice 4: `carriesMarkdown` linear per line, and lines cou... (S): merged #846
- 3 The weekly clean keeps untracked, non-ignored work under `dist`, `tar... (S): merged #858
- 4 Mixed CRLF and LF endings: the caret never rests between a CR and its... (M): merged #853
- 5 The byte map's checkpoints start at a character start in single-byte... (S): merged #854
- 6 The palette, the outline and Transforms read the store's parse instea... (M): merged #856
- 7 The merge gate reads markers strictly: run and model required, `>=` f... (S): merged #855
- 8 The scale record's store half: the store builds the record at open an... (M): merged #860
- 9 The node budget constant and the parse's node prediction wired into t... (S): not started
- 10 Find, select all and copy over the model's per-block text cache, fold... (M): PR #861 open (no approval of the current head; labelled hold)

## Changelog
**2026-12-04**
- #854 fix(encoding): map file bytes past 4 KB to the right character
- #871 fix(startup): a system open naming several files opens each of them
- #855 docs(work): drop the gate-marker row, already fixed on main
- #846 perf(reading): carriesMarkdown scans links in one pass and stops at 50,000 lines
- #853 fix(source): keep a CRLF line ending whole in a mixed-ending file
- #863 fix(find): mark tens of thousands of page matches without a RangeError
- #865 fix(source): the Line's :N and / put the caret on the target line
- #872 fix(document): start the Markdown parse worker in the browser build
- #873 perf(links): find every written path in one pass over the text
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

## Waiting for you
- Decisions to tick in the plan: #862
- PR #876 docs(work): what real pages would cost, read from the code: labelled hold
- PR #870 docs(work): mods, a design: one shape for Marxy's features,...: labelled hold
- PR #866 fix(auto): Osiris tasks start auto.mjs through run.cmd, so...: waits for the owner: CODEOWNERS paths scripts/auto/README.md, scripts/auto/osiris.ps1, sc...
- PR #862 plan(week): 2026-12-04: plan has no intake
- PR #861 fix(find): select all copies the whole file's bytes; find c...: labelled hold
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...

## Health
- main CI: success, 2h ago
- windows: no data yet
- macos: ok, 3d ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup macos: 5d ago

## Budget
- last usage reading: 0m ago
- automation this week: 0% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
