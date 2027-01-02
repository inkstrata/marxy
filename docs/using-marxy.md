# Using Marxy

What the app does, from the reader's side, with the module behind each part. Paths are under
`apps/desktop/src/` unless they say otherwise. Keys are listed in full in [keys.md](keys.md); "Mod" is
Ctrl on Windows and Linux and Cmd on macOS.

## Opening files

- **From the system**: a file passed on the command line, opened with Marxy, or dropped on the window.
  A second launch hands its files to the running window.
- **From inside**: Mod+O (the system's open dialog), the Line (Mod+P), Places, links in a page, the
  crumbs in the pane head, back and forward. `g ]` and `g [` (or Mod+Alt+] and Mod+Alt+[) open the next and
  previous file in this file's folder, in the order the column page lists them, in the same tab. They do not
  wrap: at either end a notice says so. The file crumb's menu shows the keys beside the two neighbours.
- **Without a file**: Mod+N opens an empty scratch document (`untitled`), written only by Save as; Mod+V
  in Read opens the clipboard as a scratch Markdown document.
- **From inside another file**: an archive entry, a mail attachment or a database cell opens as a tab of
  its own, held in memory and read-only (`document/entries.ts`).

What happens on open (`document/open.ts`):

1. The shell reads the file's head to learn whether it is text or binary, its encoding and its format.
   A binary file goes to its viewer without being read whole.
2. Text is read whole (up to 256 MB) and decoded if it is not UTF-8 ([file-kinds.md](file-kinds.md#encodings)).
3. The file's type and kind are decided ([file-kinds.md](file-kinds.md)), and with them whether it opens
   in Read or Source. Code under 1 MB and HTML land in Read (its coloured code, the sandboxed page), with Source one key away;
   a code file the reader switched to Source opens there again.
4. The page is shown at the place it was last read (`positions.json`): for a page with no blocks to name (a text file shown
   as written, an HTML file, a mail message), how far down it the reader was. A text file that changed on disk while no page
   showed it comes back at the text the reader left, wherever that is now, whether by Back, Forward, its tab, a split that comes
   back or the next launch: at the same block, at what stands between the same two lines now when the block itself was edited, or
   at the start of its heading when the block is gone. In a file of like parts, such as a list of tasks under each day, the headings it
   was under decide, up to three of them. It is looked for up to 1 MB either side of where it was. Past that, or with
   its heading gone too, the page is shown at the byte it was left at, which may be other text. Marxy says nothing of it. Large
   files are parsed and drawn in slices: the first screens appear at once and the rest follows while the page is idle.
5. The file's folder is watched. When the file changes on disk, the page reloads and keeps its place;
   if it was renamed, the page follows it, and what Marxy kept for the file goes with it: its tab, its reading place, its line
   in Recent and its pin, the kind chosen for it, how the reader chose to read it (its encoding, as bytes, in Source), its margin
   notes, the trust given it and its earlier copies (a rename onto a name that has earlier copies of its own leaves the file's
   copies under the old name, and says so in the console). A file renamed over another keeps the margin notes of both. A page
   shown is followed to another folder too, renamed on the way or not, when that folder is in the project of the open document or
   in a watched folder; text typed and not saved goes along, still unsaved, and Save writes to the new place. A page says its file
   was removed, and stays with its text, when the file left the project or went to another volume, was copied and then
   removed, was moved onto a name that already had a file, or had gone on from its new name to where no watch hears. It says so
   once the file has been gone for half a second and no watch has said where it went, so the notice is not taken back a moment
   later. When exactly one file that is new in the project or in a watched folder has the same bytes, the notice names it, and *Open
   it here* takes the page there, with what is typed and with the notes and the place kept for the old file, as a rename does.
   New is from a minute before the file went, since a copy is made first. None is named when two have the bytes, when
   the one is open already, for an empty file, for one shown by a viewer (a picture, a PDF), and when more than 8 files or 64 MB would have to be read to tell. A file
   moved while Marxy was saving it is not followed: the save made the old name again, the page stays there, and a notice says
   the moved file has the text from before. When an open file is moved onto the path of another open one, the page and the tab
   there are the moved file's; what you had typed in the other and not saved stays on screen as a new document, *Your version of*
   that file, with a notice, read as the file was; it keeps a tab until it is saved or let go, and Save asks where it goes. A file
   whose tab is behind another follows the same way when Marxy hears of the rename: in the folder of a page it still holds (the
   pages shown and the last three tabs left), and anywhere in the project of the open document or in a watched folder. A tab
   renamed elsewhere, moved out of what is watched, or renamed while Marxy was closed is not followed: the tab says nothing is
   at its path, and one gone at launch is left out of the row. Marxy never takes another file for it by itself, however alike. If it was
   removed, the page stays with a notice. A log that
   grows (the log page, or Lines from 5 MB) takes only its new lines: the end Marxy holds is checked against
   the file, and only what follows is read. A reader at the end stays at the end, as with `tail -f`; a reader
   further up keeps the place. A log that was truncated, rotated or rewritten is read whole, as is any file
   with unsaved changes in Marxy.
6. The file's folder (or repository) becomes a place, whatever the file is: a PDF, image, sheet or Word file
   opened on its own is listed in Places beside its neighbours and its crumbs start at that folder.

A file that cannot be opened shows a card saying why (too large, not a regular file, missing, no
permission). One document is held once per window, so two panes showing the same file share its
unsaved changes.

## Read and Source

Each pane shows its document in one of two modes.

- **Read** shows the file as a page: Markdown typeset, data as a tree or table, code coloured, an HTML file as
  the sandboxed page a message's HTML part is drawn in (no scripts until you [run it](#run-a-page), nothing from the network until asked), logs,
  patches and sessions drawn for what they are, binary files in their viewer. Every element carries the
  byte range it came from, so the cursor, copy and edits always name exact bytes. Prose is set in a column
  of the reader's measure; a file read as code or as a log has no measure and fills the pane from its left
  edge, past the gutter, as Source does, whatever the column's place (`view/page-fill.ts` marks such a
  page). The Outline, find and line marks work on it as on any page; with no margin beside it, a note sits
  under its line, as in a narrow pane.
- **Source** is a CodeMirror 6 editor over the file's exact text (`source/editor.ts`): line numbers and
  folding for code, wrapping for prose, the file's own line endings and indent, invisible characters
  and bytes that are not UTF-8 marked and kept. In a file whose lines end in both ways, a CR and its LF are one
  step for the caret and one unit for End, Backspace, Delete and Enter, so a line ending you did not touch stays
  (`source/line-ending-guard.ts`). A frame around it shows the encoding, line endings,
  indent, size, the caret's line, column and byte, and marks for find hits and notes about the file.
  The column ruler shows only while the column guide is on. A binary file's Source is its hex view.

**Where the page sits.** Read keeps text to its measure and places that column in the pane by the
Column setting (`column`; Settings › Reading, or Page in Look). Offset, the default, leaves a
margin before the text that grows with the room, a fifth of it from 2.5 em to 8 em (50 to 160 px at 20 px
type), and gives the rest of the width to what runs after the text: margin notes, footnotes set in the
margin, wide tables, code and logs. Left keeps 2.5 em before the text; Centred puts the column in the
middle. The margin is on the side a line starts, so a page set right to left mirrors. Whatever the choice,
the column never goes past the middle, so a narrow pane, or each of two side by side on a laptop,
centres it; changing it moves the column and sets no line again. Pages of a fixed size (a PDF, a picture,
a font, a video) stay centred, and Source fills its pane.

**A report's tables** are set tighter than any other page's, so more rows are on the screen, and in their cells an id, a
date or a name in code is never cut in two: a path goes on to the next line after a slash. *Read this file as…* in the
palette gives the page another kind's setting.

**A report's findings**, items and headings that open with an id such as `MT-02` or `REL-WIN-12b`, have the id in the margin
where a bullet would be, so you can run your eye down the ids; a tag after it, `[SHOULD]`, is small and quiet. In a narrow
window a list moves in to make room and a heading has its id in front. The id is still text: find, select and copy it.

Mod+E or `\` switches; Mod+1, Mod+2 and Mod+3 choose Read, Read beside Source, or Source. The place is
kept across the switch: Source opens at the reading line's byte, and Read comes back to the byte it
left. Mod+E, the Source button and `\` leave the caret in the editor with the keys: at the reading line, or where it was when Source was last left and Read was not scrolled. In Source, a line or match picked in Line (`:N`, `/`) puts the caret there (only the Line does; other jumps leave the keys as they were). Source opened another way (Split, a restored layout) leaves the keys where they were. Typing in Source is folded into the document when Source is left, as one undo step.

In Read, fenced blocks in Markdown are read as what they hold (a JSON fence as a tree, a CSV fence as a
table, a session, a patch, a log, a Mermaid diagram), maths is set with KaTeX (a single `$...$` is maths only when no space follows the opening `$` or precedes the closing one and no digit follows the closing one, so "$5 and $6" and `echo $HOME and $PATH` read as written, with any emphasis, link or code between them parsed as usual, and "$5 and $x$" has maths in `$x$`; `$$...$$` is always maths), local images are shown,
code is coloured in a worker as it comes into view, and links show where they lead. Remote images and
raw HTML are held back until the reader allows them for that document (Trust, `trust/`). Allowing or revoking raw HTML for a file applies at once in every pane showing that file.

A Markdown page starts with its title. Its front matter's author and date (`date`, else `published`, else
`created`; a calendar day is written in words) are one quiet byline under the title; every other key is in
the Metadata panel, and Reveal draws the whole head as the file has it. Each value in the byline carries
the bytes it shows, so the cursor, x-ray and Source reach them (`packages/core/src/render/frontmatter.ts`).

A page has one line of meta above its content: its caption (`JSON · 9 keys at the top`, `PDF 1.4 · A5`), a
key that opens **How this is shown** beneath it. A viewer puts the key at the end of its toolbar row, and
a page whose caption is a sentence (an archive's) has the key's chevron before it. The account is a few
sentences on how the page shows the file: that the file is untouched, that sorting or folding changes
only the view, how much of a large file is drawn and that Source has the rest. A page drawn inside
another (a fenced block in Markdown, an entry previewed in an archive, a gzip's one file) has no line of
its own. One press opens or folds it on every page, and the choice is kept across launches
(`frame/account.ts`; each reading and viewer gives its sentences through
`packages/core/src/reading/account.ts`). The Metadata panel lists the same sentences.

### Run a page

An HTML page with scripts opens with them left out, and a line above it offers **Run this page**. Press it and the page runs as
its author made it, offline: it draws, answers clicks and reads the files in its own folder, and can reach nothing else, neither
the network nor your other files nor Marxy. It then runs each time you open that file, until you press **Stop**.

- The line above a page is always Marxy's. Whatever is drawn below it is the page's own, a question that looks like Marxy's too.
- It runs the text as you have it, unsaved changes included, and runs again when the file changes.
- Google Fonts that Marxy ships are drawn from its own copies; any other font from the network is not fetched.
- A link in it that leads off the page opens nothing, and on Windows starts the page again. A page that goes off by itself is stopped. What you did in it (a filled form, a moved slider) is gone when you leave its tab or press *Start again*.
- While you work inside the page the keys are the page's. Click outside it to have Marxy's back.
- A page that hangs at its start, and takes the window with it, is not run again by itself at the next start.
- On a Mac no page runs yet: the web view there has a way to the network that Marxy cannot close, and the line says so.

## The cursor

A cursor moves over the parts of what is shown: sections, blocks, list items and table rows in a
Markdown page; tree nodes, records, rows and cells in data; stanzas and lines in verse; cells in a
notebook; turns in a transcript; entries in a log; hunks and lines in a patch; entries in an archive;
the parts of a viewer. `j` and `k` move along, `l` goes in, `h` comes out; a heading stands for its
section.

The verb bar at the foot of the pane shows the part's address (`notes.md:12–18`, `#cell=7`,
`#Sheet!F5`, `@0x1F00`) and its verbs. Single keys act on the part: copy it exactly (`c`) or as a
quote with its source (`C`), edit it in place (`e`), tick a task (`t`), see it as stored (`x`) or with
its markup put back (`X`), fold (`z`), show only it (`v`), open it alone (`o`), read it another way
(`r`), move it (Alt+↑/↓), promote or demote a heading (`<` `>`), remove it (`d`), collect it into the
tray (`y`) or write a margin note on it (`n`). Enter, a right-click, the menu key or Shift+F10 opens the part's menu, the same one each way: the operations and the bar's verbs together. On a link its own verbs lead: *Go* (a link to a file or a heading, or a file's name in the text), *Open in the browser* (a web address) and *Copy address*; a right-click or Alt+click selects the whole link, also where its words are code, bold or a picture, and never follows it. A link with no Markdown of its own (one written as HTML, `<a href="…">`, a footnote's number and its way back, one in a note beside its line or in a notebook) has the same menu without the operations on a part, and what is selected is what stands around it; *Go* on a footnote's number goes to the note at the end of the page. The menu key and Shift+F10 ask about a link that has the focus. `e` puts the caret at the end of the block's text, after a list or quote marker. In the Line, Mod+P again selects what is typed; Esc closes it.
While the bar shows, the page keeps a foot as tall as it, in the page's ground, so no line of the page is under the bar, and a part the cursor moves to is scrolled clear of it.

**Lenses** show only the parts that hold something: headings only, open tasks, code and fenced parts,
tables, links, noted parts, unsaved changes, odd characters, or a find. Esc ends a lens.

**The pointer**: a click selects the block under it, Shift+click grows a run, a drag selects text with
its byte range. A link click follows it: an anchor lands on its heading (named as GitHub names it, accents,
digits and all, percent-encoded or not, in the case written or lowercased, with or without GitHub's `user-content-` prefix; `#L12`, `#L12-20` and `#L12-L20` land on that line), `http`, `https` and `mailto` open
in the system browser, a relative link opens whatever file it names as Places would open it, and a folder in
columns (Mod+click or a middle click in the other pane). However it is pressed, a link never loads in Marxy's own window or opens another at its address, and only a web link can be dragged out. A program shows its card and never runs. A link that leads outside the
folder or repository, by its spelling or through a symlink, is refused, and so are other schemes, drives, other machines and,
on Windows, the names of devices.

**Where a name leads.** A name written in a page is looked for beside the page, then in each folder above it up to the
repository's top, then as the end of a path in the repository: `src/app.ts` is found from any folder's page. One file opens.
When several files end so, you are given the list to choose from, and when none does Marxy says so. A click, the Links panel, the
links of an HTML page or a Word document, and a reference typed in the Line all answer alike; the Line then looks in your other
places too. A link that opened a file it did not point at says so, and a link may cite a line (`src/app.ts:40`, `plan.md:68`)
or start at the repository's top (`/docs/plan.md`). In an archive's preview a link leads to another entry of the archive, and when
it cites a line (`plan.md:68`, `plan.md#L68`) the cursor lands there, but in an entry that is an HTML page, a notebook, a mail or a drawing, which opens at its top. A name with an ending and only a line after it (`plan.md:68`) is always read as a file, though
an app's address can be spelled that way too.

**Names in the text.** A path, a path with a line or a file's name does not have to be a link to be followed. When one written
in a sentence, in a code span or in a table leads to a file here, a row of dots stands under it, and pointing at it says where it
leads. A click, or Enter when it has the focus, opens it in the other pane at its line, so the page that names it stays in
sight; where two columns do not fit it opens in this pane, with Back to the page. In a paragraph, a list or a heading, one that cites a
line (`src/app.ts:40`, `src/app.ts:40-52`) shows that line instead, in a box right below with the lines around it, and a second
click, Enter or Space folds it away. The box says so when the file ends before that line, and a long range shows its first 40
lines. *Go* in the name's menu, or Mod+click, opens the file. One that could be several files gives the list. A name that
leads nowhere has no dots and is text like any other: *Go* in its menu looks once more, on the disk as well, and says so
when nothing is there. A right-click gives the file's menu; Alt+click selects a code span without following it. The names inside a
block of code are left alone, and so is a word that is neither a path nor a file's name (`docs`).
The lines of a big log or text and the rows of a big table do the same, however often they scroll by; a path that a log's
colours cut in pieces is one path.

The turns of an agent's session do the same, except that a session needs a wider window to have a file beside it, for the names
at the left of its turns: about 1,630 px with the left panel open. In a narrower one the file opens in this pane, with Back to
the session. A session's names are read from the folder it
says it was working in, when that folder is in one of your places. A session from a folder that is not has its names read from beside
its own file, so most stay text until you add the folder.

## The Line

One field for going anywhere and doing anything (`palette/view.ts`, `line/`). Its first character picks
the scope:

| Mark | Scope | Enter |
| --- | --- | --- |
| none | files, open tabs, headings and commands, ranked by match and by how recently they were read | open (Mod+Enter beside) |
| `>` | every command, grouped | run it |
| `@` | headings in this document (the first 200 that hold the words; a long document's headings come from a scan of its lines, not a parse) | go there |
| `:` | a line or range, `40` or `40-52` (or `52-40`) | put the cursor there |
| `/` | find in this document; `/re/flags` for a regular expression (searched off the main thread, and stopped as too slow after 1.5 seconds), a capital letter for exact case | go there; Alt+Enter shows only what matches |
| `#` | search the text of every file in scope | open at the line |
| `=` | filter rows: a log's levels, a table's rows, an archive's entries | keep the filter |
| `!` | change the text with one of 50 transforms, with a preview | stage the change |
| `%` | lenses, with their counts | apply |
| `~` | compare this file with disk, an earlier copy or another file | compare beside |
| `&` | read this file another way, with a preview | read it so |
| `?` | what each mark means | |

A reference with a line, as `C` or a report writes it (`src/app.ts:40`, `src/app.ts:40-52`, `app.ts:40:5`, `src/app.ts#L40`), goes to
that line of the file; when it could be several files each has a row, told apart by its folder (twelve at most, then how many more).

With an empty field it lists the open tabs, pinned and recent files and a few suggestions; with no file open its
first row is Open a file (Mod+O). Tab keeps a result in its panel (files in Places, finds in Search, headings in
Outline).

**Kinds.** A word that names a kind narrows the files: `ragged pdf` lists the PDFs called ragged, `notes md` the
Markdown files called notes, `log errors` the logs. The words are pdf, image, sheet, csv, xlsx, log, deck, docx, epub, mail,
font, audio, video, archive, zip, sqlite, notebook, markdown, md, json and yaml (with their plurals and common
spellings); any known extension written with its dot, such as `.rs`, narrows too and hides headings. A kind word is
also a name: `md` keeps `md-guide.txt`, matching whole words of the path, a word and its plural alike. A query of only
kind words lists the files the words match first, then the rest of the kind. A file with a page of its own wears an
icon for what it is and opens its second line with its kind and size.

**What it searches.** Files come from an index of each folder in scope: the open document's repository
(the nearest folder holding `.git`), the places added in Places, and recent folders
(`index/`, `collection/`). Only Markdown files are read for the index (title and headings from their
first 256 KB); folders such as `node_modules`, `target` and `.git` are skipped, and what a
`.gitignore` or a `.ignore` in the folder names, or its own `.git/info/exclude` when it is the top of a repository, is left
out. Only rules inside the folder count, so one that lies in a repository is listed though a rule further up leaves it out. Of
git's rules these are not read: a `.gitignore` or an `info/exclude` above the folder, the `info/exclude` of a repository further
down in it, that of a worktree whose main checkout is in no place of yours, git's global excludes file, and what is past the
first 256 KB of any of them. A change to `info/exclude` counts from the next time the folder is walked. The index is kept in `index-<hash>.json` in the data folder and patched from a tree
watch. A file in two of these folders, one inside the other, is listed and counted once: Places shows it under the
inner one, and it stays when either folder is closed and the other still holds it. `#` searches file contents
through the shell without indexing them: smart case, files up to 256 MB read in chunks, binaries and credential files (`.env`, `.npmrc`, keys and the like; see file-kinds) skipped. The notice under the field says when a search stopped early (after
1 GB read, 15 seconds or 100,000 files) and how many files were skipped as binary, too large or unreadable. It reads
the disk; in a file with unsaved changes Enter goes to where the match is now, or opens the file and says that the match is not found
in the unsaved changes. The Search panel reads whole files and still leaves out those over 4 MB, saying how many.

## The window

| Part | What it is | Module (`apps/desktop/src/`) |
| --- | --- | --- |
| Tab row | one row of tabs for the whole window; each open document appears once | `frame/tab-row.ts`, `frame/window-tabs.ts` |
| Rail | icons for the panels, with Look and Settings at its foot; a right-click on a button opens its menu, on the empty stretch *Arrange the rail…* (in Kits) and the window's menu | `left/frame.ts`, `left/rail-menu.ts`, `kits/registry.ts` |
| Drawer | the panel shown beside the page | `left/frame.ts` |
| Panes | one or two documents side by side, with a divider between | `pane/` |
| Pane head | Back and Forward, the crumbs (place, folders, file, the headings above the reading line; in Source, a heading just typed is named once it is saved or Read is shown), chips for the reading, encoding and unsaved changes, and Read / Source | `frame/head.ts`, `frame/crumbs.ts` |
| Spine | a map down the right edge of a page in Read: heading ticks, the view, the cursor's part, find hits, unsaved changes and notes; press or drag to move | `frame/spine.ts` |
| Notices | messages at the foot of each pane | `notices/index.ts` |
| Verb bar | the verbs for the part under the cursor, at the foot of the focused pane | `selection/verb-bar.ts` |

In the Windows app every box that scrolls draws the same bar: no arrows or track, and a thumb that rests
at 2 px, widens to 4 px while its box is under the pointer and to 6 px on the thumb itself
(`packages/theme/src/frame.css`). The rail, the tab row and the minimap hide theirs, and in Read the
spine stands in for the page's. On macOS and Linux, and with forced colours, the system draws its own.

### Tabs

- An agent's session (JSON Lines) goes by the title it gives itself, in its tab, the Line, Places and the columns, with its
  file's name beside it, faint, or in the tab's tip; the name you gave a session wins over one the agent wrote, and the
  newest wins over an older one. One that gives itself no title goes by its file's name. The title is read from the last 64
  KB of the file when a row that names it is on screen, never at launch, and kept with the folder's index, so the Line and
  Places' filter find a session by its title once a row has shown it (one that has grown since the last launch, once a row
  shows it again), and by its file's name always. A session a row has shown is read again when it changes. Two tabs with one
  title each show the start of their file's name. Outside your places the columns show file names, and a session kept
  online is never fetched for its title.
- Click shows a tab in the focused pane; Ctrl+click shows it beside; a double-click keeps a glance tab.
- Middle-click, the close button, Alt+W or Delete closes it. A pane left with nothing closes; the last
  tab cannot be closed.
- An unsaved document is marked on its close button; a file gone from disk is marked too. Source text typed and not yet folded into the file counts as unsaved everywhere: the commands that show or discard the changes, Places, Versions and the tab cap, and Export and Transforms take it in first. So do a comparison, the patch of the unsaved changes, a kind's copies, the Clip panel's and the Line's line numbers. *Read as…*, *Read this file as…* and *Always open this folder as…* read the file again from disk, so with unsaved changes they say to save or undo them first.
- Tabs keep their own width while the row has room. Past that, one width is found and only the tabs
  wider than it are cut to it, down to 124 px at 13 px type; then the row scrolls (the wheel over it
  scrolls it sideways) and fades at an edge with tabs beyond it. A cut name keeps its extension, starts
  its tail at a word, and keeps the end that tells it from the other open names; two open files of one
  name show the folders that tell them apart. "All tabs" says how many tabs are not wholly in view and
  lists every tab with its folder (`frame/tab-row.ts`, `cutName` in `frame/tabs.ts`).
- A dragged tab shows a mark where it will land.
- Mod+Shift+T reopens the last tab closed, in the focused pane and at its old place; the row remembers
  20 for the life of the window (not scratch documents, app pages or archive entries).
- Up to 48 tabs: one more closes the oldest tab no pane shows, with a notice. Scratch documents, app
  pages and archive entries leave the row once no pane shows them.
- Coming back to a tab you left (a click, Back, Forward) shows it without reading or parsing the file again,
  and keeps its undo history, so Mod+Z still undoes an edit made before you left. The last three documents
  left clean are kept this way (not scratch documents, archive entries or files over 16 MB); a file that
  changed on disk meanwhile is read once on return and shown as it is now, and a closed tab's document is let
  go. A document with unsaved changes is never left behind: leaving it asks first. A file opened while Mod+S
  is still writing waits for it, for two seconds at most, and asks only if changes are still unsaved then.
- `g t` and `g T` move through tabs (also Ctrl+Tab and Ctrl+Shift+Tab on macOS). The + button and a
  double-click on the empty row open the finder. Split shows the current document beside, or closes the other pane.
- Right-click (or Shift+F10) opens the tab's file menu (below, *Menus and notices*): Show (a tab not in front) and
  Keep as a tab (on a glance tab) are a tab's own, and so are its last rows, Close, Close others, Close to the right
  and Reopen the closed tab. A file with staged changes no pane shows has Save, Read changes and Discard changes.

### Panes

- At most two. A second pane opens only when both columns fit at 45 characters; otherwise a notice
  says how wide the window must be.
- The divider drags; ← and → move it, Home or a double-click evens it. Narrowing the window gives back
  the unfocused pane, and widening brings it back.
- Each pane has its own back and forward history over the tabs it showed.

### The page alone

Mod+\ hides the rail, drawer and tab row; the head fades and returns while the pointer moves. A press
on the quiet button (top left) brings everything back; holding the pointer at the left edge peeks the
rail and drawer. `b` or Mod+B cycles the left section between open, rail only and hidden. The drawer
docks beside the page when the window has room (at least 900 px, keeping 520 px for one pane or 960 px
for two) and otherwise opens over the page. A first window, with no layout kept yet, opens the drawer only when the page
keeps its whole measure and gutters beside it; otherwise it starts with the rail alone. Until the reader chooses, a
resize follows the same rule, so a widened window looks as one opened at that width; from then on
the reader's own choice is kept.

F11 takes the window full screen with the page alone: the rail, drawer, tabs and head stay out of sight and
come back as they do for the page alone (the pointer at the top or the left edge, or the keys that open
them), then go again. F11 leaves, and so does Esc when nothing else would use it: an open Line, menu, find
field or editor takes it first. Leaving puts the frame back as it was.

## Panels

The rail holds eight panels in this order (a ninth, Notes, when its proposal is on), with Look and Settings at its foot; Alt+1 to Alt+8 show them (Alt+9 Notes), and
the same key again folds the drawer back to the rail. `rail` in config.toml (arranged in Kits, below; Settings › Appearance › Rail says how it stands and opens Kits)
orders, groups and leaves out the panels' buttons: `rail = ["places", "-", "outline", "search"]`, a `"-"`
starting a group. Alt+1 to Alt+9 follow the rail as it is drawn: the first button is Alt+1. A panel left out
has no button and no Alt+N; its command stays in the Line, and a panel that kept a chord from an earlier
Marxy (Mod+Shift+E, Mod+Shift+F, Mod+Alt+R, Mod+Alt+V) keeps it. Look and Settings are not named in `rail`
and stay at the foot. An unknown name or a second mention is dropped with a warning; if no name is a panel, the whole setting is
ignored with a warning (only `rail = []` empties the rail). Holding Alt and a number acts once, not on every key repeat. With no `rail`, the
rail is the one above.

**Kits** arranges the rail in the drawer beside it: a right-click on the rail (*Arrange the rail…*) or
"Kits: arrange the rail" in the Line opens it. It lists every kit in the rail's order under On the rail,
then Not on the rail (on, with no button: its command and keys still work), Switched off (an optional kit
whose proposal is off: no button, no command), At the foot (Look and Settings) and Without a button (Clip,
Kits). A row shows the kit's glyph, name and line, the places it takes as five marks in a fixed order
(R Rail, D Drawer, P a page of its own, S Side, F Foot), and its Alt+N. Alt+↑ and Alt+↓ (or a drag) move
a row, and the rail's button moves with it at once; a row whose Alt+N changed shows the one it had, struck,
for a moment. `-` puts a rule above a row or takes it away, Space takes a kit off the rail or puts it back
at the end of the last group, `s` switches an optional kit, `0` (or *Marxy's order* in the foot) puts the
table's own order back. Enter or `l` opens a row (what it is, where it sits, *Show it*); `h` or Esc folds
it, and Esc again gives the keys back. A move is written to `rail` a quarter of a second after the last
one, so a run of moves is one write, and the whole order is written, switched-off kits included, so one
switched on later comes back where it was; `0` takes `rail` out. A switch is written to `proposals` as
Settings writes it (`frame/branches/kits.ts`, `kits/arrange.ts`).

Every panel has a head (name, subject, at most two buttons), a field, rows and
a foot whose verbs are buttons that act on the row under the cursor (Enter opens them all as a menu).

A rail icon held under the pointer for 400 ms, or reached from the keyboard, shows a tip: the panel's
name, its key and what it is for. Once one tip shows, the next follows at once until the pointer has
been off the rail for 600 ms (`left/frame.ts`). Badges on the rail mark what the reader has made in a
panel: Search's matches while a query stands, Transforms' staged edits, a dot on Versions while the
file is unsaved, links that lead nowhere once Links has found them, and the notes you wrote on this file
on Notes.

A kit knows when it cannot act on the focused tab (Outline on a file shown as bytes, Transforms on a picture, Metadata on
a page of Marxy's own, though on the explorer it names the row under the cursor; Export on a glance, which holds only
the start of the file). Its drawer then draws one line, the reason and what the kit does act on, with no controls; its
command from the palette or a key says the same line in a notice and does not open it; and its rail button stays in its
place, dimmed, with the reason as its tip in place of what the kit is for. Each kit's check is in its row of the kit table, and
the words are `kits/applies.ts`'s alone.

Keys inside a panel: Tab on the page hands the keys to the panel and Esc or Tab gives them back;
`j` `k` and the arrows move, `l` opens or descends, `h` folds or goes up, Enter opens a row's verb
menu, `O` opens beside, Space ticks, `/` goes to the field.

For a screen reader the keys sit on the panel's list (focusable by script, not by Tab), which points at the cursor row with `aria-activedescendant`; where a panel has no rows the drawer holds them.
A panel whose rows nest (Places, Outline, Links, Search) is a tree of `treeitem`
rows with `aria-level` and `aria-expanded`; the others (Metadata among them) are a `listbox` of `option` rows, a row that opens saying open or shut in its name. A row's name
is its text plus the state it only shows by colour (current, open in a tab, unsaved changes, on or off),
and a ticked or chosen row is `aria-checked` (`left/aria.ts`). Notices are said once, by the pane's
status region (see Menus and notices).

An Outline of 300 sections or more (a long Markdown file shown rendered) draws only the rows near the
panel's view, and the cursor's row wherever it is (`left/row-window.ts`): the panel's scrollbar still
measures the whole list, the keys walk all of it (End reaches the last section), and each row says its
place among its siblings with `aria-posinset` and `aria-setsize`. When the page moves the mark to
another section the Outline brings that row into view (centred when it comes from far off) unless the reader had scrolled the panel away from the mark; a shorter
Outline is drawn whole and follows the page the same way.

| Panel | Shows | Verbs and controls |
| --- | --- | --- |
| Places | pinned files, each place (repositories, then folders, in the reader's order), loose files that are open but in no place, saved sets of tabs; a filter that takes `kind:`, `>size`, `<size`; counts per kind that filter the list | file: `o` open, `O` beside, `~` compare, `m` pin, `r` read as, `i` metadata, `e` export, `c` copy path; place: open it in columns, `f` find in it, Alt+↑/↓ reorder, `d` remove; + menu: open a file, add a folder, save the tabs as a set |
| Metadata | how the file is read and why; Read / Reveal / X-ray / Source; How this is shown, as the page says it; the readings it could take, Bytes last; the file as stored (size, encoding, line endings, indent, modified, and where the system recorded it as coming from, as text and only as a signal: Windows' Mark of the Web, macOS' where-from and quarantine flag); odd characters; front matter, an agent's session's models, times and tokens, or a viewer's facts; what it holds (tasks, fenced parts, tables, footnotes, links, notes); the part under the cursor | `v` show only those parts, `x` show them in Source; a file with no reading shows its hex head and the readings tried |
| Outline | Markdown: headings with a size bar and word count, fold levels 1, 2, 3, all; a book: its own contents (chapters and what nests in them) with a size bar and word count, fold levels 1, 2, 3, all; tables: columns; logs: a time strip, levels, warnings and errors; other kinds: their parts | headings: Alt+↑/↓ move a section (staged, one undo step), `<` `>` promote and demote, `z` fold on the page, `c` copy the section; a book's chapters: `o` go, `z` fold on the page, `c` copy the chapter (a book is only read: nothing moves); columns: `S` sort the view |
| Links | every link in the file, those in a Markdown page's own HTML too, under what a click on it does: links to files here (each looked for on the disk, so a file git ignores or in a folder that is not indexed is found), names that could be several files (Enter gives the list), links that lead nowhere (`r` says why one is refused; a page of many has the first 200 addresses that the index does not know looked for, and as many it does, and a row looks for more; copying them looks for the rest first, so none is left out), links within the file (one is said to lead nowhere only when a click on it would not land: headings are named as the page names them, an anchor percent-decoded), links outside (never fetched), other files here that point to this one | `o` go or open, `p` peek, `c` copy, `w` where it is written |
| Search | find and replace with match case, regular expression and whole word, in this file, its folder or every place; a regular expression searches off the main thread for at most 1.5 seconds, and one that backtracks too long (`(a+)+$`) is stopped with "This pattern is too slow to search: simplify it", with no matches and no Replace offered; results grouped by file, a hundred files drawn at a time (a last row draws the next hundred; the count and Stage cover them all); a log or JSON Lines file starts unticked, and its row says Replace leaves it alone until ticked; a match Tab kept from the Line has its row, in a file the panel leaves out too, until it is replaced or its file edited; in a file with unsaved changes it is where the match is now, and the row says so when the changes went through it (one under a folder whose name starts with a dot is then searched with the rest; one over 4 MB is not) | `r` replace on this line, `o` go, `y` collect; "Stage N places in M files" stages every replacement as an unsaved change, one undo step per file; save a search |
| Transforms | text transforms for the selection or the whole file, grouped: space, lines, Markdown, JSON, bytes, and the reader's own commands; each row says how many lines it would change | Enter stages it, `p` peeks the patch, `u` undoes |
| Export | this file, the selection, the files ticked in Places, or the tray, as a web page, a PDF (through the system's print), Markdown or the file as written, plain text, JSON Lines (tables), one combined page, or a zip bundle with a manifest, notes, unsaved changes as patches and the files linked | options: the look worn or plain, paper size, folded sections, notes in the margin; Copy instead of saving for text forms |
| Versions | what was not saved last time; what is unsaved now; earlier copies of the file, with time, size and why each was made; backup settings | for what was not saved last time: `o` put back or open, `x` throw away; `o` read the patch, `s` save, `x` discard; for a copy: `~` compare, Enter restore (staged), `m` keep for good, `o` open, `d` delete; export all copies as a zip |

Look (Mod+Alt+T) opens around the page ([Looks](#looks)). Settings (Mod+,)
opens in the drawer. Clip (Mod+Alt+C) lists every Copy-as form for the selection or the file. Its section
rows copy the section they name as it is at the press; where the file changed so much that it might be another of that
name, they say so and copy nothing.

**Copy and paste** (`commands/copy-write.ts`, `source/paste.ts`, `paste/`). A copy puts one clipboard
item holding its plain text, and its HTML when the form has one: Copy as Rich text writes the selection's
sanitised HTML beside its plain text (CF_HTML on Windows); no form writes RTF. Select all then Copy of a big log
that grows meanwhile copies it as it was when Copy was pressed; one written anew meanwhile, or whose new end is not
yet whole text, is not copied, and Marxy says so. A log that grows stays selected. Select all then Copy on a long
page still being drawn copies the whole document, not only the part drawn so far, and so does Copy as markdown (the bytes of every block of the
file). Of a long table that is every row, in the order and with the filter you see, and of a big file read as lines every line its level keeps, as
plain text. If you select something else before all of it is read, nothing is copied and a notice says so. Select all (Mod+A) on a viewer's page (a PDF, Word, deck, spreadsheet, mail, database) selects that page and not the rail beside it; on a mail page it selects the head and attachments but not an HTML message's body, which is drawn in a sandboxed frame the page's selection cannot reach (copy that from inside the body). A paste into Source that
carries HTML (from a browser, Word, Teams or a chat tool) is read through the shell and goes in as
Markdown, with its links, lists, headings, tables and code; Mod+Alt+Shift+V pastes the plain text
unconverted. This needs the native clipboard of macOS or Windows; on Linux the editor pastes the plain
text. A clipboard a password manager marked concealed is never read. Whether pasted text is already Markdown is
decided from its first 4 MB (4,194,304 characters), and a paste longer than that is never set as a JSON code block: past
the limit it goes in as the text it is.

## Pages that are not documents

- **Empty state.** A launch with no file and no saved layout shows one passage chosen at random from
  `apps/desktop/src/commonplace/pieces/`, typeset like a page with its source beneath it.
- **Folders in columns.** A folder opens as the column page, in a tab of its own: This computer, then a
  column for each folder down to it, and a file's facts at the end. Opened from a folder crumb's menu
  ("Open this folder in columns"), Ctrl+click or `o` on a folder or a place in Places, or a crumb of the
  page's own head. *Show in columns* (Mod+Shift+O, or the Columns button in Places' head) opens it from
  anywhere: at the open file's folder with the cursor on the file, or at This computer from a page that is
  no file. A file or a folder opened by another case than the disk's (`readme.md` for `README.md`), where case is no difference, is
  found all the same: the page's address, its columns and the cursor in each are spelled as the disk has them. A hidden file or folder on the way turns hidden names on, so the cursor has its row. Turning them off moves a cursor on a hidden name to the nearest listed row. There is one column tab at a time: shown again from another file, it moves there. The Columns
  button is pressed while a column tab is open, and a press then brings that tab forward. In a folder inside a place where most entries are images, each image's row starts with
  a small picture (an image this system cannot draw shows its extension); pictures are drawn only for rows
  near the view, and none past 64 megapixels. **Space** on a file glances at it: the file opens read-only in the Side with the
  focus kept in the columns, and it follows the cursor once that rests on a
  file (about 150 ms). The file is the Side's document, read as Read draws it (Markdown rendered, code highlighted) but read-only: nothing typed or saved changes it, the file is not marked opened, and the glance is not watched. It is never kept: not in the saved layout (as a column or a tab), not as a reading place in positions.json, and scrolling it does not keep its tab, which goes when the glance does. Compare and Read with encoding read the file from disk, never the glance's cut copy. Of a file longer than 2 MB it shows the first 2 MB and says so (a line past 64 KB is drawn only to there, and that is said too); a file kept online says so and offers
  *Fetch* (it is never read to glance at it); a file Marxy does not read shows its card, with *Open in default app*. **Space or
  Esc** gives the Side back as it was (its earlier tab, or one pane again); **Enter** or **o** opens the file as a real tab
  in the columns' own pane, read whole. In a window too narrow to split, the columns are one column of tall rows and Space raises the glance as a sheet over the page instead, which Esc or Space lowers; the sheet draws the file as plain text, and the Side (a window wide enough for two panes) draws it as Read does. A Side holding unsaved edits or no file says so and the glance shows nothing (it never goes over them). **Metadata follows the cursor** in the columns: it names the
  row under it and gives what the listing knows (kind, size, when it changed, its place, a link), reading nothing from the file;
  with the glance focused it reads the glanced document as it reads any open file, except that a cut file gives its real size and says only its first 2 MB is shown (its lines and words are those of what is shown).
  **v** (or the *Table* switch in the head) turns the folder the columns end in into a table, and turns it back with
  the cursor on the same row: Name, Kind, Size and Changed, in the explorer's own order (folders first, names by number
  and without regard to case) until a header is clicked. A click on a header sorts by it and a second click turns the
  order round; sizes and dates start with the biggest and newest. Folders stay first, and a size or date the system did
  not give is a dash and comes last. The keys are the columns' keys; in the table **→** or **Enter** on a folder goes into
  it, and **←** goes up with the cursor on the folder left (from a drive's root it gives the columns back). Only the rows
  on screen are drawn, so a folder of 100,000 names stays quick. Going into a folder (**→**, or a click in a narrow window) or back out of one (**←**) is a step of Back (**←** to the folder just left goes back through history rather than adding a step), the tab's address following the column the cursor is in, as *Go to folder* is: the tab's address is the folder shown, and Back to a folder finds the cursor on its row, hidden names as they were, and a table sorted as it was. Going to a file and Back finds the table as it was.
  **The columns follow the disk.** A file or a folder that another program makes, renames or removes shows within a few seconds
  while Marxy is in front, and as you come back to it; one Marxy writes itself (Save as, Fork) shows at once. The cursor and
  the scroll stay on their names. A cursor whose file is gone is on no row until an arrow key moves it on from there, and a
  folder that is gone says *No longer here* in its column. A file written in place keeps the size and time last read until
  you come back to the window (in a folder of up to 1,000 names) or press **r**. A disk formatted as FAT or exFAT (most
  sticks and cards, many USB hard disks) may keep no time of change for its folders, so a folder there is listed whole at
  every look: a file written in place shows its new size and time by itself too, and where the listing is slow a change may
  take up to a minute to show. A folder on a network volume or a disc is
  listed again only by **r**, and says so. No folder is watched for this, so looking at one never keeps another program from
  renaming the folders above it.
  **Getting there.** *Go to folder* (Mod+Shift+G), **/** in a column, or a click on the path in the head turns the path into a
  field holding it, selected. **Enter** goes: a name (no separator) jumps to that row of the column the cursor is in, ignoring
  case; a path opens the columns there. A path may start with `~` for the home folder (only there), may end in a separator,
  and may name a file, in which case its folder is listed with the cursor on the file. The path the page opens is the folder as the computer names it, not as it was typed: `notes`, `Notes` and `Notes.` are one folder and one place, and `C://` is the drive. A path that is not there, is not allowed,
  or is not spelled as a plain absolute path (a network share, `\\?\`, a drive without its separator such as `C:foo`, a path
  with `.` or `..` in it) is refused with a short notice and the page stays where it was. **Tab** completes the folder name
  typed so far from one listing of its parent (to the one folder that matches, or the start the matching folders share).
  **Esc** gives the crumbs back. Each jump, like a crumb or a place, is a step of Back and Forward; the cursor's own steps are
  not. **+** (or *Add as a place* in the head) adds the folder the path names to Places, never a whole drive; **c** copies the
  path under the cursor, **r** lists the folders shown again, **f** finds in the column's folder when it is in a place, and **~** compares the file under the cursor
  with the file beside. *This computer* is the first row of Places.
- **Compare page.** A scratch page beside the document: what was compared with what, the counts, and
  one diff. Opened by "Show what changed on disk", "Compare with unsaved", "Compare two files", a
  version's `~`, or the Line's `~` scope.
- **Changes page** (Shift+R, or the head's Unsaved chip). The patch saving would make, kept up to date,
  with Save, Undo the last change, Discard them all and Copy the patch. With `review_changes` on, Save
  opens it first.
- **Tray** (Shift+T). A tab: what `y` collected, in order, each with its source and a note line; copy all as
  Markdown or write it to a new file. Kept for the session only.
- **Reply page** (Shift+Y). A tab for each file: its margin notes under the lines they belong to, to copy or write out.

## Editing and saving

Nothing of yours is changed until Save. What you have typed and not saved is kept in Marxy's own folder until
then, so that a crash does not take it (below). Every change is one step in the document's history (100 steps; `u` /
`U` or Mod+Z / Mod+Shift+Z) and a splice over exact bytes (`document/store.ts`).

Changes come from:

- the cursor's verbs (remove, move, promote, demote, tick) and the Outline panel;
- operations on a selection (`op.*` commands: copy code, align table pipes, renumber a list, format a
  JSON fence, sort list items, move a section and others; `packages/core/src/operations/`);
- editing a block in place (`e`), a small editor over that block's bytes;
- Source;
- transforms (the Line's `!`, the Transforms panel, Mod+/);
- search and replace across files (the Search panel), which stages each file's changes;
- restoring an earlier copy from Versions.

**Seeing changes.** The pane head shows "Unsaved · n places"; the spine marks changed lines. `R` opens
the changes page beside the document: the patch saving would make, with Save, Undo the last change,
Discard them all and Copy the patch. With `review_changes = true`, Save opens that page first.

**Saving** (`save.ts`): Mod+S writes the document through the shell's atomic write, keeping its
encoding, BOM and line endings. A save is refused when the file changed on disk since it was read, and
before it replaces a file Marxy keeps a copy of the bytes on disk (Versions). Save as (Mod+Shift+S)
moves the document, its watch and its history to the new path. Fork (Mod+Shift+N) writes the document
beside itself as `name (fork).ext`, in the file's encoding, without touching anything that exists.

**A change on disk while edited.** The edits are kept and the disk's version is held aside; every pane
showing the file says so. "Keep my version as a copy" writes the edits to `name (mine).ext`, in the file's encoding (when that
encoding cannot hold them, nothing is written and the notice says to copy the text out of Source), and takes
the disk's version; "Take the version on disk" discards the edits. If the file has been removed, there is no version to take: either
choice saves what another program last wrote to it as `name (theirs).ext` (and "Keep my version as a copy" the edits as
`name (mine).ext`), the edits stay open, and a notice names the copies. A file that is there but cannot be read for the moment
fails the choice and leaves it open to try again.

**If Marxy closes before a save** (a crash, a power cut), the next start asks, once the page is up: "Marxy closed
before your changes to **plan.md** were saved · 3 places, last typed today, 14.32", with "Put them back" and "Throw
them away". Put back, they are unsaved changes again, one undo step, and the file on disk is still as it was. They go
back only over the very bytes they were typed on: when the file has changed since, is gone or cannot be read, "Open
what you typed" shows each place on a page to copy from instead. Dismissing the question leaves them for the next
start; "Thrown away" has an Undo. Changes are kept a second after the last key, and at least every five seconds while
typing goes on. A new document that was never saved is offered with its first words, and "Open it" opens it as a new
document again, not saved yet. So is a file another program changed while you had unsaved changes to it: your whole
version opens as a new document, and the file is left as it is. Of a file a replace changed that you have not opened
since, only the changes are kept, and "Open what you typed" shows them. Several documents no pane shows, such as the files a
replace changed, are said in one question; "Show them" asks about each in turn. A file renamed while its question waits is
asked about under its new name. Never kept: a file whose name says it may hold secrets, and one your `[deny]` rules name.
A document with more than 16 MB of unsaved changes is not kept either, and a notice says so. `keep_unsaved = false` turns it off
and throws away what was kept. Turned off in Settings, that of an earlier start goes too: a notice says of what, and stands with
an Undo until you dismiss it, whether or not you turn it on again meanwhile. Set by hand, what an earlier start kept is still
asked about, whichever other setting you change after; and what you put back stays kept as it was until you save the document
or let it go without saving, so a crash before that has it asked about again, without what you typed after. An undo does
not throw it away: undone, and the document closed, it is among what was not saved last time (`drafts/`).

**What was not saved last time** is listed at the top of the Versions panel until you answer, with no document open
too, and after its question was dismissed: `o` puts it back (or opens it, where it cannot go back) and `x` throws
it away. When what you type now is not kept, *Now* in the same panel says why. Settings › Privacy says how many of the
files hold something and how much, and *Throw away unsaved changes…* throws all of those away, after asking.

**Closing with unsaved work** asks in the pane that shows it, as a notice with "Save and close" and
"Close without saving" (never a modal dialog); quitting walks every unsaved document in turn.

## The tray, notes and the reply page

- **Tray**: `y` collects the part under the cursor, with its file and lines; `T` opens the tray page, a tab
  (Back returns to the document), to reorder, annotate, copy everything as Markdown or write it to a new file.
  A piece's source button opens its file beside, at its lines. A note is kept when its field is left, and a change to the tray while one is typed draws the other rows around the field, which keeps its focus and text. It lasts for the session.
- **Margin notes**: `n` writes a note on the part; notes are kept in `notes.json` in the data folder,
  never in the file, and follow their lines through edits, a reorder of lines or sections included. A note whose
  line is deleted waits on the line above, keeping its own text as its key, and goes back to its line when that
  text returns (an undo, an outside change and back, a reload); two such notes are two notes. In Read they sit in the margin when there is
  room, else under the block. `Y` lays a file's notes out under the lines they belong to, to copy or
  write out as `<name>.reply.md`. It is a tab too, one for each file, and follows the file's notes as they change.
- **Notes in the rail** (the proposal `notes`, off by default, switched in Kits with `s`): a ninth button, Notes (Alt+9 in the
  rail's own order; `rail` moves it), whose badge counts the notes in the focused file. Its panel lists
  every note, grouped by file: this file, then the other files of its place, then the rest; after them,
  the tray's pieces. `o` or Enter goes to a note, in place when it is this file's and beside, at its
  lines, when it is another's (`O` always beside); `e` edits it (Enter keeps, Esc leaves it as it was,
  emptied it is removed); `d` removes it; `y` collects its part in the tray; `/` filters notes and pieces
  by their words or path. On a tray piece `e` writes its line of note and `d` takes it out. Switched off,
  the button, its Alt+9 and its command are gone; the notes stay where they are.
  The field holds the note or the piece itself: if the file's lines move or the tray is reordered while it is open, its label
  follows and Enter keeps it on the right one; if it is gone by then, the panel says so.
- **Notes about a file** (Source only): an unclosed fence, a heading that skips a level, a backticked
  path that does not exist, marked on the editor's edge.

## Versions

Before a save replaces a file, and before a reload replaces what Marxy held, the bytes are kept as an
earlier copy in the data folder (`versions/`): 20 per file by default (`version_copies`: 5, 20 or 100),
30 days, 200 MB in all; copies marked "keep for good" are exempt. Files over 2 MB, scratch documents and
entries are not kept. The Versions panel compares a copy with the document, restores it (as a staged
change), keeps it, opens it or deletes it, and exports all copies as a zip.

Below the copies, History lists the commits of the file's git repository that touched it, newest first (200 at most):
when, who, and the first line of the message. Opening one shows the file as that commit had it, in a scratch tab beside
the file; History never writes, stages or fetches anything. It runs only git's three plain reads, in a clean
environment, so a repository's own settings, signature programs and hooks are never started; a partial clone's
missing version is said to be missing on this computer, and a repository another account owns, a file on a network
path, a repository whose settings include another file or whose objects are borrowed from another folder (alternates:
what they name is not checked, and may be a share), a repository with a `.git/info/grafts` file (it rewrites the
history) and a folder whose `.git` points elsewhere are not read; a submodule and a linked worktree are. The list
follows a file through renames, and opening an older commit shows the file under the name it had then. A shallow
repository's list says its older commits were never fetched. The list is read again when the panel is drawn and
it is more than ten seconds old, so a commit made outside shows up. Without git on the computer the section says so.

## What changed

When another program rewrites the file you are reading, the page takes the new text and stays at your line, and the
head says so in a word: "Changed · 3 places", or "Rewritten" when almost nothing is left of the file. The word goes
once you have seen what is new.

- **`w`**, or a press on the word, marks the changes where they stand, a bar beside each part that is new or changed and
  a short rule where something was taken out, and goes to the first one from where you are. Again goes to the next,
  round to the ones above, and after the last the marks go away; `Esc` puts them away at once. The spine shows them too.
  The cursor is on the part, so its verbs work there.
- **`W`**, or *Both sides* beside the word, opens the same comparison as a page of its own, both sides in one diff.
- What you type is no news to you: it moves the marks with the text, and a change you type over loses its mark. With
  very many edits of your own in a large file there may be no time to find the changes among them: the word is then
  "Changed", and `w` says there are too many places to mark.
- Both compare the file with what you last saw of it, however many rewrites ago that was. Your own save starts it
  afresh, but for changes you left unsaved in another tab: saved from there, what another program changed is still
  marked and your own words are not. Nothing is written, and what is held to compare with is in memory only and goes
  with the tab: no file over 8 MB, and 32 MB in all for the tabs behind; past that the word is "Changed", and `w` says
  why it cannot show where.
- A log or a file of JSON lines that grows says nothing. Neither does a change of line endings or blank lines alone.
- What was taken out just before text the page does not draw (a comment, link definitions), or at the end of the file, has
  its rule under the last part before it, in the same quote or item where it stood in one. A change in such text itself has
  no bar, and `w` says so. With more than 600 places the ones round you are marked. "About" before the number means the comparison was cut short, and one place may hold several changes.
- In Source the word does the same and moves the caret; the marks are Read's. A page Marxy does not set itself (HTML)
  opens both sides at once.

## Compare

Compare pages are scratch pages beside the document holding a summary and one diff, with changed words
marked, in a long paragraph too: what other programs changed since you last saw the file, the unsaved changes, the file in the other pane, or an
earlier copy. In a very large diff the shorter runs of changed lines have their words marked, and the longest may be shown
as whole lines, removed and added. The Line's `~`, the tab menu, Places and Versions start them. Nothing is written.

## Find and replace

- **Find in Read** (Mod+F): literal and case-insensitive, with typographic folding (straight quotes match
  curly ones, `--` matches a dash; a space matches a line break inside one block, so a phrase wrapped across lines in the source is found, but never the break between two blocks, so a heading's last word and the next paragraph's first are not a phrase; on a page read as lines (a file from 1 MiB up, in the Line's `/` and in Search) lines are matched one at a time, so a space matches within one line and a phrase wrapped across two lines is not found there); skips hidden text, maths glyphs, notes and the page's caption key; "N of M"; the current match
  opens folds. A long Markdown page still being drawn is found whole: the count is the file's from the first key, and a match not yet drawn is drawn when you step to it. The count follows the text the page ends up with: once KaTeX has drawn a formula its TeX source is no longer counted, nor is the elided tail of a code line over 1,000 characters. On a long page the query is matched when you pause in typing, not on every key. In a PDF it searches the text layer, page by page. Where find reads in passes (a PDF's pages, a big file's lines, a long table's rows), while a new query is still reading the count is that query's matches so far with "still counting" after it (or "counting…" before any), never the last query's. When the page is matched again (it changed, or was remade from disk) the match you were on is kept, and until the count reaches it the line reads "M so far · still counting", never a place past the total. While a count is still running, stepping does not guess at matches not yet counted: Next from the last match counted (or from a kept match past it) stays where you are rather than wrap to the first, and Previous from a kept match past the count goes to the last match counted. The field belongs to the document it was opened on:
  another document in its pane puts it away, and it comes back, with its words, when that document is shown
  again, in either pane.
- **Find and replace in Source** (Mod+Alt+F): case, regular expression and whole word; Enter replaces one;
  "Replace all…" previews every change and applies them as one step.
- **Across files**: the Search panel finds in this file, its folder or every place, and stages
  replacements per file, each its own undo step.

## Transforms

Fifty text transforms (`packages/core/src/transforms/`), grouped as clean (strip emoji, front matter,
citations, bold, rules; collapse blank lines; normalise bullets and headings; wrap and unwrap; smart or
straight punctuation), convert (plain text, Slack, Jira, HTML, CSV and JSON tables, JSON pretty and
minified, fence, quote, indent), lines (sort, unique, dedupe, reverse, number, join, bullets), case and
extract (code, commands, tasks, links, paths, headings, tables, questions). They act on the selection or
the whole file and keep line endings and BOM; those that leave code alone do so for code, maths and
front matter. A transform opens a sheet with before and after, where it can be applied as one undo
step, copied, opened as a new document or chained with another. The reader's own `[[command]]` programs
from `config.toml` run on the selection or file through the shell and show their output the same way.

## Export

The Export panel (or "Export…") writes this file, the selection, the files ticked in Places or the tray
(and every note, or the notes of the file's place, as one Markdown file: each file under its path, each note under its line with the line quoted)
as a web page (sanitised, no scripts, with the look or plain, notes as asides), a PDF through the
system's print dialog (Plain is dark ink on white, code and its colours too, whatever look the page wears; the look worn
prints a dark page on its own ground to the sheet's edges, whether or not the dialog prints background graphics, and on a Mac and on
Linux, whose print leaves the margins bare, prints a dark page as Plain, which the panel says beforehand), the file as written, plain text, JSON Lines for tables, one combined page or
Markdown file, or a zip bundle (the files as on disk, with an optional manifest of sizes and SHA-256,
notes, unsaved changes as patches, the files they point to and a page of each). A PDF is laid out for its paper: lines wrap at
the sheet's width whatever the window's is, and what scrolls sideways in the window (a wide table or data file, a formula, a
diagram) is made smaller until all of it is on the sheet. Below about half size it breaks instead: a table inside the words
of its widest columns, a formula at its operators. A table of very many columns is made smaller still, a hundred of them to about
a quarter of their size. A long table or a big log is printed whole, in the order and with the filter you see, though the
window draws only the rows near the screen; past 10,000 rows or lines (fewer when they are very wide), which is about as much as
a print can hold, the paper ends with how many there are ("The first 10,000 rows of 50,000"). Source prints every line of the file
as it is now, unsaved typing with it, with the line numbers when they are shown and in its colours, wrapped at the sheet's width;
Table view prints its rows, in its sort and filter, with their row numbers and without the figures at the foot of its columns. Both
have the same bound, and say so on the paper in the same way. A web page and plain text of
a long table or a big log have every row, with no bound, in the order and with the filter you see; a table of more than 100
columns ends by saying that it has the first 100. A print or an export waits until a long page is read to its end, with
Stop beside the button (in a notice, from *Print…*) once that takes a moment. The page in the window does not change, and you stay where you were. The files a Markdown page points to are the
ones a click on its links would open, however a link is written, with its pictures and the paths it writes out for files beside
it (`src/main.rs`), as long as they are in its own repository and Marxy lists them: a file that a `.gitignore`, a `.ignore` or the repository's `.git/info/exclude` names is left out. Each is there
once, and none for a link that is refused, leads to a folder or could be several files. They keep their folders in the
bundle, so a link from one to another works once it is unpacked. Before you build, the panel lists what you would give away
and what would not work. A file that may hold secrets (`.env`, a private key, a certificate: the names that are kept out of
search and previews) stays out when a page only points to it, until you tick it there; one you ticked in Places goes in,
and can be taken out there; it then stays out until you tick it there again. Under *Links that will not work* is every link of the pages in the bundle that would lead
nowhere for whoever unpacks it, with why: its file is left out, missing or outside the repository, the heading it names is
not in the file, it is written from the top of the repository, or its name is one that another computer spells or keeps
otherwise. The manifest lists them too. A viewer adds its own forms:
an archive's listing, a PDF's text, a mail part, a sheet or table as CSV, a database's schema. A CSV cell that opens with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'` so a spreadsheet shows it as text; a plain number such as `-3.5` is left as it is. A database view stopped at its 2 s cap exports the rows it gave, and the preview says the rest are not in the file.
Everything goes through the system's save dialog.

*Print…* (in the Line, the page's menu, behind *All actions…* where the menu is full, and the menu of the page's head) prints
the page in front through the system's print dialog without opening the panel. It is the same print as Export's PDF, set as
the panel was last set: on A4 in the look's own colours until you change that. It has no key of its own: Mod+P is
the Line's. A Word document or a deck, a book, a mail message sent as text and a picture (on one sheet, never enlarged) print
as they are shown. A page that cannot be printed whole says why in the Line, and what to do instead: an HTML page and a
message in HTML are in a sealed frame, but their Source prints; a PDF, a workbook, a database and an archive draw only
the part near the screen; a font, a recording, a card about a file, a file's bytes and Marxy's own pages have nothing for paper.

## Looks

Look, at the foot of the rail (Mod+Alt+T or `A`), opens around the page you are reading: the looks in the drawer, the
dials in the Side. The page between them is the preview, whatever its kind. `a` opens a small pop-over with the looks
and the main dials.

- **Try.** Rest on a look, or move to it with the arrows: the page shows it, the window keeps its own, and nothing is
  written. The page's head says what it shows. *Try it on*, under the looks, puts another open document on the page, or
  opens the specimen (every kind of text) and Fit (an eye test on your own words, for the look that document wears). Each
  is a page with a tab and Back, and the dials change it as you watch. Fit changes nothing until you keep its result; kept
  or left, it goes back to the page you opened it from.
- **Wear.** `l` or a click puts the look on the window, and on every page no rule gives another.
- **Tune.** The dials change the look the page wears, live: the head of the dials says whose it is. *Why* lists each
  reason the page looks as it does, with its rule's switch. The seven sections (Tone, Colours, Type, Page, Code, Adapts,
  File) open one at a time. The dashed line on the page is the measure: drag its grip. Page also has the Column setting,
  which is yours and not the look's.
- **Before, Revert, Day and Night.** Hold *Before* (or `b`) to see the page as Look found it; *Revert* goes back to
  that. Day and Night show the whole window in the other scheme until Esc, and write nothing.
- **Keep.** `n` saves the look the page wears under a name. When a rule gave the page its look ("Files in reading/ use
  Book"), the rule takes the new look and the window keeps what it wears.

Another panel can take the drawer while the dials stay; a document beside waits behind the dials and comes back. In a
window too narrow for the drawer and the Side together the looks stand at the top of the dials, and where there is no
room for a Side the dials stand under the looks in the drawer. A page of a very long file shows a look on its screen
alone while you try it or drag a dial, and is set whole when you wear it or the dial rests. See
[themes-and-type.md](themes-and-type.md#the-look-kit).

## Settings

Settings are `config.toml` in the config folder ([data-on-disk.md](data-on-disk.md)). The Settings
page (`apps/desktop/src/settings/settings.ts`) draws one row per key from `SETTINGS` in
`packages/theme/src/settings-schema.ts`, writes one line per change over the bytes it last read, and
refuses to write if the file changed on disk or is not valid TOML. A hand edit to the file is taken at
once, with Settings open or closed: the page follows, and the text-size keys go on from the size it says. A file that
is not valid TOML, or is gone for a moment as an editor saves it, changes nothing: the settings as they were last read
stand, and a notice says why if it stays so. One left empty, or deleted, puts every setting at its default, as at launch, and
a notice says that. A field you are typing in, or a slider you are dragging, keeps what you gave
it, and a notice names it. Enter writes what you typed; leaving the field, or closing Settings, writes it only where the
file's word on that setting has not changed meanwhile, and otherwise says what was not written. A changed row has a dot
that resets it.

Theme, Variant, Text size and Measure are the look's while a look paints the page ([Looks](#looks)). Settings then shows
what the look has on those rows, with *Open Look* in place of a control and *Use the theme* on Theme, which gives the page
back to the theme and these rows to `config.toml`. The keys for the text size and for day or night change whichever paints
the page, and a theme chosen in the Line takes it. What cannot change the page says so and writes nothing: Fjord is drawn
dark only, and a rule may set a page's size.

| Section | Setting | Key | Values (default) |
| --- | --- | --- | --- |
| General | External editor | `external_editor` | a command with `{file}` and `{line}` (none: Notepad on Windows; set a command here for another editor) |
| General | Copy as, first choice | `copy_format` | Markdown, Plain text, Rich text, HTML, Slack, Jira, JSON string, Quote (Markdown) |
| General | Read the patch before saving | `review_changes` | on / off (off) |
| Appearance | Theme | `theme` | a bundled theme or a theme folder (Ink) |
| Appearance | Variant | `variant` | Dark, Light, Follow the system (Dark) |
| Appearance | Interface text size | `chrome_size` | 11–26 px (the theme's) |
| Appearance | Rail | `rail` | how the rail stands ("2 buttons moved") and *Arrange in Kits*; the order is set in Kits (Marxy's order) |
| Appearance | Colour by language | `syntax` | table (each language's own colours) |
| Reading | Text size | `size` | 15–50 px (20) |
| Reading | Measure | `measure` | 45–80 characters (66) |
| Reading | Column | `column` | Offset, Left, Centred (Offset) |
| Reading | Typeset | `typeset` | on / off (on) |
| Reading | Single-key verbs | `verbs` | on / off (on) |
| Source | Line numbers | `line_numbers` | Per file, On, Off (Per file) |
| Source | Show whitespace | `show_whitespace` | on / off (off) |
| Source | Column guide | `column_guide` | Per file, On, Off (Per file; column 80 or `.editorconfig`) |
| Content types | How folders are read | `kind` | `[[kind]]` rules: `glob`, `is`, `read` |
| Accessibility | Contrast | `contrast` | System, More, Normal (System) |
| Accessibility | Reduce transparency | `reduce_transparency` | on / off (off) |
| Privacy | Lockdown | `lockdown` | on / off (off); [below](#lockdown) |
| Privacy | Keep a version before a file is replaced | `versions` | on / off (on) |
| Privacy | Keep unsaved changes | `keep_unsaved` | on / off (on) |
| Privacy | Earlier copies kept of each file | `version_copies` | 5, 20, 100 (20) |
| Proposals | one switch per optional way of working; a kit's proposal (Notes) is switched in Kits, and a search for it finds the way there | `proposals` | inline table of the switches that differ from their defaults |
| Advanced | Your commands | `command` | `[[command]]` tables: `name`, `run = [program, args…]`, `prints` |
| Advanced | Linux font weight offset | `linux` | `[linux] weight_offset` |

Privacy also lists the files Marxy keeps and what can leave the machine (opening a link, loading a
message's remote images when asked, copying to the clipboard). Advanced shows the file's path, the
keys Marxy does not know (kept as they are) and the warnings from reading it. A value its key does not take (`size = 12`) raises a notice at launch that names the one in force: the nearest end of the range, or the default. A config.toml that exists but cannot be read, or is not valid TOML, raises a notice with the reason at launch and every setting is at its default, except Lockdown, which is then on; a missing file says nothing.

### Lockdown

Lockdown keeps Marxy to the file it shows. Turn it on in Settings, under Privacy (`lockdown = true` in config.toml).

| What you do | Lockdown off | Lockdown on |
| --- | --- | --- |
| Follow a web or mail link | it opens in your browser or mail app | nothing opens; the notice has the address to copy |
| Load a message's or a page's images from the network | fetched when you ask | not offered, never fetched |
| Open with the system, or in the external editor | the other program starts | not offered, never started |
| Run one of your own commands (`[[command]]`) | it runs | not offered, never run |
| History in the Versions panel | git is started to read it | no History section, git is not started |
| Run an HTML page's scripts | they run when you ask, offline | not offered; a page that runs stops, and what you allowed is kept |
| Show a document's HTML you allowed | shown | not shown and not offered; what you allowed is kept |
| Follow a link to a file on a server (`\\server\share`) nothing was opened from, on Windows | it opens, and Windows signs in to that server as you | refused; open a file there from Explorer, a drop or *Open…* first |

Opening, searching, editing and saving files, copying, and *Reveal* (which shows the file in its folder and opens nothing of it) work as they
do without it. What you copy goes to the system's clipboard, which other programs read and some systems share with your other devices.

- **On at once,** from Settings or from a line added to config.toml while Marxy runs. An image already loaded stays on its page until its tab closes; nothing more is sent for it. A command already running ends within its ten seconds.
- **Off from the next start,** and only from Settings (or config.toml by hand): it asks once, and Lockdown stays on until Marxy closes. No notice offers to lift it.
- **Seen.** The word *Lockdown* stands at the right end of the tab row while it is on, or at the foot of the window where the row is not shown. A press on it opens Settings.
- **When in doubt, on.** Marxy starts with it on if config.toml is there and cannot be read, or says anything but `true` or `false` for `lockdown`. The line has to stand above the first `[table]` of the file.
- **What it is not.** It is Marxy choosing not to reach out, not a sandbox around it: a flaw in one of its readers that let a file run code would run it with your rights. A link or junction on your own disk that leads to a server is followed. On Linux, whether a sound or film file can make the system's player fetch another address has not been tried.

### Optional features

Switches under Proposals (`packages/theme/src/proposals.ts`), each read when its feature acts:

| Switch | Default | Feature |
| --- | --- | --- |
| `minimap` | on | the file's shape as the scrollbar, in Source |
| `glance` | off | a click from a list opens a glance tab that the next glance replaces |
| `pairs` | on | two tabs kept as a pair |
| `drag` | on | drag a tab along the row |
| `inspector` | on | hold Alt to see what a character is |
| `paging` | on | Space turns the page |
| `notes_in_place` | on | margin notes beside the lines they belong to |
| `sets` | on | saved sets of tabs in Places |
| `compare_files` | on | Compare two files from the tab menu |
| `table_aids` | on | table aids |
| `log_zone` | on | log times in your own time zone |
| `notes` | off | Notes in the rail: every note, by file, then the tray; a kit, switched in Kits, not under Proposals |

## Menus and notices

- On macOS the native menu (Marxy, File, Edit, Format, View, Go, Window, Help) runs the same commands as
  the keys; items are disabled, never hidden, when their command cannot run. Windows and Linux have no
  menu bar: everything is in the Line, the keys and the in-app menus.
- In-app menus open from tabs, crumbs, the reading chip, panel heads, a row's verbs (Enter) and the page
  (right-click or Shift+F10). Nothing in the window is dead to a right-click. A text field, Source and an HTML
  page's own frame keep the system's menu; anywhere else, a spot whose surface has nothing of its
  own opens the window's menu, headed *Marxy*: *New*, *Open…*, *Reopen the closed tab*; *Open beside…*, *Split this
  document*; *Print…*; *The page alone*, *The left section*, *Look*, *Settings*; *All actions…* (the Line on its commands). A
  row that cannot run is left out (*Open…* in the browser build, *Reopen* with no tab closed, *Print…* on a page that cannot be printed).
- Around the page: the tab row's end and its `+` open *Tabs* (*New*, *Open…*, *Reopen the closed tab*; *Split this
  document*; *All tabs…*, the list of tabs in the menu's place, ← back). The *Unsaved* chip opens *Save*, *Read
  changes*, *Discard changes*. A heading, on the spine or in the address, opens *Go to it*, *Copy section* (the
  heading to the next of its level or higher) and *Fold it* or *Unfold it*; the rest of the spine, the file's menu. The
  verb bar opens the part's menu, as Enter does. A notice opens its own buttons, *Copy its text* and *Dismiss* (Esc). The divider between two
  panes opens *Panes*: *Even them*, *Widen this*, *Narrow this* (each only when it would move), *Close the other
  pane* (with a kit's panel in the Side, *Give back the Side*). The foot of a viewer lists its items, four at most, from the one under the pointer on, then the window's menu.
- A sheet or a dialog (a transform, Replace, Export of a page of the app's own, the look at hand, the Line) opens its
  own buttons and *Close* (Esc), drawn over it. A row of the Line opens what Enter does to it and its second (*Open beside*, *Show only
  what matches*), in the foot's words; a file's row opens the file's menu, and the Line closes once a row has run.
- In the left section a right-click works on every panel's rows, heads and feet, on Kits', Clip's and Settings' rows
  and on the rail. A panel's row becomes the cursor row, as arrowing to it would (nothing opens), and its verbs open in
  groups: the same menu Enter, the foot's *all* and the menu key open. A panel's head, and its empty body, open the
  head's own menu (what its ⋯ or + button opens; Places adds its order and grouping) and then *The rail alone*, *Hide
  the left section* and *Arrange the rail…*; its foot opens the cursor row's menu. A Kits row's menu holds what its
  keys do (Open; Up and Down, a rule above, off the rail, switch off; Marxy's order); a Clip row's, Copy; a setting's,
  *Back to Marxy's value* (its dot), *Copy its name in config.toml* and *Edit config.toml*. A rail button's menu opens
  its kit (its key beside it), takes it off the rail and arranges the rail; Look's holds Look itself, day or night,
  bigger, smaller and reset; Settings' opens it or config.toml in Source.
- A file has one menu wherever it is shown: a file's row in Places (its open-files list and Pinned too), a tab, a
  crumb, the page's head, the file card, a search hit's file, a link to it on the page and a row of the columns. Only
  its first rows change with the place: *Open* where it is a row to open (`o`), *Show* on a tab behind, none where it
  is the page already (the head adds *Back* and *Forward* where they lead somewhere, and *Read* or *Source*, whichever
  it is not, and *Print…* with the rows that copy; a file's crumb adds *What is beside it…*); on a link, *Go* is the link's own. Then always, in this order:
  *Open beside* (*Show in the other pane* with two), *Show in columns*, *Open with the system*, *Read as…*; *Copy path*,
  *Copy link* (`[name](relative/path)`, from the document in front to the file), *Export…*; *Show in Places*,
  *Reveal in Explorer* (*Finder* on a Mac, *Files* on Linux), *Compare with* the file in front, *Its metadata*;
  *Pin* or *Unpin*, and *Save*, *Read changes*, *Discard changes* for staged changes no pane shows. A row that cannot
  run is left out: *Show in Places* in Places, *Show in columns* on a column row, *Copy link* with no document in front
  (and to the document itself, and on a link, whose *Copy address* is the link), *Compare* without another file in
  front, *Open with the system* for a program and, with *Reveal*, in the browser build, *Read as…* and *Export…* on a
  link (*Go* opens the file first). Places adds *Tick* and, in its open-files list, *Take off the list*; a column row
  adds *Glance* (Space); a search hit's file adds *Tick* and *Undo its last change*. In Places and the columns each
  row shows the key the row answers to. A folder (a crumb, a column row) has *Open in columns* (Enter) and *Search
  here*, then *Open with the system*, *Copy path*, *Copy link* and *Reveal*. An archive's entry has only what needs
  no disk: its open, *Copy path in the archive* and *Its metadata*. A file kept online keeps *Open*, which says it
  fetches, and only the rows that read nothing. Ticked rows in Places have one menu for all of them, headed `3
  files`: *Open all* (every file in a tab, one after another, the first in front; a file you ask for meanwhile wins and the rest are not opened, and moving to the other pane stops it too; with unsaved changes in the file in front it asks once, before the first, and waits: *Save and open* or *Open without saving* opens them all, *Dismiss* opens none), *Copy paths*, *Compare them* (exactly two) and *Unpin* (when one is pinned). The Line lists
  *Copy the file's path*, *Reveal the file in its folder* and *Open the file with the system* for the file in front.
- Every menu has the same shape: a head that names what it acts on (a long path is
  cut in its middle, so the file's name shows); its rows in groups, always in one order (what a click does, then
  the thing's own verbs; the same thing opened elsewhere; what can be copied; where else it is; what changes
  something; the view's own arrangement), a thin rule between two groups; and *All actions…* last. A menu shows
  at most twelve rows: past that, the rows that can wait move behind *All actions…*, which then lists them. A verb
  that cannot run now is left out, never greyed. Each row shows its key, as Keys has it.
- A row that leads to more (*Copy as…*, *Read as…*, *Sort by…* in the table lens) opens a second menu in the
  first one's place, its head led by `‹`: ← or Backspace (or a click on the head) goes back, Esc closes both.
- Notices sit at the foot of each pane, at most three at a time: Done (fades after 4 s), Not done and
  Note (stay until dismissed), Needs you (takes focus; used for unsaved-work questions, never a modal).
  Mod+Alt+N focuses the newest; Esc dismisses it. One event says one notice: opening an archive's entry,
  an attachment or a database's value says once what it is and that nothing was written.
