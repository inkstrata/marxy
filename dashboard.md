# Marxy dashboard
Updated Dec 24, 19:31 PT. Week of 2026-12-11.

## Last runs
- night: night-20261224-0030: 1 opened, 1 repaired, stopped: queue blocked behind an open piece, top-up done (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-24-night.md))
- day: day-20261224-0848: 1 opened, 1 repaired, stopped: budget fine, pieces exhausted (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-24-day.md))
- now: now-20261224-1916: 0 opened, 0 repaired, stopped: nothing safe to start (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-24-now.md))
- friday: friday-20261218-1409: queue 3 stale rows dropped, ready rows built 3, hunt yield none, stopped: soft stop (5-hour line) (6d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-18-friday.md))
- plan: plan-20261217-1845: week of 2026-12-18 planned early (#1033, approved at 577c6654): 19 pieces (presence and the nightly, B123 again, the wr... (7d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-17-plan.md))
- cloud: no run yet

## Asks
none

## Next up
- 1 The Windows nightly green: `check:tauri` counts the proposals from th... (S): merged #947
- 2 The explorer's shell: browsed folders, `browse_dir`, `read_rest`, the... (M): merged #911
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
- 13 A position that splits a CRLF moves before the CR in Source's Replace... (S): merged #946
- 14 Copy as Markdown of a whole file with a byte-order mark leaves the ma... (S): merged #948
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
- 37 Look is a kit: Looks in the Drawer, Dials in the Side, the open docum... (L): merged #1108
- 38 The specimen and Fit as the app's own pages, reached from *Try it on*... (M): merged #1136
- 39 What is left of the geometry table over the byte model; after 16 (sam... (L): merged #942

## Changelog
**2026-12-24**
- #1136 feat(look): the specimen and Fit as pages of the app's own
- #1131 feat(names): a written name leads to the same place from the Line, the Links panel and every page
- #1118 fix(shell): answer a command only for the app's own page
- #1130 docs(work): how a report is set, a design with its pictures
- #1123 feat(menu): nothing dead in the frame: every part of the window has its right-click menu
- #1121 fix(files): a tab Marxy no longer holds follows its renamed file
- #1117 test(shell): one suite of promises that every shell keeps, and a first look of your own is saved
- #1125 fix(explorer): the cursor in columns is always on a listed name
- #1120 feat(transcript): a session opens on its conversation, and Metadata says its model, times and tokens
- #1126 feat(app): what another program changed is a word in the head and one key away
- #1122 feat(links): a link in a page opens whatever file or folder it names
- #1129 fix(scripts): the hanging check lets a brace hang by exactly its share
- #1127 fix(theme): a theme's own rules for lists and code win over the base sheet again
- #1119 feat(kinds): a page in the shape of a report opens as one
- #1111 docs(work): the rows 0.3 needs, and what waits until after it
- #1116 docs(work): the design of drafts: typed text outlives the app
- #1073 fix(render): a raw HTML block is a part of the page, and the theme reaches through its wrapper
- #1107 fix(keys): a held Enter that opens a file takes its repeats with it
- #1110 Open all in Places opens every ticked file
- #1113 ci: the macOS job runs only by hand for now
- #1108 feat(look): Look is a kit around the page, with its looks in the drawer and its dials in the Side
- #1109 fix(editor): bind only this platform's chords in the block editor
**2026-12-23**
- #1091 docs(work): bug hunt 11: 34 findings, 10 rows
- #1106 fix(look): do not write over a look.toml edited by hand
- #1105 docs(work): what was checked before v0.2.0, and what was deferred
- #1104 feat(auto): the owner's boost runs on 23 and 24 December
- #1103 docs(agents): what Marxy is for, a shorter guide for agents, and a merge gate that runs anywhere
- #1102 fix(typeset): a line before a long code span keeps its words
- #1070 test(desktop): mend the browser nightly's red files; guards that need no browser run on every PR
**2026-12-22**
- #1101 docs(release): install steps, AppImage notices, and no names or attribution in the repository
**2026-12-20**
- #1099 test(linux): data files, notebooks and mail are not Marxy's default types
- #1094 feat(desktop): Marxy is offered for data files, notebooks and mail, not made their default
- #1066 fix(open): typing after the answer to an open's question, during the read that follows, is asked about again
- #1093 build(release): one tag builds and publishes macOS, Windows and Linux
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

## Waiting for you
- Decisions to tick in the plan: #1112
- PR #1138 fix(left): a held key runs a row's verb once: CODEOWNERS on main could not be read
- PR #1137 feat(report): tables set to be looked up, and names in thei...: CODEOWNERS on main could not be read
- PR #1135 refactor(keys): one owner says who has the keyboard: CODEOWNERS on main could not be read
- PR #1134 feat(frame): a session goes by its own title in its tab, th...: CODEOWNERS on main could not be read
- PR #1133 fix(files): one file keeps one line, one pin and its notes...: CODEOWNERS on main could not be read
- PR #1132 fix(explorer): columns and the table follow the disk: CODEOWNERS on main could not be read
- PR #1128 perf(open): a big page shows its first screen before the re...: CODEOWNERS on main could not be read
- PR #1124 feat(drafts): what you typed and did not save is offered ba...: CODEOWNERS on main could not be read
- PR #1112 plan(week): 2026-12-25: plan has no intake; CODEOWNERS on main could not be read
- PR #1089 feat(core): name what Marxy cannot read from a hand-checked...: CODEOWNERS on main could not be read
- PR #1067 docs(work): design the verbs that change files: labelled hold; CODEOWNERS on main could not be read
- PR #1033 plan(week): 2026-12-18: plan intake is for an older head; CODEOWNERS on main could not be read
- PR #1006 perf(view): skip the page's measuring while an empty articl...: CODEOWNERS on main could not be read
- PR #949 perf: palette hold on 2 MB pages (partial): CODEOWNERS on main could not be read

## Health
- main CI: pending, 0m ago
- windows: ok, verify ok, 14h ago, installer exit 0; kept D:\Dev\marxy\builds\20261224-0550-b49c2aa3\Mar...
- macos: ok, 4d ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup windows: 5d ago
- last cleanup macos: 10d ago

## Budget
- last usage reading: 6h ago
- automation this week: 44% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
