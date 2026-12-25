# A report has a page of its own

A design for the row F111, 24 December 2026. Nothing here is built. The pictures are the app of today with the trial sheets in
[`trial/`](trial) laid over it, on real reports of this repository, so what is shown can be built. The outline's rows were
rewritten in the drawer by a script. Every picture has its number in the bar at its top.

## In short

- **A finding is set by its parts.** Its id hangs in the margin where the bullet was, its tag stands small and quiet before the
  sentence, and the sentence is what is bold. The same in a list and in a heading.
- **Tables are set tighter:** 16 px on lines of 22 in place of 18 on 30. A one-line row is 36 px high, not 60. The table of
  outstanding work is more than a third shorter, and its six columns fit in a wide window.
- **Tables still run to the right only.** Their left edge stays with the text.
- **A table of findings that does not fit becomes a list of findings,** so severity and handling are never out of sight.
- **Ids, dates and names in code never break;** a path breaks after a slash and nowhere else.
- **The outline shows findings as id and sentence,** also those in lists and tables. In a long page it is open only where you are.
- **No colour** says how bad a finding is. That needs the owner's word: see [For the owner](#for-the-owner).

What a reader notices: *I opened an agent's report and could run my eye down the ids.*

| Decision | Picked | Instead of |
| --- | --- | --- |
| 1. A finding | [1a](pictures/1a.png) id in the margin | [1b](pictures/1b.png) a column inside the text, [1c](pictures/1c.png) at the head of the line, [today](pictures/1-today.png) |
| 2. How bad | [1a](pictures/1a.png) quiet, no colour | [2b](pictures/2b.png) the worst in colour, [2c](pictures/2c.png) as loud as the sentence |
| 3. A wide table | [3a](pictures/3a.png) to the right only | [3b](pictures/3b.png) into both margins, [today](pictures/3-today.png) |
| 4. A table with no room | [4a](pictures/4a.png) its rows as a list | [4b](pictures/4b.png) scrolled with the ids held, [today](pictures/4-today.png) |
| 5. Rows | [5a](pictures/5a.png) lines of 22 | [5b](pictures/5b.png) lines of 26, [today](pictures/5-today.png) |
| 6. The outline | [6a](pictures/6a-findings.png) id and sentence, open where you are | [6b](pictures/6b-findings.png) grouped by tag, [today](pictures/6-today-findings.png) |
| 7. Breaks | [7a](pictures/7a.png) after a slash | [today](pictures/7-today.png) |

## What is a finding

Marxy goes by shape. No word list, in any language.

- **An id:** one to three groups of one to eight capitals joined by hyphens, then a number of up to four digits, with an
  optional hyphen before it and an optional small letter after it: `MT-02`, `OUT-01`, `B174`, `F3`, `Q-06`, `REL-WIN-12b`.
  `/^[A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\d{1,4}[a-z]?(?!\w)/`
- **A tag:** a square bracket of 1 to 24 characters straight after the id: `[SHOULD]`, `[BLOCKER for CI]`. Never a link.
- **A separator** after the id: `·`, `:`, `.`, an en or em dash or a hyphen, followed by a space. It belongs to the id's box.

Where they are looked for, in a page of the kind `report` only:

| Place | It is a finding when |
| --- | --- |
| Items of an unordered list | at least half the items open with an id, **and** two ids share their letters or one item has a tag. Items without an id keep their bullet |
| A heading of level 2 to 4 | it opens with an id and a tag or a separator follows |
| A row of a table | every body row's first cell is exactly an id (the table is then "a table of findings") |

Numbered lists and task lists are left alone: a number and a box are marks already.

Counted over this repository's 690 Markdown files of that morning ([`count.mjs`](count.mjs)): 116 pages have findings, 905 as headings, 1,197 as
rows in 95 tables, 239 as items in 37 lists. So a setting for lists alone would have missed nine findings in ten. No `UTF-8`,
`SHA-256` or `ISO-8601` was taken for one there. It can happen: a heading "SHA-256: how it is used", or a list that says what `F3` and
`F4` do. The cost is a term in the margin, in the mono face, which reads well enough. No word is lost by it.

The id and the tag may sit in a strong run, in a code span or in plain text, together or apart (`**MT-02 [SHOULD] sentence.**`,
`` `B12`: ``, `**B140** Two panes`). The rule reads the leading text of the item's first block across inline elements, no further
than 64 characters.

## 1. A finding in a list

**Picked: 1a.** The ids make one straight column that the eye runs down, and the text keeps the full width and the same edge as
the paragraphs around it. 1b costs every line 55 px and makes a finding a line longer; 1c leaves nothing to scan by.

![1a](pictures/1a.png)

| Part | Set as |
| --- | --- |
| Id | the mono face, 0.75 of the body (15 px at 20), regular weight, `--marxy-color-text-secondary`, never bold, never broken |
| Its box | as wide as the list's longest id: `n × 0.6em` of the id's own size, plus 10 px |
| Tag | 0.82 of the text beside it, weight 500, letter spacing 0.02em, secondary, brackets kept |
| Sentence | as the author wrote it. Bold stays bold, plain stays plain |
| Where | stays where the author put it: a path has no fixed place, so Marxy does not guess one |
| Between findings | half a line (`--marxy-half`) after each. No bullet |

Rules:

- **It hangs by the list marker's own rule** (`base.css`, "a mark hangs only as far as there is room"): the list indents by the
  part of the box the margin cannot hold, `max(0px, box − --marxy-room-start − --marxy-gutter / 2)`. At 620 px the text moves
  in by what is missing: [1a at 620](pictures/1a-narrow.png), [at 1800](pictures/1a-wide.png). A remainder under 4 px is dropped, `round(down, …, 4px)`, or the text
  stands a hair off the paragraphs' edge, as `SEC-01` does in the [picture of several styles](pictures/1a-styles.png). A list inside another block or item indents by the whole box.
- **The id is real text** in a box that floats at the start: `float: inline-start`, a negative start margin of its own width, a
  height one pixel under the line box so it can never push a second line. [The same page with the id left in the
  text](pictures/1a-real-text.png). The other pictures lift it into a `::before`, which the build must not do: find, copy and a
  screen reader need the text.
- **The typesetter leaves the id out of the first line.** `collectTokens` (`packages/typeset/src/runs.ts`) skips the text of a
  hung id, as it is not in the flow. Without that the first line is set too short, which that picture shows.
- **Id and tag have `line-height: 0`** inside a line, or the mono face makes the line 32 px and the page leaves the grid.
- An id longer than 12 characters is not hung in its list: that list is set as 1c.

**In a heading** the same: the id hangs, the heading's words start at the text's edge ([picture](pictures/1a-headings.png)). There
it is all or nothing. When the margin cannot hold the whole box the id is run in before the tag
([at 620](pictures/1a-headings-narrow.png); [at 1800](pictures/1a-headings-wide.png) it hangs), because a heading must not start at an edge of its own. The id's size follows the
body, not the heading.

**Ids in several styles** on one page each get this treatment, list by list: [picture](pictures/1a-styles.png). A separator is
kept in the text, hidden from sight in a hung id (`font-size: 0` on its span) and shown when the id is run in.

**One finding.** A list with one item is a finding when it has a tag, or else stays a bullet:
`SEC-01` in the [same picture](pictures/1a-styles2.png). A heading needs only itself, and a table with one row counts.

**No ids at all.** Nothing is marked. The page gets the tables of sections 3, 5 and 7 and is otherwise as today.

## 2. How bad it is

**Picked: no colour.** The tag is a word already, it is in the same place in every finding, and the page is a page to read, not a
board. 2c makes two bold things side by side, and the sentence loses.

2b colours the worst. It reads well, but Marxy would have to know which word is worst, and the words are the author's:
`BLOCKER`, `S1`, `must-fix`, `kritisch`. That is a word list, and a wrong colour is worse than none.

## 3. How far a wide table runs

**Picked: 3a, to the right only,** to the pane's edge, as today (`--marxy-room`). With the tighter setting the six-column table fits at 1800 px, all
1,214 px of it. 3b gains 160 px, and rows a tenth shorter, and pays with a left edge that jumps out and back at every table.

![3a](pictures/3a.png)

- A cell's line is at most 32em (512 px), so one long column does not take the room of the others or run past a readable line.
  WebKit must be looked at: a `max-width` on a cell is honoured by Chromium, and CSS leaves it open. If WebKit ignores it, leave
  it out; nothing else depends on it.
- A table narrower than its room keeps its own width, as today. Never stretched.

## 4. When the columns that matter are out of sight

**Picked: 4a.** A table of findings that is wider than its room is set as a list of findings. Nothing is out of sight, nothing
scrolls sideways, and it is the same page as section 1. In 4b half the columns are still away, and cut words stand beside the ids.

![4a](pictures/4a.png)

| Part | Set as |
| --- | --- |
| Left column | the id, and under it the tag. As wide as the longest of the two, plus 14 px |
| The sentence | 17 px on 24, the text's colour |
| Every other cell | a named field, 15 px on 22, secondary, after its column's name (13 px, faint) |
| Short cells | a run of cells of at most 20 characters each shares a line, 1.2em apart |
| Empty cells | not shown |
| Between rows | 9 px, a rule, 10 px |

- **Which cell is the sentence:** the first column of words after the id that does not hold bracketed tags only. A column is of words when at least half of its
  filled cells have more than 20 characters **of their own words**: code spans are left out, and so are runs with a slash and single runs of more than 20
  characters without a wide character (a path, an address, a file's name). So the path in `ID | Where | Finding` is a field. Of the 96 tables of findings that a simpler,
  line-by-line count sees in this repository (the count above has 95), that is the second column 94 times and the third once, after a column of dates ([`count-sentence.mjs`](count-sentence.mjs)). With a tag, a date and a path first:
  [picture](pictures/4a-tag-first.png).
- **Nothing changes places.** The sentence and the fields stand in the table's own order, so what is seen, read aloud and
  copied is in one order. Only the id and the tag stand to the left.
- **Which table:** a table of findings with three columns or more **and** a sentence. One without a column of words is a table of figures with
  ids in front. It stays a table and scrolls, since numbers are read down a column (the 96th).
- **Which column is the tag:** the first column after the id whose every filled cell is a bracketed tag of at most 12
  characters. When there is none, all are named fields. A column called "severity" with bare words is a named field too: its
  name stands before it.
- **When:** decided by measuring, not by a window's width. `measureBoxes` in `render/wide-tables.ts` already writes, reads and
  writes in one frame. It takes the list form off (first write), reads whether the table is wider than its box, and sets
  `data-marxy-rows="list"` on those that are (last write). No table is measured twice, and the same table goes back to a table when the pane is widened.
  At 1200 px with the drawer open: [picture](pictures/4a-middle.png).
- **The column's name** is drawn by CSS from an attribute the pass wrote on the cell, so it is not copied and not found.
- **It stays a table to everything else.** The elements do not change. `thead` is hidden with the visually-hidden rule, not `display: none`, and
  the table, rows and cells get their `role`s, since a `display` of `block` takes them away. The cursor, `v`, copy as a table and the
  row verbs work on the same elements.
- `wide-tables.ts` gives such a table no cut, no fade and no "more columns" note, and `table-aids.ts` passes it over: there is no header to pin.
- It is taller than the scrolled table: 7,098 px against 5,826 for the 32 rows at 620 px, and against 7,290 today, with every word in sight.

**Tables without ids stay tables:** they scroll and fade as today, tighter, so fewer of them have to. Numbers are read down a
column, and a list would destroy that.

## 5. Rows and headers

**Picked: 5a.** A table is looked up, not read through, so it wants more rows on the screen. 5b keeps the text two pixels larger and gives back
most of the gain.

![5a](pictures/5a.png)

| | Today | 5a | 5b |
| --- | --- | --- | --- |
| Text on line | 18 on 30 | 16 on 22 | 18 on 26 |
| A row of one, two, three lines | 60, 90, 120 | 36, 58, 80 | 44, 70, 96 |
| A header of one, two, three lines | 60, 90, 120 | 32, 50, 68 | 36 and up |
| The 32 rows of outstanding work at 1800 px | 7,290 | 4,616 | not measured |
| The ten findings at a glance at 1200 px | 1,440 | 942 | 1,230 |

Values, from the body's own size and line so that they follow the reader's settings (at 20 on 30):

| | Value | Is |
| --- | --- | --- |
| Text | `round(calc(var(--marxy-size-body) * 0.8), 1px)` | 16 |
| Line | `round(calc(var(--lb) * 0.74), 1px)` | 22 |
| Padding above and below | `round(calc(var(--lb) * 0.23), 1px)` | 7 |
| Gap between columns | 1.4em | 22.4 |
| Header text | `round(calc(var(--marxy-size-body) * 0.7), 1px)` | 14 |
| Header line | `round(calc(var(--lb) * 0.6), 1px)` | 18 |
| Header | weight 600, `--marxy-color-text-secondary`, aligned to the bottom, at most three lines by the 32em rule | |

**The grid.** A row inside a table is not on the half line: at 15 px steps the only line under 30 is 15. The **table** is. The
typesetter treats a table as an island and pads its whole height to the next half line (`packages/typeset/src/grid.ts`), so the text after it
stays on the grid. This holds for the list form too. The heights in the pictures' log are multiples of 15.

[Thirteen columns today](pictures/5-header-today.png) and [with 5a](pictures/5-header.png): from eight rows on the screen to eighteen.

## 6. The outline

**Picked: 6a.** A finding's row is its id and its sentence. [Today](pictures/6-today-findings.png) the row spends its room on
the tag, a bar and a count, and cuts the sentence after a word or two.

![6a](pictures/6a-findings.png)

- **The row:** the id in the mono face, 0.9 of the row, faint; then the sentence in the text's colour. No tag, bar or count. The tooltip keeps them:
  `REL-04 [SHOULD] The workflow never checks… · 47 words`.
- **The sentence** is the strong run the item opens with, less id and tag. When there is none, it is the item's text to its first full stop, at most 120
  characters. In a table it is the cell section 4 calls the sentence; the rows of a table without one are not listed.
- **Findings in lists and tables get rows** under the section they are in, one level deeper, in the page's order:
  [picture](pictures/6a-list.png). `Enter` goes to them as to a heading. They cannot be moved, promoted or folded, so those
  verbs are not offered.
- **The filter** looks in the id, the tag and the sentence. Typing `blocker` lists the blockers. That is what 6b would give,
  without losing the page's order.
- **A long outline starts open where you are.** When a report has more than 30 rows, every section at the second level is closed but the one the
  page is in: [51 headings today](pictures/6-today-long.png), [with 6a](pictures/6a-long.png). Decided once, when the document
  is first shown in the outline. After that the reader's own opening and closing stands, and scrolling never opens or closes anything. A closed section that holds the
  place is marked in its place.
- **When there is nothing to close,** because all findings stand under the title, all rows are shown:
  [103 findings today](pictures/6-today-hunt.png), [with 6a](pictures/6a-hunt.png). The panel already draws only the rows in view.
- `1 2 3 all` folds the page, not the outline, and is unchanged. `OUTLINE_MAX` bounds the findings with the headings.

## 7. Where a path or an id may break

| | In a cell | In a paragraph, item or heading | In a code span |
| --- | --- | --- | --- |
| An id (`MT-02`) | never | never | never |
| A date or range (`2026-11-26`, `221-229`) | never | never | never |
| A name with a digit, dot or underscore (`wide-tables.ts`) | never | at the hyphen, as today | never |
| A name of words only (`src-tauri`) | at the hyphen, as today: in plain text it cannot be told from `read-only` | at the hyphen, as today | never |
| A path | after a slash | after a slash, as today | after a slash, as today |
| A piece over 32 characters with no slash | anywhere, as today | as today | as today |

![7a](pictures/7a.png)

- **Cells are the browser's,** so the pass marks them. A run without spaces is wrapped in `span.marxy-name` (`white-space: nowrap`), with a `<wbr>`
  after each slash (`wbr` gets `white-space: normal`), when it holds a slash, or a hyphen together with a digit, dot or underscore. **In a code
  span any hyphen is enough,** so `src-tauri`, `web-shell` and `open-with` stay whole. A run with a piece over 32
  characters is left alone, or it would hold the column open.
- **Paragraphs are the typesetter's.** `collectTokens` gives no break after a hyphen that stands after a digit or a capital when the
  text after it begins `/^(?:[A-Z]{1,8}-?){0,2}\d/`: a number, or one or two groups of capitals and then a number. So `MT-02`, `REL-WIN-12b`, `2026-11-26` and
  `221-229` stay whole, and `CI-only` and `read-only` break as today. This one is for **every kind**: "30-" at the end of a line is wrong in an essay too. The aesthetics goldens move
  for the lines it touches, and the builder says which.

## Where it is built

**The mark is made in the app, before the page is mounted, not in core's renderer.** `prepareParsed`
(`view/rendered-view.ts`) is what every parsed piece passes before it is on the page: the first mount, the slices of a long
page and the pieces a reload patches in. `guardLongRuns` puts `<wbr>`s in there already, on the ground that they are "not a character". From core it would
need `span` and `wbr` through the sanitiser, which today drops both, and move every HTML golden, for a thing only one kind uses.

- **The rule is one function in core,** on strings and on the tree: `packages/core/src/outline/findings.ts`, with
  `leadOf(text)`, which gives the lengths of id, separator and tag, and `findingsOf(doc)`, which gives the outline its rows. The pass
  and the outline both ask it, so they cannot disagree. A test holds them to each other on the four reports drawn here.
- **The pass is `apps/desktop/src/render/findings.ts`:** `markFindings(holder)` adds classes, attributes and spans. It adds no character and
  removes none. It runs only when the pane's kind is `report`. Other kinds pay one comparison and their page is, element for element, what it was.
- **When the kind changes after the mount** (the reader's *show as*, or `kinds.json` read late at launch: `decideLaunchKind`), the
  pass runs once over the mounted page where the kind is set. It is marked done by an attribute, so running it again does nothing. Away from
  `report`, `unmarkFindings` takes the spans, classes and `<wbr>`s out again, so the page is what it would have been. Both ways the lines
  already set are wrong: an id has joined or left the first line, and text nodes were split. So the lines are undone before the pass and set again after it, with
  the typesetter's `relayout('theme')`, and `wide-tables.ts` measures again.
- **A list cut by a reload:** a patch replaces whole top-level blocks, so a list is always judged whole.
- **The sheet** is in `packages/theme/src/base.css` beside the rules it changes, each under `[data-marxy-kind="report"]` and with
  no more weight than the rule beside it, so that a theme's own rules still win.
- **Bytes, copy, find, cursor:** no byte changes. The text of every block is the same before and after the pass, and that is the test:
  `textContent` equal, block by block. A copy is sanitised, which drops the spans. No `data-marxy-s` is added or moved, so the
  cursor and `v` see one part per finding.

## What it costs

`marks.js` does the pass's work for the pictures. Timed in Chromium on a busy PC, the median of seven:

| Page | HTML | Pass | HTML × 18 | Pass |
| --- | --- | --- | --- | --- |
| The performance audit (dozens of tables) | 192 KB | 8.8 ms | 3.4 MB | 103 ms |
| Outstanding work | 45 KB | 3.1 ms | 812 KB | 34 ms |
| 103 findings as headings | 173 KB | 1.1 ms | 3.0 MB | 18 ms |
| Test failures, a list | 18 KB | 0.6 ms | 331 KB | 7.5 ms |

So 0.03 to 0.07 ms a KB of table, and next to nothing otherwise. A long page is mounted in pieces, so the first screen pays for the
first piece alone. The list form adds one more write and read to a pass that lays the page out already.

**How the builder measures it,** before and after, on the same idle machine:

1. `pnpm perf --build --runs 9 --files <the four reports>`, then the same with `--files corpus --large 1m`. First text of a report: no more than 3 ms later at the
   median. Every corpus file that is no report: no change outside the runs' own spread.
2. `pnpm perf:interactions`: opening and reloading, unchanged.
3. The pass alone on the audit page: at most 10 ms for the whole page, 2 ms for its first piece. If it is more, mark the
   names in a table's cells when the table's piece is mounted, never after it is painted.
4. `pnpm gate:bundle`.

## The other kinds

The sheet is shared with docs, notes and changelogs, and so are `wide-tables.ts` and the outline.

- Tables, lists and headings of every other kind keep today's rules. No value they read is changed; the new ones are set under the
  report's own selector.
- The outline of another kind has no finding rows and starts open, whatever its length.
- The one change for all is the hyphen inside an id, a date or a range in a paragraph (section 7).
- The reader who does not want it has *show as*: the page as notes or as a document is set as those are.

## On paper

Export's print (`export/page.ts`) prints the pane, so the setting comes along, black on white. Printed to a PDF, the table of
outstanding work loses severity and handling at the paper's edge [today](pictures/8-paper-today.png). As a list of findings
[every field is there](pictures/8-paper.png).

- **The paper's width decides again.** A table was measured for the window, and A4 leaves 658 px. `printPane` asks `wide-tables.ts` to
  decide for the paper's width before it prints, and puts the window's answer back in `done`.
- **A table that is not set as a list** and is wider than the paper cannot be scrolled there, so it is made to fit: in print
  `max-width: 100%`, `overflow-wrap: anywhere`, and names may break. A broken name is better than a lost column.
- An id hangs as far as the paper's own margin beside the text allows, by the same rule as in a narrow pane.
- A row, in either form, is not split between pages (`break-inside: avoid`). A finding in a list may be, since some are half a page.

Seen there and not part of this: **code spans print pale on white today.** The paper colours in `packages/theme/src/frame.css:584` set the text's
colours and leave out `--marxy-color-code-text`. It is a line to add, and a row of its own.

An HTML export writes the elements without the marks, as a copy does, and looks as it does today. Not part of this.

## The build, in order

One pull request each, each of use alone. The row F111 is closed by the last.

1. **Tables** (S). Sections 3, 5, and the cells of 7: the sheet, and the pass with names only. Tests: a one-line row is 36 px and a header 32
   at 20 on 30; the text after a table is on the half line; in the cells of the four reports no code span, id, date or name with a digit, dot or underscore breaks but after a slash; a notes page with the same table is as before;
   `textContent` unchanged.
2. **Findings** (M). Core's rule with its counts as a test (`leadOf`, `findingsOf` and which column is the sentence), the marks for lists and headings, sections 1 and 2, the typesetter's
   two changes (the hung id, the hyphen inside an id, a date or a range). Tests: `REL-WIN-12b` at every width of a paragraph; text edge and ids' edge at 620, 1200 and 1800; the line box is 30; find `MT-02`,
   copy an item, `j` over the list, `v`; a reload that adds a finding; *show as* to report and back.
3. **The list form** (M). Section 4 and the print's own measuring. Tests: the table at 1800 is a table, at 620 a list; widening brings it back; `ID | Severity | Finding` and `ID | Where | Finding` have their sentence; a table of figures stays a table; every
   cell's text is on the screen's width; roles; the cell cursor.
4. **The outline** (M). Section 6. Tests: rows for a heading, a list and a table; the filter by tag; 51 headings start closed but for one; the reader's
   choice stands after a scroll and a reload; a docs page starts open.

Each changes `docs/using-marxy.md` and `docs/themes-and-type.md` where they describe what it changes, and each looks at WebKit as well as Chromium.
`docs/file-kinds.md` gets the rule for a finding with slice 2.

## For the owner

**May the worst severity have a colour?** [2b](pictures/2b.png) against [1a](pictures/1a.png). It needs a list of words
(`BLOCKER`, `CRITICAL`, `S1`, `P0`, `must-fix`), and a report in other words stays grey. **Until told otherwise: no colour.** It can be added
later in one line of the sheet and one short list.

## Not checked

- WebKit and WebKitGTK: every picture and number is Chromium's.
- Right-to-left reports. The rules above use start and end throughout, so they should mirror; no page was drawn.
- The outline's pictures were drawn by changing the drawer's rows from outside, not by the panel's code.
- The print was Chromium's `page.pdf` with the attributes `printPane` sets, not the system's print dialog. The two print rules that no
  picture shows are the fitting of tables that stay tables and the rows kept whole.
- The times were taken on a PC that was doing other work.

## The files

[`trial/pictures.mjs`](trial/pictures.mjs) takes every picture from [`trial/plan.json`](trial/plan.json), whose lines name the sheets each one wears. `trial/page.css` is
sections 3, 5 and 7, `list-hung.css` and `heads-hung.css` section 1, `records.css` section 4. In light:
[1a](pictures/9-light-list.png), [3a](pictures/9-light-table.png).
