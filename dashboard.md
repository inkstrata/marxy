# Marxy dashboard
Updated Jan 2, 13:00 PT. Week of 2026-12-25.

## Last runs
- night: night-20270102-0829: 1 opened (draft), 1 repaired, stopped: queue piece needs a decision (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2027-01-02-night.md))
- day: day-20270102-0849: 1 opened, 0 repaired, stopped: queue empty (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2027-01-02-day.md))
- now: now-20261231-1754: 2 opened, 3 repaired, stopped: the run's three-hour cap (2d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-31-now.md))
- friday: friday-20270101-1410: 1 opened, 0 repaired, stopped: queue blocked (F73 waits on F71; F71's grant needs main.rs, which #1231 changes) (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2027-01-01-friday.md))
- plan: plan-20270101-0819: 1 opened, 0 repaired, stopped: plan written and approved (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2027-01-01-plan.md))
- cloud: cloud-20261224-2355: 75 opened, 75 merged by the gate, stopped: the owner's time was up (8d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-25-cloud.md))

## Asks
- #1237 Unfold the lines a report cites, in place: PR #1243 open (no approval of the current head; labelled hold)
- #1238 Answer a report's questions where it asks them: held (label hold)
- #1239 Show the files an agent's session touched: held (label hold)
- #1240 Mark the names in a report whose files changed since: held (label hold)
- #1241 Read a second review against the first, by finding: held (label hold)
- #1242 Drag back through a page's earlier copies: held (label hold)

## Next up
- 1 Carry-over, #1144: a path, a `path:line` or a file's name in a page l... (M): merged #1144
- 2 Carry-over, #1128: a 1 MB page's first screen within a second, and no... (M): merged #1128
- 3 Carry-over, #1132: the columns follow the disk (M): merged #1132
- 4 What Lockdown needs of the shell's record of what it can do: links, *... (M): not started
- 5 Carry-over, built on its branch: what Marxy keeps of unsaved text is... (S): merged #1146
- 6 A report's findings as they are drawn (`reports/2026-12-24-report-pag... (M): merged #1145
- 7 Lockdown: one setting that holds every page at Read and refuses, in R... (M): merged #1148
- 8 Run: one HTML file's scripts under a grant for that file, asked once... (M): merged #1233
- 9 A running page's console: its errors, what it logs and what it was re... (S): PR #1236 open (draft; no approval of the current head)
- 10 *What changed* marks what the other program changed, all of it and no... (M): not started
- 11 *Open all* waits for the answer about each unsaved file, and a right-... (S): not started
- 12 The gate runs the quick checks over the tree a merge would make, and... (S): merged #1155

## Changelog
**2027-01-02**
- #1233 feat(app): an HTML page runs its scripts after one press, sealed and offline
**2027-01-01**
- #1235 perf(selection): a big page's first part answers a click, the verbs and a link to a heading
- #1232 feat(auto): new ideas come to the owner as demos to approve or deny
- #1234 docs(decisions): Marxy may say what changed
- #1231 fix(shell): Lockdown looks up no server the reader has not opened from
- #1150 fix(since): a document no pane shows any more is let go, and the gate's report page test holds its face
- #1148 feat(shell): Lockdown keeps Marxy to the file it shows
**2026-12-31**
- #1229 test(view): a page's menu has Print in the link-any-file case
- #1228 test(window): the window check's Search word and columns case hold on Windows
**2026-12-27**
- #1112 plan(week): 2026-12-25

## Waiting for you
- Decisions to tick in the plan: #1230
- PR #1243 feat(names): a name that cites a line shows those lines bel...: labelled hold
- PR #1230 plan(week): 2027-01-01: plan has no intake
- PR #1067 docs(work): design the verbs that change files: labelled hold

## Health
- main CI: success, 13h ago
- windows: ok, verify failed, 7h ago, installer exit 0; kept D:\Dev\marxy\builds\20270102-0556-ecfccaea\Mar...
- macos: ok, 3d ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup windows: 13d ago
- last cleanup macos: 6d ago

## Budget
- last usage reading: 22h ago
- automation this week: 0% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5, ideas 52 4 * * * (PT)
