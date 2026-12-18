# A menu on every right-click

Written 2026-12-17 on Osiris, from `main` at `905830c8`. A design, not a change: nothing in `apps/`, `packages/` or
`docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.html` is the idea to click
through: open it in any browser, nothing to build. It is a drawing of Marxy's window in the Indigo look where a
right-click anywhere opens the menu this report sets out. `check.mjs` right-clicks through it in headless Edge, and the
pictures here are of it.

## Bottom line

- **Every right-click opens a menu about what was clicked.** Today five surfaces of about sixty do; six show WebKit's
  own menu; the rest, the Drawer, every viewer and most of the frame among them, do nothing.
- **Nothing new is drawn.** Marxy already has one menu, the verb menu, and thirty menus use it. It gains a head that
  names what it acts on, groups with a rule between them in one fixed order, and a second menu that opens in its
  place with a way back.
- **The verbs mostly exist.** Panel rows, panel heads, crumbs, chips and viewers' parts have them, opened by Enter or a
  left click. What's missing is that a right-click reaches them.
- **One rule for what is taken:** a right-click takes what a click would, without doing what a click does. A row
  becomes the cursor row; a selection is kept; a link is selected, never followed.
- **The same thing has the same menu wherever it is.** A file is shown in nine places and has one file menu; only its
  first rows change with the place.
- **One owner.** One listener asks the surface under the pointer for its menu; the menu key and Shift+F10 become one
  command, so Keys can change them.
- **Fields and Source get Marxy's menu,** in place of WebKit's, which differs on every OS and can hand text to the web.
- **R29 shrinks to the writing verbs.** This pass draws the file menu with its reading verbs; R29's rename, trash and
  delete land in that menu's Change group (decision M1).
- **Eight pieces,** none above M, no new Rust (section 9). **Eight decisions** in section 10, ruled on 17 December as recommended; the pieces are F86 to F93 in the tracker.

## 1. Today

Marxy hides WebKit's menu everywhere outside a field (`selection/bind.ts:179-182`) and opens its own only where a
surface asked for it. A survey of every surface of the window on `main` (about sixty) found three answers:

| A right-click… | Where |
| --- | --- |
| **opens a Marxy menu** (5) | the page (the verb menu, `bind.ts:178-202`), the rail (*Arrange the rail…*), a tab (`tab-row.ts:310-335`), a table lens cell, a transcript's turn |
| **opens WebKit's menu** (6) | every text field, Source (CodeMirror's content is editable), the block editor, an HTML page's frame, the Studio's and the tray's fields |
| **does nothing** (the rest) | every Drawer panel, its head and foot; Kits, Clip and Settings; the tab row's `+`, its end and the all-tabs button; the page's head, crumbs and chips; the verb bar; notices; the foot; the divider; the columns page; the file card; every viewer (PDF, image, media, hex, font, archive, sheet, database, mail, book, Word); the Line's rows; the sheets and dialogs |

What else the survey found:

- **The verbs mostly exist; the right-click doesn't reach them.** Every Drawer panel row has its verbs (Places' file rows
  have ten, `left/panels/places.ts:285-326`), drawn by `verbMenu` (`left/frame.ts:338`) and opened by Enter. A
  crumb, the all-tabs button, the kind chip and eight panel heads open menus on a left click. Viewers' parts have
  a menu (`parts/commands.ts:271-289`), opened by key.
- **The page's right-click shows less than its Enter.** A right-click lists the copy and extract operations
  (`MENU_ORDER`, `selection/verbs.ts:87-118`); Enter adds the bar's verbs: edit, note, collect, fold
  (`verb-menu.ts:78-95`). The same part has two menus.
- **A link has no link verbs.** A right-click on a link selects it and offers *Copy source* and *Jump to source*: no
  *Go*, no *Copy address* (`verbs.ts:117`).
- **The menu key and Shift+F10** are read in four places (`bind.ts:206`, `tab-row.ts:672`, `table-lens/events.ts:38`,
  `transcript-view.ts:583`), and do nothing in the Drawer, where Enter does their work.
- **The menu has no groups, no head and no way back** from a second menu: rows only (`verb-menu.ts:241`).
- **A file's verbs are written where the file is shown:** Places (ten), the tab menu (nine), the file card (three),
  a crumb (its folder's files). The columns page's rows have none (`explorer/page.ts:159`). *Copy path* is written
  three times.
- **The window's title bar is the system's** (Tauri's decorations, `tauri.conf.json:14-25`): its right-click is the
  system's window menu, and stays so.

## 2. The menu

The menu is the one Marxy already draws, the verb menu (`selection/verb-menu.ts`): the same surface, rows, keys and
placing. It gains three things.

![A right-click on install.md in Places: the head names the file; Open; Open beside, Show in columns, Open with the system, Read as; Copy path, Copy link, Export; Reveal in Explorer, Compare with README.md, Its metadata; Pin. A rule between each group, the row's letter at its right](menus.png)

### A head

One line at the top, in the faint chrome face, that names what the menu acts on: `notes.md`, `Section · Install`,
`Cell B4`, `Places`, `3 tabs`. Today that name is only the menu's `aria-label`. Once a right-click works everywhere,
the head is how the reader knows which of two things under the pointer was taken (the link or its paragraph, the row
or its panel). A path is cut in its middle, never at its end: `D:\Dev\…\notes.md`. The head is not a row: the
arrows never land on it (decision M4).

### Groups, in one order

A menu's rows fall into groups, a thin rule between two groups, no group named. The order is the same in every menu,
so a verb is found in the same part of every menu:

| # | Group | What goes in it | Examples |
| --- | --- | --- | --- |
| 1 | **Do** | what a click or Enter does, first; then the thing's own verbs | Open, Go, Play, Tick, Edit |
| 2 | **Elsewhere** | the same thing, opened somewhere else | Open beside, Keep as a tab, Show in columns, Open with the system |
| 3 | **Copy** | what can be taken out | Copy, Copy path, Copy link, Copy as… |
| 4 | **Find** | where else it is, or more like it | Show in Places, Reveal in Explorer, Search here, Find this text |
| 5 | **Change** | what writes: to the document, to a setting, to the disk | Rename, Move to trash, Fold, Hide this level |
| 6 | **This view** | the surface's own arrangement | Sort by, Order and grouping…, Hide the Drawer |
| 7 | **All actions…** | the Line on its actions, scoped to this thing, when more apply than are shown | |

- **An empty group is not drawn,** nor its rule. Most menus have three groups.
- **At most twelve rows,** rules and the head not counted. Each surface marks the rows that can wait (*Its
  metadata*, *Show in columns*, *Copy link*…); past twelve, those go to *All actions…* first, the last group's first.
  The Do group and the surface's own rows (a tab's *Close* rows) never go. Today's limit for the page's verbs, seven,
  stays, inside groups 1 to 4.
- **A verb that cannot run is left out,** never drawn grey (decision M5). The rows a menu shows are the verbs that
  will work. A row that only tells (today's `note` rows, as *Why it's read as JSON*) stays, and is never first.
- **Each row shows its key** at its right, read from the keymap (F65), so a key the reader changed in Keys is the
  key the menu shows. A panel row's letters show as they do in its foot.

### A second menu in place

![Copy as… opened in place from a selection on the page: its head reads ‹ Copy as](second.png)

*Copy as…*, *Read as…*, *Sort by…* and *All tabs…* open a second menu in the first one's place, at the same corner,
its head led by a back mark: `‹ Copy as`. ← or Backspace goes back to the first menu; Esc closes both. Today a second
menu replaces the first and Esc closes it, with no way back (decision M6). The back line stays when menus have no
head (decision M4): it is the way back.

### What the menu's keys do

Unchanged, and now the same in every menu: ↑ ↓ Home End move, Enter or Space run, Esc or Tab close. Any other key
closes the menu and does its own work, so a row's key works with the menu up (`o` on a panel row's menu opens the
row). New: ← and Backspace in a second menu.

## 3. What a right-click is about

One rule for every surface: **a right-click takes what a click would, without doing what a click does.**

| Where the pointer is | What is taken | The menu |
| --- | --- | --- |
| a row (a panel, a column, a tab, the Line's list) | the row becomes the cursor row; nothing opens | the row's |
| inside the reader's own selection (a drag on the page, a range in Source) | the selection is kept | the selection's |
| a link | the link is selected, never followed (as today on the page) | the link's: its target first |
| a part of the page (a block, a cell, a heading) | the part is selected (as today) | the part's verbs |
| the empty space of a surface (under a panel's rows, the tab row's end, the page's margin) | nothing | the surface's own |
| a field (the Line, a panel's find field, Settings) | the caret stays | the field's (section 7) |
| the frame with nothing of its own (the rail's empty stretch, an empty foot, a window with no document) | nothing | the window's (section 6) |

- **Nothing is dead.** Every point of the window below the title bar answers a right-click with a menu. A test holds it: it right-clicks
  a grid of points over the demo window and fails on one that opens nothing (section 9, piece 5).
- **The keyboard reaches the same menu.** The menu key and Shift+F10 open the menu of what has the focus: the cursor
  row in a panel, the focused tab, the page's selection, the cell in a viewer. Today they do on the page, a tab, a
  table lens cell and a transcript. Enter on a panel's row keeps opening that row's verbs, which is the same menu.
- **On a Mac,** Control-click is a right-click, as today, and so is a two-finger click.
- **A right-click and Enter open the same menu.** On the page, the right-click's menu gains the bar's verbs (edit,
  note, collect, fold) that today only Enter's has; they go in groups 1 and 5.

## 4. Every surface's menu

The rows, by group, separated by `│`. *File menu* means section 5's, with its Do group for that place. Rows marked
*today* are verbs that exist and only move into the menu; everything else is new. Where a surface's menu is a file
menu or the window's, it says so and lists only what it adds.

### The frame

| Surface | Head | Rows |
| --- | --- | --- |
| a rail button | the kit: `Search` | Open (Alt+3) │ Its keys (after F70) │ Take off the rail │ Arrange the rail… |
| Look, at the rail's foot | `Look` | Open the Studio, Night, Bigger, Smaller, Reset (*today*, `look/commands.ts`) │ Arrange the rail… |
| Settings, at the rail's foot | `Settings` | Open (Mod+,) │ Edit config.toml (*today*) │ Arrange the rail… |
| the rail's empty stretch | `Rail` | Arrange the rail… (*today*), then the window's |
| a panel's head | the panel: `Places` | the head's own menu (*today*: Places, Search, Outline, Links, Transforms, Versions have one) │ The rail alone, Hide the left section (Mod+B) │ Arrange the rail… |
| a panel's row | the row: `notes.md`, `## Install` | the row's verbs (*today*, `verbsOf`), in groups; a file's row is the file menu |
| a panel's empty body | the panel | its head's menu |
| a panel's foot | the cursor row | the cursor row's menu |
| Kits, a kit's row | the kit | Open, Its keys │ Up, Down (Alt+↑ ↓), Rule above (`-`), Off the rail (Space), Switch off (`s`) (*today*) │ Marxy's order (`0`) |
| Clip, a format's row | `Copy as Markdown` | Copy (*today*) │ Its keys |
| Settings, a setting's row | the setting | Back to Marxy's value (*today*: its dot) │ Copy its name in config.toml │ Edit config.toml |
| a tab | the file: `notes.md` | the file menu with Do: Show; Elsewhere: Keep as a tab (a glance tab); This view: Close (Alt+W), Close others, Close to the right, Reopen the closed tab (*today*, regrouped) |
| the tab row's end, its `+` | `Tabs` | New, Open… (*today* as `+`), Reopen the closed tab │ All tabs… (the second menu, *today* on its button) │ Split this document |
| the page's head: Back, Forward | the document | Back, Forward (*today*), then the file menu, with Read and Source (*today*) in This view |
| a crumb: a folder | `Dev/` | the file menu for a folder (Open in columns, Search here, Copy path, Reveal, Show in Places, Pin) |
| a crumb: a section, a viewer's part | `Install` | the section's or the part's verbs, as on the page |
| the kind chip | `Read as Markdown` | Read as… (*today*) │ Why it's read as Markdown (a note, *today*) │ Its reading card |
| the unsaved chip | the document | Save, Read changes, Discard changes (*today*) |
| the spine | the heading under the pointer | Go to it │ Copy section │ Fold it; elsewhere on the spine, the document's |
| the verb bar | the part | the part's menu: the same as Enter |
| a notice | the notice's text, cut | its buttons (*today*) │ Copy its text │ Dismiss (Esc) |
| the divider | `Panes` | Even them (*today*: its double-click), Widen this, Narrow this (*today*) │ Close the other pane |
| the foot | the viewer | the foot's items (*today*) as rows, then the window's |
| a row of the Line | the row | Run (Enter), its second (Alt+Enter, *today*); a file's row is the file menu |
| a sheet or a dialog (a transform's result, Replace, Look, the Studio) | the sheet | its buttons (*today*) │ Close (Esc) |

### The page

![A right-click on a link to install.md on the page: Go first, then Open beside, the copy rows, Jump to source, Show in Places and Reveal, then Edit](page.png)

| What is under the pointer | Head | Rows |
| --- | --- | --- |
| the reader's selection | `Selected text` | Copy, Copy plain, Copy Markdown (*today*), Copy as… │ Find this, Search the place │ Note, Collect (*today*, Enter only) │ All actions… |
| a heading | `Section · Install` | Edit (`e`) │ Copy section, Copy as… (*today*) │ Show in the outline, Jump to source (*today*) │ Fold, Extract its tasks (*today*), Note │ All actions… |
| a link to a file | `notes.md` | Go (Enter) │ Open beside │ Copy address, Copy source (*today*) │ Jump to source (*today*), Show in Places, Reveal │ Edit |
| a link to the web | `example.org` | Open in the browser (`openExternal`, *today* for a click) │ Copy address, Copy source │ Jump to source │ Edit |
| a link inside the document | `#install` | Go │ Copy address, Copy source │ Jump to source │ Edit |
| an image | the image's file | Open the image │ Copy address, Copy source │ Reveal │ Edit |
| a code block | `Code block, json` | Read part (*today*) │ Copy clean, Copy the command, Copy source, Copy rich (*today*) │ Jump to source │ Edit, Fold │ All actions… |
| a table | `Table` | Copy as TSV, CSV, JSON, source, rich (*today*) │ Jump to source │ Align the pipes (*today*), Edit │ All actions… |
| a task | `Task` | Tick (Space, *today*) │ Copy (*today*) │ Jump to source │ Edit, Note |
| any other block | `Quotation`, `List`, `Formula`… | Copy rich, plain, source (*today*) │ Jump to source │ Edit, Note, Collect, Dedupe the lines (*today*) |
| a margin note | `Note` | Edit the note, Reply (*today*) │ Copy its text │ Remove it |
| the margin, the space round the text | the document | Copy all as… │ Find (Mod+F), Search the place │ Read, Source │ Export… (*today*) │ then the file menu |
| a page with no document (the frontispiece) | `Marxy` | the window's |

### Viewers

Every viewer's menu holds the file menu's rows for the file it shows (Open with the system, Copy path, Reveal, Show in
Places), each in its own group after the viewer's rows of that group: one Copy group, never two. Where the pointer is
on a viewer's part (`PartTree.at`), the part's verbs (`parts/commands.ts`, *today* by key) come first in each group.

| Viewer | What is under the pointer | The viewer's rows |
| --- | --- | --- |
| image | the image | Fit (`0`), 100% (`1`), Bigger, Smaller (*today* as keys) │ Previous, Next in the folder (← →) │ Copy the image |
| PDF | a page; selected text | Copy, Find this (text) │ Fit width (`0`), 100% (`1`) │ Go to page… │ Copy the page's number |
| audio, video | the player | Play or Pause (Space), Mute │ Copy the time (`12:04`) │ Loop |
| hex | a byte; a run of bytes | Copy as hex, Copy as… (Base64, a C array) │ Copy the offset │ Go to offset… (*today* as its field) |
| font | a glyph | Copy the glyph, Copy U+0041, Copy its name |
| archive | an entry | an archive entry's file menu (section 5) │ Filter by this kind |
| sheet, database, table lens | a cell | the table lens's cell menu (*today*: Copy, Copy as…, Sort, Its column's figures, Jump to source), now for all three |
| mail | an attachment; an address | Open, Copy its name; Copy the address │ *Save a copy…* (R29, later) |
| book, Word, deck | a part | the part's menu: Copy, Copy as…, Go to it |
| log | a line | Show only this level, Hide this level (*today* as Filter by level) │ Copy the line │ Jump to source |
| diff | a hunk | Copy the hunk │ Open the file at this line |
| transcript | a turn, a tool | as today (Copy the turn or output, Copy as…, Fold, Open the source), in groups |
| HTML page | the frame; a link in it | Copy, Copy address, Open in the browser │ Read as text, Source │ the trust ladder's rows once Run is built (F71) |
| the columns page | a file or folder row | the file menu with Do: Open, Glance (Space), Open beside |
| the tray, the reply page, the changes page | a row; the bar | its buttons (*today*) as rows |

## 5. The file menu, the same everywhere

A file is shown in at least nine places: Places, the columns and the table, a crumb, a tab, the page's head, the file
card, a search hit's file row, a link to it on the page, and the Line's list. Today each writes its own verbs: Places
has ten, the tab menu nine, the file card three, a crumb lists its folder, the rest none. After, they ask one file
menu, and only the Do group changes with the place.

| Group | Row | Key | Note |
| --- | --- | --- | --- |
| Do | **Open** (*Go* on a link, *Show* on its own tab) | `o`, Enter | |
| Elsewhere | Open beside (*Show in the other pane* with two) | `O` | |
| | Keep as a tab | | a glance tab only |
| | Show in columns | | F62's command; not on a column row |
| | Open with the system | | the program the system gives it (`openInSystem`, `'open'`); refused for a program, as today |
| | Read as… | `r` | the second menu: the kinds it can be read as |
| Copy | Copy path | `c` | |
| | Copy link | | `[name](relative/path)` from the open document, in Markdown; only when one is open |
| | Export… | `e` | Places' today: the Export panel, which writes a new file |
| Find | Show in Places | | not in Places |
| | Reveal in Explorer · Finder · Files | | by OS (`openInSystem`, `'reveal'`) |
| | Compare with `notes.md` | `~` | when another file is in front, as today |
| | Its metadata | `i` | |
| Change | Pin · Unpin | `m` | Places' pins |
| | Save · Discard changes · Read changes | | only with unsaved changes, as the tab menu has now |
| | *Rename, Duplicate, Move to trash* | | R29's verbs, once built (decision M1) |
| This view | Take off the list | `d` | Places' list of open files only |
| | Close · Close others · Close to the right | Alt+W | a tab only |

A **folder** has its own Do group: *Open in columns* (Enter), *Search here*, *New file here* (R29, later); then the
same groups, without Read as. An **archive's entry** is a file the system cannot open or reveal:
*Open*, *Copy path in the archive*, *Its metadata*, and R29's *Extract…* later. A file **kept online** and not on the
disk drops every verb that would fetch it but *Open*, which says it fetches (the explorer's ruling of 10 December).

Ticked rows (Places' Space): the menu acts on all of them, says so in its head (`3 files`), and keeps the verbs that
make sense for many: *Open all*, *Compare them* (two), *Copy paths*, *Unpin*.

## 6. The window's menu

Where the frame has nothing of its own: the rail's empty stretch (after *Arrange the rail…*), a foot no viewer
wrote in, the window before a document is open. The title bar is the system's and keeps the system's menu.

| Group | Row | Key |
| --- | --- | --- |
| Do | New | Mod+N |
| | Open… | Mod+O |
| | Reopen the closed tab | Mod+Shift+T |
| Elsewhere | Open beside… | Mod+Alt+\ |
| | Split this document | |
| This view | The page alone | Mod+\ |
| | The left section | Mod+B |
| | Look | |
| | Keys | Mod+Alt+K, once F68 builds it |
| | Settings | Mod+, |
| All actions… | the Line | Mod+P |

Every row is a command that exists today (`document.new`, `document.open`, `tab.reopen`, `view.open-beside`,
`view.split-same`, `view.toggle-workspace`, `view.toggle-drawer`), with its title cut to the menu's words (decision
M7); Keys is the page F68 builds, and its row waits for it.

## 7. Fields, Source and the block editor

Today a right-click in a field, in Source or in the block editor is the only one Marxy lets through, so WebKit's own
menu opens there: WebView2's on Windows (Cut, Copy, Paste, Select all among its rows), WKWebView's on a Mac (Look
Up, Translate, a web search, Speech and Services among its rows). It is the one menu in the window that is not in
the look, does not show Marxy's keys, and can hand text to the web. Nearly every field sets `spellcheck = false` (twelve
of them: the Line, the panels' find fields, Settings, the viewers' Go to fields), so its spelling rows have nothing to
offer.

After, Marxy's own (decision M3):

![A right-click on a selection in Source: Undo, Redo; Cut, Copy, Paste, Copy as; Find this, Search the place; Select all, Fold here; Show on the page; All actions, where Line numbers and Whitespace wait](fields.png)

| Where | Rows |
| --- | --- |
| a field | Undo, Redo │ Cut, Copy, Paste │ Select all │ the field's own (the Line: *Clear*; a find field: *Match case*, *Whole words*) |
| Source | Undo, Redo │ Cut, Copy, Paste, Copy as… │ Find this (Mod+F with the selection), Search the place │ Select all, Fold here │ Show on the page, Line numbers, Whitespace |
| the block editor | Done (Mod+Enter), Leave as it was (Esc) │ Cut, Copy, Paste │ Select all |

- **Source's caret** goes where a right-click lands when it lands outside the selection, as a click puts it; inside
  the selection, the selection is kept. *Find this* and *Copy as…* need a selection and are left out without one; with
  one, Source's menu passes twelve rows, and *Line numbers* and *Whitespace* wait in *All actions…*.
- **Paste reads the clipboard** only when the row runs, never to build the menu: a menu that greyed or hid Paste would
  read the clipboard on every right-click. Paste is always shown in a field that can be typed in.

## 8. One owner of the right-click

Today the right-click has six owners: the page's opener in `selection/bind.ts`, which also hides WebKit's menu
everywhere outside a field, and five listeners of their own (the rail, a tab, a table lens cell, a transcript, the
verb menu itself). The menu key and Shift+F10 are read in four places. A surface that has no listener gets nothing.

After:

- **One listener,** the one in `bind.ts` today, moved to `menu/` with its owner. On a right-click it walks up from
  the target to the nearest element that provides a menu and asks it. Nothing else listens for `contextmenu`.
- **A surface provides its menu** when it is drawn: `provideMenu(el, provider)`, which returns the call that takes it
  back, made in the surface's own `destroy`. The provider is given the target and the point, and returns the head, the
  rows with their groups, and whether the right-click takes a row first. The menu module never reaches for the app:
  each surface passes what it knows (principles: a module gets what it needs).
- **One command opens the menu from the keyboard,** `menu.open`, with the menu key and Shift+F10 as its chords in the
  registry, so Keys lists it and can change it. It asks the provider of the focused element (or of the row its
  `aria-activedescendant` names) for the menu and an anchor under the focus.
- **One file menu,** `files/menu.ts`: given a path, where it is shown (Places, a column, a tab, a crumb…) and the calls
  it may make, it returns the rows of section 5. Every surface that shows a file asks it, so Places' row verbs, the
  tab menu and the file card's bar stop writing their own copies of *Copy path*.
- **Rows are commands where they can be.** A row that a command already does (*Open beside…* is `view.open-beside`)
  runs the command, so the menu, the Line and the keys agree on what it does and what it's called. A file's verbs
  that many places write today become commands of their own with the file as their argument (*Copy path* is written
  three times: `frame/tab-row.ts`, `left/panels/places.ts`, `viewers/failed.ts`). A row with no command is a plain
  `MenuItem`, as today.
- **Nothing reads the file to build a menu.** A menu is built from what the surface holds (its rows, the store's
  parse, the selection), so a right-click on a 5 MB file costs what a click costs (`docs/big-files.md`).

## 9. What it would take

Each piece stands alone and leaves the app whole. Sizes are guesses: S is less than a night's piece, M a night's
piece, L more.

| # | Piece | What | The reader sees | Size | After |
| --- | --- | --- | --- | --- | --- |
| 1 | `menu-owner` | One owner of the right-click: the listener moves from `selection/bind.ts` to `menu/`, surfaces call `provideMenu` and take it back on destroy; the five menus of today (page, rail, tab, table lens, transcript) move onto it; `menu.open` is a command with the menu key and Shift+F10 as its chords, in place of the four places that read them. A structure change, in its own pull request: every menu of today opens where and as it does now | nothing | M | F65 |
| 2 | `menu-shape` | The head, the groups and their rules, a second menu in place with ← back, a verb that can't run left out, the menu's words; the page's right-click gains the bar's verbs, and a link its link verbs (Go, Copy address, Open in the browser) | the menu's new shape | M | 1 |
| 3 | `menu-panels` | Every Drawer panel's rows, empty body, head and foot; Kits', Clip's and Settings' rows; each rail button | right-click in the Drawer | S | 1 |
| 4 | `file-menu` | `files/menu.ts` and the file commands it needs (copy path, copy link, reveal, open with the system, show in Places, show in columns); Places, a tab, a crumb, the page's head, the file card, a search hit's file, the Line's file rows and the columns page ask it; R29's writing verbs land in its Change group when they are built | one file menu everywhere | M | 1, 3 |
| 5 | `menu-frame` | The window's menu; the tab row's end, the chips, the spine, the verb bar, notices, the divider, the foot, sheets and dialogs; the test that right-clicks a grid over the demo window and fails on a dead point | nothing dead in the frame | M | 2 |
| 6 | `menu-fields` | Marxy's field menu in every input and text area; Source's (the caret placed, the selection kept); the block editor's | Marxy's menu in fields | M | 2 |
| 7 | `menu-viewers` | Image, PDF, audio and video, hex, font, the HTML page's frame (a listener in Chromium, the frame's hit overlay in WebKit) | right-click in the viewers you look at | M | 4, 5 |
| 8 | `menu-viewers-data` | Archive, sheet and database (the table lens's cell menu, one owner for the three), mail, book, Word and decks, log, diff | right-click in the viewers you read data in | M | 4, 5 |

Notes on cost:

- **Piece 1 is the one that matters,** and it is small because the menu is already one: what moves is who asks for
  it. It rewrites the openers in `selection/bind.ts` that the keymap (F65) also rewrites, so it comes after F65 and
  never beside it (decision M8).
- **Piece 4 is the explorer's want.** The columns page's rows have no verbs today, and R29 needs a menu to put its
  verbs in. Pieces 1, 3 and 4 give it one.
- **No new Rust.** Every verb of these pieces is a call the app has: `openInSystem` (open, reveal), `openExternal`,
  the clipboard writes. *Copy the image* is the one to check: whether the clipboard takes an image through the Shell.
- **No cost on a big file.** A menu is built from what the surface holds; nothing reads or parses for it.
- **Every listener goes with its surface.** `provideMenu` returns its own undo, called in the surface's `destroy`, so
  a menu never outlives what it was about (principles: every listener added is removed on destroy).

## 10. Decisions for the owner

Ruled on 17 December 2026: the owner chose every recommended answer (R32). The pieces are F86 to F93 in the tracker, in the order of M8: F86 alone after the keymap (F65), then F87 to F91, then the viewers (F92, F93). R29 is narrowed to the writing verbs, as M1 says, and the week of 18 December's piece 7 (`file-verbs-design`) takes R29 as it now reads.

### R32: a menu on every right-click

- [x] **M1. R29's share.** This pass draws every menu, the file menu among them, with its reading verbs (open,
      open beside, open with, reveal, copy path, compare, pin), and leaves the file menu's Change group to R29: R29
      becomes the writing verbs alone (rename, duplicate, new folder, move, trash, delete) and the rigor the owner
      ruled, and each of its verbs lands in that group (recommended). Plan 2026-12-18's piece 7 (`file-verbs-design`)
      is narrowed to match. Or this pass takes R29 whole, the writing verbs and their rigor with it.
- [x] **M2. Drawn by Marxy.** Every menu is the verb menu, in the look, with keys from the keymap, testable in the
      browser build (recommended). Or the system's own menu (Tauri's `Menu.popup`), which looks native and can
      leave the window's edge, but goes through Rust on every open, cannot show a row's detail or a note, and is a
      second way to draw a menu.
- [x] **M3. Fields.** Marxy's own field menu in every field, Source and the block editor (recommended): the same
      keys and look everywhere, and nothing in it reaches the network. Or the system's menu in fields, which keeps
      spelling and, on a Mac, Look Up, but also offers *Search with Google* and differs on every OS.
- [x] **M4. A head** naming what the menu acts on (recommended); or none, the name for screen readers only, as now.
- [x] **M5. A verb that cannot run is left out** (recommended), so every row works; or drawn grey, so a verb keeps its
      place from one menu to the next.
- [x] **M6. A second menu opens in the first one's place,** with ← back (recommended); or beside it, as a flyout.
- [x] **M7. Words.** A row is a verb and at most two words more; the head names the thing, so rows don't
      (recommended): *Copy path*, *Close others*, *Close to the right*. Or today's words: *Copy its path*, *Close
      the others*.
- [x] **M8. When.** Piece 1 alone, after the keymap (F65) lands, since both rewrite `selection/bind.ts` and the menu's
      keys; then 2 to 5; the viewers last (recommended). Or the file menu first, on today's listeners, since the
      explorer wants it now, and the owner after.

## 11. What this report did not do

- **No code changed** and nothing was measured. The sizes in section 9 are guesses.
- **The system's menus were not opened in Marxy's window.** What WebView2 and WKWebView show in a field is from what
  they usually show; WebKitGTK on Linux was not looked at.
- **A frame with its own origin** (the sealed frame of Run, F71) cannot be listened to from the window. What the
  WebView shows on a right-click inside it, and whether Marxy can turn that off, is for the Run spike (S19) to try.
- **Touch** (a long press, on a phone or a tablet; the mobile corpus of 17 December) was not designed.
- **Many at once** was designed for Places' ticks only. The columns are one selection at a time, as ruled.
- **Arranging menus** (which rows, in which order) was not designed: nothing asked for it.
- **The prototype is a drawing,** not Marxy's code: what it holds and leaves out is under *The prototype*, below.

Seen on the way, not changed:

- **A right-click on a link offers no link verbs** (section 1). Piece 2 covers it.
- ***Copy path* is written three times** (`frame/tab-row.ts`, `left/panels/places.ts`, `viewers/failed.ts`). Piece 4
  covers it.
- **The menu key and Shift+F10 are read in four places.** Piece 1 covers it.

## The prototype

Open `prototype.html` in a browser. The bench on the left switches between *Today* and *After* and sets three of
the decisions; the window is Marxy's, drawn. Right-click anywhere in it.

| Try | What it shows |
| --- | --- |
| right-click anywhere in the window | a menu at every point, its head naming what it took; the bench's "What the right-click took" repeats the head |
| a Places row | the file menu, Open first, the row's letters as keys (`o` `O` `c` `r` `~` `i` `m`); the row becomes the cursor row |
| Space on three rows, then right-click one | `3 files`: Open all, Copy paths, Unpin; *Compare them* with two |
| a tab, the tab row's end, `+`, the all-tabs button | the file menu with Show and the Close rows; `Tabs`; *All tabs…* as a second menu |
| the page's head: Back, a crumb, the kind chip, the unsaved chip, the spine | each its own menu from section 4; the kind chip's note row is never first |
| a link, the image, a heading, the code, the table, a task, a quotation, the margin note, the margin | section 4's page menus; the part is outlined, a link is selected and never followed |
| select words, right-click inside them, then *Copy as…* | the selection is kept; `‹ Copy as` opens in place; ← or Backspace goes back |
| Source, Places' find field, the Line's field | Marxy's field menu; *Find this* and *Copy as…* only with a selection |
| the right pane: Image, Hex, Archive, Sheet, Columns | each viewer's rows with the file's in the same groups; an archive entry's path cut in its middle |
| Shift+F10 or the menu key on a tab, the Places list, a selection | the focused thing's menu, under it |
| Ctrl+P | the Line; its rows and its field have menus; Esc closes |
| *Today* | nothing on the dead surfaces, a grey stand-in for WebKit's menu in fields and Source, today's flat menus in today's words |
| the M4, M5 and M7 switches | a head or none; a verb that can't run left out or drawn grey; the new words or today's |

What it shortens:

- **Nothing runs.** A row says what it would do in a notice ("Would copy the path: D:\Dev\marxy\install.md"); the
  page always shows `README.md`.
- **Viewers drawn:** Source, image, hex, archive, sheet and the columns page. Not drawn: PDF, media, font, mail,
  book, log, diff, transcript, the HTML page and the tray; nor the verb bar, the file card, Kits', Clip's and
  Settings' rows, the block editor, a Mac's keys, or a run of bytes in hex (one byte only).
- **Some rows are stand-ins** where section 4 says "the head's own menu" or "the foot's items": Places' head menu
  (*Add a place…*, *Sort by…*, *Show hidden files*), the foot's rows and the Line command row's second choice.
- **In *Today*, the sheet viewer is dead:** today only the table lens's cell has a menu.

`node work/reports/2026-12-17-context-menu/check.mjs` right-clicks through it in headless Edge and checks what the
window says: 95 checks, among them a grid of right-clicks over the whole window that fails on a dead point, and
that the page logs no error and asks nothing of the network. `--pictures` writes this report's four pictures again.
