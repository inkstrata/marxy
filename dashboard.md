# Marxy dashboard
Updated Dec 15, 13:00 PT. Week of 2026-12-11.

## Last runs
- night: night-20261215-0030: queue 12 unstarted, ready rows 6, hunt yield 0 confirmed (no hunt), stopped: carry-over only (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-15-night.md))
- day: day-20261215-0849: queue 13 unstarted (2 started, 1 skipped), ready rows 6, hunt yield none (not run), stopped: pieces done, light-only (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-15-day.md))
- now: now-20261215-0317: queue 12 unstarted, ready rows 6, hunt yield 0 confirmed, stopped: queue paced (two pieces, owner at the machine, boost) (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-14-now.md))
- friday: friday-20261204-1408: queue 1 unstarted (L27, waits on the scale-store PR), ready rows many, hunt yield 0, stopped: queue leftovers waiting... (11d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-friday.md))
- plan: plan-20261210-2202: week 2026-12-11 planned in #908: 14 pieces (B85, explorer F34-F40 chain, F32 history, B58, B66, B67); this week landed... (5d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-10-plan.md))

## Asks
none

## Next up
- 1 The Windows nightly green: `check:tauri` counts the proposals from th... (S): merged #947
- 2 The explorer's shell: browsed folders, `browse_dir`, `read_rest`, the... (M): not started
- 3 This computer: Home and the volumes on each system, three made-up com... (S): merged #990
- 4 Files kept online are flagged and never read on rest; after 3 (S): merged #998
- 5 The column page at `marxy:files`, reached by its address: columns fit... (M): merged #999
- 6 The column page replaces the folder page; `frame/folder-page.ts` goes... (S): merged #1005
- 7 A file's first lines at the top of the facts column after a rest; aft... (S): PR #1023 open (no approval of the current head; ci has not passed)
- 8 Pictures in the rows anywhere on the disk, rows on screen only; after... (S): not started
- 9 The glance: Space opens a read-only tab in the Side that follows the... (M): not started
- 10 The table view: `v`, Name, Kind, Size, Changed, sorted by header; aft... (M): not started
- 11 History, read-only: a file's commits in Versions through the three gi... (M): PR #1022 open (no approval of the current head; ci has not passed)
- 12 No 2 MB action holds the page: closing the palette after a command, a... (M): PR #949 open (draft; no approval of the current head)
- 13 A position that splits a CRLF moves before the CR in Source's Replace... (S): merged #946
- 14 Copy as Markdown of a whole file with a byte-order mark leaves the ma... (S): merged #948
- 15 Typed Source text and staged changes count as unsaved everywhere: Exp... (M): merged #997
- 16 Source on a 2 MB page holds one task under 500 ms again: the mounted-... (S): PR #1006 open (draft; no approval of the current head)
- 17 Export as a web page keeps heading ids, footnotes as a list with numb... (S): PR #993 open (waits for the owner: CODEOWNERS paths packages/core/src/sanitize/index.ts, packages/core/...)
- 18 Select all then Copy on a viewer's page copies that page, and on a lo... (M): merged #994
- 19 A file not in UTF-8 reads in its own encoding on every path, not only... (M): merged #1007
- 20 Logs from the writers the doc lists get heads: ANSI-coloured levels,... (S): merged #1000
- 21 A raw HTML block is a part of the page: the cursor stops on it, `v` t... (S): PR #1001 open (no approval of the current head; waits for the owner: CODEOWNERS paths packages/core/src/...)
- 22 A log's entry keeps its stack, and a patch's last hunk stops at the n... (S): merged #1014
- 23 Spreadsheet number and date formats show the value Excel shows: scali... (M): merged #1021
- 24 Lists and comments in Word and ODT table cells read as written: items... (M): PR #1020 open (main is red: fix it first)
- 25 After a click on a heading, `d` and Alt+arrows act on the section, as... (S): merged #991
- 26 Outline: "Notes 2" and the second "Notes" get different row keys, so... (S): merged #1018
- 27 "Tabs to spaces" on a file with a byte-order mark gives the first lin... (S): merged #1004
- 28 A PowerShell command ending in a path's backslash does not swallow th... (S): merged #1003
- 29 Photo exposures under a second read as taken: 0.6 s, not 1/2 s (S): merged #1002
- 30 A wheel over a rail panel scrolls that panel, never the page behind it (S): merged #992
- 31 The README gives `browser-nightly` 240 minutes, and the day triage re... (S): PR #1013 open (waits for the owner: CODEOWNERS paths .claude/skills/night/SKILL.md, scripts/auto/README....)
- 32 One hung volume never holds This computer: each volume's size asked o... (S): merged #1019
- 33 Metadata follows the explorer's cursor: the listing's facts, or the g... (S): not started
- 34 Getting there: This computer at the head of Places, an editable path,... (M): not started
- 35 The explorer in a narrow window: one column of tall rows, the glance... (S): not started
- 36 A kit's panel in the Side, through the Side's one owner that piece 9... (M): not started
- 37 Look is a kit: Looks in the Drawer, Dials in the Side, the open docum... (L): merged #955
- 38 The specimen and Fit as the app's own pages, reached from *Try it on*... (M): not started
- 39 What is left of the geometry table over the byte model; after 16 (sam... (L): merged #942

## Changelog
**2026-12-15**
- #1021 fix(sheets): number and date formats show what Excel shows
- #1014 fix(parts): a log entry holds its stack, a hunk ends at the next file header
- #1019 fix(shell): a hung volume no longer holds This computer
**2026-12-14**
- #1018 fix(outline): unique row keys for headings named like numbered ones
- #1017 fix(notes): margin notes move down when the note above grows after placement
- #1016 fix(test): green the three red nightly guard tests
- #1015 fix(test): crafted pages pin the column centred (main red since #1012)
- #1012 feat(page): the column sits Offset, with a Column setting
**2026-12-13**
- #1010 refactor(theme): give the start side of the column its own room for hangs
- #1011 feat(page): Marxy's own pages follow the Column setting
- #1009 feat(page): code and log pages fill the pane from the gutter in Read
- #1008 docs(work): where the column sits, a design for the left margin
- #998 feat(shell): files kept online are flagged and never read on rest
- #1007 fix(encoding): the Line's file preview and the Links peek read a file in its own encoding
- #991 fix(commands): d and Alt+arrows act on the whole section after a click on a heading
- #992 fix(theme): keep the wheel inside the rail and its panels
- #997 fix(unsaved): one owner for whether a file has unsaved changes
- #1003 fix(core): a trailing backslash continues a terminal command only under shell prompts
- #1005 feat(explorer): the column page replaces the folder page
- #1002 fix(viewer): short photo exposures that are not 1/n read as seconds
- #1004 fix(transforms): tabs to spaces ignores a byte-order mark on the first line
- #1000 fix(log): heads for coloured, IPv6 access, syslog and time-only logs
- #999 feat(explorer): the column page at marxy:files, with This computer, columns, crumbs, keys and facts
- #994 fix(viewers): Select all on a viewer's page selects that page, not the rail
- #996 plan(week): re-plan of 13 December, every ready row in triage order
- #990 feat(shell): this computer lists Home and the volumes
- #995 chore(auto): the owner's boost runs to the Friday 18 December reset
- #960 docs(work): the Git kit, a design: what changed, a commit of the ticked files, git never writing a file, with a prototype
- #959 docs(work): History's row holds the two settings that stop git fetching a missing file
- #916 docs(work): a wheel over a rail panel scrolls the page behind it
- #988 test(browser): three nightly reds pass on any machine speed; the Source hold regression is tracked
- #986 chore(auto): the Osiris nightly starts at 05:15 instead of waiting for Windows' idle state
- #982 ci: a red unit file reruns alone before CI goes red; aesthetics off macOS; corpus sweep depth per job
- #969 fix(source): every writer of a whole store folds every pane's Source first
- #961 fix(encoding): Compare and Export read a path's text and bytes through one owner
- #938 test(browser): hosted Windows budgets and Chromium for the full-suite run
- #976 fix(nav): history keys on pages with no document; Save As merges doubled history steps
- #989 fix(test): the scrollTop grep guard skips test files (main red)
**2026-12-12**
- #970 fix(notes): a note by address is collected and gone to through its part's address
- #967 fix(copy): copy takes the text of a range as the page shows it
- #971 fix(parts): a part's range is its own object, not the hull of what was drawn
- #975 fix(keys): held rail chord acts once; all-wrong rail keeps the default
- #977 fix(position): keep a place for every page that scrolls
- #978 fix(view): keep focus and list order when the Foot strip redraws an item
- #979 fix(find): a typed space no longer matches across blocks
- #980 perf(core): offset table of a non-UTF-8 decode keeps checkpoints, not a word per unit
- #981 test(core): corpus sweeps leave the two big files out at quick depth; one build for the KaTeX acceptance file
- #983 feat(look): the painter takes a pane preview and a window scheme view
- #984 fix(state): say a set-aside or refused state file in the app, once
- #985 test(browser): two checks that read the lazy block list work again
- #974 fix(open): a link followed as the launch opens wins over its stored place
- #968 fix(export): keep every cell in JSON Lines with repeated, empty or short headers
- #972 refactor(look): the Studio's state moves into look/session.ts
- #973 fix(changes): part moves and deletes keep a blank line, re-indent and renumber
- #950 fix(notes): keep a note on delete and follow its line through a reorder
- #952 fix(state): damaged state files set aside first; refused writes said once and retried
- #956 fix(outline): the cursor follows a moved section
- #955 docs(work): Look as a kit: the controls in the Drawer and the Side, the open document as the preview
- #946 fix(source): a position that splits a CRLF moves before the CR
- #951 fix(open): ask before an open lands over text typed while it was read
- #953 fix(document): undo and redo put back exact bytes after stray bytes joined into a character
- #957 fix(read-as): a reread keeps each pane's own place
- #963 fix(changes): Part moves and removes refuse an edit that would change the page's blocks
- #965 fix(links): a link to Forms, Location or Cookie, or in another case, lands on its heading
- #966 fix(transforms): Leave inline maths and fenced selections alone
- #958 fix(notes): the Notes panel's edit holds its note or piece and refinds it on Enter
- #964 fix(parse): dollar amounts and shell variables stay text, not inline maths
- #962 fix(tray): a note being typed keeps its field when the tray changes
- #954 fix(tabs): Close the tabs to the right keeps the tabs to its left
- #947 fix(nightly): Windows reds: proposal count, sh check, prose growth timing
- #948 fix(copy): Copy as markdown of a whole file leaves the byte-order mark out
- #914 docs(work): bug hunt 08: 69 findings, 25 rows
**2026-12-11**
- #919 test(browser): links and undo-endings pass on hosted Windows
- #921 test(browser): three hosted-Windows reds, log, long-line and block-cache
- #923 docs(work): bug hunt 09: 103 findings, 47 rows
- #927 refactor(scale): mark bounded layout reads and queries in typeset, book viewer, memory shell
- #945 test(scale): the transform growth checks hold on a loaded Windows runner
- #928 perf(core): offset table with checkpoints, no per-unit tables
- #944 test(scale): timing checks hold on a loaded runner
- #943 perf(save): the save check hashes with the CPU's SHA instructions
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
- #918 feat(view): a Markdown page's geometry table mounts its blocks and answers the reader's place
- #926 feat(core): a JSON node index with lazy expansion and leaf decoding on demand
- #924 test(browser): hosted-Windows reds in compare, plain-text-large, single-instance and outline-rows
- #925 test(timing): make timing-sensitive unit tests robust on a loaded runner
- #917 test(browser): third slice, 26 more browser test files wait on conditions
- #913 test(browser): waits on conditions instead of sleeps in 33 browser test files
- #915 refactor(scale): read crumb widths once and mark 24 bounded loops in typeset, find and frame

## Waiting for you
- PR #1022 feat(versions): History, a file's git commits read-only: waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/capabilities/main.json
- PR #1013 docs(auto): browser-nightly 240 minutes; triage reads red-f...: waits for the owner: CODEOWNERS paths .claude/skills/night/SKILL.md, scripts/auto/README....
- PR #1001 fix(render): a raw HTML block is a part of the page: waits for the owner: CODEOWNERS paths packages/core/src/sanitize/hostile-fixture.test.ts,...
- PR #993 fix(export): keep heading ids, the list of notes and the co...: waits for the owner: CODEOWNERS paths packages/core/src/sanitize/index.ts, packages/core/...
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...
- R22 Backup's shape: where the copies Versions keeps go, and Marxy's own things out to one file and back...
- R27 The Git kit: what changed, each change as a diff, commit the ticked files, take the commit back, an...
- R25 Atlas needs a design pass before it is built: what the map is, what weighing may read (a whole tree...

## Health
- main CI: failure, 3h ago
- windows: ok, verify failed, 5d ago, installer exit 0; kept D:\Dev\marxy\builds\20261210-0549-7aa74d49\Mar...
- macos: ok, 14h ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup macos: 12h ago

## Budget
- last usage reading: 8m ago
- automation this week: 99% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
