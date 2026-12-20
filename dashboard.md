# Marxy dashboard
Updated Dec 20, 06:00 PT. Week of 2026-12-11.

## Last runs
- night: night-20261220-0030: queue 7 unstarted, ready rows n/a, hunt yield 0 (no hunt), stopped: allowance used on carry-over (small allowance) (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-20-night.md))
- day: day-20261219-0849: not allowed, no agents started, stopped: owner is using this machine (input 9 min ago) (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-19-day.md))
- now: now-20261219-0708: week of 2026-12-18 queue (plan PR #1033's head), stopped: the owner said stop (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-19-now.md))
- friday: friday-20261218-1409: queue 3 stale rows dropped, ready rows built 3, hunt yield none, stopped: soft stop (5-hour line) (2d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-18-friday.md))
- plan: plan-20261217-1845: week of 2026-12-18 planned early (#1033, approved at 577c6654): 19 pieces (presence and the nightly, B123 again, the wr... (3d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-17-plan.md))

## Asks
none

## Next up
- 1 The Windows nightly green: `check:tauri` counts the proposals from th... (S): not started
- 2 The explorer's shell: browsed folders, `browse_dir`, `read_rest`, the... (M): not started
- 3 This computer: Home and the volumes on each system, three made-up com... (S): merged #990
- 4 Files kept online are flagged and never read on rest; after 3 (S): merged #998
- 5 The column page at `marxy:files`, reached by its address: columns fit... (M): merged #999
- 6 The column page replaces the folder page; `frame/folder-page.ts` goes... (S): merged #1005
- 7 A file's first lines at the top of the facts column after a rest; aft... (S): merged #1023
- 8 Pictures in the rows anywhere on the disk, rows on screen only; after... (S): merged #1027
- 9 The glance: Space opens a read-only tab in the Side that follows the... (M): not started
- 10 The table view: `v`, Name, Kind, Size, Changed, sorted by header; aft... (M): merged #1048
- 11 History, read-only: a file's commits in Versions through the three gi... (M): merged #1022
- 12 No 2 MB action holds the page: closing the palette after a command, a... (M): PR #949 open (draft; no approval of the current head)
- 13 A position that splits a CRLF moves before the CR in Source's Replace... (S): not started
- 14 Copy as Markdown of a whole file with a byte-order mark leaves the ma... (S): not started
- 15 Typed Source text and staged changes count as unsaved everywhere: Exp... (M): merged #997
- 16 Source on a 2 MB page holds one task under 500 ms again: the mounted-... (S): PR #1006 open (draft; no approval of the current head)
- 17 Export as a web page keeps heading ids, footnotes as a list with numb... (S): merged #993
- 18 Select all then Copy on a viewer's page copies that page, and on a lo... (M): merged #994
- 19 A file not in UTF-8 reads in its own encoding on every path, not only... (M): merged #1007
- 20 Logs from the writers the doc lists get heads: ANSI-coloured levels,... (S): merged #1000
- 21 A raw HTML block is a part of the page: the cursor stops on it, `v` t... (S): merged #1001
- 22 A log's entry keeps its stack, and a patch's last hunk stops at the n... (S): merged #1014
- 23 Spreadsheet number and date formats show the value Excel shows: scali... (M): merged #1021
- 24 Lists and comments in Word and ODT table cells read as written: items... (M): merged #1020
- 25 After a click on a heading, `d` and Alt+arrows act on the section, as... (S): merged #991
- 26 Outline: "Notes 2" and the second "Notes" get different row keys, so... (S): merged #1018
- 27 "Tabs to spaces" on a file with a byte-order mark gives the first lin... (S): merged #1004
- 28 A PowerShell command ending in a path's backslash does not swallow th... (S): merged #1003
- 29 Photo exposures under a second read as taken: 0.6 s, not 1/2 s (S): merged #1002
- 30 A wheel over a rail panel scrolls that panel, never the page behind it (S): merged #992
- 31 The README gives `browser-nightly` 240 minutes, and the day triage re... (S): merged #1013
- 32 One hung volume never holds This computer: each volume's size asked o... (S): merged #1019
- 33 Metadata follows the explorer's cursor: the listing's facts, or the g... (S): merged #1049
- 34 Getting there: This computer at the head of Places, an editable path,... (M): merged #1052
- 35 The explorer in a narrow window: one column of tall rows, the glance... (S): merged #1054
- 36 A kit's panel in the Side, through the Side's one owner that piece 9... (M): merged #1050
- 37 Look is a kit: Looks in the Drawer, Dials in the Side, the open docum... (L): not started
- 38 The specimen and Fit as the app's own pages, reached from *Try it on*... (M): not started
- 39 What is left of the geometry table over the byte model; after 16 (sam... (L): not started

## Changelog
**2026-12-19**
- #1092 test(desktop): the real-window check reads sizes in the one size format
- #1097 test(desktop): fix test drift on the size format, file card and glance
- #1098 fix(kits): Metadata follows the explorer's cursor again, and Export on a glance says why
- #1096 fix(keys): the Enter and Escape of an IME composition are the input method's
- #1095 fix(keys): on a Mac, Control with a letter no longer runs the page's bare key
- #1090 feat(kits): every kit says when it cannot act on the focused tab
- #1076 fix(explorer): going into a folder is a step of Back, and Back keeps cursor and hidden names
- #1079 fix(keys): show no Mac-only chord off a Mac
- #1075 feat(files): what follows a file renamed or moved by another program
- #1086 feat(viewers): file, Reading and Facts cards lead with a verdict and its source
- #1088 fix(index): the Line reads headings of UTF-16, Shift_JIS and Latin-1 files as they open
- #1081 fix(explorer): Go to folder keeps the shell's canonical path
- #1085 feat(archive): sizes by kind, folder and file, with packed sizes
- #1084 fix(reading): YAML, TOML, JSONC and JSON Lines readers cut lines at CR as well as LF
- #1083 docs(work): rows from the review findings of 19 December
- #1077 feat(core): one kinds table, one size format, the writing rule
- #1078 fix(depths): folds and x-rays follow a moved last section
- #1082 fix(notes): a note on a repeated line follows its own section through a move
- #1080 fix(parts): a log with no recognised line head is one entry per line
- #1069 test: mend the two Windows nightly reds (Settings proposal count, re-registered watch)
- #1074 docs(spike): the trash, the refusing rename and the delete on Windows
- #1072 fix(look): a refused look write names the file that failed
- #1071 feat(keys): a held key runs a one-shot action once
**2026-12-18**
- #1068 feat(files): one file menu wherever a file is shown, and the file's verbs as commands that take the file
- #1064 fix(outline): moving a section keeps the blank line between the two
- #1047 docs(work): a rule for what the app says about a file, and the words it changes
- #1065 feat(menu): right-click in the left section: a panel's rows, head, empty body and foot, Kits', Clip's and Settings' rows, the rail's buttons
- #1063 docs(work): hunt 10's rows ready to build
- #1060 docs(work): bug hunt 10: 58 findings, 22 rows
- #1062 fix(selection): Select all then Copy of a windowed reading table copies every row
- #1061 test(desktop): mend three stale browser tests
- #1055 perf(view): a change of a few blocks splices the page's geometry table instead of building it again
- #1056 feat(glance): the glance shows the file as Read draws it
- #1059 feat(menu): one shape for every menu: a head, groups in one order, twelve rows, a second menu in place
- #1058 refactor(menu): one owner of the right-click, and the menu key is a command
- #1057 feat(metadata): say where a file came from, from its Mark of the Web or macOS where-from
- #1051 refactor(keys): one keymap owns which chord runs which command
- #1054 feat(explorer): one column and a glance sheet in a narrow window
- #1053 perf(explorer): sort the table from the kept folder order
- #1035 feat(history): renames, submodules, grafts, shallow, stale reads
- #1041 test(browser): sixth slice of timer waits off 40 files
- #1052 feat(explorer): go to a folder by typing its path, add it as a place, jumps as steps of Back
- #1048 feat(explorer): the table view
- #1050 feat(kits): a kit's panel in the Side
**2026-12-17**
- #1049 feat(explorer): Metadata follows the explorer's cursor
- #1039 feat(typeset): set the nearest paragraph first, set a jump's target on demand, bound work on dense pages
- #1046 fix(desktop): draw HTML pages and mail bodies on macOS
- #1043 docs(work): the sealed frame for HTML pages holds on Windows and macOS
- #1044 feat(explorer): Show in columns from any file, and Places says when the columns are open
- #1045 docs(work): design a menu on every right-click
- #1042 feat(settings): the Rail row and a kit's switch lead to Kits
- #1038 feat(viewers): the file card's actions at its top, and bytes by choice named for what they are
- #1040 docs(research): Marxy on iOS and Android
- #1037 feat(kits): Kits arranges the rail, in the drawer beside it
- #1026 feat(render): the article takes the direction of its first strong block
- #1024 refactor(tests): one Chromium launcher for the browser tests
- #1030 docs(work): triage the owner's reports of 17 December
- #1032 docs(work): HTML pages design: a trust ladder, a Pages kit, Lockdown, and which to build
- #1034 docs(work): design the Keys and Kits kits
- #1031 revert(render): a raw HTML block is a part of the page (#1001)
- #1013 docs(auto): browser-nightly 240 minutes; triage reads red-files on a green run
- #1027 feat(explorer): pictures in rows of any image folder
- #1028 fix(left): a wheel over the drawer's head, title or foot stays off the page
- #1001 fix(render): a raw HTML block is a part of the page
- #993 fix(export): keep heading ids, the list of notes and the container of an inner run
- #1022 feat(versions): History, a file's git commits read-only
- #1029 docs(work): Q5 has no branch in flight
**2026-12-15**
- #1025 refactor(typeset): idle scheduler fallback runs on yieldToMain
- #1023 feat(explorer): first lines in the facts column
- #1020 fix(office): read lists and comments in Word and ODT table cells as written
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
- #988 test(browser): three nightly reds pass on any machine speed; the Source hold regression is tracked
- #986 chore(auto): the Osiris nightly starts at 05:15 instead of waiting for Windows' idle state

## Waiting for you
- Decisions to tick in the plan: #1033
- PR #1094 feat(desktop): Marxy is offered for data files, notebooks a...: waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/tauri.conf.json
- PR #1093 build(release): one tag builds and publishes macOS, Windows...: waits for the owner: CODEOWNERS paths .github/workflows/release.yml
- PR #1073 fix(render): a raw HTML block is a part of the page, and th...: waits for the owner: CODEOWNERS paths packages/core/src/sanitize/hostile-fixture.test.ts,...
- PR #1070 test(desktop): mend the browser nightly's red files; guards...: waits for the owner: CODEOWNERS paths scripts/verify.mjs
- PR #1067 docs(work): design the verbs that change files: labelled hold
- PR #1033 plan(week): 2026-12-18: plan intake is for an older head
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...
- R22 Backup's shape: where the copies Versions keeps go, and Marxy's own things out to one file and back...
- R27 The Git kit: what changed, each change as a diff, commit the ticked files, take the commit back, an...
- R25 Atlas needs a design pass before it is built: what the map is, what weighing may read (a whole tree...

## Health
- main CI: success, 10h ago
- windows: ok, verify ok, 4m ago, installer exit 0; kept D:\Dev\marxy\builds\20261220-0555-4f4b5912\Mar...
- macos: ok, verify ok, 12h ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup windows: 2h ago
- last cleanup macos: 5d ago

## Budget
- last usage reading: 5h ago
- automation this week: 21% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
