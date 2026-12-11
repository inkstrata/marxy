# Marxy dashboard
Updated Dec 11, 12:00 PT. Week of 2026-12-04.

## Last runs
- night: night-20261211-0829: queue 0 unstarted, ready rows 11, hunt yield 0 confirmed, stopped: nothing safe to start under lightOnly (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-11-night.md))
- day: day-20261211-0849: queue 0 unstarted, ready rows 8, hunt yield 0 (none run), stopped: carry-over done, owner at the machine (light-only boo... (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-11-day.md))
- now: now-20261211-0256: boost now run (owner at the machine, light only), stopped: owner's 10:00 end, all builders reported (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-11-now.md))
- friday: friday-20261204-1408: queue 1 unstarted (L27, waits on the scale-store PR), ready rows many, hunt yield 0, stopped: queue leftovers waiting... (7d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-friday.md))
- plan: plan-20261210-2202: week 2026-12-11 planned in #908: 14 pieces (B85, explorer F34-F40 chain, F32 history, B58, B66, B67); this week landed... (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-10-plan.md))

## Asks
none

## Next up
- 1 The tick and nightly tasks run their command: `osiris.ps1` registers... (S): merged #866
- 2 The node budget constant and the parse's node prediction wired into t... (S): merged #878
- 3 The rest of one parse per version: `commands/transform.ts` and `comma... (S): merged #879
- 4 A newer open cancels the older open's parse, node map and sliced rend... (M): merged #884
- 5 The parse worker starts in the browser build (worker bundle resolved... (S): merged #872
- 6 One history for Back and Forward that the keys and the head's buttons... (S): merged #864
- 7 The open path keeps to the file at hand: a repeat open of a clean, cu... (M): merged #884
- 8 Forward and a reopened tab land at the file's kept place: every open... (M): merged #893
- 9 Pages: a `marxy:` address opens a page of the app's own, the hue test... (M): merged #896
- 10 Retire `[strip]`: the key, its Settings row and its notices go; *stri... (S): merged #894
- 11 A kit's context: a kit's panel is given what it needs, not the app ha... (S): merged #899
- 12 Spike: git on a repository Marxy did not make, without running anythi... (S): merged #895

## Changelog
**2026-12-11**
- #930 feat(core): cap undo history by bytes and bound the line diff
- #934 refactor(core): split readRtf into a scanner, handlers, a text pipeline and a block assembler
- #935 refactor(open): split createOpenPath into modules over one shared state
- #937 feat(find): find matches a per-block rendered-text cache
- #942 perf(view): a Markdown page builds its whole block list only when the table cannot answer
- #941 refactor(archive): finish splitting the archive viewer into modules
- #939 test(scale): make the transform and list-parse growth checks robust on a loaded runner
- #940 perf(buffer): block Source text and edit fold read only the block
- #936 feat(frame): the spine places its marks from the page's geometry table
- #932 refactor(kinds): split the table lens into modules
- #933 refactor(archive): split the archive viewer into modules
- #931 feat(view): the holds keep the place the geometry table last saw; a link followed during an open wins
- #929 chore(viewers): mark the bounded queue loops
- #910 refactor(core): one owner each for a file's extension and a text's lines
- #918 feat(view): a Markdown page's geometry table mounts its blocks and answers the reader's place
- #926 feat(core): a JSON node index with lazy expansion and leaf decoding on demand
- #924 test(browser): hosted-Windows reds in compare, plain-text-large, single-instance and outline-rows
- #925 test(timing): make timing-sensitive unit tests robust on a loaded runner
- #917 test(browser): third slice, 26 more browser test files wait on conditions
- #913 test(browser): waits on conditions instead of sleeps in 33 browser test files
- #915 refactor(scale): read crumb widths once and mark 24 bounded loops in typeset, find and frame
**2026-12-10**
- #912 feat(scale): scale classes, the long-line trigger and a once-only notice
- #909 refactor(scale): bound 42 layout and query loops, batch two reads before writes
- #907 docs(work): the explorer's column page ruled
- #906 docs(work): the explorer: fifteen concepts, the owner's rulings and a build plan
- #898 ci: a nightly red only for a real red, and a hung aesthetics render capped
- #904 feat(kits): the tray and a file's reply as pages in a tab, the Side from a page, Export's notes feed
- #905 Owner's Marxy boost, 10-15 Dec: uncapped weekly, 90% 5-hour line
- #903 chore(scale): mark bounded loop queries, lower recorded counts
- #902 refactor(scheduler): move the remaining timer yield loops onto yieldToMain
**2026-12-09**
- #901 feat(kits): Notes, a kit behind its proposal: a rail button with a badge, every note by file, then the tray
- #897 perf(core): an edit decodes only around itself, not the whole file
- #900 fix(links): Within this file finds a heading by the id a click lands on
- #899 refactor(kits): a kit's context, given to pages and kits' panels without the app handle
- #891 plan(week): re-plan 2026-12-04: the landed pieces, then the kits
- #893 fix(frame): Forward and a reopened tab land at the file's kept place
- #896 feat(pages): a marxy: address opens a page of the app's own, the hue test first
- #895 docs(reports): git spike, reading history without running what a repository names
- #894 refactor(config): retire the [strip] table, key, Settings row and notices
- #884 fix(open): a newer open replaces an older one; repeat opens and mid-open rewrites
- #890 docs(work): bug hunt 07: 14 findings, 9 rows
- #887 feat(auto): the owner can tell an agent to merge, and the gate honours it
- #888 docs(work): the kits rulings, written into the design, the spike and the idea pass, with a triage of Notes, Git and Backup
- #886 refactor(kits): the mod table is the kit table
- #889 fix(export): saving a page no longer repeats the whole document after its first block
**2026-12-08**
- #861 fix(find): select all copies the whole file's bytes; find counts again after KaTeX and the code pass
- #883 fix(links): an anchor lands on any heading's own id, percent-encoded or not
- #885 docs(work): the explorer, a design: Finder's column view over the whole disk, with a prototype
- #876 docs(work): what real pages would cost, read from the code
- #881 docs(work): mods, what comes next: an idea pass
- #870 docs(work): mods, a design: one shape for Marxy's features, names for the five places, a prototype
- #880 feat(linux): open files from the desktop and install for one user
- #875 feat(rail): order, group and leave out the rail's buttons with rail in config.toml
- #877 feat(foot): the pane draws a viewer's strip under its page
- #866 fix(auto): Osiris tasks start auto.mjs through run.cmd, so they run again
- #882 fix(view): a file opened for the first time starts at its top
- #862 plan(week): 2026-12-04
- #878 feat(scale): node budget and predicted page nodes
- #879 fix(transforms): no second parse for a file with a byte-order mark or CR line ends
- #874 refactor(mods): one table for the rail, its tips, the drawer's heads, commands and chords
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

## Waiting for you
- Decisions to tick in the plan: #908
- PR #938 test(browser): hosted Windows budgets and Chromium for the...: waits for the owner: CODEOWNERS paths .github/workflows/browser-windows.yml
- PR #911 feat(shell): browsed folders, the explorer's listing and th...: waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/capabilities/main.json
- PR #908 plan(week): 2026-12-11: plan has no intake
- PR #892 feat(auto): a now run always starts: waits for the owner: CODEOWNERS paths .claude/skills/night/SKILL.md, scripts/auto/README....
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...
- R22 Backup's shape: where the copies Versions keeps go, and Marxy's own things out to one file and back...
- R25 Atlas needs a design pass before it is built: what the map is, what weighing may read (a whole tree...

## Health
- main CI: in_progress, 30m ago
- windows: ok, verify failed, 30h ago, installer exit 0; kept D:\Dev\marxy\builds\20261210-0549-7aa74d49\Mar...
- macos: ok, 3h ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup macos: 4d ago

## Budget
- last usage reading: 3h ago
- automation this week: 82% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
