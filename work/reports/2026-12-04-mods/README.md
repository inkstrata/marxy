# Mods: one shape for Marxy's features, and names for the places they take

Written 2026-12-04 on Osiris, from `main` at `eebbaf6c`. A design, not a change: nothing in `apps/`,
`packages/` or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request.
`prototype.html` is the idea to click through (open it in any browser; it is one file and loads nothing),
and `check.mjs` clicks through it and checks what it says. The four pictures are of the prototype.
`today.mjs` is the `shots` scenario that pictured today's window state by state for section 1, and
`page.mjs` builds this report as one HTML page with the prototype in it. `PLAN.md` is the plan to build
it, written the same evening when the owner asked for the build; it keeps the build's progress.

> **Ruled on 2026-12-08.** The owner took the recommended answer to each decision in section 11 but one: the
> name. "Rulings: all recommended except we are renaming mods to kits." The thing this report calls a *mod* is a
> **kit**: the code's `mods/` becomes `kits/` in pull request 886, and the reader will meet the word as *kit*.
> The same ruling took the idea pass's amendments (`../2026-12-08-mods-next/`, pull request 881): an optional kit
> is switched in `proposals`, `[strip]` is retired, and the Foot holds only what a page shows one at a time. Its
> first new kit is Notes. The text below is kept as it was written, with *mod* for *kit*.

## Bottom line

- **The idea holds, and most of it is already true.** Every feature Marxy has is a named thing that takes
  part of the window. Today it is built eight different ways, chosen by which part it takes (section 1).
  One shape covers all eight.
- **A mod is a named part of Marxy that brings a rail button, panels, pages and a strip, and adds
  commands.** The window has five places for them: the **Rail** (its button), the **Drawer** (one panel),
  the **Page** (one page), the **Side** (one page or one panel, beside the Page) and the **Foot** (one
  strip, under a page). Four are yours; the Foot is the "or more", and three features already build one.
- **The Studio is the proof.** It is the one feature that uses all five places at once, and it built a
  private copy of each: a shelf (a drawer), a stage (a page), a why (a side) and a dock (a foot), inside
  one dialog over the window.
- **Names.** Keep *Rail* and *Drawer*. Call the main place the *Page* and the right one the *Side*: both
  are words the app and its docs already use ("the page", "Open beside"). *Mod* works for the thing itself,
  with one cost to accept: `Mod` is also the docs' name for the Ctrl or Cmd key. Section 3 has the
  alternatives.
- **Places hold one thing at a time; lists are shared.** A mod *takes* a place and *adds to* lists: the
  Line, keys, the head's tools, the spine's marks, notices, verbs, menus, Settings. That split is what
  keeps two mods from fighting, and it is the rest of the "or more".
- **File kinds: yes for the places, no for the registry.** A kind already takes the Page and feeds the
  panels; `PaneViewer` is that contract in all but name. But a kind is summoned by the file, there is one
  per page, and nobody orders kinds in a rail. Give kinds the same Side and Foot as everything else, and
  keep the kind registry as it is (section 6).
- **Pages that are not documents should become real pages.** The folder page, the Tray and the Reply page
  are overlays with no tab, no Back and no way to sit beside a document. As pages of a mod they get all
  three, and "a file explorer in the main pane with the document beside it" falls out.
- **User-configured mods, briefly:** ordering, hiding and switching mods is cheap and comes with the
  registry. Mods made in `config.toml` from existing pieces could follow. Mods as code from outside should
  not (section 8).
- **It can be built in stages**, the first of which changes nothing the reader sees: fold the tables
  behind the rail into one registry (section 10). Seven decisions are yours (section 11).

## 1. Today: eight ways to take part of the window

Taken from the code at `eebbaf6c` and from 35 pictures of the running app (`today.mjs`).

| # | Way | Used by | Where it shows | Code |
| --- | --- | --- | --- | --- |
| 1 | Panel | Places, Metadata, Outline, Links, Search, Transforms, Export, Versions | a rail button and the drawer | `PanelDef` in `left/types.ts`; four tables in `left/registry.ts`; `LEFT_PANELS` in core's `layout/frame-storage.ts` |
| 2 | Drawer branch | Settings (a button at the rail's foot), Clip (no button) | the drawer | `BranchModule`, `hostExtra` in `left/host-branch.ts` |
| 3 | Dialog over the window | the Studio (Look, at the rail's foot) | everything: its own top bar, shelf, stage, why and dock | `studio/studio.ts` |
| 4 | App page | folder page, Tray, Reply page, hue test | laid over the page area; no tab; one at a time; Esc leaves | `openAppPage` in `frame/app-page.ts` |
| 5 | Scratch page beside | Changes page, Compare page | a tab in the other pane, with a bar of buttons | `openScratch(..., { beside })` in `pane/pane-set.ts` |
| 6 | Sheet | a transform's before and after; Replace in Source | a modal dialog | `transform/sheet.ts`, `source/replace-sheet.ts` |
| 7 | Bundled document | About, the empty state's passages | an ordinary page at a `marxy:` path | `commonplace/`, `save.ts` |
| 8 | Inside a kind's own page | the archive's list with an entry read beside it; SQLite's row of tables; the image viewer's Strip; the bars the PDF and image viewers draw over their pages | inside the page that kind draws | `viewers/archive.ts`, `sqlite.ts`, `image.ts`, `pdf.ts` |

What the eight have in common, and what they do not:

- **The rail is hard-coded.** Its order is `RAIL_GROUPS`, its keys are `Alt+1` to `Alt+8` by position in
  `LEFT_PANELS`, and Look, Settings and Clip are special cases beside the eight. A ninth panel means
  editing core's tuple and six tables in three files; the panels' names alone are written out twice
  (`left/registry.ts` and `line/scopes.ts`).
- **"Beside" has four owners.** The reader's split, Read beside Source, the scratch pages of way 5 and
  the transform sheet's "Before and After side by side" each decide alone what stands next to the page.
  The archive adds a fifth inside its own page.
- **The right edge once had a panel.** A panel of cards stood there and was retired; its cards went to
  Metadata, Outline and Links (`CARD_PANEL`). The frame still writes `--marxy-frame-right` as `0px`, and
  the app page's first comment still says it lies "between the drawer and the panel".
- **Two things are called an app page.** The docs' tab rules mean pages at `marxy:` paths (way 7); the code
  means the overlay (way 4).
- **A feature's place has moved before, and each move was a rewrite.** The cards went from the right to
  the drawer. Settings was a page in an earlier Marxy (`15405a60`) and is a drawer branch now.

## 2. The model

### What a mod is

A mod is a named part of Marxy. It may have a button in the rail. It brings up to three kinds of thing,
and each kind has a home:

| It brings | What that is | Its home | Today's nearest shape |
| --- | --- | --- | --- |
| a **panel** | a narrow column of rows with a cursor and verbs | the Drawer, or the Side | `PanelDef` |
| a **page** | a full reading column: a document, or a page of the mod's own | the Page, or the Side | a document in a pane; `AppPage`; a scratch page |
| a **strip** | one row of siblings or dials | the Foot | SQLite's tables, the image strip, the Studio's dock |

It also adds to shared lists (below). Its manifest is data, read at startup; its code loads when it is
first shown, as a panel's does now.

### The five places

```
┌──────────────────────────────── tab row ────────────────────────────────┐
│ R │ Drawer         │ head                      │ head                    │
│ a │                │                           │                         │
│ i │ one panel      │ Page                      │ Side                    │
│ l │                │ one page                  │ one page, or one panel  │
│   │                │                           │                         │
│   │ verb bar       │ Foot: one strip           │                         │
└───┴────────────────┴───────────────────────────┴─────────────────────────┘
```

| Place | Holds | One at a time? | When the window is narrow |
| --- | --- | --- | --- |
| **Rail** | one button for each mod that wants one | no: it is a list | stays (44 px) |
| **Drawer** | one panel | yes | lies over the page instead of docking (today's rule: under 900 px, or when the panes would fall under 520 or 960 px) |
| **Page** | one page: a document read by its kind, or a mod's page | yes, per pane | stays |
| **Side** | one page or one panel | yes | a second pane needs 45 characters in both columns (today's rule); a side that does not fit lies over, as the drawer does (new) |
| **Foot** | one strip, under the page it belongs to | yes, per page | scrolls sideways |

The Page and the Side are today's two panes. What is new is that the Side has a rule (section 4), that a
panel may stand in it, and that the Foot is a place a mod or a kind asks for instead of building.

The prototype with Look summoned, the one mod that takes all five: its button in the Rail, its looks in the
Drawer, its specimen on the Page, Why in the Side and its dials in the Foot.

![The prototype's window with Look holding all five places, each place named by a tag](look.png)

### Three ways to be summoned

| Summoned by | What | How many at once | Lives as long as | Today |
| --- | --- | --- | --- | --- |
| **the reader** (a rail button, a key, the Line) | window mods | one per place | the window | the eight panels, Look, Settings, Clip, Tray, Reply, Changes, Compare, the folder page |
| **the file** (its bytes and its name) | kinds | one per page | the tab | the 13 viewers and their readings |
| **a setting** | aids | all that are on | the session | the 11 proposals (minimap, glance, pairs and the rest) |

One vocabulary for the places serves all three. Their registries stay apart, because the three questions
"what did the reader ask for", "what is this file" and "what is switched on" are answered in different
places for different reasons (section 6).

### The lists a mod adds to

Places hold one thing. Lists hold everyone's. A mod adds rows to lists and never takes one over.

| List | A mod adds | Exists today as |
| --- | --- | --- |
| Rail | its button, a badge | `RAIL_GROUPS`, `PanelDef.badge` |
| Line | commands, a scope | `Command`, `PanelDef.commands`; the `~` scope |
| Keys | chords on its commands | `key` on a `Command`; `Alt+N` by rail position |
| Head | crumbs, chips, tools, a line of words | `chain()`, `headSay()`, `[strip]` |
| Spine | marks | find hits, unsaved changes, notes |
| Verbs | what can be done to the row or part under the cursor | the verb bar, `Verb` |
| Notices | messages | `notices/` |
| Menus | rows in the tab menu and the app menu | `menu/` |
| Settings | rows, and keys in `config.toml` | the settings schema in `packages/theme` |
| Feeds | what it offers other mods: outline rows, facts, export forms, find, parts | the optional methods of `PaneViewer` |

The last row matters most. A kind does not draw the Outline; it *feeds* it (`outline()`), and Metadata
(`cards()`, `passing()`), Export (`exports()`), Find (`find()`) and the crumbs (`chain()`). A mod's page
can feed the same lists: a folder page could offer its groups to the Outline and its rows to Find.

## 3. Names

### The thing itself

| Word | For | Against | Verdict |
| --- | --- | --- | --- |
| **mod** | Short. Reads as module, and as mode: Emacs's major and minor modes are this same idea. Your word. | `Mod` is the docs' name for the Ctrl or Cmd key: 33 times in `using-marxy.md`, 62 in `keys.md`, 95 chord strings in the source, where `mods` is already the local name for a chord's modifier keys (`palette/commands.ts`, `source/structure.ts`). The window never prints it (`keyLabel` shows Ctrl or ⌘), so the clash is in docs, config and code only. To people who know games it says add-on. | **Recommended.** Lowercase, like panel and kind. Docs keep `Mod+X` in code type. Define it once as a part of Marxy, not an addition to it. |
| **kit** | The set of things kept together for one job, which is what the manifest lists. Clean in code and docs. | "The Outline kit" is forced. Reads like an SDK. | Runner-up, if the key clash bothers you. |
| module | Lightroom's word for exactly this. | The docs' own word for a source file (the "Module" column in `using-marxy.md`). | No. |
| desk, room, bench | Fit a mod that is an activity (Git, Backup). | They are words for a space, and the places are the space. Outline is not a desk. | No. |
| panel | Today's word for the eight. | A panel is one thing a mod brings. | Keep it for that. |
| tool | Plain. | Already the tools a kind shows in the head (`[strip]`). | No. |
| plugin, extension | | Promise code from outside (section 8). | No. |

The reader meets the word in two spots only: one heading in Settings and one key in `config.toml`.
Everywhere else it is your word and the code's.

### The places

| Place | Recommended | Why | Others weighed |
| --- | --- | --- | --- |
| the icons at the left | **Rail** | In use. | |
| the column beside it | **Drawer** | In use, in the docs and the code (`DRAWER_W`, docked, over, closed), and it says what the thing does. | Sidebar: every other app's word, and it would clash with Side. |
| the main pane | **Page** | The docs already say "the page" for it, the kind registry calls a viewer "a page of the app's own", and the docs have a section "Pages that are not documents". | Stage (the Studio's own word for its middle). Centre (the frame's: `CENTRE_MIN`). Main. |
| the right pane | **Side** | "Beside" is already the verb everywhere: Open beside, `O`, Read beside Source, `{ beside }`. The Side is where beside puts things. | Facing (a facing page: Read beside Source is a facing-page edition). Wing. Second. |
| the band under a page | **Foot** | The code and docs already say foot for the bottom of the rail, the drawer and a pane; a pane has a head. | Dock (the Studio's word, but docked is the drawer's state). Strip (better kept for what goes in it). |

Three words for what goes in them, all in use already: **panel**, **page**, **strip**. One clash to settle:
the image viewer's "Strip" chip means the row of pictures at the foot, and `[strip]` in `config.toml` means
the tools a kind shows in the head. If the Foot is adopted, the head's table wants another name (`[tools]`).

## 4. The Side

The Side holds one thing, and how it got there gives it one of four relations to the Page.

| Relation | What is in the Side | Today | It leaves when |
| --- | --- | --- | --- |
| **apart** | another document the reader put there | Open beside, `O`, Ctrl+click on a tab, Split | the reader closes it |
| **the same** | the Page's document again: its Source, or more of it | Read beside Source (Mod+2) | the Page's document leaves, or the reader closes it |
| **made from it** | a page worked out from the Page: its changes, a comparison, a transform's result, an archive's entry | Changes page, Compare page; the transform sheet and the archive do this privately | the Page's document leaves, or the thing is saved, applied or discarded |
| **about it** | a panel of facts or controls | the retired panel of cards; the Studio's why, privately | the mod that put it there is dismissed |

Who holds it:

1. One holder at a time.
2. What the reader put there is never thrown away. A mod's side stands in front of it, and it comes back
   when the mod's side closes. This is nearly today's behaviour: a scratch page is a tab in the other
   pane, and Pairs already "remembers what you had open beside".
3. Between mods, the last one summoned holds it; closing it gives the Side back to the one before.
4. A kind's own side (an archive's entry) ranks below a mod the reader summoned.
5. Its head says what it is and whose: "Changes to plan.md", "After: Sort lines", "Source".
6. Esc in the Side gives it back.

Changes standing in front of what the reader had beside the page. `on-the-measure.md` keeps its tab and
comes back on Esc.

![The prototype's window: a document on the Page, and its Changes in the Side marked "made from it"](side.png)

One owner for this replaces the four of section 1. It is also where "mutated into the second" lives: a
transform's result is a page made from the Page, standing in the Side with Apply and Discard in its head,
instead of a modal sheet that covers both.

## 5. Every feature as a mod

R rail button, D drawer, P page, S side, F foot. A dot is a place the feature takes today; a ring is a
place it would take under the model. "Works on" is what the mod is about; a panel says it in grey in its
head (`PanelDef.subject`).

| Mod | Summoned by | R | D | P | S | F | Works on | Changes under the model |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Places | Alt+1 | ● | ● | ● | | | folders and repositories | the folder page becomes a real page: a tab, Back, and files opened beside it |
| Metadata | Alt+2 | ● | ● | | ○ | | the Page's document | may stand in the Side while another panel has the Drawer |
| Outline | Alt+3 | ● | ● | | | | the Page's document | none |
| Links | Alt+4 | ● | ● | | | | the Page's document | none |
| Search | Alt+5 | ● | ● | | | | this file, its folder or every place | none |
| Transforms | Alt+6 | ● | ● | | ○ | | the selection or the file | the result stands in the Side instead of a sheet |
| Export | Alt+7 | ● | ● | | | | this file, the selection, ticked files, the tray | none |
| Versions | Alt+8 | ● | ● | | ● | | the file's unsaved changes and earlier copies | Compare goes through the Side's rule |
| Look (the Studio) | Mod+Alt+T, `A` | ● | ● | ● | ● | ● | the window's look | none soon: all five are its own copies inside a dialog, and it is the reference (section 10) |
| Settings | Mod+, | ● | ● | | | | `config.toml` | could be a page with its sections in the Drawer |
| Clip | Mod+Alt+C | | ● | | | | the selection or the file | none |
| Changes | Shift+R | | | | ● | | the Page's unsaved changes | goes through the Side's rule |
| Compare | `~`, the tab menu | | | | ● | | two files, or a file and a copy | goes through the Side's rule |
| Tray | Shift+T | | | ● | | | what `y` collected | a real page |
| Reply | Shift+Y | | | ● | | | a file's margin notes | a real page |
| Hue test | the Line | | | ● | | | the screen | a real page |
| *Git* (new) | a rail button, off until switched on | ○ | ○ | ○ | ○ | | the repository a place is in | section 7 |
| *Backup* (new) | the Line, a verb on a place | | | ○ | ○ | | the places | section 7 |

Kinds, by the same marks. Every kind takes the Page; the table lists the ones that take more.

| Kind | P | S | F | Feeds | Changes under the model |
| --- | --- | --- | --- | --- | --- |
| Markdown, code, data, logs and the other text readings | ● | ● | | Outline, Metadata, Links, Export, Find, crumbs | Source beside Read goes through the Side's rule |
| Archive | ● | ○ | | Outline (its parts), Metadata, Find, Export | the entry it reads beside its list moves from inside its page to the Side |
| SQLite | ● | | ● | Outline (rows and cells), Metadata, Export | its row of tables is a strip in the Foot |
| Image | ● | | ● | Outline (its parts), Metadata, Export | its Strip of the folder's pictures is a strip in the Foot |
| PDF | ● | ○ | | Outline (pages, their thumbnails, its own outline), Metadata, Find, Export | two pages across is the Side showing the same document |
| Mail | ● | ○ | | Outline (its parts), Metadata, Export | an attachment read beside the message |
| Sheet, book, office, font, media, card, HTML | ● | | | by kind | none |

## 6. Are file kinds mods?

Your question: "even our filetype custom handling are mods in this way to some extent - they operate on
the files to produce a view that takes charge of main and right panes".

**What is true in it.** A kind's viewer takes the Page (`show(mode, host)`), and through one interface it
adds to every list a mod adds to: `cards` and `passing` to Metadata, `outline` and `parts` to Outline,
`find` to Find, `exports` to Export, `chain` to the crumbs, `headSay` to the head, `key` to the keys.
Eleven of the thirteen viewers are, in the registry's own words, "a page of the app's own". `PaneViewer`
is a mod's contract with one gap: it has no way to ask for the Side or the Foot. So the kinds that want
them build their own inside the page: the archive reads an entry beside its list, SQLite draws a row of
tables under its grid, the image viewer draws its Strip. Those are the same places, made privately.

**What is different.**

| | A window mod | A kind |
| --- | --- | --- |
| Summoned by | the reader | the file: detection, `[[kind]]` rules, the Read-as ladder |
| How many | one per place, in the window | one per page, in every tab |
| Lives | as long as the window | as long as the tab |
| Depends on | the page's kind, through its feeds | nothing above it |
| Made of | chrome in `apps/desktop` | a row in core (`FileType`: no DOM) and a viewer in `apps/desktop` |
| Trust | the app's own rows | untrusted bytes: budgets, the sanitiser |
| The reader changes it by | ordering the rail, switching it off | reading the file as something else |

**Verdict.** A kind is a mod in what it takes and what it adds. It is not one in how it is summoned, how
many there are, or who owns it. So:

- **Share the places.** Give `PaneViewer` the same way to ask for the Side and the Foot that a window mod
  has. The archive's entry, SQLite's tables and the image strip then follow one rule for width, keys and
  who wins.
- **Keep the registries apart.** The kind registry stays in core, chosen by the file. Putting kinds in
  the rail's registry would pull DOM-side data into core or detection out of it, and both break the
  boundary rule.
- **Keep the direction.** Mods read from the page's kind through its feeds. A kind never reads from a mod.
- **Do not show them in one list.** Eight panels, thirteen viewers and eleven proposals in one list is
  noise: the reader's question differs for each.

A SQLite file in the prototype: its tables are a strip in the Foot, and the Outline in the Drawer is fed
by the kind.

![The prototype's window: a table on the Page, its tables in the Foot, the Outline fed by SQLite](kind.png)

What it buys: "what does Marxy do with a `.sqlite` file" becomes one row (takes the Page and the Foot,
feeds Outline and Metadata), and a new kind that wants a side or a strip does not invent one.

**Others faced the same question.** From memory of these tools, not re-read for this report:

| Tool | Summoned by the reader | Summoned by the file | One model for both? |
| --- | --- | --- | --- |
| Emacs | minor modes, many at once | a major mode, one per buffer, chosen by file name | one word, two ranks |
| VS Code | views in a container on the Activity Bar | custom editors chosen by file pattern, with "Reopen Editor With" | one manifest, two contribution points |
| Eclipse | views | editors | version 4 made both "parts" in one model and kept editor as a role |
| JetBrains | tool windows | file editor providers | no |
| Obsidian | a view placed in either sidebar | a view registered for an extension | one view type, placed anywhere |
| Lightroom Classic | modules: each sets the left panels, the centre and the right panels | none | n/a |

Every one of them keeps two units for the two ways of being summoned, also where the container model is
one. None makes file handling something the user orders in a bar.

## 7. Two new mods, worked

**Git.** Off until switched on. Local only: the "No network" rule leaves fetch and push outside Marxy.

| Place | What it shows |
| --- | --- |
| Rail | a button with a badge: how many files changed |
| Drawer | the branch as the head's subject; changed files as rows (staged, not staged); verbs `s` stage, `u` unstage, `o` open, `x` discard; the commit message at the foot |
| Page | the file under the cursor, read by its kind as always |
| Side | its diff against the last commit: a page made from the Page, drawn by the patch reading that already exists |
| Lists | Line commands (Commit, Stage this file), spine marks for changed lines, a branch chip in the head |

![The prototype's window: Git's changed files in the Drawer, a file on the Page, its diff in the Side](git.png)

It needs new `Shell` methods in both implementations and a Rust command. It reuses the Versions panel's
shape, the Changes and Compare pages' drawing, and Places' grouping by repository.

**Backup.** No rail button: an activity done now and then.

| Place | What it shows |
| --- | --- |
| Page | `marxy:backup`: the places as rows with a switch each, where copies go, the last run, Run now |
| Side | the last run's log: a page made by the mod, drawn by the log reading |
| Lists | a Line command, a verb on a place ("Back up this place"), a notice when a run ends |

Today "backup settings" is a corner of the Versions panel. As a mod it has a page of its own and a way in
from where the reader already is.

## 8. User-configured mods, briefly

Three levels, in order of cost.

| Level | What the reader can do | Cost | Verdict |
| --- | --- | --- | --- |
| Arrange | order the rail, hide a button, switch an optional mod on or off, so `Alt+N` follows the order | small: it is what a registry is for | yes, in stage 2 |
| Compose | declare a mod in `config.toml` from pieces that exist: a rail button that opens a folder page, or runs a `[[command]]` and shows its output in the Side | modest, and a product decision: it extends `[[command]]`, and no code runs that the reader did not write | later, if wanted |
| Program | load code from outside | everything: a stable API, a permission model, a sandbox, in an app whose rules are "every file is untrusted" and "no network" | no; do not design the manifest for it |

`config.toml` for the first level, in the form `proposals` already has (only what differs from the
defaults is named):

```toml
rail = ["places", "-", "outline", "metadata", "links", "-", "search", "git", "transforms", "-", "export", "versions"]
mods = { git = true, backup = true }
```

A `"-"` is a gap between groups, as the rail has now. A mod left out of `rail` has no button and no
`Alt+N`; it is still in the Line.

An earlier Marxy ruled out plugins and scripting, "never". The October audit classed that rule as over-fit
because it foreclosed the reader's own tools (`docs/research/audit-2026-10/09-decision-inventory.md`, row
S2), and today `[[command]]` programs from `config.toml` run on the selection or the file. Compose is the
next step on that road. Program is a different road.

## 9. The manifest, as a sketch

Not code to merge: the shape, in the code's idiom. A row is data and loads nothing.

```ts
/** One row of the mod registry. Read at startup; the mod's code is behind the loaders. */
export interface ModDef {
  readonly id: ModId;
  readonly name: string; // 'Outline'
  readonly line: string; // 'Its headings and parts': the rail's tip, the Settings row
  readonly worksOn: 'document' | 'folder' | 'window';
  readonly rail?: { readonly glyph: IconName; readonly at: 'group' | 'foot' };
  readonly key?: string; // else Alt+N, by its place in the rail
  readonly optional?: { readonly on: boolean }; // may be switched in config.toml
  readonly panel?: () => Promise<PanelDef>; // today's PanelDef, unchanged
  readonly pages?: () => Promise<PageDef>; // draws marxy:<id>/... addresses
  readonly side?: SideUse; // what it may put beside the Page, and the relation
  readonly strip?: () => Promise<StripDef>;
  readonly commands?: () => Promise<readonly Command[]>;
}
```

Four rules go with it:

1. **A mod declares; the frame places.** A mod never builds a column, an overlay or a dialog of its own.
   It says what it brings, and the frame decides docked or over, which pane, who wins. That is "one owner
   per concern" applied to the window.
2. **Data eager, code lazy.** The registry must pass the startup import gate as `left/registry.ts` does.
3. **A mod is given what it needs.** `PanelContext` already does this for panels. No `appHandle()` in a
   mod: that is the direction the tracker's Q3 row asks for.
4. **First-party.** A mod is a folder in `apps/desktop/src`, reviewed and shipped like any other code.

## 10. What it would take

Each stage stands alone and leaves the app whole. Sizes are guesses; none was measured.

| Stage | What | Reader sees | Size | Waits for |
| --- | --- | --- | --- | --- |
| 1 | **The registry as data.** One table carries what `RAIL_GROUPS`, `PANEL_NAMES` (both copies), `RAIL_LINES`, `PANEL_LOADERS`, `EXTRA_NAMES`, the rail's icons and the Look and Settings buttons carry now. A structure change: its own pull request, no behaviour change. | nothing | M | in-flight branches on `left/` |
| 2 | **Order and switches.** `rail` and `mods` in `config.toml` through the settings schema; Settings rows to reorder and switch; `Alt+N` follows the rail. | the rail can be ordered; optional mods can exist | M | stage 1 |
| 3 | **Real pages.** A mod's page has a `marxy:` address, a tab, Back and Forward, and can stand beside. The folder page, the Tray and the Reply page move; `openAppPage` goes. | pages that are not documents behave like pages | L | stage 1; best with or after Q3 |
| 4 | **The Side's rule.** One owner for what is beside and why. Changes, Compare, Read beside Source, the transform's result and the archive's entry go through it. A panel may stand in the Side. | "beside" behaves one way | M to L | stage 3; touches what Q2 touches (which place has the keyboard) |
| 5 | **The Foot.** SQLite's tables and the image strip become strips. | one look and one set of keys for strips | S to M | stage 1 |
| 6 | **A new mod as proof.** Git or Backup, built only from the contract. | a new feature | L | stages 2 to 4 |

Three notes on cost:

- **Stage 3 is the hard one.** A pane shows a document through its store and a `PaneViewer`; a mod's page
  has no bytes. `marxy:` paths help: a dozen files already test `startsWith('marxy:')` to keep file-only
  commands off such pages, and `isTransient` already drops them from the tab row. Whether a mod's page is
  a viewer over an empty read-only store or a pane that can hold a page with no store needs a spike.
- **The Studio should move last, or not at all.** It is polished, it is a modal dialog on purpose (it
  simulates day and night and widths), and it is the picture of the five places working together.
- **Stage 1 and 2 are worth doing even if the rest never happens.** They remove the special cases around
  the rail and give you the ordering you asked for.

## 11. Decisions for the owner

Ruled on 2026-12-08; each ruling follows its question in bold.

- [x] **The name.** *mod* (recommended), *kit*, or another. **Kit.**
- [x] **The places.** *Rail, Drawer, Page, Side, Foot* (recommended), or others from section 3. **As
      recommended.**
- [x] **Kinds.** Same places, own registry (recommended); or one registry; or leave kinds out of this. **As
      recommended.**
- [x] **Real pages.** Pages that are not documents get a tab, Back and beside (recommended); or keep the
      overlay. **As recommended.**
- [x] **A panel in the Side.** Bring back a right-hand column for a mod's second panel, for instance
      Metadata beside Outline: yes; only for mods that need it (recommended); or no. **As recommended.**
- [x] **When.** Stage 1 now as a structure change; or after the release decision (tracker row R14). **Now:**
      stage 1 (#874), the rail's order (#875) and the Foot (#877) landed on 2026-12-08.
- [x] **The first new mod.** Git, Backup, or neither yet. **Notes**, as the idea pass recommended (pull request
      881). Git starts as History, after a spike on running git safely, and Backup waits on its questions (that
      report's triage).

## 12. What this report did not do

- No code changed and nothing was measured. The sizes in section 10 are guesses.
- It did not check what the Changes page does in a window too narrow to split. "A side that does not fit
  lies over", in section 2's table of places, is a proposal and not a description.
- It did not find why the panel of cards was retired: that happened before this repository's history.
  The decision on a panel in the Side should be made knowing that reason.
- The other tools in section 6 are described from memory.
- Git and Backup are worked only as far as the places they take. Neither is designed.
- The prototype is a drawing in HTML, not Marxy's code. Its window is laid out to Marxy's numbers (a
  44 px rail, a 316 px drawer, a 44 px head) and wears the Ink theme's colours, but its pages are made up
  and it uses the system's fonts.

## The prototype

`prototype.html`: a drawn Marxy window with a column of controls beside it.

| Try | What it shows |
| --- | --- |
| a mod's row, its rail button, or Alt+1 to Alt+9 | the window takes that mod's places; the marks R D P S F on each row say which |
| a kind's row | a file of that kind on the Page: what the kind takes, and what it feeds the panel in the Drawer |
| Look, then "The specimen" | the one mod that holds all five places |
| Git and Backup | two mods that do not exist, taking places by the same rule |
| "Open beside", then a mod that wants the Side | who holds the Side, and what comes back on Esc |
| the arrows and switches on the rows | the rail's order and the optional mods, with the `config.toml` that would say so |
| Names | the candidate words, swapped in everywhere at once |
| Narrow | the Drawer and the Side lying over the Page |

`node work/reports/2026-12-04-mods/check.mjs` clicks through all of it in headless Edge and checks what the
window then says: 75 checks, among them that the page asks nothing of the network and logs no error.
