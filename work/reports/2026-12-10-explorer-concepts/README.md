# The explorer: fifteen concepts and a first synthesis

Written 2026-12-10 on Osiris, from `main` at `87eaa8c4`. A design session, not a change: nothing in `apps/`,
`packages/` or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.html` is
the sheet to click through (one file; it loads the repository's fonts and nothing else), `check.mjs` clicks through
it and checks what each drawing says, and the pictures are of the sheet. It follows the explorer design of two days
before (`../2026-12-08-explorer/`, pull request 885, merged), which drew one answer; this pass draws fifteen and
puts them side by side.

> **Ruled on 2026-12-10.** The owner took the first cut with three changes: no spines (columns scroll sideways,
> as Finder's do), files are read when the cursor rests on them (the rule of reading only when asked was "too
> restrictive"), and Atlas becomes a kit of its own. The owner may refine the column page further. Each ruling
> follows its question in section 8; R23's nine are ruled with it (`../2026-12-08-explorer/`, section 8). The build
> is planned in `../2026-12-10-explorer-plan/`: tracker rows F34 to F43, F38 the later verbs. Atlas, which the
> owner then said needs more work, waits on a design pass (R25). The text below is kept as it was written.

## Bottom line

- **Fifteen concepts, drawn and clickable**: six in columns, seven that are not, two past your fences. All fifteen
  show the same computer, folder and cursor, so they can be told apart by what they do with it.
- **Preview the file in the Side? Yes, as a page, not a panel.** Space opens it as a glance tab, it then follows the
  cursor, and Esc gives the Side back. Only the Side and the Page are wide enough to read in; in a column, a panel
  or a tile a file is a thumbnail.
- **A pane for the selection's facts? No new pane.** The column after a file says what the listing knows; with the
  glance open the facts are one line in its head; all of them are in Metadata, the kit Marxy already has, fed by the
  cursor.
- **The first cut** (section 5) is columns that fold, a glance beside, and facts fed. It adds no rail button, keeps
  the Drawer free, and reads nothing until Space.
- **Any device reads its own disk**: Windows drives, macOS volumes, Linux mounts, and one column with a sheet at
  600 px. I read "any device should be able to access its files" that way. The other reading, one device reading
  another's files, is concept 14 (Fleet): it needs the network, the firmest fence Marxy has.
- **Eleven decisions are yours** (section 8). The sheet's last page holds them as switches, with a button that
  copies your picks as text.

## 1. The sheet

Open `prototype.html` in a browser. The left column lists the fifteen concepts in three groups, then three pages
of synthesis: **Compare** (one table), **Mix** (the column concepts as four switches) and **First cut** (the
recommended blend and the decisions).

- Every drawing is the same made-up computer and the same cursor, which starts on a note in
  `Documents/Notes/2026`. Move it in one concept and it has moved in all of them.
- **Computer** switches between a Windows desk, a macOS laptop and a Linux handheld; **Look** between night and day.
- Arrow keys walk the tree, Space opens or closes the glance, `.` shows hidden names, `h` goes home, `[` and `]`
  step through the drawings, `k` marks a concept to keep.
- Under each window are its notes: what it takes, how it previews, where the facts go, what it reads unasked, what
  it does when narrow, which rule it breaks, what it is good at and what it costs.

## 2. One idea under all fifteen

Every explorer is three parts: **the path** (where you are), **the listing** (what is here) and **the about**
(the thing under the cursor: its preview and its facts). Marxy has five places to set them in: the Rail, the
Drawer, the Page, the Side and the Foot. The concepts differ in which part gets which place, and above all in
which part gets the Page.

| # | Concept | Takes | The path | The listing | The about |
| --- | --- | --- | --- | --- | --- |
| 01 | Finder, faithful | Rail, Drawer, Page | columns | columns | the column after a file |
| 02 | Glance beside | Rail, Page, Side, Foot | columns | columns | the Side, whole; facts in the Foot |
| 03 | Inspector | Rail, Page, Side | columns | columns | a panel in the Side |
| 04 | Fed kits | Drawer, Page, Side | columns | columns | the Side on Space; facts in Metadata |
| 05 | Spines | Rail, Page | spines | two columns | a wide last column |
| 06 | Pocket | Rail, Page | the head | one column | a sheet over the page |
| 07 | Ladder | Rail, Drawer, Page | rungs in the Drawer | rows in the Drawer | the Page |
| 08 | Outline | Rail, Page | the tree's indent | a tree with columns of facts | inside the row |
| 09 | Contents page | Drawer, Page, Side | Outline's panel | a typeset page | the Side on Space |
| 10 | Filmstrip | Page, Foot | the crumbs | a strip in the Foot | the Page |
| 11 | Commander | Rail, Page, Side | two heads | two lists | the other side, on Space |
| 12 | Go line | none | what you type | half the Line | the other half |
| 13 | Atlas | Rail, Drawer, Page | boxes inside boxes | a map, and ranked rows | size is the drawing |
| 14 | Fleet | Rail, Page, Side | columns, from devices | columns | the Side, over the network |
| 15 | Light table | Rail, Page | the crumbs | tiles | the tile |

*Rail* means a new button, Files. Four concepts add none: 04 and 09 live in kits Marxy has, 10 is a strip, 12 is a
scope of the Line.

## 3. The concepts

Sizes are guesses for the build: S, M, L, XL. The window is 1200 by 720 px unless a line says otherwise.

### Columns

**01 Finder, faithful** (L). Finder's column view moved in whole: places and volumes in the Drawer, columns on the
Page, and the column after a file shows the file and its facts.
Reads the head of each file the cursor rests on, which the earlier design ruled out.
Good: nothing to learn for a Mac user, and the Side stays free. Costs: the preview is a thumbnail; with the Drawer
open two columns and a 300 px preview are all that fit.

![01 Finder, faithful: places in the Drawer, two columns, and a column with the file's first screen and facts](01-finder.png)

**02 Glance beside** (L). The Side reads the file under the cursor, whole and at reading size; its facts are one
line in the Foot. Three columns beside a 492 px Side.
Breaks two rules: it reads without being asked, and the Foot is for siblings and dials, not facts.
Good: browsing by reading. Costs: the Side is taken, and a slow or cloud file stalls a glance.

![02 Glance beside: three columns, the note read whole in the Side, its facts on one line in the Foot](02-glance.png)

**03 Inspector** (L). A 300 px panel in the Side holds what the cursor is on: a peek at its first screen, then
every fact. Four columns, the most of any concept.
Nothing is ruled out (a panel may stand in the Side), but it reads a head unasked.
Costs: a panel only this kit would use, and two previews to tell apart, the peek and the glance.

![03 Inspector: four columns and a narrow panel in the Side with a peek and the facts](03-inspector.png)

**04 Fed kits** (L). The explorer adds one page and nothing else. Facts are the Metadata kit, fed by the cursor;
the preview is the glance tab Space already opens. With the glance closed, Metadata says only what the listing
knows.
Breaks nothing and reads nothing until Space. Good: the smallest build; one owner for facts, one for previews.
Costs: three panes leave the columns 440 px, and Metadata must learn a second subject, the cursor.

![04 Fed kits: Metadata in the Drawer describing the file under the cursor, two columns, the glance in the Side](04-fed.png)

**05 Spines** (L). Folders you have passed fold to 30 px spines, like books on a shelf; the folder you are in and
the file you are on get the room. Five spines, two columns, and a 556 px column to read in.
Reads on rest; sets names on their side.
Good: deep paths with no sideways scrolling; the first cut folds the same way at 900 px. Costs: a folded folder's
siblings are a click away, and names on their side read slowly.

![05 Spines: five folded folders, two columns, and the note in a wide last column with its facts under it](05-spines.png)

**06 Pocket** (M, drawn at 620 by 820 px). One column at a time, rows a thumb can hit, and a sheet that rises with
the file. For the handheld, a tablet held upright, or half a screen.
Reads on a tap. Breaks: a sheet laid over the page, and rows 50 px tall.
Good: touch, 600 px, one hand. Costs: one folder in view, and a second layout to keep true.

![06 Pocket: one column of tall rows, and a sheet with the note and three verbs](06-pocket.png)

### Not columns

**07 Ladder** (M). The path stood on end. The explorer is a 340 px panel in the Drawer: the folders above as
rungs, this folder's rows under them, each row's facts on its second line. The Page reads the file.
Breaks nothing if it waits for Space.
Good: the document gets the biggest place, long names fit, and the Side stays free. Costs: one folder in view, and
it is close to what Places already is.

![07 Ladder: the path as rungs in the Drawer over this folder's rows, the note on the Page](07-ladder.png)

**08 Outline** (L). One tree for the whole computer, with kind, size and date in columns of their own. A file's
row unfolds to its first lines, in place.
Breaks: a table of columns is a grid of a kind.
Good: observing. Every row's facts at once, a sort, two folders compared in one view. Costs: deep paths indent off
the page, and one big folder pushes the rest out of sight.

![08 Outline: a tree with columns for kind, size and date, one row unfolded to the note's first lines](08-outline.png)

**09 Contents page** (M). No kit at all. A folder is a kind of document: Marxy sets it as a contents page, grouped
by kind, and Outline, Find, Export and Metadata work on it as on any page.
Breaks the brief (neither a kit nor columns) and none of Marxy's rules. Reads nothing until Space or Enter.
Costs: one folder a page; a folder of 100,000 lines needs the windowing documents have.

![09 Contents page: the folder typeset as a page with leaders, Outline in the Drawer, the note beside](09-contents.png)

**10 Filmstrip** (M). The file is the page; its folder is a strip in the Foot, and you leaf through it.
Breaks: it reads every file passed, and a strip is a row of thumbnails.
Good: reading through a folder of notes by date, scans or pictures. It is the picture strip Marxy has, for every
kind. Costs: poor for finding, heavy in a folder of big files.

![10 Filmstrip: the note as the page, its folder as a strip of small pages in the Foot](10-filmstrip.png)

**11 Commander** (L). Two folders side by side, the old two-pane way, for one question: what differs between here
and there? Marks say the same, differs, or only here.
Breaks: stacked chrome (a key bar and a count line), marks that tint rows, and it sits one step from copying and
moving, which Marxy does not do. The drawing strikes those keys out.
Good: a folder against its backup, all keyboard. Costs: the Side is spent on a second list.

![11 Commander: the folder on the Page and its backup in the Side, each row marked same, differs or only here](11-commander.png)

**12 Go line** (S). The explorer takes no place. It is a scope of the Line: type a path, Tab goes into each part,
and on a file Tab shows its first lines in the Line's other half; the peek then follows the cursor.
Breaks nothing and reads nothing until Tab. (With an index of every name on the disk it would break more.)
Good: fastest when you know where. Costs: you must know roughly where; no overview.

![12 Go line: the Line over the window, a path typed, this folder's rows at the left and a peek at the right](12-go.png)

**13 Atlas** (L). The computer drawn to scale. Weigh a folder and see where the bytes are, by kind, and how much of
it search leaves out (hatched).
Breaks: it reads a whole tree, where the scope lists one folder at a time; it is a picture, not rows; it colours by
kind. It reads no file's bytes.
Good: why a disk is full, what a place holds that search skips. Costs: seconds to minutes on a big tree; useless
for finding one file.

![13 Atlas: the home folder as boxes sized by weight and coloured by kind, ranked rows in the Drawer](13-atlas.png)

### Past the fences

**14 Fleet** (XL). Column zero is your devices. Each computer that runs Marxy serves its tree to the others on the
home network.
Breaks **no network**: something must listen on every device, with pairing and trust between them.
Good: a note on the laptop, read at the desk. Costs: a server; a sleeping device shows nothing.

![14 Fleet: a first column of devices, then the chosen device's columns, the note read beside](14-fleet.png)

**15 Light table** (M). A folder laid out as sheets on a table. Every file is its own page in miniature.
Breaks **no grid of tiles**, squarely, and reads everything in view.
Good: folders of pictures, scans and PDFs; telling ten drafts apart. Costs: twelve files a screen where rows show
thirty.

![15 Light table: seven files as tiles, each its own page in small](15-light-table.png)

## 4. Compared

The last four columns are marks from 0 to 3, one reading set down to be argued with, not a measurement: how much
of the tree is in view, how well the file can be read, how many facts are in view, and how well it sits inside
Marxy's rules.

| # | Concept | Reads unasked | Breaks | Tree | File | Facts | Fits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Finder, faithful | a head, on rest | reads unasked | 3 | 1 | 3 | 2 |
| 02 | Glance beside | the file, on rest | reads unasked; facts in the Foot | 2 | 3 | 1 | 2 |
| 03 | Inspector | a head, on rest | reads unasked | 3 | 1 | 3 | 2 |
| 04 | Fed kits | nothing | none | 1 | 3 | 3 | 3 |
| 05 | Spines | the file, on rest | reads unasked; names on their side | 2 | 2 | 2 | 2 |
| 06 | Pocket | nothing | a sheet laid over the page | 1 | 2 | 2 | 2 |
| 07 | Ladder | the file, on rest | none, if it waits for Space | 1 | 3 | 2 | 3 |
| 08 | Outline | nothing | a table of columns | 3 | 1 | 3 | 2 |
| 09 | Contents page | nothing | not a kit, not columns | 1 | 3 | 2 | 3 |
| 10 | Filmstrip | every file passed | reads all it passes; thumbnails | 1 | 3 | 1 | 1 |
| 11 | Commander | nothing | stacked chrome; tinted marks | 2 | 2 | 3 | 1 |
| 12 | Go line | nothing | none | 1 | 1 | 2 | 3 |
| 13 | Atlas | every name and size below | reads a whole tree; a picture | 3 | 0 | 2 | 1 |
| 14 | Fleet | names, over the network | the network | 3 | 3 | 2 | 0 |
| 15 | Light table | a head for every tile | a grid of tiles | 1 | 2 | 1 | 0 |

What the table says:

- **A file can only be read in the Side or on the Page.** In a column, a panel or a tile it is a thumbnail (01, 03,
  15): enough to know it by, not to read.
- **Facts never need a pane of their own.** Four concepts carry them under the names (06, 07, 12) or beside them
  (08); one feeds the kit Marxy already has (04).
- **Three concepts read nothing until asked and cross none of Marxy's fences** (04, 09, 12; 09 breaks only the
  brief). Each waits for one key: Space, or Tab in the Line.
- **Narrow is where columns fail.** Spines and Pocket are one answer at two widths. Ladder is the answer that needs
  none.
- **Observing wants more than finding does**: facts in columns to sort by (08), a second folder to set against
  (11), a weight (13). Finding wants Go (12).

The **Mix** page turns the six column concepts into four switches: what folders passed do, where the preview goes,
where the facts go, and what the Drawer holds. It refuses what the places cannot hold (the Side holds one thing,
the Drawer one panel), which leaves 84 of the 96 settings; `check.mjs` draws every one.

## 5. The first cut

**Columns that fold, a glance beside, facts fed.**

![The first cut: five spines, two columns, the note read in the Side with its facts on one line in its head](first-cut.png)

| Part | What | From |
| --- | --- | --- |
| Where it sits | the page Places leads to; no new rail button | 01, 04 |
| The path | folders passed fold to spines; at 600 px, one column and a sheet | 05, 06 |
| The preview | the Side, as a glance tab: Space opens it, it follows the cursor, Esc gives the Side back | 02, 04 |
| The facts | the column after a file while the glance is closed; one line in the glance's head while it is open; all of them in Metadata, fed by the cursor | 04 |
| A second view | the Outline's table, to sort a folder by size or date | 08 |
| Go | a scope of the Line, with a peek on Tab | 12 |
| Once a file is open | its folder's files as a strip in the Foot, to leaf through without coming back | 10 |
| Later, as verbs you ask for | weigh this folder; set it beside another | 13, 11 |

What fits, measured in the sheet:

| Window | Glance open | Glance closed |
| --- | --- | --- |
| 1200 px | 5 spines, 2 columns, a 580 px Side | 3 spines, 4 columns, a 244 px facts column |
| 900 px | 6 spines, 1 column, a 462 px Side | 5 spines, 2 columns, the facts column |
| 600 px | one column of tall rows, and the sheet | the same, the sheet lowered |

![The first cut with the glance closed: three spines, four columns, and a column of what the listing knows](first-cut-closed.png)

![The first cut at 900 px: six spines, one column, and the glance keeping its measure](first-cut-900.png)

Left out, and why: **Fleet** needs the network. **Light table**: rows say more. **Inspector**: a second preview,
and a panel only this kit would use. **Ladder**: close to what Places is, but the fallback if columns prove too
wide. **Contents page**: better kept for Export, a folder's listing as a document.

### What it changes in the design of 8 December

- **Sideways scrolling becomes folding.** The earlier page scrolled to keep the cursor's column in view. Spines
  keep the whole path on screen and never cut a column.
- **The glance follows the cursor once it is open.** The earlier design read a file on each Space only. Here the
  first Space is the asking, and the glance then follows until Esc or the next Space. A file kept in the cloud is
  still never fetched by the cursor: the glance says it is not on this disk. Decision 3 keeps the earlier answer
  as an option.
- **The facts move when the glance opens.** The earlier design kept the facts column and let it be cut. Here it
  gives its room to the columns, and the facts become one line in the glance's head.
- **Metadata takes the cursor as a subject** while a folder page is in front. That is new work in a kit that today
  describes the page.
- **A table view comes back** as a second view of the same folder. The earlier design left a list view out
  (its decision 2).

Everything else there stands: the whole disk by browsed folders, the scope's new rule, hidden names, links,
packages, big folders, the other keys.

## 6. Every device, its own disk

The sheet draws three made-up computers. Switch between them and each concept redraws.

- **Windows, a desk.** This computer lists Home and the drives by letter, with how full each is. Junctions show as
  links and lead where they lead. A file kept online only, in OneDrive, is marked, and the cursor never fetches it.
  Folders Windows keeps to itself say "No access". A folder of 100,000 entries is drawn a screen at a time.
- **macOS, a laptop.** Volumes by name, not by letter. An app is a folder you can go into. A folder macOS keeps
  private says why, and what opens it. `/etc`, `/tmp` and `/var` show as the links they are.
- **Linux, a handheld.** Home and the read-only system are two volumes, and the card is a third, at the path where
  it is mounted. At 600 px the columns are one column (06).
- **Nothing crosses the network.** A device reads its own disk and the shares it has mounted, as in the earlier
  design. One device reading another is Fleet.

## 7. Your fences, and which concepts cross them

| Fence | Crossed by |
| --- | --- |
| No network | 14 |
| No grid of tiles | 15; 08 by its table; 10 by its strip |
| A file is read only when you ask (the earlier design's rule) | 01, 02, 03, 05, 10, 15 read on rest; 07 unless it waits for Space |
| A folder is listed one level at a time | 13 reads a whole tree |
| No stacked chrome, no tinted tags | 11 |
| The Foot is for siblings and dials | 02 |
| No file management | none; 11 sits one step away |
| Nothing a file holds is run; bytes are the document | none |

The first cut crosses none of them.

## 8. Decisions for you

Each is a switch on the sheet's last page. The recommended answer is first.

- [x] **1. One kit or two.** Places grows this page; or a new Files kit with a rail button.
      **Places grows this page; no rail button.**
- [x] **2. Where a file is previewed.** The Side, as a page; or the last column; or a panel in the Side; or the
      Page (Ladder, Filmstrip).
      **The Side, as a read-only preview tab: one tab, reused; Enter or `o` opens the file as a real tab on the Page.**
- [x] **3. When a file is read.** On Space, then it follows the cursor; or on each Space only, as the design of
      8 December; or whenever the cursor rests.
      **Whenever the cursor rests.** Space opens the glance and it then reads what the cursor rests on (about 150 ms); with it closed, the column after a file shows the file's first lines, as Finder's does. A file kept online only is never fetched on rest: the glance says so and offers Fetch. On rest it reads at most about 2 MB, marked; Enter opens the whole. A kind Marxy does not read gets a facts card (name, kind, size, dates, path) with *Open with*.
- [x] **4. Where the facts go.** No pane: the next column, the glance's head line, Metadata fed; or an inspector
      panel in the Side; or a line in the Foot; or under every name.
      **No pane, as recommended**, with the first lines added to the facts column (decision 3).
- [x] **5. When the window is narrow.** Fold to spines, then one column; or scroll sideways, as Finder does; or
      move to the Drawer (Ladder).
      **Scroll sideways, as Finder does**, with the path as crumbs over the columns; one column and a sheet at 600 px. No spines.
- [x] **6. A second view, to sort by.** Yes, the Outline's table; or yes, the Contents page; or columns only.
      **Yes, the table, in the first build.**
- [x] **7. Go, a scope of the Line.** Yes, with the peek; or without it; or no.
      **Later** (F38).
- [x] **8. Siblings in the Foot, once a file is open.** Yes; or no.
      **Later** (F38).
- [x] **9. Weigh a folder (Atlas).** Later, as a verb you ask for; or in the first build; or no.
      **A kit of its own**, after a design pass (R25): a rail button, the map on the Page, ranked rows in the Drawer, and *Weigh this folder* from the explorer. It weighs only when asked, keeps the weights with their date, shows them as stale next time, and *Reweigh* refreshes.
- [x] **10. Set two folders side by side (Commander).** Later, as a verb; or no.
      **Later, as a verb** (F38).
- [x] **11. "Any device".** Each device reads its own disk; or devices also read each other (Fleet).
      **Each device reads its own disk.**

How these sit with the nine decisions of 8 December (tracker R23): 1 is its *where it sits*, 3 is its *reading a
file* and 6 reopens its *old folder page*, each now with drawn alternatives. Its other six (the whole disk,
network volumes, hidden names, links, packages, the build) are untouched, and every drawing here assumes their
recommended answers.

## 9. What this pass did not do

- **Nothing is built and nothing was measured in Marxy.** The sizes are guesses. The widths in section 5 are
  measured in the sheet, which draws Marxy's places at their real sizes (a 44 px rail, a 316 px Drawer) but is not
  Marxy.
- **The drawings are not designs to build from.** Each shows one state well. Keys, empty and error states, drag
  and resize, and screen readers are worked out only as far as the design of 8 December took them.
- **Nothing was tried with a reader**, and touch is drawn, not built: Pocket answers to keys and clicks.
- **Atlas, Commander and Fleet are sketches of an idea**: how long weighing takes, how two folders are compared,
  and how devices would pair and trust each other are not designed.
- **What each system does** (privacy prompts, junctions, files kept online, mounts) is from the earlier design's
  reading of documentation, not tried again here.
- **The Mix page covers the column concepts only.** The others are not switches.
- The pictures were reduced to 64 colours to keep this folder small; `check.mjs --pictures` writes them again at
  full colour.

## Checks

`node work/reports/2026-12-10-explorer-concepts/check.mjs`, in headless Edge: **278 of 278 checks pass**. It opens
every concept by its address, checks that each draws the places it says it takes and carries the cursor over,
walks each one's own keys and clicks, switches the three computers, draws all 84 allowed mixes, steps the first
cut through its three widths and its decisions, folds the list to a bar at a phone's width, and fails on any
console error or any request that is not a local file. A drawing counts as shown only when it is visible, not
merely in the page.

`pnpm check` passes (11 of 11): the pull request touches `work/` only.
