# Architecture

How Marxy's code fits together: the packages, the path from a file's bytes to a page, how edits and
saves work, the boundary with the Rust shell, and where each part of the front end lives.

## Packages

```
apps/desktop/src            the app (TypeScript, Vite)
  ├─ packages/core          bytes, parsing, kinds, readings, operations, sanitising, highlighting, search
  ├─ packages/typeset       line setting in the DOM
  ├─ packages/theme         tokens, CSS, themes, looks, config.toml
  └─ packages/shell-api     the Shell interface (types)
apps/desktop/src/shell/
  ├─ tauri.ts  ── IPC ──>   apps/desktop/src-tauri (Rust: files, watching, archives, decoders, OS)
  └─ memory.ts              an in-memory shell for the browser build and the tests
```

| Package | Depends on | Holds |
| --- | --- | --- |
| `@marxy/core` | micromark and mdast (Markdown), Shiki (colour), smol-toml | the buffer and splice, the parse to a tree with byte provenance, the source map, file types and kind detection, readings, operations and transforms, the sanitiser, the highlighter, diff, the index model and query language, pure viewer logic, Word documents and decks read into Markdown (`office/`), EPUB books read into one Markdown page (`book/`); no DOM and no Node built-ins, so it runs in the webview, in Node tests and in the gates |
| `@marxy/typeset` | `justif` (hyphenation patterns, hanging tables) | ragged-right line breaking, hyphenation, hanging punctuation, the baseline grid |
| `@marxy/theme` | smol-toml | `tokens.css`, `base.css`, `frame.css`, `left.css`, the bundled theme sheets, the look engine, `config.toml` parsing and editing, the settings schema |
| `@marxy/shell-api` | nothing | the `Shell` interface: every privileged operation the core app needs |
| `@marxy/desktop` | all of the above, CodeMirror 6, pdf.js, KaTeX, Tauri's JS API | the app and the Rust shell |

`scripts/check-boundaries.mjs` (run by `pnpm check`) enforces these lines: core takes no DOM globals and
no Node built-ins, typeset and theme take no Tauri or Node, shell-api imports nothing, and only
`apps/desktop/src/shell/` may import `@tauri-apps` or call `invoke`.

## From bytes to page

```
path ─ shell.detectFiles (head) ─ shell.readFile ─ decode if not UTF-8 ─ buffer
     ─ file type + kind ─ parse (Markdown) or code pieces or a reading ─ render ─ sanitise
     ─ progressive mount ─ typeset ─ idle passes (colour, maths, images, diagrams)
```

1. **Bytes.** `shell.readFile` returns the file's bytes untouched. A file that is not UTF-8 is decoded
   by the shell into UTF-8 with a byte map back to the file (`apps/desktop/src/document/encoding.ts`).
2. **Buffer.** `createBuffer` (`packages/core/src/buffer/buffer.ts`) keeps the bytes as they are (no BOM
   stripped, no line endings changed) and derives the text, the UTF-16-to-byte offsets, the BOM and the
   line-ending style. `splice` is the only producer of new bytes. It makes the new buffer's text, offsets and
   line-ending style from the old buffer's, so an edit costs the edit and one copy of the bytes, not a decode of
   the file: only the bytes around the edit are decoded (widened to where a decode can stop and start again, at
   most four bytes each way, which keeps a byte that is not UTF-8 read the same), the offsets answer each side of
   the edit from the old table (`splicedOffsets` in `parse/byte-offsets.ts`, a list of pieces; past 256 pieces one
   whole decode starts it over), and the line endings are recounted only one byte around the edit. The offset table of a decode keeps a checkpoint per 1,024 units and walks the rest, and `byteToUtf16` asks the same table (`unitAt`), so no table holds a word per unit or per byte; a file that is not valid UTF-8 adds two bits a unit, only for the replacement characters whose bytes the text cannot say; a parse's line starts are a `Uint32Array`.
3. **Type and kind.** `fileTypeOf` and `detectKind` (`packages/core/src/kind/`) decide the reading,
   the viewer, the mode it opens in and the kind ([file-kinds.md](file-kinds.md)).
4. **Parse.** `parseMarkdown` (`packages/core/src/parse/parse.ts`) runs micromark with GFM, front matter
   and maths and converts the result to Marxy's tree, in which every node carries `src: {file, start,
   end}`, a byte range in the file (`packages/core/src/contracts/ast.ts`). Code and plain text become
   pieces of up to 200 lines (`parseCode`). Markdown from 256 KB (from 64 KB with another pane on screen) is parsed in a worker (`document/parse-worker.ts`; where none can start, in slices on the page) and
   rendered and put in the page in slices, the event loop given back between them (`yieldToMain` in `scheduler/`, a message-channel task, never a timer; the typesetter, which takes nothing from the app, is handed it as `idleScheduler({ yieldTask })`); an edit reparses only the
   region it touched (`reparseMarkdown`), with the same result as a whole parse. Link reference and
   footnote definitions reach across the file, so each parse keeps an index of them (label, target,
   place) and the region is parsed with the file's labels and targets known; an edit that adds, removes
   or changes a definition parses the whole file. A file that may hold a definition is not parsed in
   slices.
5. **Readings.** Data, tables, records, verse, prose, notebooks and transcripts are drawn by
   `readingOf` (`packages/core/src/reading/`) as escaped HTML whose elements carry their byte ranges. A table's or
   records' rows are indexed from the bytes a slice at a time (`reading/rows.ts`); Read keeps the rows near the screen
   on the page and draws the rest from the index as it scrolls, and sorts, filters and finds over every row
   (`view/reading-rows.ts`). A log, plain text, code or Markdown from 5 MiB is read as lines the same way: indexed by
   where each line begins and ends in the bytes (`reading/lines.ts`), the lines on screen drawn and the rest
   drawn as the page scrolls (`view/reading-lines.ts`). Markdown read so is not parsed: its Outline comes from a
   scan of the line index (`reading/heading-scan.ts`), and Show rendered (`read-as/show-rendered.ts`) opens it
   again as its page, parsed in the worker (in slices on the page where none can start). While either page is printed, its
   rows or lines, to a bound, stand beside the ones on screen for the paper alone (`view/paper-rows.ts`). While the page is laid out for
   paper the view reads no place from it and sets nothing by it, and it goes back to one place after (`view/paper-place.ts`).
   What takes every row (that print, Export's web page and plain text, a copy of the whole page) asks `view/every-row.ts`,
   which draws them a slice at a time from the order and filter of that moment; `selection/copy-rows.ts` makes the text and the markup.
   Source (`source/every-line.ts`) and the table view (`kinds/table-lens/every.ts`) answer the same way, on a sheet of their
   own that stands in for the editor or the grid on paper. `printPage` in `export/whole-page.ts` is the one way to print, for
   *Print…* and Export both, and `export/printable.ts` says which pages can be.
6. **Render and sanitise.** `renderDocumentSafeHtml` (`packages/core/src/render/pipeline.ts`) renders the
   tree to HTML and passes it through the allow-list sanitiser (`packages/core/src/sanitize/`). Provenance
   is written under per-render secret attribute names and published as `data-marxy-s` / `data-marxy-e`
   only on the sanitised output, so a document cannot forge them. A heading the renderer wrote keeps the id its
   words make, past ASCII and at any length; an `id` in a document's own HTML is held to a short ASCII shape.
   An address that opens with a scheme other than `http`, `https` or `mailto` is dropped. A file's name with a line
   (`plan.md:68`) has that shape, and to a browser it is the scheme `plan.md:`; as a link's `href` it is written `./plan.md:68`
   (`sanitizeHref`), so no address in the page can be read as a scheme that was not let through.
   Those ids are `headingIdsForDocument`'s (`render/heading-ids.ts`), and a link's anchor is read by its `fragmentId`:
   a click and the Links panel both find a heading through `headingStartsById`, so what Links says leads nowhere is
   what a click cannot land on. A click lands through the view's `landOn`, as an open lands on a place: held while the
   page is set, and newer than a place an open still under way was asked to land on, which then gives way to it.
   A place put back (`restore`) is a landing too. A page set as written names no blocks, and its line is found by its byte
   (`view/written-line.ts`). What scrolls to a place itself (Find, the first error of a log) lets a held end go first (`leaveEnd`).
   A big page's first screen does not wait for the whole. The worker answers first with the document's first part
   (`parseFirstPart`: some 64 KB, cut where a block begins that no later line can join), which is rendered, sanitised and
   mounted alone; the store is made without a parse and takes the whole one when it comes (`takeParse`). The whole is then
   rendered in slices as ever, and `view/first-screen.ts` joins it to the page: a block equal to the one there leaves it in
   place, one that differs (a reference defined below the cut) takes its place, and the rest go behind. So the finished
   page is the whole render's, node for node, and where it cannot be made in pieces the page is set whole. Until then
   `RenderedView.coming` says what is not here yet, and what the reader does is answered from the part's own parse
   (`drawn()` in `selection/view.ts`), never by making the whole on the page's thread: a cursor key, a click, the verb bar
   and the menu of a part, and a link to a heading of the part that nothing below can change (`headingInPart`). A command is
   offered by what the part says (`AppContext.asked`); one whose run reads the parse (`readsParse` in
   `commands/registry.ts`) runs when the whole is in, on what was selected when it was asked for: one at a
   time, in order, and not at all, which it says, when the document has changed meanwhile. What leads past the part
   (a key off its end, a link to a heading further down, a landing) waits and is made in order when it comes; of the links followed,
   the last alone. The panels
   say Reading, find counts so far, a copy of the whole page is refused in words, export and the file watch start after it.
   A file with a place to land on past its middle, and one with no safe cut, is shown whole.
7. **Mount.** `apps/desktop/src/view/rendered-view.ts` puts the page into the pane: two screens from the
   landing place at once, the rest in idle slices (`render/progressive.ts`), one a frame, each cut by the elements it
   brings (3,000) and by the time it takes, and put in with one insertion, with no layout read inside it. The names in a block's
   text and a report's marks are put in just before it (`view/page-marks.ts`), so they cost what is on the page. A
   page opened far down gets every block above that place in one task: those more than 200 KB above it, and any one
   block of more than 200,000 characters, have their names told as they come near the screen, or just before the
   typesetter breaks their lines (`names/late.ts`); find and a copy of the whole page also read the blocks not yet
   appended
   (`pendingBlocks`), so neither answers for only the part drawn (select all records the whole file's bytes, so Copy as markdown is the file's; a post-pass that changes the page's text, KaTeX and the code pass, tells find through `onTextChange` and find counts again); after any change to the bytes
   (an operation, undo, redo, a Source commit, a reload), only the changed blocks are replaced when that can be
   proved equal (`render/incremental.ts`), and the page is set whole when it cannot. With footnotes that holds while
   every label keeps its number: the changed blocks take the document's numbers, and only the items of the list of
   notes whose definitions changed are drawn again. Commits made while Source
   showed are one change from the page as it was left to the newest document, so showing Read again replaces
   the blocks they touched; a theme, size, face, trust or name change meanwhile sets the page whole.
8. **Typeset and idle passes.** `packages/typeset` sets paragraphs; at idle the app colours code in a
   worker (`render/highlight.ts`; the grammars live in the worker's bundle alone, so a page whose worker cannot
   start shows plain lines and logs it once), sets maths with KaTeX (`render/math.ts`), resolves local images
   (`render/images.ts`) and draws Mermaid diagrams (`render/diagram.ts`). Last, the names written in the text that lead
   somewhere are marked as they come near the screen (`names/marks.ts`), which moves nothing on the page. The rows of a big table and
   the lines of a big text are drawn again as they come back, and their names are told and marked in that same draw.
   What each of those made for a text is kept by text (`render/block-cache.ts`: token lines shared with Source, KaTeX
   markup, diagram SVG; bounded by entries and characters, strings and token data only), so the same text drawn
   again is painted at once with no worker post. Colour, spacing and ink are CSS, so a theme change needs no clearing.

Binary files skip the buffer: their viewer (`apps/desktop/src/viewers/`) reads what it needs through the
shell (headers, ranges, archive entries, table pages) and draws its own page; Source shows the hex view.
A viewer with a row of siblings to offer (a database's tables and views, the folder's pictures) feeds it as
`PaneViewer.foot`, and the pane draws it as the Foot, a strip under the page (`view/foot.ts`): one height and one
look for every kind, one per pane, a window of items at a time. The kind says what it holds and when it shows.

### The page as a byte model

`packages/core/src/position/byte-model.ts` holds a Markdown page as numbers, before any HTML exists: one record per
top-level block of the parse (`byteModelOf`), with the block's length in bytes, its height in whole grid units, and
flags for measured, mounted and typeset. A record's bytes run from its block's start to the next block's start, so the
records tile the file and a blank line belongs to the block above it. The height is an estimate from the block's kind
and size (`estimateUnits`) until something measures it. Where a block starts, in bytes or in units, is a prefix sum
rebuilt lazily from the first record that changed, so `splice` over blocks costs the blocks it replaces and the blocks
after them move with no work of their own. An `Anchor` (block, byte, grid units into the block) names a place that
`resolve` finds again after an edit by its byte. `position/geometry.ts` holds the rules for settling the model against the page (`settleUnits`) and for searching
outward from a guess (`firstPastFrom`).

The model is the page's geometry table. Its DOM half is the mounted-set adapter (`view/mounted-set.ts`), one per
rendered view, over a Markdown page (a reading, a derived view and plain text keep their own block lists):

- **The only way in.** Blocks are mounted through `mountThrough(byte)`, which asks the
  progressive mount for them; the view never asks the mount itself. The idle chunks the mount adds on its own and the
  blocks a reload replaces are heard through a MutationObserver on the article's children, and each element is matched
  to its record by the byte it starts at, so a record exists for every block, mounted or not, and one not yet mounted
  keeps its estimate. A child with no byte range (a note in the margin) has no record.
- **Measured by notification.** A ResizeObserver over the mounted blocks reports the ones that changed size once a
  frame, after layout, so reading tops in its callback forces nothing. A reported record's height is the difference of
  its top and the next record's, each rounded to grid units (half a line, the step the baseline grid puts every top on), so the heights above any record add up to its rounded top
  and no rounding piles up; the records below move with the prefix sums, with no loop over them. A margin that changed
  with no block changing size is found from the end of the page by halving. A record that draws nothing (a link
  definition) is 0 tall. While the article is hidden (Source, a hidden tab) nothing is measured, and the table keeps the
  page as last shown. A change that replaced a few blocks in place (a reload, an edit, undo, through
  `render/incremental.ts`) splices the table the same way: the records of the blocks it replaced are replaced, every
  other record keeps its height and its element (those below move along by the count), and only the blocks that came in
  and the one above them are measured. A whole render builds the table again from the new parse, and a block the
  render kept keeps its height.
- **Readers ask it for a place.** The reader's place as the page stands (the view's `position` and `blockPosition`,
  which persistence, splits, live reload and the panels read) and putting a place back (`restore`) read the inner
  blocks (a list's items, a quote's paragraphs) around the reading line or the byte, measured when asked: `near(y)` and
  `nearByte(byte)`. A long list or table is one top-level block, so its inner blocks are listed once per change to what
  it holds (heard through a MutationObserver over the article's subtree that ignores type set inside them) and searched
  by halving; a read measures a few dozen boxes however long the block is. The table's heights only choose where
  to look; the answer is read from the page, so a height still estimated costs a few more reads, never a wrong place.
  `onMoved` tells a reader who read a place in the frame before the table heard of that frame's layout, on the next
  frame.
- **The holds read it as last seen.** A hold (a resize burst, a scroller moved between panes, a new face, a change made
  in place) keeps the place the reader saw before the relayout, which the page no longer shows when the hold is made.
  So at each scroll the view hears or makes, and on the frame after the table moved under the reading line (`onMoved`),
  the view has the table `look` at the reading line: the blocks around it are read then and kept, tops and all, and
  `seen()` answers from them with no layout read. What a hold puts back, the landing anchor and the leave from Source
  are put back through `nearByte` on the page as it is set now; the place read before a re-render (a reload, a repaint)
  or on entering Source is the page as it stands, through `near`. At the top of the page nothing is kept, and while
  the page is hidden what was seen is kept only while the reading line is among its blocks.
- **The spine maps the whole page from it.** The spine places a tick or mark for every heading, find hit and change,
  thousands on a long page, so it cannot measure a block for each: it asks `places()`, which reads two boxes and
  answers every byte from the table's heights (a byte inside a block sits down it by its share of the block's bytes),
  and it is drawn again when the table tells it the page moved (`onMoved`). The crumbs and the Outline's mark read the
  reader's place through the view's `position`, from the table. A Markdown page's whole block list
  (`render/post.ts`, `buildBlocks`) is no longer built at each grid pass, colour batch or splice: those only mark it
  stale, and it is built when something the table cannot answer asks for it (the page not laid out, a spine with no
  table to read), while the page is laid out. At the top of the page the place is the file's start and no list is
  built. A reading, a derived view and plain text keep their own lists, built as before, and the spine reads those.

### Work on untrusted files

Every file is untrusted, so each reader in core bounds the work a file can make it do: bytes read, items kept, levels
nested, steps taken. The shared shape is a budget (`packages/core/src/util/budget.ts`): `budget(limit)` states the limit,
`take(n)` counts work against it and refuses what would pass it, `give(n)` hands back a level on the way out, and
`hit` and `refused` say afterwards that the reader stopped early and how much it left. A reader that stops says so to
the reader in its own words, as the page's notes already do (`Only the first 500 parts are read.`, `The first 100 columns
of more than 10,000; Source has them all.`), and never fails the page. The mail parser (its parts and its delimiter
index), the RTF reader, JSON Lines' keys and the certificate check count this way; other readers still hold their own
constants and counters, listed with their limits in [file-kinds.md](file-kinds.md#size-limits) and, for the shell, [desktop-shell.md](desktop-shell.md).

Bytes that come in packed or encoded are bounded before they are unpacked, not after. A gzip stream in the page's
archive reader is asked of the injected `Inflate` only one byte past what may be kept (`ArchiveLimits.stream` for a
compressed tar, whose listing then says `the walk stops after 1 GB of unpacked stream`; an entry's 16 MB for a lone
`.gz`), after a look at its first block to tell the two apart. An image's ICC profile is read to 4 MB (`ICC_MAX_BYTES`),
a PNG's unpacked no further and a JPEG's segments gathered no further, and the colour row says when one was past it. A
punycode label is decoded only within a DNS label's 63 octets and refused on RFC 3492 overflow, so the host is shown as
written. The sanitiser keeps the first 100,000 removal records of a pass and counts the rest (`unlisted`), the
truncation record always kept, and holds at most 65,536 elements open: an element past that is not written and its
contents stay as text, which only makes the written tree shallower.

The structure of a file is bounded the same way. A TOML table header is found among its parent's tables by name, not by a
search of every sibling, and the names a file may look up are a budget (250,000): a file past it is set as written and
says so. The Outline of a rendered Markdown file walks the document without the stack and keeps its first 20,000 headings,
as the heading scan of a big file does, and the panel says it lists the first 20,000; the address and the Line read every
heading, which the parse has already bounded. A web page's title is read in one
pass from its first `<title>`, and its tags are taken out in one pass, so a page of unclosed titles or a title of `<` is
linear.

Lines of text are bounded by their length as well as their count. A paste is judged to be Markdown, or JSON to fence,
by one forward pass over each line of its first 4 MB (`PASTE_LOOK_CHARS`, counted with a budget), with no pattern that
backtracks, so one line of spaces or `[` is as cheap as any other; a longer paste is read to that point only and is never
fenced as JSON, since the whole of it would have to be parsed to know, and it goes in as text. A JSON Lines record is
parsed to 1 MB (`READING_MAX_RECORD`); a longer one is not read past its first bytes, and its row says its size and
shows its head. Cut rows are counted apart from lines that are not records (the first line says "1 record cut"), they
sort last and Export leaves them out as unreadable rows are, and they are not records for deciding that a file is JSON
Lines at all: a file with fewer than two records under the limit is shown line by line as written.

Containers are walked once, whatever their nesting. An archive's folders are counted as a tree of path segments, not by
joining every prefix of every path, and each node's path is made from its parent's, so a listing of 100,000 entries 64
deep sums in a tenth of a second. The office XML `find` is breadth first over a queue read by index, so a list 250,000
wide is searched in its size, not its square. A book's contents stop at 8 levels of nesting counted by the lists
themselves, so headings without links (which add no level to the Outline) cannot carry the walk past it. A message's
lines that begin `--` are indexed once, on the first multipart body, and every level's delimiters are looked for among
them, not by a rescan of its range: a message nested 12 deep in 64 MB reads in tens of milliseconds. That index is a
budget (`MAIL_LIMITS.dashLines`, 1,000,000 lines); past it, a part whose end is not known is left out, since running
it to the end of its parent would show the parts after it as its body, and the page says so (`Past 1,000,000 lines
beginning “--”, a part whose end was not found is not read.`). A certificate's whole-tree check of lengths and nesting
counts each element against one budget for the file (`CERT_NODES_MAX`, 100,000) and stops there; the facts are still
read, and the card's `checked` row says the rest was not.

## Documents, edits and saves

- **One store per path** (`apps/desktop/src/document/store.ts`, registry in `document/registry.ts`). A
  store holds the bytes on disk, the buffer, the tree, a node map, the history and a version. Its snapshot also carries the scale record (`snapshot().scale`, core's `scaleRecord`): bytes, lines and longest line always, blocks, list items, table rows, nodes and the nodes the page is predicted to hold under its article (`predictedNodes`, to compare with core's `NODE_BUDGET` of 10,000, one number for every engine) once the tree is made; counted once per version of the bytes and never forcing a lazy parse, so a feature that wants to know how big a file is reads it there instead of counting again. Its
  transitions (open, reload, apply, commit Source, undo, redo, save, rename, close) run one at a time and
  compute the next state fully before committing it. Two panes showing one file share its store; a Windows
  path names the same file, and so the same store, whatever the case of its letters or its `.` and `..`
  segments (`fileKey`, which also keys the file's encoding, the reader's encoding choice, the shell's
  stale-write record and write queue, and the watch's match of an event to the open file). A store that takes
  the name of another open one (its file was moved onto that path, or a Save as wrote there) is the path's one store
  from that moment: the registry hands out the other no more and says so (`onDisplaced`), and `document/displaced.ts` lets it
  go, its panes showing the one now at the path, or, when it was typed in, makes it a document with no file, its text and
  history kept. Such a version has its file's name in its scratch path (`untitled:4/main.py`, `document/untitled.ts`): it is read
  as that file was, called after it, offered to Save under that name, and kept as a draft only where the file's own text would be.
  One a replace holds (`left/held.ts`) keeps its tab while no pane shows it, and every Save of a held document with no file goes
  through a pane's open path (`saveUnseen`), which asks where. A link and its target are two paths, and so two stores. A store
  released clean by a pane that moved to another tab stays open, warm, with its watch and history (the
  last three, none over 16 MB; `claim`, `retain` in the registry): the open path takes it back without
  reading, detecting or parsing, reads the file only when an event arrived while no pane showed it or
  its size or times moved since it was kept (an event not yet delivered), and closing the tab closes the
  store. A store whose folder could not be watched is not kept. The sanitised page of a parse is kept per parse and policy
  (`view/rendered-view.ts`), so a return does not render it again. The store's parse is the only parse of
  the file: a panel that reads structure (Transforms' counts, Links' written paths, the Line's transforms, Copy
  as) borrows it (`textParse`, or `snapshot().ast` with its own text) and does not parse the bytes again.
  Core's transforms read an LF copy without a byte-order mark; for a file that is not already that, the Transform
  commands and Copy as take `transformParse`, the store's parse with its offsets and line ends restated for
  the copy (`parse/lf-copy.ts` in core).
  Transforms works its counts out in short pieces after the list is drawn, and Links keeps what a
  version of the text says, so another file opening, or an answer from the disk, only places the links again. Its links and
  the addresses a bundle takes come from one walk of the parse (core's `transforms/addresses.ts`), which reads the page's own
  HTML as the sanitiser leaves it. Closing
  tells the views at once, but what is held for the file (its encoding, the shell's record of the last
  read) goes only after a save already under way has written, and the record only if the file was not
  read again in the meantime (a reopened file keeps its own).
- **An edit** is `apply {range, replacement, label, baseVersion}`: a splice over a byte range, refused
  if the bytes changed since the range was resolved. Undo splices the old bytes back. Operations and
  transforms are pure `string → string` functions over the selected text
  (`packages/core/src/operations/`, `packages/core/src/transforms/`).
- **The page after an edit** (an undo, a reload, a return from Source) keeps every block but the ones the change
  touched (`render/incremental.ts`), and what is done to the page then is over the blocks that came in: the grid pass
  (the block above them and the one below with them, which puts everything under them back on the grid), the marks for
  hidden characters and link destinations, and the passes for images, maths, diagrams, colour and scrollers.
  `view/deferred-passes.ts` holds which blocks those passes are still owed over: the whole page until they have begun
  on it, after that only what changes put in. The byte ranges of the blocks below are still written one by one.
- **Source** is a CodeMirror editor over the same bytes (`apps/desktop/src/source/`). Bytes that are not
  UTF-8 are held as single code units so they survive edits (`packages/core/src/buffer/source-text.ts`).
  Leaving Source folds its text back into the store as one minimal splice (`foldText`). Every writer of a whole store (undo and redo, a restored copy, Discard all, a staged replace, an outline move, a task tick) first calls `foldWholeStore` (`commands/edits.ts`), which folds the text typed in every pane that shows the store, not only the focused one. What hands the reader the document (a comparison, a copy, the Line's line numbers, the patch of the unsaved changes) reads it as `asTyped(store)`, which folds the same way and then takes the snapshot. While Source shows, the
  Read page behind it is skipped (`content-visibility: hidden` on the hidden article, `packages/theme/src/base.css`),
  not taken down: it keeps its style and layout, so leaving Source with nothing edited costs what changed, not a
  layout of the whole page.
- **Saving** (`apps/desktop/src/save.ts`, `document/store.ts`): the bytes are written through the shell's
  atomic write, handed the store's own `disk` (what it last loaded or wrote). The front end does not read the
  file again to save it: it sends the length and SHA-256 of those bytes with the write, and Rust
  (`atomic_write::write_atomic_unless_changed`) opens the file, compares them, stages the new bytes, looks at
  the open file and its name once more, and only then renames over it. A file that changed is refused with the
  shell error code `changed` and nothing is written; a file that is gone is written again. For a file in
  another encoding the baseline is the file's bytes as read, or, when the page text is not what was read, the
  file read again and decoded, standing only if it reads as that text. A write with no baseline of its own (a
  state file) is checked against the shell's record of what it last read there. A copy of the replaced bytes is
  kept (`versions/`) before the save resolves: for a save in place once the shell has accepted it, so a refused
  save keeps nothing; for a Save As onto a file, before the write.
- **Opens in a pane** (`document/open.ts`) run one at a time on the view's queue, and the newest wins: an open the reader has asked past (a second `open` while it waits, or while its file is read, parsed or drawn) stops at its next slice, shows no failure and leaves the page to the newer one, so a small file opened behind a 3 MB one shows at once; a caller that opens many (Places' *Open all*) therefore gives them one `OpenRun` and awaits each before the next: an open of a run is refused as it is asked for when anything else was asked of the pane since the run's open before it, whether that open was stopped, was finishing or had ended, so the run never becomes newer than what the reader asked for. An open of a run that puts up the question over unsaved edits settles only once it is answered and what the answer opens is on screen (any other open resolves as the question goes up), so the next cannot put its own question in that one's place; Dismiss, a save that did not happen, another question in its place or the pane closing stops the run. The document on screen asked for again while such a question stands is no newer open, and the answer still opens the file it was asked for. A scratch document is never given up. The file already open, with its open finished, its folder watched and nothing unsaved or held for a choice, is not read or parsed again when asked for with nowhere to go; it is on screen already, unless the caller asks for it to be read again (`reread`: a kind or source reading choice is applied by opening the file again). A repeat open first compares the file's size and times with those the page was made under, and a file that moved is read as a watch event for it would be, so a change the watch has not yet reported is not missed. Typing that arrives while an open reads (any entry: an open, a `reread`, the follow of a rename) is not torn down at the landing: the landing compares the document on screen with what it held when the open began, or when the reader last answered for it (`typedSinceAsked`, `document/open-store.ts`: the store's version, and each pane's Source text, folded or not), and finding typed Source text or a new edit it stops before anything is replaced (the page and the typing stay) and the open asks as an open over unsaved edits asks, inside the same open: its `onLanded` or `onGivenUp` runs once, after the answer (Save and open or Open without saving opens the file again, unasked; Dismiss counts as given up), and the queue is free while the question stands. The follow of an outside rename does not ask: it keeps the typing under the new name (`retarget`, below). Typing after the reader's answer, during the reopening's own read, is asked about again in the same open: the reopening compares each pane's Source text with what it held at the answer. An open that was stopped for a newer one runs `onGivenUp` instead of `onLanded`, so a history entry recorded for a page never shown is undone. A `marxy:<name>` address (`document/page-address.ts`) opens a page of the app's own: the open path skips the shell's read, detection, watch and Recent for it and goes straight to `createViewer`, which maps the name to the page's viewer (`viewers/app-pages.ts`). It is a tab like any other, with Back and a place beside; its state is gone when its tab closes. The pages are the hue test (`marxy:hue-test`), the tray (`marxy:tray`), a file's reply (`marxy:reply:<path>`, one tab for each file), Look's specimen (`marxy:specimen`) and Fit (`marxy:fit:<path>`, for the document it was opened from, whose look its pane wears; both in `look/kit/`) and the column page (`marxy:files`, This computer, or `marxy:files:<folder>`, the columns down to that folder: `explorer/`, which fills its pane, lists only through the kit context's `files` and draws rows a window at a time with `left/row-window.ts`; reached from a place's head row or a folder row in Places, a folder crumb's menu and the crumbs of its own head, and by its address; not restored at start; in a folder of images each image's row starts with a small picture, `explorer/pictures.ts`, drawn only near the view: from the shell's served URL inside a place, and anywhere else from the file's own bytes read on rest, a file of at most 2 MB at a time, aborted when its row scrolls away, the finished pictures kept a bounded few so a scroll back reads nothing again, so no other folder is served to the webview; a file kept online keeps its icon and is never read; `v` turns the last column into the table (`explorer/table-model.ts`: the headers' sort, the cells' words with a dash for a size or date the listing did not give, and the view kept by address so a page made afresh for Back finds it): one column drawn wide with a header (`aria-sort`), its rows sorted once for a listing, a hidden-names change or a header click, never for a key, and name order and its reverse are the folder order itself, not a second comparator; Space glances at the file under the cursor in the Side (`marxy:glance:<path>`, `explorer/glance-page.ts`: a page of its own in the window's one glance tab, read on rest up to 2 MB and marked when cut, as plain read-only text, the card for bytes that are not text, *Fetch* for a file kept online; it holds no store and marks nothing opened; `kits/context-glance.ts` owns the Side while it is up and gives it back as it was, its shows and closes one after the other and only the last file asked for opened of those that waited (`kits/glance-asks.ts`), taking it through the Side's one owner, `kits/side.ts`: one holder at a time, and the one that holds it gives it back, in full, before another takes it; where the split is refused, `splitRefusal` in `pane/fit.ts` asked through the glance's `room()`, the page draws one column of tall rows, the active one, and the glance is a sheet over the page that Space or Esc lowers, with no pane made: `show` records the file and `sheeted()` tells the page to draw `glance-page.ts` over its columns); a page that listens to the tray or the notes gives back what lets go of them, which its viewer runs when its tab closes; the head's path is a field (`explorer/goto.ts`: *Go to folder*, `/` or a click opens it, from the viewer's `goTo()` for the command; `readTyped` in `explorer/model.ts` only spells what was typed, refusing a share, `\\?\`, a drive-relative path, `.` and `..` parts and a `~` that is not first, and every path it accepts is then handed to the shell's own check, `files.mark`, so there is no second path scope; Tab reads one listing of one folder, aborted by the next press; a file's path goes to its folder with the cursor on it, and each jump is an open of `marxy:files:<folder>` that replaces the tab's page, kept as a step of Back and Forward by `window-tabs.ts`); a page with a cursor of its own (the columns, the glance) gives back a handle with a `subject()`, which its viewer offers as `PaneViewer.subject` and Metadata asks first (`left/panels/metadata.ts`): the row under the cursor in the listing's words, or the glance's account, worked out from what the page holds and rung by `viewerChanged` once a turn; a page with keys of its own (Fit) gives a `key()` the same way, asked by the viewers' one listener (`viewers/keys.ts`). A page is given its column, the kit context and what it is about, nothing else (below, `kits/`).
- **Live reload** (`document/live-reload.ts`): each store watches its file's folder. The watch starts when the open ends, and compares the file's size and times with those taken (before the read goes out) as the open began: a file rewritten while the page was being made is read then, as an event for it would be (`catchUp`). A change is read,
  decoded, and adopted with each view's place carried through it; with unsaved edits, the disk's
  version is held aside instead and the reader chooses. A log that grew (the log page, or Lines) is not read
  whole: `buffer/tail.ts` plans a range read of the last 64 KB held plus the new bytes, the old end must
  match, and the store's `append` splices the new bytes on at the end (a `reload` transition with `appended`).
  A file that shrank, was rotated or rewritten, is held in another encoding or has unsaved edits takes the
  whole read above; the first and last 64 KB held are both checked, and only logs are followed (a big edited text
  file is read whole).
- **What changed** (`apps/desktop/src/since/since.ts`, on the panes as `panes().since`): for each file a tab holds,
  the bytes the reader last had in front of them, kept across rewrites until what is new is seen, a save of their own
  or the tab's end; in memory only, no file over 8 MB and 32 MB in all for tabs behind. Core's `changedPlaces`
  (`diff/places.ts`) finds the places, 200 ms after the last rewrite; `since/edits.ts` takes what the reader
  typed in Source apart into its edits, so that a place between them moves with the text; `since/marks.ts` draws the
  places in a layer of its own while `w` walks through them, `frame/since-chip.ts` is the word in the head.
  The view stays at the end when it was at the end (`atEnd`, `followEnd`).
- **Closing** (`apps/desktop/src/close.ts`): unsaved work is asked about by a notice in its pane, never a
  modal; quitting walks every unsaved document.

## The shell boundary

`packages/shell-api/src/index.ts` declares `Shell`; the app's extra privileged calls (detection, text
decoding, fonts, media, `run_command`, menus) are typed in `apps/desktop/src/app-types.ts` (`AppShell`).
Two implementations:

| Shell | Used by | Notes |
| --- | --- | --- |
| `apps/desktop/src/shell/tauri.ts` | the desktop app | the only module that calls Tauri's `invoke` (with `clipboard.ts` and `events.ts` beside it); sends bytes as raw IPC bodies; refuses relative and archive-entry paths before they reach Rust; debounces watch events |
| `apps/desktop/src/shell/memory.ts` | the browser dev loop, the demo build, the tests | files in memory, held to the same promises about them as the app's shell (`test/support/shell-promises.ts`), watch events emitted by hand, an in-memory archive reader and encoder, stand-ins for the native readers; its record can be changed (`can`, `allow`) to stand for a shell that can do less; with `scoped` (the browser build and the app harness), the desktop shell's scope |

**What a shell can do** is its record, `shell.can` (`ShellCan`): which files the reader's can be, whether Marxy has a
folder of its own, and whether the shell watches, shows a picker, opens links and files elsewhere, starts programs, reads
a repository, fetches an image, has a menu bar. A feature reads the record and is absent where the answer is no; a command names what it
needs (`needs` in `commands/registry.ts`) and is then never offered. The call refuses as well (`unsupported`), which
`shell-promises.ts` asks of every shell. A shell has one record for its whole life and an answer may turn to no while the app runs, so it
is read when needed and never copied; what is on screen when one turns follows at its next drawing, and a press on what was
drawn before is refused in words. A web or mail address is followed through `openWebLink` (`commands/web-link.ts`), which offers it
to copy where none is opened. The places that still look whether a call is there, from before the record,
are counted by `check-shell-can` and may only shrink.

**Scope.** The path commands answer only for files the reader opened, folders the reader chose and Marxy's own
data and config folders; a path outside is refused with the shell error code `outside`. Reading or indexing a file
never adds it, and writing is narrower than reading (an index root is read-only). The page tells the shell what the reader opened with `markOpened` before it reads: every open goes
through `OpenPath`'s `readAndShow`, which does; the restored layout tells it each column and tab before probing them;
the index tells it each root it holds; Compare tells it the other file; the theme loader the theme folder. The launch
arguments, a second launch, a drop and the pickers are recorded by Rust itself. Which command needs which set is the
table under "Scope of the path commands" in [desktop-shell.md](desktop-shell.md).

The Rust side is described in [desktop-shell.md](desktop-shell.md).

## Boot

1. Rust creates the window hidden, places it from `window.json`, shows it, and prints startup marks.
2. `apps/desktop/src/main.ts` chooses the shell: in Tauri, `bootApplication` with the Tauri shell; in a
   plain browser in development or the demo build, `harness/web.ts` with the memory shell over
   `fixtures/demo/`.
3. `startApp` (`apps/desktop/src/app.ts`, the composition root) reads `config.toml` and applies it
   before the first paint, creates the persistence, the frame state, the index service and the trust
   controller, adopts the first pane, mounts the frame and opens the launch document (or the saved
   layout, or the empty-state passage).
4. After the first text, `boot.ts` loads the Line, starts the index and the collection, mounts the macOS
   menu and opens files the system asked for meanwhile. The settings folder is watched from then on, so `config.toml` and
   the look files are read again as they change.

Startup marks (`mark(...)`, listed in `scripts/registry.json`) time each step; the smoke check and
`scripts/measure-startup.mjs` read them from the binary's output.

### Lifetimes

What a part of the front end listens for on the window or the document outlives it unless it is taken away, and holds
the part (and the document it shows) for as long as the page. The app instance, the frame and each rendered view
create one `AbortController` where they start, give its `signal` to their window and document listeners, and abort it in
`destroy`; the frame also aborts the disposers its installers return. The command keys, the verb bar and the palette's chords are the app's too: `destroy` takes them off, and what stays counted
(the parts cursor's click handler, the file-drop listener, the viewers' key handler) is installed once for the window. A second `startApp` in the same page (the tests
start several) destroys the first, which then leaves nothing listening. The same holds for the shell: the native menu, the close guard and the open-files subscription return disposers that `destroy` calls, a stale disposer never clears a newer boot's, and opens taken from the shell's queue or emitted live while no boot is subscribed wait for the next one (handed over once, oldest first; a handler that throws loses only its own batch and is logged). The menu's document signal has its own `destroy`, called by the menu's disposer. `check-listeners` keeps the count of window and
document listeners with no signal and no remove from growing, and `apps/desktop/test/lifetimes.test.mjs` opens
documents of many kinds, splits and closes panes and restarts the app, and checks that listeners, observers and
intervals come back to their count and that a closed pane's view, page and document can be collected.

## The front end's modules

Folders under `apps/desktop/src/`:

| Folder | Holds |
| --- | --- |
| `app.ts`, `boot.ts`, `main.ts`, `close.ts`, `save.ts`, `title.ts` | composition root, boot, quit and close, save, window title |
| `document/` | the store, the open path, encodings, live reload, scratch documents, entries held in memory, fork and new files |
| `view/` | Read's page in a pane: show, mode switching, progressive mount; a table reading's rows, its sort and its row filter; a big file's lines; the Foot under a viewer's page |
| `render/` | rendering passes: highlighting and its worker, colour tiers, maths, images, diagrams, long lines (a run of more than 4096 characters with no space gets a `<wbr>` every 4096 and `font-kerning: none` through `marxy-long-run`, in Markdown, mail and Word/RTF pages), incremental replacement, invisible characters, link labels |
| `source/` | the CodeMirror editor and its frame, language support, replace, folding, editorconfig, stray bytes, notes about a file |
| `selection/` | the Markdown cursor, pointer selection, the verb bar and verb menu (which draws every menu in one shape, `shapeMenu`: a head, its rows' groups in one order with a rule between, at most twelve rows, a verb whose command cannot run left out, a menu a row opens drawn in its place with a way back), the page's menu as the right-click's owner asks for it (`page-menu.ts`; its verbs' groups and words are `VERB_ROWS` in `verbs.ts`; a link no node stands behind has its rows from its address), what a selected link leads to (`link-address.ts`), the key dispatcher |
| `parts/` | the parts cursor over readings and viewers |
| `depths/` | x-ray, reveal, folds, "only this" and lenses |
| `commands/` | the command registry and every command family |
| `keys/` | the keymap (`keymap.ts`): which chord runs which command, read from the commands' `key` and `keys`. The registry's dispatcher reads a command's chords through it, the pane chords and the Line's ask it which command a chord runs, and every place that shows a chord asks it which one to show; `shared()` lists the chords two commands carry, which a test holds to the ones shared by design. `owner.ts` says who has the keyboard now (the page, a menu, the Line, a sheet, a modal), asked by the dispatchers of commands and pane chords, the frame, the left section and the archive filter, and not yet by every handler ([keys.md](keys.md)); `event.ts`, whether a press may act |
| `menu/` | the native menu bar (`menu-boot.ts`, `menu-commands.ts`, `menu-state.ts`); the right-click's one owner (`context.ts`). The composition root makes the owner and hands it out (`AppHandle.contextMenus`); its one `contextmenu` listener keeps WebKit's menu off everywhere outside a field and asks the nearest element a surface gave a menu with `provideMenu(el, provider)`, outward until one answers. A surface takes its menu back in its own `destroy`. The menu key and Shift+F10 are the command `menu.open`, which asks the same way from what has the focus (or the row its `aria-activedescendant` names). The page's menu is given at the window's root; the rail's, the tab row's, the crumbs', a pane's (its head and file card), the columns page's, the table lens's and a transcript's on their own elements |
| `palette/`, `line/` | the Line: view, scopes, search ranking, history, chords |
| `pane/` | panes, splits, the divider, focus, pane chords |
| `frame/` | the window frame: tab row, pane head and crumbs, spine, the page's line of meta and its account (How this is shown), cards, menus |
| `kits/` | the kit table (`registry.ts`). A kit is a named part of the app that may have a button in the rail and brings a panel or a drawer branch, and may bring a panel in the Side to stand with it (`side`: the two open and close as one, `left/frame.ts`): the eight panels, Notes, Look, Settings and Clip. A row may name the proposal that switches it (`proposal`): off, it has no button, no `Alt+N` and its command does not run (`kitOn`); `badgeFirst` reads its panel when its button is drawn, so its badge is there before it is first shown. Each row gives its name, the rail tip's second line, its glyph and place in the rail (a rule above it starts a group), its command, and lazy loaders, so each panel and branch stays its own chunk. The rail, its tips, the drawer's heads and the commands that show each kit are read from it; the commands' chords are written with them (`commands/frame.ts`: Look's, Clip's and Settings' own, and the chord a panel kept from a retired branch); `kits/rail.ts` holds the rail's order, the table's own or config.toml's `rail` (set by `applyAppConfig`); the rail draws again when it changes, and `Alt+1` to `Alt+9` are its buttons in order, each its command's key, and so the keymap's, the tips' and the pane chords'. Each row also says what the kit applies to (`applies`: what it acts on, and a check on the focused tab that gives the reason it cannot); `kits/applies.ts` owns the checks and every word of a refusal, so the one line the drawer draws in place of the panel, the notice the command gives (`commands/frame.ts`) and the reason on the dimmed rail button's tip (`left/frame.ts`) are one text. Core's `LEFT_PANELS` stays the list of panels a `frame.json` may name, and a compile-time check holds the rows that have a panel equal to it. The kit context (`context.ts`) is what a kit is given, and all it is given: open a path here or beside (at a line, when asked), say a notice, run a command by id, the focused document, the places, copy to the pasteboard, a file's text as a pane holds it (else from disk), write a new file that is never over another (its folder must be in a place, and its stem is one file name), the file menu for the file or folder under a right-click in an element (`fileMenu`, as a column row has it, taken back when the page goes), the glance (`glance`: show a file in the Side with the focus kept, the Side given back as it was, what the explorer said of the file, hand the glanced file to the system), a kit's panel in the Side (`side`: a row's `side` loader gives a `SidePanelDef` that `side.show(id, panel)` draws in the Side's column, in front of whatever is beside; with nothing beside it makes the column, a stand-in page `marxy:side` holding it, and closes it again, and with a document beside it is a layer over that pane, whose tab, store and unsaved edits are never touched, so nothing asks to save or discard them, the pane is inert and is never made the focused one by a press in the panel, and the document comes back when the panel leaves; the column is 340 px to start, 300 to 560 as the edge is dragged with the divider, the last width kept for the next panel while the window lasts; Esc in the panel, the window narrowing below two columns (`pane/narrow.ts` asks first, through `marxy:side-give`), or a document the reader opens into the Side gives it back; a holder that cannot give the Side back is let go, so it is never locked; the drawer's placement counts the Side's pane as it does any second pane; `kits/context-side.ts`), what the explorer does with the folder it is in (`folder`, `kits/context-folder.ts`: add it as a place through the collection's own add, find in it, compare a file with the one beside), and the explorer's calls (`files`: mark a folder browsed, list it, an entry's facts, the first bytes of a file directly in it, an image's facts and the URL it is drawn from for a file in a place, a listing or read given up when its signal aborts; the shell's rule for a browsed folder is in `docs/desktop-shell.md`), what a file goes by (`names`, `kits/context-names.ts`: a session's title, asked for by a row in view and only for a file in a place), with no app handle in it or reachable from it. The composition root (`app.ts`) builds it once and hands the one context to the open path, for pages, and to the left frame, for panels. A page of the app's own is given it; a kit's panel (`kit: true`, `KitPanelDef`) is given it with its own part (`KitPanelContext`: the pane, its state, redraw, light, rev, the cursor), frozen. The eight panels built in are given that and the app handle too (`PanelContext`), since each reads more than a kit may (the shell, the index, the selection, other panels' state). Notes (`left/panels/notes.ts`) is the first kit's panel: it reads the notes' store and the tray through their owners, and goes to a note through the context. A test holds the kit modules and the kits' panels to importing no app handle |
| `left/` | the rail and drawer, and the eight panels and Notes in `left/panels/`; a list of hundreds of rows drawn a window at a time (`row-window.ts`); the menus the drawer and the rail give the right-click's owner: a row's verbs placed in the menu's groups by one table (`verb-place.ts`), a panel's head menu (`PanelDef.menu`), a rail button's (`rail-menu.ts`); whether a panel that has only now finished loading or reading may still do what it was asked (`page-claim.ts`, for every panel and branch: take the keys, walk the page, set Find's words, lay a lens). The section has the keys from the moment it is asked, and once they have left it (Escape, Find, the Line, a press on the page) or another file or pane is in front, the panel only shows itself |
| `files/` | what can be done to a file, wherever it is shown: the one file menu (`menu.ts`: given the file, what it is, a folder, an archive's entry, kept online, and the place asking, Places, a tab, a crumb, the page's head, the file card, a search hit, a link, a column row, it returns the menu's rows in their groups, only Do changing with the place, a verb that cannot run left out; and ticked rows' menu); the file's verbs as commands that take the file as their argument (`commands.ts`: Copy path, Copy link, Reveal, Open with the system, Show in columns, and the one hand-over to the system that the file card and the glance use too), listed in the Line on the file in front (`commands/file.ts`); and the app's calls they run through (`env.ts`, `FileEnv`, made from the handle by whoever holds it, with the command context `env-of.ts` gives it; the Line's commands are given theirs). `moved.ts` is the one owner of what follows a path when a file or folder is renamed or moved (the watcher says it once, and each holder that keeps something under a path, the reading place, Recent and pins, the tabs, the saved sets, the kind chosen, the reading choices, the margin notes, trust and the earlier copies, registers how it carries its own; this file imports none of them). `arrived.ts` remembers what the index said was new, and finds the one new file with the bytes of one that has gone, for the page's notice to offer (`document/gone.ts`, which owns when that notice is said). `heard.ts` hears every rename any of the window's watches hears (each document's folder, a viewer's, the project trees), and follows only one the shell saw by the file's id, once nothing is at the old name. A page in front, and a document still held behind the others, is told where its file went, since its own watch hears its folder only and not what happened before it started there; the page follows as it does for its own watch, once. A tab nothing holds (its document gone, a picture behind, one put back at launch), and what is kept for a file with no tab, it takes to the new name itself. `document/where.ts` asks the disk where the file is when the rename is about to be followed (at the new name, still or again at the old one, at neither); a page asks at the turn of its store's queue at which the store takes the name (`rename`'s `if`), so no save is between the two, and stays where its text is when the file is not at the new name. It opens no watch of its own, since an open one on Windows stops other programs from renaming the folders above it. Pure apart from `env.ts` and `env-of.ts`: nothing here reads a file or draws. Places' file rows (`RowOptions.menu`), the tab row, the crumbs and the head (on the pane, which also answers for the file card), Search's file rows, the page's menu on a link to a file and the columns page (through the kit context's `fileMenu`) ask it; one spelling for each file, as the disk writes it, asked when the reader opens it (`spelling.ts`) |
| `names/` | where a name in a page leads, for the Line, the Links panel, every followed link, the names written in a page's text and the menu on either. `leads-to.ts` is the rule, pure: a written name taken apart (path, line, range, heading), and what it leads to in a table made from the index's paths, never the disk: none, one or several. `link-target.ts` refuses a link by its spelling (whether it opens with a scheme is core's to say, `opensWithScheme`); `in-archive.ts` reads a link in an archive's entry as another entry and the line it cites; `there.ts` looks at what is on the disk at a path, and whether a symlink takes it out of the repository; `follow.ts` puts a link through the three in that order and gives one answer (open, choose, none), `linkHere` the same from the index alone, `looked.ts` the same asked ahead of a click for the Links panel (eight at a time, kept, no file read), and `followNameFrom` that of a name in the text, which has no address to refuse. `here.ts` makes the window's table (`AppHandle.names`), kept until the index changes; `go.ts` follows a link to its end for the pages, and `choose.ts` shows the list. `unfold.ts` shows the lines a name cites in a box below its paragraph, heading or list item, read no further than they lie (`peek-read.ts`, which the Links panel's peek uses too); the box is the page's own, passed over by find, copies and verbs, and a page drawn again there drops it. In a table, a session or a page of rows, and where the lines cannot be read, the name opens its file. `kept.ts` keeps every link in the window from the webview, and hands a middle click to the page as Mod+click. `written.ts` tells the names in a page by their shape, each block's just before it goes on the page (`view/page-marks.ts`): an attribute on a code span, a `span` around one in plain words, both left out of a copy; `late.ts` holds the blocks that went on the page all at once, tells each when it is near, and keeps the selection on its words; `marks.ts` asks where each leads once its paragraph or row is within a screen of the window, in slices at idle, and again when the index changes. A page that knows what is near itself says so (`near`): a session's view, which halves its list of parts at each scroll, and Lines and a big table, whose rows are told as they are drawn and take the answers already had. A name in a session is read from the folder its line was written in (`fromOf`, `data-marxy-cwd`) |
| `explorer/` | the column page: its model (the columns for an address, a listing's rows, widths, facts, the first lines read after a 150 ms rest, crumbs, the glance's line and what its bytes show as, `subject.ts`: what Metadata is about, the table's order and cells, what the head's field is given: `readTyped`, completion and the name jump), `again.ts` (when the folders shown are looked at again) and the pages that draw and key them: the columns, the table, the head's path field (`goto.ts`) and the glance |
| `viewers/` | the pages of the app's own picked by a `marxy:` address (`app-pages.ts`), the file card, hex, image, PDF, media, sheet, SQLite, font, mail, HTML page, archive, office (Word documents and decks, Word 97-2003 ones read by the shell) and book (EPUB) viewers |
| `kinds/` | kind-specific views: table lens (`kinds/table-lens/`), log view, transcript view, kind profiles |
| `read-as/` | the Read-as ladder and the bytes choice |
| `drafts/` | what is typed and not saved, kept in the data folder for the start after a crash: a document's changes as places over the disk's bytes (`patch.ts`), the file that holds them (`record.ts`), the numbered files (`shelf.ts`), when each is written and emptied (`keeper.ts`), and the question at the next start (`offer.ts`, `typed-page.ts`). What the editor holds and has not folded in is followed by its own record of changes (`source/typed.ts`), never by reading its text |
| `since/` | what another program changed in an open file: what it is compared with, and its marks on the page |
| `changes/`, `tray/`, `notes/`, `versions/` | staged changes and the changes page; the tray and reply page; margin notes; earlier copies |
| `export/`, `transform/` | export forms and writing, and the files a page points to for a bundle (`pointed.ts`: core's `addressesIn` over the page's parse, each address asked of `names/`; `bundle.ts` keeps what may hold secrets out, `bundle-links.ts` lays the files out and says which links will not work); the transform sheet and chains |
| `find/` | find in Read |
| `index/`, `collection/` | the per-folder index, places from `collection.toml`. Folders held one inside the other each stay a root and keep all they hold; the index gives a file once, under the nearest root that lists it (`index/nested.ts`), and a walk reads no file again that another root has read and that is as it was then, while the Line names a file from the first folder in its scope around it (`collection/scope.ts`). An agent's session goes by the title it gives itself (core's `index-model/session-title.ts`): the index owns it (`index/session-titles.ts`), a row asks for it (`askTitle`): in Places and the columns once it is in view (`left/session-rows.ts`), in the Line when it is drawn, at most 50 rows a list (`palette/index-feed.ts`), and a tab always; the end of the file is read once per version, and it is kept with the entry; no walk reads one |
| `look/`, `theme/` | painting looks (`paint.ts`: the store's look on the window and each pane; a preview on one pane, a live dial and a view of day or night over it, none of them written; a big page's screen standing in for it, `stand.ts`), the session a reader's tuning runs on (`session.ts`), the Look kit (`look/kit/`: the looks in the drawer, the dials in the Side, the measure's edge and the head's line on the page); user themes, colour per language, font measurement; `config.toml` while Marxy runs (`config-file.ts`: what it says now, and who is told; `settings-folder.ts`: the one watch) |
| `settings/` | the Settings page and its privacy lists |
| `notices/` | notices and their wording |
| `trust/` | per-document HTML and remote-image grants |
| `position/`, `layout/` | reading places, each kept with a mark by which it is found again in a file that changed while it was away (`place-mark.ts`, over core's `position/found-again.ts`: whatever holds a byte of a file no page shows holds its mark too); layout saved and restored |
| `scheduler/` | the one owner of giving the event loop back: `yieldToMain(lane)`, `runSliced`, the three lanes (input, viewport, background) |
| `startup/`, `frontispiece/`, `commonplace/` | idle work after first text; the empty-state passage and its pieces |
| `proposals/` | optional features behind Settings › Proposals |
| `paste/` | paste handling |
| `fonts/` | the font manifest and `@font-face` rules |
| `kind-icons/` | icons per kind |
| `harness/` | the browser dev loop, test hooks, the aesthetics gate's entry, stand-in data |
| `shell/` | the two shells and the clipboard bridge |

## Where to start reading

1. `packages/core/src/contracts/ast.ts`: the tree and its byte ranges.
2. `packages/core/src/buffer/buffer.ts`: bytes, `splice`, folding editor text back.
3. `apps/desktop/src/document/open.ts`: what happens when a file opens. `createOpenPath` makes one state object (`open-state.ts`) and the modules beside it, each a factory over that shared context: `open-read.ts` (the read and the first page), `open-kind.ts` (what a file is), `open-finish.ts` (after first screens, the watch), `open-viewer.ts` (a file a viewer shows), `open-store.ts` (the store and warm stores), `open-save.ts` (title, fold, save), `open-parse.ts` and `open-boot.ts` (the launch).
4. `apps/desktop/src/document/store.ts`: every change to a document.
5. `apps/desktop/src/view/rendered-view.ts`: Read's page and mode switching.
6. `apps/desktop/src/commands/index.ts` and `registry.ts`: the commands and their keys.
7. `apps/desktop/src/app.ts`: how the app is put together.
8. `packages/shell-api/src/index.ts` and `apps/desktop/src/shell/tauri.ts`: the shell boundary.
9. `packages/core/src/kind/registry.ts`: file types.
10. `apps/desktop/src-tauri/src/main.rs`: the Rust side's entry.
