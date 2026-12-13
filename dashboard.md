# Marxy dashboard
Updated Dec 13, 00:51 PT. Week of 2026-12-11.

## Last runs
- night: night-20261213-0830: queue 9 unstarted, ready rows several, hunt yield n/a, stopped: carry-over done while main was still red (fix merged,... (today, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-13-night.md))
- day: day-20261212-0850: queue 10 unstarted (explorer chain 3-10 waits on #911, an owner merge; git-history needs a targeted hunt), ready rows ma... (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-12-day.md))
- now: now-20261212-1658: queue 9 unstarted (all blocked), ready rows 0 startable, hunt yield 0 confirmed, stopped: nothing ready to start (yesterday, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-12-now.md))
- friday: friday-20261204-1408: queue 1 unstarted (L27, waits on the scale-store PR), ready rows many, hunt yield 0, stopped: queue leftovers waiting... (9d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-04-friday.md))
- plan: plan-20261210-2202: week 2026-12-11 planned in #908: 14 pieces (B85, explorer F34-F40 chain, F32 history, B58, B66, B67); this week landed... (3d ago, [summary](https://github.com/inkstrata/marxy/blob/auto-state/nights/2026-12-10-plan.md))

## Asks
none

## Next up
- 1 The Windows nightly green: `check:tauri` counts the proposals from th... (S): merged #947
- 2 The explorer's shell: browsed folders, `browse_dir`, `read_rest`, the... (M): PR #911 open (waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/capabilities/main.json; main...)
- 3 This computer: Home and the volumes on each system, three made-up com... (S): not started
- 4 Files kept online are flagged and never read on rest; after 3 (S): not started
- 5 The column page at `marxy:files`, reached by its address: columns fit... (M): not started
- 6 The column page replaces the folder page; `frame/folder-page.ts` goes... (S): not started
- 7 A file's first lines at the top of the facts column after a rest; aft... (S): not started
- 8 Pictures in the rows anywhere on the disk, rows on screen only; after... (S): not started
- 9 The glance: Space opens a read-only tab in the Side that follows the... (M): not started
- 10 The table view: `v`, Name, Kind, Size, Changed, sorted by header; aft... (M): not started
- 11 History, read-only: a file's commits in Versions through the three gi... (M): not started
- 12 No 2 MB action holds the page: closing the palette after a command, a... (M): PR #949 open (draft; no approval of the current head)
- 13 A position that splits a CRLF moves before the CR in Source's Replace... (S): merged #946
- 14 Copy as Markdown of a whole file with a byte-order mark leaves the ma... (S): merged #948

## Changelog
**2026-12-13**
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
- #908 plan(week): 2026-12-11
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
- #883 fix(links): an anchor lands on any heading's own id, percent-encoded or not
- #885 docs(work): the explorer, a design: Finder's column view over the whole disk, with a prototype
- #876 docs(work): what real pages would cost, read from the code
- #881 docs(work): mods, what comes next: an idea pass
- #880 feat(linux): open files from the desktop and install for one user
- #875 feat(rail): order, group and leave out the rail's buttons with rail in config.toml
- #877 feat(foot): the pane draws a viewer's strip under its page
- #882 fix(view): a file opened for the first time starts at its top
- #878 feat(scale): node budget and predicted page nodes
- #879 fix(transforms): no second parse for a file with a byte-order mark or CR line ends
- #874 refactor(mods): one table for the rail, its tips, the drawer's heads, commands and chords

## Waiting for you
- PR #986 chore(auto): the Osiris nightly starts at 05:15 instead of...: waits for the owner: CODEOWNERS paths scripts/auto/README.md, scripts/auto/osiris.ps1
- PR #982 ci: a red unit file reruns alone before CI goes red; aesthe...: waits for the owner: CODEOWNERS paths .github/workflows/ci.yml, scripts/auto/device.mjs,...
- PR #969 fix(source): every writer of a whole store folds every pane...: waits for the owner: CODEOWNERS paths scripts/check.mjs
- PR #961 fix(encoding): Compare and Export read a path's text and by...: waits for the owner: CODEOWNERS paths scripts/check.mjs
- PR #960 docs(work): the Git kit, a design: what changed, a commit o...: labelled hold
- PR #938 test(browser): hosted Windows budgets and Chromium for the...: waits for the owner: CODEOWNERS paths .github/workflows/browser-windows.yml
- PR #911 feat(shell): browsed folders, the explorer's listing and th...: waits for the owner: CODEOWNERS paths apps/desktop/src-tauri/capabilities/main.json
- PR #892 feat(auto): a now run always starts: waits for the owner: CODEOWNERS paths .claude/skills/night/SKILL.md, scripts/auto/README....
- R14 Decide the release: v0.2.0, a pre-release, round 16 before the tag, wave 5 after it, the file-assoc...
- B13 Pasting HTML into Source of a file that is not Markdown converts it to Markdown, as docs/using-marx...
- R20 Name a core tier of formats held to the full standard (Markdown and the text family: code, logs, da...
- R22 Backup's shape: where the copies Versions keeps go, and Marxy's own things out to one file and back...
- R25 Atlas needs a design pass before it is built: what the map is, what weighing may read (a whole tree...

## Health
- main CI: in_progress, 11m ago
- windows: ok, verify failed, 3d ago, installer exit 0; kept D:\Dev\marxy\builds\20261210-0549-7aa74d49\Mar...
- macos: ok, 17h ago, pull ok; installer exit 0 (no-install, /Applications untouched); smok...
- linux: no data yet
- last cleanup macos: 5d ago

## Budget
- last usage reading: 18m ago
- automation this week: 35% of the weekly limit
- next agent runs: night 20 0 * * *, day 45 8 * * *, friday 5 14 * * 5, plan 15 8 * * 5 (PT)
