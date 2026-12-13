# Look as a kit: the controls in the Drawer and the Side, the open document as the preview

Written 2026-12-12 on Osiris, from `main` at `7e0e34a0`. A design, not a change: nothing in `apps/`, `packages/`
or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.src.html` is the
idea to click through: `node work/reports/2026-12-12-look-kit/build.mjs` builds it, with Marxy's own look engine
bundled inside, into `work/shots/look-kit/prototype.html`. Open that in any browser. It holds a bundle, so it is
built, not committed. Every look, rule and dial in it resolves as the app resolves it. `check.mjs` builds it and
clicks through it in headless Edge. `today.png` is today's app. The other six pictures are of the prototype.
`page.mjs` builds this report as one HTML page with the prototype in it.

## Bottom line

- **The Studio leaves its dialog and becomes the Look kit.** The looks go in a panel in the **Drawer** and the
  dials in a panel in the **Side**. The **Page** is the document you have open, whatever its kind. The preview
  is the real page, at its real width, under its real rules.
- **Rest on a look, or move to it with ↑ ↓, and the Page previews it**: the Page alone, writing nothing. `l` or
  a click wears it on the window.
- **The dials change the look the Page wears**, live, as they do today. Hold `b` (or Before) to see the Page as
  Look found it. Revert goes back to that.
- **Today's Studio can't show your file unless it is Markdown.** Over code, a log or a CSV its canvas shows an
  essay instead (`today.png`), so a look can't be tuned on the page it is for. The kit fixes that by
  construction.
- **What goes:** the dialog and its bar, the canvas and its This document or Specimen switch, the Narrow,
  Column and Wide simulator, the Compare seam, and the dock.
- **What stays:** every dial, the shelf, Why and Measured, Save as, the file, the `a` pop-over. Fit and the
  specimen stay too, each becoming a page.
- **It needs one thing the window does not have yet: a kit's panel in the Side.** The rulings of 8 December allow
  one only for a kit that needs it, and Look is the first that does. The panel goes through the Side's one
  owner, the same mechanism the explorer's glance (F36) needs this week to borrow the Side and give it back.
- **Five pieces** (section 7). Two change nothing the reader sees (the session, the painter's preview). One is
  the Side's panel. One is the kit. The last turns the specimen and Fit into pages.
- **Seven decisions** in section 8, each with a recommended answer.

## 1. Today

The Studio is a modal `<dialog>` over the whole window. Shift+A opens it, as do the `a` pop-over's "Open the
Studio" and Look on the rail (Mod+Alt+T). Its parts:

- **A bar:** This document or Specimen, Day or Night, Narrow, Column or Wide, Compare, Fit…, Done.
- **A shelf** of looks on the left.
- **A stage:** a canvas, drawn by the Studio, at the width the bar asks for (520 px, the pane's own, or
  1,600 px).
- **Why and Measured** on the right.
- **A dock** of seven tabs under it: Tone, Colours, Type, Page, Code, Adapts, File.

It is 22 files and about 3,700 lines in `apps/desktop/src/studio/`, with four browser test files.

![Today's Studio opened over indexer.rs: the canvas shows the essay On margins, a specimen, because the file is not Markdown](today.png)

What it can't do, all of it because it is a dialog with a canvas of its own:

- **It shows your document only if it is Markdown**, and only its first 60,000 characters (`proseSource` in
  `studio.ts`). Anything else gets an essay, "On margins (a specimen)", as in the picture over `indexer.rs`.
  Code, a log, a table: you tune a look without seeing the page you are tuning it for.
- **Even then it is not your page.** The canvas is set by the Studio, not by the viewer that renders the file.
  It is the same text, not the same page: no outline, no marks, none of the viewer's own furniture.
- **Its widths are guesses.** Narrow is 520 px and Wide 1,600 px. The pane you read in has its own width, and
  the rules that act on width (the narrow rule) are seen only on a simulated canvas.
- **It covers the window.** You cannot read on while you tune, open the Outline, or see the window's chrome
  take the look.

The kits design of 4 December called the Studio "the proof": the one feature that uses all five places at
once, with a private copy of four of them inside one dialog (a shelf for a drawer, a stage for a page, a why
column for a side, a dock for a foot). That design's plan said it should move "last, or not at all", and the
8 December idea pass kept it as it is. This request moves it. Most of what it copied now exists in the window:
the Drawer's panels, pages with a tab and Back, the Foot. What does not yet is a kit's panel in the Side
(section 7).

## 2. The kit

![The kit open over on-the-measure.md: the looks in the Drawer, the dials in the Side, and the essay on the Page in Book, which the reading rule gives it while the window wears Ink](kit.png)

| Place | Holds | Notes |
| --- | --- | --- |
| Rail | Look's button, at the foot, as today | Mod+Alt+T |
| Drawer | **Looks**: the shelf as a list, then *Try it on* | 316 px, as every panel |
| Page | the document you have open, of any kind; or the specimen, or Fit | the preview |
| Side | **Dials**: whose look, Day or Night, Before, Revert; Why and Measured; the seven sections as rows | 340 px; its edge can be dragged |
| Foot | nothing | the Foot holds what a page shows one at a time (ruled 8 December); a dock does not belong there |

### Looks, in the Drawer

- **The head** says what the window wears and, when a rule gives this page another look, which: "Ink on the
  window · Book on this page".
- **The rows** are today's shelf. They are grouped as today (Yours, Dark, Light), and each row is drawn in its
  own look: its ground, ink, heading face and accent. "Worn" marks the window's look; "this page" marks the
  Page's when a rule makes it differ.
- **Rest on a row** for 120 ms, or move the cursor to it, and the Page previews it. Leave the list or press Esc,
  and the Page comes back. `l` or a click wears the look. Enter opens the row's verbs, as in every panel (Wear,
  Save as new, Copy its file, and Remove for one of yours).
- **`n` saves the look the Page wears**, with your changes, as a theme of your own (today's Save as).
- **Try it on** lists the documents open in tabs (a click puts that tab on the Page, so you can try the look on
  your code), then *The specimen* and *Fit*, both pages.

### Dials, in the Side

- **The head** names the look the Page wears and whose it is: "on the window and this page", or "on this page,
  by a rule". Under it sit Day | Night, Before and Revert.
- **Why and Measured** come next, as today's right-hand column. Each line of Why carries its rule's switch.
  Measured gives size, line, face, contrast, faintest and *This pane*: the pane's real width.
- **The seven sections are rows:** Tone, Colours, Type, Page, Code, Adapts, File. A shut row says in one line
  where it stands: "Palatino · 21 px · 1.46 · 400", "60 characters · indented · justified · old-style figures".
  One row opens at a time. Its body is today's tab laid out for 340 px: the faces as a list, not a grid, and the
  tone pad beside its tones.
- **A rule that overrides a dial says so in the section.** On code, Type reads: "This page is set in JetBrains
  Mono by the kinds rule; the face chosen here is the look's own, for prose."

### The Page

- **The open document, through its own viewer:** Markdown, code, a log, data. The kinds rule, the folder rules
  and the narrow rule act on it as they will when Look is closed, because they are the same rules.
- **The measure has an edge on the Page itself:** a dashed line at the end of the column, with a grip. Dragging
  it sets the measure. It is drawn only while Look is open.
- **A line in the pane's head says when the Page shows something other than what is worn:** "Seeing Ember ·
  l wears it · Esc", "Before: as Look found it", "Seen by day · Esc".
- **The specimen and Fit are pages of the app's own.** The specimen is `marxy:specimen`, every kind of text in
  the window's look. Fit is `marxy:fit:<path>`, for the document it was opened from. Each has a tab and Back,
  and the dials change them as they change any page. Fit tunes the look its document wears.
- **A page a look does not set** (a picture, a PDF's paper) keeps its own: the dials then change the window's
  look and say so.

![Resting on Ember: the Page shows it, the window and the Dials stay as they are](preview.png)

## 3. Trying, wearing, changing

| Act | What it changes | Written |
| --- | --- | --- |
| Rest on a look, or ↑ ↓ to it | the Page only | no |
| `l`, a click, or Enter's Wear | the window, and every page no rule gives another look | yes, as today |
| A dial | the look the Page wears, wherever it is worn, live | yes, 250 ms after the last move, as today |
| Day or Night | the whole window, seen in the other scheme | no: a view, until Esc or Look closes |
| Before (`b` or the button, held) | the Page, as Look found it | no |
| Revert | the looks as they were when Look opened; a theme saved stays saved | yes |

Why it is this way:

- **The preview is the Page's alone.** The window's chrome keeps the look worn, so what is tried and what is
  worn never blur. Moving down the list is cheap, and nothing is written until you wear.
- **A look tried is seen as it is known:** Paper as paper, Ember as ember, whatever the hour. Today's shelf does
  the same when a look is chosen.
- **The dials change the look the Page wears, not the window's.** On an essay in `reading/` that is Book, by the
  reading rule. On `indexer.rs` it is the window's Ink. The head says which, and Why says why. This is the
  Studio's rule for its canvas, carried over to the real page.
- **Day and Night is a view**, so you can see a look's other half without changing how night is decided. How
  night is decided (system, clock, day, night) stays in Adapts, where it is written.
- **Before replaces Compare.** The seam showed two leaves of the canvas side by side. On the real page, holding
  a key is the plain way to see it as it was: the same words, the same place, flipped while held.
- **The first change turns looks on**, as the Studio's does (looks are off until `look.toml` exists). In the
  kit it says so, once: "Looks are on: your changes are kept in look.toml". Today it happens without a
  word (tracker B52).

A look tuned on a page that a rule gives has to stay on that page. Save as new, and Fit's keep, take the look
the Page wears. When a rule gave it, the rule is pointed at the new theme ("Files in reading/ use Harbour") and
the window keeps what it wears. Today the window takes the new theme, and the page goes back to the rule's look
without the changes. In the kit that would be plain to see, because the page is the canvas. Decision 6.

## 4. The Studio, part by part

| The Studio today | In the kit |
| --- | --- |
| the dialog, its bar and Done | gone: Look closes as kits close (its rail button, Mod+Alt+T, Esc in the Dials) |
| This document or Specimen | gone: the Page is the document; the specimen is a page, from *Try it on* |
| the shelf | the Looks panel, in the Drawer |
| the stage, its canvas | the Page |
| Why and Measured | the top of the Dials |
| the dock's seven tabs | the Dials' seven rows |
| Day or Night | the same switch, in the Dials' head, as a view |
| Narrow, Column, Wide | gone: drag the Side's edge, and Why says when the narrow rule acts, with its switch |
| Compare, the seam | Before, held |
| Fit…, a sheet over the stage | Fit, a page for the open document; its seven questions and keys as today |
| Save as | `n` in the Looks panel, or a row's verbs |
| the status line | Marxy's own notices |
| the `a` pop-over | stays; its "Open the Studio" becomes "Open Look" |
| Shift+A | opens Look |

Where the code goes:

| Today | Goes to |
| --- | --- |
| `studio.ts` (667 lines) | the dialog, bar, stage and dock go; its state (the store as found, the live tweaks and their commit, the first change, the look the dials change) becomes `look/session.ts` |
| `shelf.ts` | the Looks panel |
| `tab-*.ts` and their sheets | the bodies of the Dials' rows, laid out for 340 px |
| `galley.ts`, `specimens.ts` | the specimen page |
| `fit.ts` | the Fit page |
| `compare.ts` | goes; Before replaces it |
| `dials.ts`, `context.ts` | kept: the shared dials, and the session's interface |

## 5. When the window is tight or the Side is taken

- **Look keeps the Side while another panel takes the Drawer.** Open the Outline and keep tuning. Look on the
  rail brings the looks back to the Drawer; pressed again, it closes Look.
- **A document beside stands behind the Dials and comes back.** The Dials' head says so: "In front of
  indexer.rs, which comes back when Look leaves the Side". This is the Side's rule from the kits design (one
  holder; what you put there comes back; Esc gives it back; the head says what and whose) applied to a panel.
- **The Page keeps the centre's floor**, 520 px (`CENTRE_MIN.one` in `frame/state.ts`). When the Drawer and the
  Side cannot both stand beside it, below about 1,220 px, the looks fold into the top of the Side and the Drawer
  is free. Another panel asked for then lies over the Page, as the Drawer does in a narrow window today.
- **Below 900 px** (`NARROW_W`), the Side lies over the Page, as the Drawer does, with Fold to put it away and a
  tab on the edge to bring it back.
- **The Side's edge can be dragged**, from 300 to 560 px. This is how you see the page narrower now that the
  simulator is gone: the Page is the real pane. At 540 px the narrow rule tightens the type and stops
  justifying, and Why says "Tightened for a 540 px pane", with its switch.

![The Side dragged wider: the Page is 540 px, the narrow rule acts, and Why says so](narrow.png)

## 6. Keys

| Where | Key | Does |
| --- | --- | --- |
| anywhere | Mod+Alt+T, Shift+A | open Look; Mod+Alt+T again closes it |
| anywhere | `a` | the pop-over, as today; its button opens Look |
| anywhere | Tab | hands the keys to a panel and back, as with every panel: with Look open, Page, Looks, Dials, Page |
| Looks | ↑ ↓, `j` `k`, Home, End | move; the Page previews the look under the cursor |
| Looks | `l`, a click | wear it |
| Looks | Enter | the row's verbs: Wear, Save as new, Copy its file, Remove (yours) |
| Looks | `n` | save the look the Page wears as a theme of your own |
| Looks | Esc | end a preview; then the keys go back to the Page |
| both panels | `b` held, or Before held | the Page as Look found it |
| Dials | ↑ ↓, Enter or `l` | move between the rows; open one |
| Dials | Esc | end a preview or a view; then Look leaves the Side |
| Fit | 1, 2, Space, Backspace, Enter, Esc | as today: the first, the second, about the same, back, keep, leave |

Before is on `b`, not Space. In a panel Space ticks, as everywhere in Marxy, and the Dials hold switches.
Lightroom's key for before, `\`, is Marxy's "open beside". Inside Look's panels `n` and `b` are the
panel's own keys, shown in its foot, as every panel's single-letter verbs are.

## 7. What it would take

Each piece stands alone and leaves the app whole. Sizes are guesses: S is less than a night's piece, M a
night's piece, L more.

| # | Piece | What | The reader sees | Size | After |
| --- | --- | --- | --- | --- | --- |
| 1 | `look-session` | The Studio's state out of `studio.ts` into `look/session.ts`: the store as Look found it, the live tweaks and their 250 ms commit, the first change and its notice, the look the dials change (the focused page's, by its rules), Revert. The Studio runs on it unchanged. A structure change, in its own pull request | the notice when looks turn on | M | |
| 2 | `look-preview` | The painter (`look/paint.ts`) takes a preview for a pane (another look, or the store as it was, for Before) and a scheme view for the whole window, paints them, and writes nothing | nothing yet | S | 1 |
| 3 | `side-panel` | A kit's panel in the Side: `KitDef.side`, drawn in the Side's column in front of a document beside, which comes back when the panel leaves; its edge dragged and kept; Esc gives the Side back; `pane/narrow.ts` and the drawer's placement count it. It is the kits plan's piece 8, *The Side: a panel*, and goes through the Side's one owner (its piece 4), which this piece builds if the explorer's glance has not | nothing yet | M to L | F36 |
| 4 | `look-kit` | The Looks panel, the Dials panel, the line in the pane's head, the measure's edge on the page (a module of its own, not grown into `createRenderedView`), Before, Revert, and a rule pointed at a theme saved from its page. The dialog, bar, canvas, simulator and seam go. Look's row in the kits registry gains its side panel, `a`'s button says Open Look, and the docs that name the Studio follow: seven in `docs/`, the README and AGENTS.md. The four Studio test files become the kit's | Look is a kit | L | 2, 3 |
| 5 | `look-pages` | The specimen and Fit as pages of the app's own (`viewers/app-pages.ts`), reached from *Try it on*; Fit reads the document it was opened from when it is prose, else the essay as today | the specimen and Fit have tabs and Back | M | 4 |

Notes on cost:

- **A preview must not cost a big file anything.** A preview repaints the Page's tokens. A look with another
  face or size also lays the page out again. On a 1 to 5 MB file that work must stay bounded by the screen (the
  big-files rule). Piece 4 measures it on the big-file fixtures before it lands. If it is not bounded, the
  preview shows the colours at once and the type when the rest settles.
- **Piece 3 is the one that touches the frame.** It is the panel the kits design allowed and no kit has used.
  The explorer's glance borrows the Side with the same promise to give it back. Built twice, it would be two
  owners of one concern, so it waits for F36 and reuses what F36 builds, or builds the owner first.
- **A panel of cards once stood at the right edge and was retired**, before this repository's history
  began, so why is not known. The kits report asked that a panel in the Side be decided knowing that
  reason. The Dials are not a standing panel: they are there only while Look is open, a tool opened to tune
  and closed after, and whatever held the Side comes back when they go.
- **The panels are given the session and the painter**, never the app handle: the kits' rule for what a kit
  reaches.

## 8. Decisions for the owner

Ruled on 12 December 2026: the owner approved the design with every recommended answer (R26). The
pieces are F47 to F51 in the tracker.

- [x] **Arrangement.** The looks in the Drawer and the dials in the Side (recommended); or the other way round
      (`swap.png`, and *Dials left, looks right* in the prototype). Recommended because it is how Lightroom's
      Develop is laid out (presets on the left, adjustments on the right, the photograph between them), and the
      Side then reads as the page's inspector, beside what it changes.
- [x] **Before.** Held, on `b` or its button, in place of the Compare seam (recommended); or keep the seam as
      well, as a mode of the Page.
- [x] **The width simulator.** Retire Narrow, Column and Wide. The real pane decides, the Side's edge narrows
      it, and Why says when the narrow rule acts (recommended). Or keep the three as a view in the Dials' head.
- [x] **Day and Night.** A view of the whole window that writes nothing (recommended); or of the Page only.
- [x] **The name.** The kit is Look, and "the Studio" leaves the app and the docs (recommended); or "the Studio"
      stays, as the name of the Dials.
- [x] **A look saved from a page a rule gives.** The rule is pointed at the new theme and the window keeps what
      it wears (recommended); or as today, where the window wears the new theme and the page goes back to the
      rule's look.
- [x] **When.** After this week's explorer queue, in the plan of 18 December: 1 and 2 first, 3 once F36 has
      landed, then 4 and 5 (recommended). Or 1 and 2 now, since they change nothing the reader sees. Or not yet.

![Arrangement B: the dials in the Drawer, the looks in the Side](swap.png)

## 9. What this report did not do

- **No code changed** and nothing was measured. The sizes in section 7 are guesses.
- **The prototype is a drawing, not Marxy's code.** Its window is laid out to Marxy's numbers (a 44 px rail, a
  316 px drawer, the frame's floors), and its looks, rules and dials are Marxy's engine, bundled from
  `packages/theme`. Its pages are drawn by the prototype, not by Marxy's viewers.
- **Some parts are shortened.** Fit asks three of today's seven questions. Colours shows the solved colours but
  sets no pins. Adapts has the switches but not the rule builder. Enter's verbs are not drawn: Enter wears, as
  the first verb would.
- **The cost of a preview on a big file**, in a real window, was not tried (section 7).
- **The `a` pop-over** is described, not drawn: it does not change, beyond its button's name.
- **Why the panel of cards was retired** is still not known (section 7).
- **The pictures were reduced to 256 colours** to keep this folder small, so the tone pad and the accent bar
  show bands; `check.mjs --pictures` writes the six of the prototype again at full colour.

Seen on the way, not changed:

- **The kinds rule's line on a source file reads "it is a code"** (`packages/theme/src/look.ts`, the line that
  writes `a ${kind}`).

![indexer.rs on the Page: the kinds rule sets it in JetBrains Mono, and Type says so](code.png)

![Fit as a page, for on-the-measure.md: two settings of the reader's own passage, and the Dials on Book, the look it tunes](fit.png)

## The prototype

`node work/reports/2026-12-12-look-kit/build.mjs`, then open `work/shots/look-kit/prototype.html`: a drawn
Marxy window, with the drawing's controls above it.

| Try | What it shows |
| --- | --- |
| rest on a look, or ↑ ↓ in the list | the Page previews it; the window and the Dials stay |
| `l`, or a click on a row | the window wears it; a page a rule gives keeps its own |
| a dial, the tone pad, a face | the Page changes at once; Revert offers itself |
| the dashed edge on the Page | the measure, set where it is seen |
| hold `b`, or hold Before | the Page as Look found it |
| Day, Night | the whole window seen in the other scheme, nothing written |
| the tabs, or *Try it on* | code and a log under the kinds rule; the specimen and Fit as pages |
| `n` | a theme of your own; on the essay, the reading rule follows it |
| Outline on the rail, then Look again, then again | Look keeps the Side; the looks come back; Look closes |
| Beside: a document | the Dials stand in front of it, and closing Look brings it back |
| Window: 1180, 860 | the looks fold into the Side; the Side lies over the Page, with Fold |
| the Side's left edge, dragged | the real way to see a narrower page: the narrow rule, in Why |
| Arrangement | the dials left and the looks right, for decision 1 |
| Places | the four places the kit takes, named on the window |

`node work/reports/2026-12-12-look-kit/check.mjs` builds it and clicks through all of it in headless Edge, then
checks what the window says: 96 checks, among them that the page asks nothing of the network and logs no
error. `--pictures` takes this report's pictures.
