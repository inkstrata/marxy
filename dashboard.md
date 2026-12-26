# Marxy dashboard
Updated Dec 25, 20:00 PT. Week of 2026-12-11.

## Last runs
- night: night-20261225-0029: 0 opened, 0 repaired, stopped: status command hung on a GitHub call and usage was unreadable (blind) (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-25-night.md))
- day: day-20261225-0849: 0 opened, 0 repaired, stopped: reviews done, nothing else to start (usage blind) (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-25-day.md))
- now: now-20261224-1322: 36 opened, 4 repaired, stopped: the owner reboots the PC, and a new session goes on (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-24-now.md))
- friday: friday-20261218-1409: queue 3 stale rows dropped, ready rows built 3, hunt yield none, stopped: soft stop (5-hour line) (7d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-18-friday.md))
- plan: plan-20261217-1845: week of 2026-12-18 planned early (#1033, approved at 577c6654): 19 pieces (presence and the nightly, B123 again, the wr... (8d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-17-plan.md))
- cloud: cloud-20261224-2355: 75 opened, 75 merged by the gate, stopped: the owner's time was up (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-25-cloud.md))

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
**2026-12-25**
- #1226 docs(work): the rows that landed go, and what their builds and reviews found comes in
- #1225 fix(view): a place gone to in a log or a long text is on the screen, and a log that grows can be copied whole
- #1223 fix(kinds): a file opens as what its bytes say, and a cut or damaged archive says so
- #1222 fix(app): a split comes back where it was left, a tab's question goes once answered, and Enter in the Line finds a match through unsaved changes
- #1224 feat(print): Print… for the page in front, and all of Source and Table view on paper
- #1218 feat(export): a bundle says what it gives away and which links will not work, and info/exclude is honoured
- #1219 fix(settings): Settings and Look show what the files say, and never write over an edit made there
- #1221 fix(export): a long table or a big log is exported and copied whole, not only the rows drawn
- #1220 perf(parse): labels, titles in brackets and definitions parse in time in proportion to the text
- #1216 perf(view): an edit, its undo and a reload work over the blocks they touch
- #1217 fix(sheets): text cells show in their number format, and dates, elapsed time and spaced digits as Excel has them
- #1214 fix(position): a file changed on disk while it was away opens at the text the reader left
- #1215 fix(files): a file gone is said once and its new place offered, and columns open by any case
- #1206 fix(export): a long table or a big log prints every row, not the ones on screen
- #1213 fix(open): a late save's answer opens nothing over a newer file, and two ends of playing on Linux
- #1201 fix(left): Search's keys tick each file once, and bring the page and the cursor to any match
- #1210 fix(document): one document at a path when an open file is moved onto another open one
- #1209 fix(archives): a size is a total only when every part of it is said
- #1197 feat(names): a path in a session's turn or a big file's line opens what it names
- #1211 fix(view): a jump made just after the page reached its end is not taken back to the end
- #1193 fix(media): sound and film play on Linux
- #1212 refactor(frame): the page laid over the window goes, which nothing opens
- #1202 perf(names): a page opened far down waits for no names above it, and a log's paths stay links as it scrolls
- #1198 fix(open): an open waits for a save under way, and a mode key as a page comes in is kept
- #1204 fix(settings): text size and light or dark change the page in front, whichever paints it
- #1205 fix(mail): a mark before the headers loses none of them, and Export gives a UTF-16 message as the file it is
- #1207 fix: a PDF zooms with the keys in a field, and three small ends the reviews left
- #1208 fix(viewers): a file's card says no length, date or kind the app does not know
- #1200 fix(kinds): RTF under a Word or OpenDocument name opens as the document it is
- #1171 fix(files): a file in front moved to another folder of the project is followed there
- #1203 ci: mise sets itself up on a Windows runner that has no unzip
- #1189 perf(parse): read a file of one mark over and over in time in proportion to its length
- #1195 fix(links): a link opens in a folder named with #, % or ?
- #1196 fix(keys): Mod and + enlarge the text, and t alone is no step of the tabs
- #1194 fix(selection): a middle click on a page's link follows it, and its links give a link's menu
- #1199 fix(export): a print has every column on the sheet, and lines at the paper's width
- #1181 ci(window): check Marxy's own window on Linux and macOS
- #1192 fix(mail): letters, addresses and headerless text of a message read as they were sent
- #1188 fix(links): Links lists the links in a page's own HTML, and says of each what a click does
- #1185 fix(shell): a hand edit in a linked settings folder is taken, and config.toml is titled by its name on Windows
- #1190 test(browser): browser files wait for the state they read, and the kits run the explorer's two pages
- #1186 fix(index): a file in two folders, one inside the other, is listed and counted once
- #1187 fix(source): the address, the Outline's mark and Clip name the section on the reading line after typing
- #1191 fix(theme): a removed word in a patch is readable on its tint in every look
- #1179 fix(left): a panel that comes late shows itself, and leaves the page, the keys and Find to what was asked since
- #1177 fix(export): a bundle takes the files a click on the page's links would open, however they are written
- #1180 fix(since): mark text taken out of a quote or before a note where it stood, and a long diff further
- #1184 docs(guide): which links a right-click selects whole, and where a line cited in an archive is reached
- #1183 fix(drafts): documents the reader closed are not counted among those Marxy closed on
- #1176 fix(explorer): what changes in a folder of a FAT or exFAT disk shows by itself
- #1175 fix(settings): follow a hand edit to config.toml on Windows
- #1174 fix(diff): a change in a file of one long line, or in shuffled lines, no longer holds the window
- #1182 docs(work): rows that have landed leave the tracker, and today's new ones come in
- #1173 fix(selection): a link whose words are code, bold or a picture has the link's menu
- #1178 refactor(facts): a frame rate is worked out without a closure, as the next clippy asks
- #1165 fix(drafts): what went back into its document is kept until it is saved, with keeping off too
- #1169 fix(links): a link to a line of the file beside the page opens it at that line
- #1170 fix(export): a dark page printed in its look has its ground to the sheet's edges
- #1164 perf(names): tell a page's names as its blocks go on the page
- #1156 fix(since): mark text taken out before undrawn text, and words far apart in a paragraph
- #1168 fix(glance): coming back to a file while it is still opening keeps it in the Side
- #1172 docs(todo): thirteen rows landed; what the reviews found since, and the next rows being built
- #1157 fix(export): a link to a line of a file beside the page puts the file in the bundle
- #1167 test(page-states): "Reading…" ends when the page is made, not when the open answers
- #1163 fix(clip): Copy section copies the section it names, or says it cannot tell
- #1166 fix(search): the page stays on the file the reader opened, however late the Search panel finds its hit
- #1160 fix(theme): a page printed plain is dark ink on white, code and its colours too
- #1159 fix(since): keep another program's change marked and new however much is typed around it
- #1161 fix(left): a held Shift+J leaves the last row of a list ticked
- #1155 feat(gate): the tree a merge would make is checked before it is made
- #1162 docs(todo): what the reviews of 25 December found, and the next rows being built
- #1158 fix(report): a line about another id keeps its own, and a full-width colon ends one
- #1154 fix(places): Open all waits for the answer over unsaved changes, then opens every ticked file
- #1152 fix(selection): a link alone on its line has the link's menu
- #1153 fix(drafts): kept text goes only when a change of the settings turns keeping off
- #1151 docs(todo): the rows being built name their branches
**2026-12-24**
- #1149 docs(todo): three small ends the last reviews left
- #1145 feat(report): a finding's id hangs in the margin, and no id or date is cut in two
- #1139 feat(shell): a shell says what it can do, and the app reads Marxy's own folder from that
- #1146 feat(drafts): what is kept of unsaved changes is seen, counted and thrown away, and off throws it away
- #1144 feat(names): a name written in a page can be followed
- #1133 fix(files): one file keeps one line, one pin and its notes however its path is spelled
- #1132 fix(explorer): columns and the table follow the disk
- #1128 perf(open): a big page shows its first screen before the rest of it is made
- #1143 docs(todo): a held Shift+J at a list's end, a gate that looks at the merged tree, and what Run must close first
- #1142 fix(main): the view is back under its recorded size, and a moved file's folder is there
- #1141 feat(drafts): new documents, files no pane shows and files changed on disk outlive a crash too
- #1134 feat(frame): a session goes by its own title in its tab, the Line, Places and the columns
- #1124 feat(drafts): what you typed and did not save is offered back after a crash
- #1137 feat(report): tables set to be looked up, and names in their cells stay whole
- #1140 fix: the small ends the day's reviews left
- #1138 fix(left): a held key runs a row's verb once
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

## Waiting for you
- Decisions to tick in the plan: #1112
- PR #1150 fix(since): a document no pane shows any more is let go, an...: labelled hold
- PR #1148 feat(shell): Lockdown keeps Marxy to the file it shows: waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/capabilities/main.json; labe...
- PR #1147 feat(shell): what this copy of Marxy cannot do is not offer...: labelled hold
- PR #1112 plan(week): 2026-12-25: plan has no intake
- PR #1067 docs(work): design the verbs that change files: labelled hold
- PR #1033 plan(week): 2026-12-18: plan intake is older than the weekly reset; plan intake is for an older head

## Health
- main CI: success, 57m ago
- windows: ok, verify ok, 14h ago, installer exit 0; kept D:\Dev\marxy\builds\20261225-0557-5a2ca7da\Mar...
- macos: ok, 5d ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup windows: 6d ago
- last cleanup macos: 11d ago

## Budget
- last usage reading: 6h ago
- automation this week: 0% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
