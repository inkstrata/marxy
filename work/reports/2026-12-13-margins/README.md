# Where the column sits: the left margin

Written 2026-12-13 on Osiris, from `main` at `b5c8047a`. This is a design, not a change: nothing in `apps/`,
`packages/` or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request.

Every picture here is the app itself, from this tree's source in headless Edge, at 20 px type and a 66-character measure,
with the Drawer docked. `today.shots.mjs` takes today's pictures. `options.shots.mjs` takes the others by laying a
short style sheet over today's. The type, the line breaks, the margin notes and the wide blocks are the app's own. Run
both from `apps/desktop` with `node scripts/shots.mjs <scenario> --size 1920x1080`. They print where the text sits in
the pane for each picture.

## Bottom line

- **The column is centred in the pane, and only wide blocks may leave it, to the right.** So on a 1920 px window
  the text starts 491 px into the pane, and a table or a command starts there too and runs to the right edge. Text
  takes 36% of the pane's width at 1920 px and 26% at 2560 px.
- **That last part is Marxy's alone.** Writing apps centre a capped column too (Obsidian, Typora, iA Writer, Bear,
  Zed, Joplin, Notion), but none of them sends wide content one way only. They also cap wider (700 to 1,200 px) and
  all have a switch to full width. Code tools start text at the left (VS Code's preview, Zettlr). Documentation
  layouts and Tufte's book layout put the text left of centre and use the right side for notes, contents and wide
  figures.
- **Recommended: Offset.** The column's left margin grows with the room, at a fifth of it, from 2.5 em to 8 em (50
  to 160 px at 20 px type), and never past centred. Everything else goes to the right, where margin notes, wide
  tables and code already go. A narrow pane looks as it does today. On a 1920 px window the text starts 184 px into the
  pane, not 491.
- **And: a file read as code or as a log fills the pane from the left**, as Source already does. Today a Rust file's
  code starts 465 px into the pane at 1920 px.
- **Nothing in the text changes.** The measure, the type and the line breaks stay the same. Only the column moves.
- **Choosing the place is a reader setting** beside Measure: Offset, Left or Centred. Centred keeps today's page.
- **Four pieces** (section 6), rows F53 to F56. The first changes nothing the reader sees. **Five decisions** in
  section 7: all ruled as recommended on 13 December.

## 1. Today

![Today at 1920 px: a note with a wide table. The text starts almost mid-pane; the table and the command start there too, run to the right edge, and the table still wraps "db-replica-2" with 465 px empty on its left](today.png)

`.marxy-article` in `packages/theme/src/base.css` is `max-width: var(--marxy-column); margin-inline: auto`. The
column is centred in the pane. Wide content may run past the column by `--marxy-room`, which is half of what the
pane leaves, minus the gutter: `max(0px, (100cqi - var(--marxy-column)) / 2 - var(--marxy-gutter))`. That room is
only ever used on the right. Code blocks, tables, logs, display maths and notebook output all start at the column's
left edge and grow rightwards.

Where the text sits, measured in the app (`today.shots.mjs`). The pane is what the rail and the docked Drawer leave.

| Window | Pane | Left of the text | Text | Right of the text | Text's share of the pane |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1440 × 900 | 1,080 px | 251 px | 561 px | 269 px | 52% |
| 1920 × 1080 | 1,560 px | 491 px | 561 px | 509 px | 36% |
| 2560 × 1440 | 2,200 px | 811 px | 561 px | 829 px | 26% |

With the Drawer folded to the rail the pane is 316 px wider and the left margin grows by half of that: 649 px at
1920 px. What the request describes follows from this:

- **The column is almost centred.** It is centred in the pane, and the Drawer makes the pane sit right of the
  window's middle.
- **Most of the width is margin.** At 1920 px a left margin of 491 px holds nothing. The right margin holds margin
  notes when a part has one, and wide blocks.
- **Wide content runs to the right.** In the picture the table and the command start mid-pane and stop at the
  pane's right edge. The table still wraps "db-replica-2" onto two lines, because its room is only the right half.
- **A file read as code starts mid-pane.** `today-code.png` is `indexer.rs` read in Read: the code starts 465 px into
  the pane and runs to the right edge. Source, by an earlier ruling of yours, already fills the pane ("fill the window
  with our editor", in the comment above `.marxy-source-mount` in `base.css`).
- **The text moves by half a panel.** Opening the Drawer or a panel in the Side moves the text by half that panel's
  width, because the column re-centres in what is left.

![Today: a plan at 1920 px. The text starts 491 px into the pane; a margin note sits right of the column](today-plan.png)

The handbook already allows another answer. `docs/research/reader-typography/04-spacing-layout.md`, "Margins": once
the measure is right, the margins are what is left, and one of the screen conventions is to keep the column centred
**or offset to leave room for margin notes**. Marxy took the first. It has margin notes now (`notes/margin.ts`, and
footnotes set in the margin), so the second fits.

## 2. What other apps do

Three surveys were run on 13 December. Values come from shipped CSS or source where it is public: VS Code, Zed,
Typora, MarkText, Zettlr, Logseq, Tufte CSS, Docusaurus, MkDocs Material, Read the Docs, Firefox Reader View,
Calibre and GitLab. The others come from help pages, or are marked (forum). The VS Code, Tufte, Typora and Zed values
were checked again against the source for this report.

**Writing and notes apps: a centred, capped column, and a switch to full width.**

| App | Where the column sits | Width | The way out |
| --- | --- | --- | --- |
| Obsidian | centred | 700 px (`--file-line-width`, forum) | "Readable line length" off: the whole pane, from the left |
| Typora | centred (`#write { margin: 0 auto }`) | 860 px; 1,024 px from a 1,400 px window; 1,200 px wider still | theme CSS only |
| Zed (Markdown preview) | centred (`mx_auto`) | 800 px | `limit_content_width: false`: edge to edge |
| MarkText | centred ("the centered editing column") | 800 px, plus 100 px padding | "editorLineWidth", in px, ch or % |
| iA Writer | centred (forum) | 64 characters | "Line length limit": 64, 72 or 80 |
| Bear 2 | centred (forum) | about 32 or 40 em (forum) | "Line width" slider |
| Joplin | centred | 600 | "Editor maximum width"; 0 fills the pane |
| Logseq | centred (forum) | a CSS variable | `t w`, wide mode |
| Notion | centred (forum) | about 900 px (forum) | "Full width", per page |
| Confluence Cloud | fixed width, centred (forum) | not documented | full width per page; a site default for new pages |
| Coda, Capacities, Anytype | centred | not documented, or a % | a full or wide width, per page |
| Zettlr | **full width**, 50 px padding | none | its distraction-free mode adds centred margins |

**Code tools: the text starts at the left.** VS Code's Markdown preview is `html, body { padding: 0 26px }` with no
`max-width` and no auto margin: text starts 26 px from the pane's left and fills it. GitLab and the github-markdown-css
readme centre a capped container (1,296 px and 980 px), which is a web page's habit more than an app's.

**Documentation and book layouts: the text left of centre, the right side used.** Tufte CSS sets
`body { width: 87.5%; padding-left: 12.5% }` and `p { width: 55% }`. That puts the text left of centre with
sidenotes in the remaining 45%, and a `figure.fullwidth` runs across the whole. Docusaurus gives the text 75% of its
container with the contents in the column to its right. MkDocs Material and Read the Docs centre a grid of navigation,
text and contents. Gwern.net centres the text and puts sidenotes on both sides.

**Reader modes centre and give a width control:** Firefox Reader View ("Content width"), Readwise Reader ("Line
width", Shift+, and Shift+.), Calibre (no cap by default, 0 meaning all the room).

**What the evidence says:**

- **People ask for the space back.** On Atlassian's forum people complain of blank panels left and right, and
  Confluence added full width per page and then a site default for it. Coda shipped full width in April 2023 because
  wide mode did not fill the screen. Bear users say the widest setting is under half a 5K screen. Logseq users ask
  for wide mode to switch on when a sidebar opens. Joplin users asked to keep the width but align it left, and were
  given a CSS workaround.
- **Some people want centring.** One Obsidian user keeps the limit on because they dislike text that is not centred.
  A setting answers both.
- **No writing app found pins a capped column to the left as a built-in choice.** The nearest are full width
  (Obsidian with the limit off, VS Code, Zettlr), Tufte's left-of-centre column, and documentation layouts. Offset, as
  proposed here, is new for a reader, but it is the handbook's second convention and Tufte's shape.
- **Nobody centres the text and then lets wide content out one way only.** Tufte's full-width figures run right, but
  from a column that is already left of centre.

## 3. Five ways to place the column

Each is drawn at 1920 px over the same note. Numbers are the left margin, from the pane's edge to the text.

| | Placement | 1440 px window | 1920 px | 2560 px | Like |
| --- | --- | ---: | ---: | ---: | --- |
| A | **Centred** (today) | 251 px | 491 px | 811 px | Obsidian, Typora, Notion |
| B | **Left**: a fixed lead of 2.5 em, the rest to the right | 74 px | 74 px | 74 px | VS Code, Apple Notes, documentation layouts |
| C | **Offset**: the lead grows at a fifth of the room, 2.5 to 8 em, never past centred | 111 px | 184 px | 184 px | Tufte |
| D | **Code and logs fill the pane** from the left, as Source does; goes with any of A to C | 24 px | 24 px | 24 px | every editor |
| E | **Fill**: no measure; the text runs the pane's width | 74 px | 74 px | 74 px | Obsidian with the limit off, VS Code |

### C. Offset (recommended)

![Offset at 1920 px: the same note. The text starts 184 px into the pane; the table has room for every column on one line and the command for nearly all of it](offset.png)

The column moves left until a fifth of the free room is on its left, between 2.5 em and 8 em, and the rest is on
its right. In CSS, with *free* the width the pane leaves beside the column and its gutters:

```css
--marxy-lead: min(free / 2, clamp(2.5em, free * 0.2, 8em));   /* the column's left margin, past the gutter */
--marxy-room: free - var(--marxy-lead);                        /* how far wide content may run to the right */
```

- **Narrow panes are as today.** The `min(free / 2, …)` keeps the column centred while the room is small: in a 700 px
  pane, or each of two panes on a laptop, the column sits as it does now.
- **Wide panes keep the text near the left**, at most 160 px past the gutter at 20 px type. The lead is in em, so it
  grows with the type.
- **The right side is used.** Margin notes sit beside the text from a pane of about 885 px, not 1,035 px, and
  footnotes set in the margin gain the same way. A wide block can be 1,334 px wide at 1920 px, not 1,053 px: the
  table in the pictures no longer wraps.
- **The Side opens without moving the text much.** Opening a 340 px panel at 1920 px moves the text 41 px. Today it
  moves 170 px.
- **The Drawer moves the text by its own width**, 316 px, as in VS Code and every editor with a sidebar. Today the text
  moves by half of it, 158 px. That is the one thing that moves more.
- **It reads the way the document is written.** The lead is on the start side (`margin-inline-start`), so a
  right-to-left document sits right of centre and its wide blocks run left.

![Offset with a plan: the margin note sits beside the column, and the right side is free for it](offset-plan.png)

![Offset at 1440 px: the text starts 101 px into the pane, the table runs to its natural width](offset-1440.png)

### D. Files read as code or as a log fill the pane (recommended, with any placement)

![indexer.rs in Read with D: the code starts at the gutter, as in Source and every editor](offset-code.png)

A file read as code or as a log is one run of lines (`pre.marxy-run`, made by `render/highlight.ts` and
`render/log-page.ts`). Its page drops the measure and starts at the gutter, as Source does. The Outline, find, the
lines' marks and margin notes do not change. Compare `today-code.png`.

### B. Left

![Left at 1920 px: the text 74 px into the pane, and the right side all room](anchored.png)

The text sits at a fixed 74 px whatever the width, which is where VS Code puts it. It never moves when the Side opens.
Against C: on a 1,080 px pane the text is pressed to the Drawer with 445 px empty on its right, where C keeps a little
balance (111 px left, 408 px right). The difference shows most at mid widths and with the Drawer docked.

### E. Fill

![Fill at 1920 px: the measure goes, and lines run 1,444 px](fill.png)

This is what the "off" switch gives in Obsidian, Joplin, Zed and VS Code. Here a line is 1,444 px long, more than twice
the measure and well past the 45 to 80 characters the handbook asks for. Marxy's Measure setting already stops at 80
characters, and Source and (with D) code pages already fill. Not recommended. It could later be a last stop on
Measure.

### Set aside

- **A column fixed to the window rather than the pane**, so that the Drawer opens into the empty margin and the text
  never moves. With the Drawer folded, the text keeps today's empty left margin, which is the complaint.
- **A measure that grows with the window**, as Typora's widths do (860, then 1,024, then 1,200 px). It narrows the
  margins on both sides and leaves the lopsided wide blocks as they are. It also spends the measure, which Marxy keeps
  in characters on purpose. The reader's Measure setting already reaches 80.
- **The Outline in the empty left margin**, as documentation sites do. That fills the space without fixing where the
  text and the wide blocks sit, and the Outline is already a panel.

## 4. What stays as it is

- **Fixed-size pages stay centred**: PDF pages, pictures, slides, fonts, video. Every viewer centres those.
- **Source** already fills its pane.
- **The measure and the line breaks.** The column's width does not change, so the typesetter sets the same lines.
  Changing the placement moves a box. It lays nothing out again.
- **Two panes** each place their column in their own width. On a laptop each is narrow enough to stay centred.
- **The first-window rule for the Drawer** ("opens the drawer only when the page keeps its whole measure and gutters
  beside it") asks about width only, so it holds.

## 5. The setting

**Column** in Settings › Reading, below Measure, and in the Look kit's Page dials. Its values are **Offset**
(default), **Left** and **Centred**. In `config.toml` it is `column = "offset"`. It is the reader's own, like Measure.
A look may suggest a measure, but where the column sits follows the reader's window. Centred is today's page, kept for
a reader who prefers it (section 2, the Obsidian user).

## 6. Pieces

Each is small. `base.css` is touched by most branches, so each goes after the branches in flight that touch it.

1. **Two rooms, not one** (no change for the reader). `--marxy-room` is half the free room and is used on both
   sides. The right side uses it for wide blocks, and the left uses it so that list markers, ordered numbers,
   footnotes and verse hang only as far as the margin allows. Split it: `--marxy-room` becomes the end side's room and
   a new `--marxy-room-start` is the start side's, both equal while the column is centred. The new private property
   goes in `scripts/registry.json`. This is a structural change, and it stands alone.
2. **Offset, and the Column setting.** `--marxy-lead` in `base.css` from the setting, which goes in the settings
   schema, `config.ts`, Settings and the Look kit's Page dials. Marxy's own pages go too if decision 4 says so:
   `.marxy-apppage-column`, the changes bar. Browser tests open a document at 1440 and 1920 px and check the lead
   for each value, that a wide table gets the larger room, that margin notes appear at the narrower pane, that a
   right-to-left document mirrors, that two panes and a narrow pane stay centred, and that changing the setting
   breaks no line again. `docs/using-marxy.md` describes it.
3. **Code and log pages fill the pane.** The page that holds `pre.marxy-run` is marked by its viewer with an
   attribute, not found with `:has()` over a page of thousands of runs. `base.css` lifts the measure for it. It is CSS
   only and adds no work that grows with the file.
4. **Marxy's own pages follow the placement**, if decision 4 rules it.

## 7. Decisions

1. **Where the column sits by default:** Offset, a fifth of the room from 2.5 to 8 em (recommended); Left, a fixed
   2.5 em; or Centred, as today.
2. **Files read as code or as a log in Read:** fill the pane from the left, as Source does (recommended); or keep the
   column.
3. **A setting:** Column in Settings › Reading and the Look kit's Page dials, with Offset, Left and Centred
   (recommended); or one placement for everyone.
4. **Marxy's own pages** (Settings, the `marxy:` pages, the changes bar): follow the placement (recommended); or stay
   centred.
5. **Fill, with no measure:** not now (recommended); or as the last stop on Measure.

**Ruled 13 December 2026:** the owner approved every recommended answer: Offset, code and log pages fill, the
Column setting, Marxy's own pages follow, Fill not now. The four pieces are rows F53 to F56 in `work/todo.md`.
