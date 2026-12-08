# Mods, what comes next: an idea pass

Written 2026-12-08 on Osiris, from `main` at `15daa094`. The request: "In view of the Marxy mod work, lets do a
design / idea pass and consider what is a natural add or next steps for advancement now that we have mod structure."
A pass, not a build: nothing in `apps/`, `packages/` or `docs/` changes. It starts from the spec and its plan
(pull request 870, `work/reports/2026-12-04-mods/` on `agent/mods-design`) and the pages spike (pull request 876).
Facts below were read from the code at `15daa094` unless they say otherwise. Paths are under `apps/desktop/src/`
unless they start with a top-level folder.

> **Ruled on 2026-12-08.** "Rulings: all recommended except we are renaming mods to kits." Every recommended answer
> in section 7 stands, with *kit* for *mod*: the code's `mods/` became `kits/` in pull request PRKITS, and an
> optional kit is switched in `proposals`. #875 and #877 were merged by the owner the same day. Section 8, added
> after the ruling, triages Notes, Git and Backup for prototyping, as the owner asked next. The text before it is
> kept as written, with *mod* for *kit*.

## Bottom line

- **Land what is built before adding to it.** The mod table is on `main` (#874). The rail's order (#875) and the
  Foot (#877) are built and approved and wait for you; #875 needs the rebase its body names first. Real pages are
  sized (#876: the first pull request is S to M). Most of what follows needs real pages, so the first page, the hue
  test, is the next build.
- **Few new buttons, many new feeds.** A mod can take places, add commands and badge its button, but it cannot add
  to another mod's place: only kinds do that, through `PaneViewer`. That is the contract's natural next step. A mod
  that feeds the Outline, Versions or Export adds a feature with no rail button, and `Alt+1` to `Alt+9` stay for
  what you open daily.
- **First new mod: Notes.** Margin notes from every file, the tray and the reply page, under one button whose badge
  counts the notes in this file. It takes Rail, Drawer, Page and Side with code that exists and no new shell command,
  and its two pages move to real pages in the spike's plan anyway. It is the cheapest proof of the contract. Its
  sequel, **Commonplace**, keeps the tray in a file of yours and lets your passages share the empty window with the
  bundled ones.
- **The Git you asked about starts as History.** A file's commits as earlier copies in Versions, to compare, open
  and restore as a staged change, all read-only. It builds the one hard piece first: running git on a repository
  Marxy did not make, whose own config can name programs git would run. Changed files and commits come after, as the
  Git mod.
- **The add most like your own reading: Binder.** A folder of chapters read as one book: the chapters in the Foot,
  the contents across files in the Outline, Space at a chapter's end turning into the next. A research corpus or a
  catalogued text split by chapter is already shaped this way. It has no button and no panel: it feeds the Outline,
  the crumbs and Export, and takes the Foot.
- **Two amendments, both making the plan smaller.** Optional mods switch in `proposals`, which is already "one
  switch per optional feature", instead of a new `mods = {}`; the reader then never meets the word *mod*, and its
  clash with the `Mod` key stays in the code. And `[strip]` is dead: parsed, shown in Settings and checked by
  notices, read by nothing that draws. Retire it, and *strip* is the Foot's word alone.
- **Your fences rule some ideas out.** Nothing that records what was read, no network, nothing a file holds is run,
  no grid of tiles, no stacked chrome: no reading log, no graph of links, no voice that speaks through a server, no
  progress bar stacked under a strip (section 6).

## 1. Where the structure stands

| Stage | What | State |
| --- | --- | --- |
| 1 | The mod table: eleven rows, the rail, tips, drawer heads, commands and chords read from it | on `main` (#874, `apps/desktop/src/mods/registry.ts`) |
| 2 | The rail's order: `rail = [...]`, a Settings row, `Alt+N` follows the rail | #875, approved, CI green; **conflicts with `main`** since #874 landed as a squash: it needs `git rebase --onto origin/main c4f70636`, then a fresh review of the new head |
| 5 | The Foot: `PaneViewer.foot`, drawn by `view/foot.ts`; a database's tables and the image strip | #877, approved, CI green, mergeable; two teardown mutations survive its tests; a workbook's sheets left for after (F27) |
| 3 | Real pages | spike #876 (draft, `hold`): a viewer picked by a `marxy:` address fits the hue test, the tray and reply pages and the folder page; no proof built |
| 4 | The Side's rule | not started |
| 6 | A new mod | not started; the choice is yours |
| | The seven decisions of the spec's section 11 (R21) | not ruled; the plan builds on the recommended answers |

None of the four carries a gate marker, so the merge gate leaves them all for you.

## 2. Two amendments, and a rule for the Foot

### Optional mods are proposals

Stage 6 of the plan adds `mods = { git = true }`. `proposals` already is that table:
`packages/theme/src/proposals.ts` calls them "ways of working the app offers to try, each switched in Settings ›
Proposals and kept in config.toml as one inline table", and eleven are there now (minimap, pairs, sets and the
rest). A second table that switches features would be a second owner of one concern. So an optional mod is a
proposal, `proposals = { git = true }`, with its row under Proposals. What follows from it:

- The reader never meets the word *mod*. Settings says Proposals, the rail says each mod's own name. The word's one
  cost, that the docs call the Ctrl or Cmd key `Mod`, stays in code and `docs/architecture.md`.
- The name decision stops being urgent: nothing the reader reads depends on it.
- A mod switched off has no button, no `Alt+N` and no commands, as stage 2 already does for a mod left out of `rail`.

### Retire `[strip]`

`[strip]` ("Tools a kind shows", at most four per kind) is parsed in `packages/theme/src/config.ts` against 39 tool
ids, has a row in the settings schema (`packages/theme/src/settings-schema.ts:290`), a count in Settings
(`settings/settings.ts:493`)
and six warning texts in `notices/config-copy.ts:224-230`. Nothing in `apps/desktop/src` reads it to draw anything.
The per-kind tool strip it configured came with #586 in the earlier architecture and did not come over with the
reader architecture (#773); the comment on `STRIP_TOOL_IDS` still names its table as
`apps/desktop/src/workspace/strip.ts`, a file that does not exist. `docs/using-marxy.md` lists it as a working
setting. It is a setting that does nothing, the family of B52.

Retire the key, its row, its notices and its doc line. If a kind's tools in the head are wanted again, they come back
as a list kinds and mods add to (the spec's Head row), not as this key. Then the spec's naming clash is gone: *strip*
is what the Foot holds.

### The Foot is for what the page shows one at a time

A rule this pass proposes, so that the Foot does not grow on every kind. The Foot holds a row of siblings the page
shows one at a time (a database's tables, a folder's pictures, a workbook's sheets, a binder's chapters), or dials.
Parts of one page that scrolls (a book's chapters, a PDF's pages, a notebook's cells) are the Outline's, which lists
them already. Without the rule each kind adds a strip, and a pane's foot stacks a strip, the verb bar and notices:
the stacked chrome you ruled out. Kinds that pass: workbook (F27). Kinds that do not: book, PDF, notebook, and the
archive, whose list is its page and whose entry belongs in the Side.

## 3. The next steps for the frame, in order

| # | Piece | What the reader gets | Size | Needs |
| --- | --- | --- | --- | --- |
| 1 | #875 rebased and merged, #877 merged; the seven decisions ruled | the rail in your order; one Foot | yours | |
| 2 | Pages: the address branch in the open path and in `createViewer`, the hue test as the first page | the hue test in a tab, with Back and beside | S to M | |
| 3 | The mod context | nothing visible: a page or a panel is given what it uses, not the whole app | S to M | 2 |
| 4 | Notes: the tray and the reply page as pages, then the panel and the button (section 5) | a home for what you mark while reading | M | 2, 3 |
| 5 | The folder page as a page; `frame/app-page.ts` goes | a folder in a tab, with Back; a file opened beside it | M | 2, 3 |
| 6 | The Side's rule: one holder, the four relations, Esc gives it back; Changes and Compare go through it | "beside" behaves one way | M to L | 2 |
| 7 | The file explorer: the file under the folder page's cursor stands in the Side | folders on the Page, the file beside, as your first message described | S to M | 5, 6 |
| 8 | Settings as a page: sections in the Drawer, rows on the Page, `config.toml` beside in Source | your "settings view"; a hand edit and a row change seen side by side | M | 2, 6 |
| 9 | A transform's result in the Side, with Apply and Discard in its head, in place of the sheet | your "mutated into the second"; drawn for you before it is built | M | 6 |

- **3 is the slice of the tracker's Q3 that pages need.** `PanelContext` (`left/types.ts:25`) gives a panel its pane,
  its document, its own state and a redraw, and also the whole `handle` (line 26), which is one road by which
  `appHandle()` reached 202 calls in 78 files. A mod context is that context without `handle`: open a path (beside or
  not), say a notice, run a command by id, the focused document, the places. Built once, for the hue test, it is
  what the tray, the reply page and the folder page are given, instead of each inventing a narrow interface (the
  spike's warning, `work/reports/2026-12-04-mod-pages/README.md`, "Sizes").
- **6 is still the step that touches the keyboard most.** It decides which place has the keys, which is Q2's
  question; the plan's advice stands that it goes best after Q2's router.
- **7, 8 and 9 are your own examples** from the request that started the spec: "A folder's view", "a settings
  view", and a right pane holding "another document that is being split, diffed, mutated into the second". The
  theme playground you named is the Studio, which stays as it is.

Three tracks need none of 2 to 9 and can run beside them: History (section 5), Binder (section 5) and a workbook's
sheets in the Foot (F27, S).

## 4. Feeds: the contract's next step

The spec's model has two halves: a mod takes places, and it adds to lists. `ModDef` (`mods/types.ts`) carries the
first half: a button, a panel, a branch or a dialog of its own. Of the second it has what a panel brings: commands
for the Line and the keys, and a badge. It has no way to add to *another* mod's place. Kinds can: through
`PaneViewer` (`viewers/types.ts`) they feed the Outline (`outline`, `parts`), Metadata (`cards`, `passing`), Export
(`exports`), Find (`find`), the crumbs (`chain`), the head (`headSay`) and, with #877, the Foot (`foot`).

A feed is the small way to add a feature. Three of the adds in section 5 need no panel, and two need no button:

| Mod | Feeds | Takes |
| --- | --- | --- |
| History | Versions (a file's commits as earlier copies), Metadata (the last commit to touch the file), the spine (lines changed since it) | the Side, through Compare as today |
| Binder | the Outline (the book's contents across files), the crumbs (book, chapter, heading), Export (the book as one subject), Space (past a chapter's end) | the Foot (the chapters) |
| Notes | Export (every note as Markdown); the spine keeps the note marks it has | Rail, Drawer, Page, Side |

A sketch in the code's idiom, to be cut to what the first feeding mod reads (the plan's rule: a field exists only if
something reads it):

```ts
export interface ModDef {
  // ...the row as it is
  /** What it adds to other places. Code, behind a loader; each part read by the place that shows it, when it shows. */
  readonly feeds?: () => Promise<ModFeeds>;
}

export interface ModFeeds {
  /** More earlier copies of this file, beside the ones Marxy kept. */
  versions?(doc: DocRef): Promise<readonly EarlierCopy[]>;
  /** Contents to stand around the kind's own outline (a binder's chapters). */
  outline?(doc: DocRef, own: ViewerOutline | null): ViewerOutline | null;
  /** A strip for the Foot when the page's kind has none. */
  foot?(doc: DocRef): ViewerFoot | null;
}
```

Three rules go with it, the spec's rules applied to lists:

1. **Pulled, never pushed.** The place that shows a list asks for its rows when it draws them; a feeding mod never
   draws into another's place.
2. **The kind first.** A mod's feed stands around or after what the page's kind gives (a binder's contents around
   the chapter's own headings), never in place of it. In the Foot, the kind's strip wins; a mod's strip shows only
   where the kind has none, or while the reader has asked for it (Read aloud, below).
3. **Bounded by the place.** A feed draws what the place shows, never the whole set: a binder of 300 chapters feeds
   the rows in view, as the Outline's row window does already (`left/row-window.ts`).

## 5. Natural adds, ranked

R rail button, D drawer, P page, S side, F foot. "Meets" is the fence or rule the idea has to answer.

| # | Mod | R | D | P | S | F | Feeds | New privileged code | Size | Meets | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Notes** | ● | ● | ● | ● | | Export | none | M | | first: the proof |
| 2 | **History** | | | | ● | | Versions, Metadata, spine | a git reader, in both shells | M | nothing a file holds is run | second: the safe half of Git |
| 3 | **Binder** | | | | | ● | Outline, crumbs, Export, Space | none | M | bytes are the document | third |
| 4 | Commonplace | | | ● | | | the empty window | none | S to M | | after Notes |
| 5 | Kinds: a workbook's sheets in the Foot; an archive's entry, a mail attachment and a PDF's facing page in the Side | | | | ○ | ○ | | none | S each | the Foot's rule | with #877 and the Side's rule |
| 6 | Your command in the Side | | | | ● | | | none (`runCommand` exists) | S | | with the Side's rule |
| 7 | Read aloud | | | ● | | ● | | none | M | no network: local voices only | yours: held since November |
| 8 | Git: changed files, stage, commit | ● | ● | ● | ● | | | git writes | L | writes into a repository | after History, if still wanted |
| 9 | Backup | | | ● | ● | | | copying folders elsewhere | M to L | writes outside the reader's files | later |

### Notes

| Place | What it shows |
| --- | --- |
| Rail | a button; its badge counts the notes in this file ("Notes, 3 in this file"), which the badge rule allows: a badge is "for state the reader made (…), never for what a file merely holds" (`left/types.ts:65`) |
| Drawer | every note, grouped by file: this file, then this place, then the rest; after them, the tray's pieces. `o` goes to the note (its file opens at its lines), `e` edits it, `d` removes it, `y` collects its part, `/` filters |
| Page | a file's reply page (`Y`) and the tray (`T`), as real pages: a tab each, with Back |
| Side | going to a note from a page opens its file beside, at the note's lines |
| Lists | Export: every note, or a place's, as Markdown |

- Nothing new is stored. Notes are one sidecar, `notes.json` in the data folder, keyed by path, and already follow
  their lines through edits (`notes/store.ts`); the tray is in memory for the session (`tray/tray.ts`). The panel
  reads both.
- It shows the contract cheaply: a button and a badge, a panel, two pages and the Side, built on stage 3's mechanism
  and step 3's context, with no new `Shell` method and no Rust.
- By default it is the ninth button, so `Alt+9`; `rail` moves it.
- It fits how you read reports: a review leaves notes across several files, and today each file's reply page is the
  only place to see them.

### Commonplace

- One key, `commonplace = "<a Markdown file>"`. The tray page gains Keep: its pieces go at the end of that file in
  the form the tray already copies and writes (`tray/markdown.ts`: a quote of the exact text, then `path:lines`, then
  the note), as one staged change saved as any edit is: atomically, with a version kept first.
- One proposal, off by default: the empty window's passage is drawn from your commonplace as well as the bundled
  pieces (`frontispiece/`).
- The bundled corpus's rights rule (`commonplace/README.md`) is about what ships with the app. Your file never ships,
  so it needs none.
- Why it is natural: the app already says it. The Commonplace's README: "A commonplace book is what a reader keeps:
  passages copied out by hand, each with where it came from." The tray: "parts collected with `y`, each its exact
  text, its file and its lines". The tray is a commonplace book that forgets at quit.
- The fence: this keeps only what you chose and pressed Keep for. It is not a record of what was read.

### History

| Place | What it shows |
| --- | --- |
| Versions (fed) | after the copies Marxy kept, the file's commits: date, subject, short hash. `~` compares, `o` opens the file as it was (a read-only tab, as an archive's entry opens), Enter restores it as a staged change, `c` copies the hash |
| Side | Compare, as today: that commit against the page |
| Metadata (fed) | the last commit to touch the file, and whether the page differs from it |
| Spine (fed) | lines changed since that commit, beside the unsaved-change marks; a proposal, since the spine already marks headings, the cursor's part, find hits, unsaved changes and notes |

- **The hard piece is safety, and it comes first.** A repository's own `.git/config` can name programs git will run:
  `core.fsmonitor` for commands that look at the working tree, hooks, diff and text-conversion drivers, a pager.
  Opening a folder someone else made must not run any of them ("nothing a file holds is run"). Two ways, to be
  settled by a spike before any UI:
  1. the reader's own `git`, started directly, only commands that touch no working tree and apply no filter
     (`git rev-list` for the commits, `git cat-file blob <commit>:<path>` for the bytes), with the settings that name
     programs overridden on the command line;
  2. a reader of the object store in Rust, with no program run at all, if a library passes the dependency
     allow-list and the licence gate.
- **Read-only.** "Changed since the last commit" is the page compared with that commit's bytes, inside Marxy; no
  `git status` and no `git diff` are needed.
- **Both shells.** A new `Shell` method, a Tauri command in the three places the rules list, and the memory shell
  with a fixed history, so the browser suite can test it.
- **No badge.** Commits are what a repository holds, not what the reader made.
- **Why first, before the Git mod.** It answers your "git operations" with the half a reader uses daily (what did
  this say, when, and give me that paragraph back), and it builds the safe way to run git that changed files and
  commit will need, before anything writes.

### Binder

```
┌──────────────────────────────── tab row ─────────────────────────────────┐
│ R │ Outline                │ ‹ › corpus › 03 Sources › Method            │
│ a │ ▸ README               │                                             │
│ i │ ▸ 01 Bottom line       │ ## Method                                   │
│ l │ ▸ 02 Scope             │ the chapter: an ordinary document           │
│   │ ▾ 03 Sources           │                                             │
│   │     Method             │                                             │
│   │     Coverage           │                                             │
│   │ ▸ 04 Findings          ├─────────────────────────────────────────────┤
│   │ ▸ SYNTHESIS            │ README  01  02  [03]  04  SYNTHESIS         │
└───┴────────────────────────┴─────────────────────────────────────────────┘
```

| Place | What it shows |
| --- | --- |
| Page | the current chapter, an ordinary document: edits, notes, Save and Source all work as on any file |
| Foot | the chapters, the current one marked; ← and → step along (a tab list, as a database's tables) |
| Outline (fed) | the book's contents: a row per chapter, the current chapter open to its own headings |
| Crumbs (fed) | the book, the chapter, the heading |
| Space (fed) | at a chapter's end, the next chapter at its top; `g ]` steps already, without the carry-over |
| Export (fed) | the book as one page, a PDF or a bundle, in chapter order; Export already makes "one combined page" from ticked files |

- **Summoned on a folder** (a verb in Places, on the folder page, in the Line) and kept per folder, as pinned files
  and sets are: a choice you made, not a record of reading.
- **Order:** names in natural order (`2` before `10`), `README.md` first; or the order a `SUMMARY.md` lists, which
  is mdBook's convention, when the folder has one.
- **No parse for the contents.** The index already holds each Markdown file's title and headings, from its first
  256 KB (`docs/using-marxy.md`, "What it searches").
- **Nothing is joined.** The EPUB reading writes a book's chapters as one Markdown page (`viewers/book.ts`), which
  works because a book is only read. A binder's chapters are files you may edit, so each stays its own document and
  every block keeps its file's bytes.
- **Why it is natural:** a research corpus (`NN-slug.md`, `SYNTHESIS.md`, `README.md`) and a catalogued text split
  into chapter files are binders already, and next and previous file in the folder was the one table stake the
  neighbours research found missing (`work/reports/2026-11-19-next-wave-plan.md`, "Neighbours"), since added as
  `g ]` and `g [`. Binder is that step made into reading.

### The rest, briefly

- **Kinds' places.** A workbook's sheets join the Foot (F27, S, after #877). With the Side's rule: an archive's
  entry and a mail attachment read beside the page that holds them, asked for through `PaneViewer` (the plan's
  "After this run", row 7), and a PDF's facing page as the Side showing the same document a page on.
- **Your command in the Side.** A `[[command]]` with `prints = true` shows its output in the transform sheet today
  (`commands/transform.ts`). With the Side's rule it stands beside the page as a page made from it, read by its kind:
  a linter's output as a log, `jq`'s as a tree, a patch as a patch. Marxy still makes no request of its own; the
  program is yours, run by name through `runCommand`, as now. This is the one piece of the spec's "Compose" level
  worth naming here; you called user-configured mods "not the point".
- **Read aloud.** The page read by a voice on the machine: the transport (play, pause, speed, voice) as dials in the
  Foot, held while it plays; the sentence being read marked on the Page, which follows it. Only voices the engine
  marks as local (`SpeechSynthesisVoice.localService`), since some engines also offer voices that speak through a
  server. Planned as `read-aloud` in the next-wave plan of 19 November and held there (P7); whether WebKitGTK speaks
  at all on Linux is unchecked.
- **Git and Backup** as the spec worked them (its section 7). Both write outside the page in front of you: Git
  writes the index and commits, Backup copies places elsewhere. They are where activity pages pay off, and the last
  to build: Git after History has made running git safe, both after real pages and the Side's rule. A Git badge for
  uncommitted files is a borderline case of the badge rule, since those changes are often not made in Marxy.

## 6. Not natural here, and why

Your rulings, as the next-wave plan of 19 November kept them: "nothing that records what was read or reports what
changed; no network, updater or crash reports; nothing a file holds is run; no grid of tiles; no stacked chrome,
tinted tags or pill rows; bytes are the document."

| Idea | Why not |
| --- | --- |
| A reading log: time spent, streaks, a history of what was opened | records what was read; the version recorder says it too: "the data folder is not a record of what was read" (`versions/recorder.ts`) |
| A graph of the links between files | a picture to pan instead of rows, the objection to a grid of tiles; Links already lists both directions |
| A reading footer (progress, time left) | a second band under the page, stacked with a strip, the verb bar and notices; the Foot holds one strip |
| Sync, sharing, a voice or an assistant that calls a server | no network; a program you run yourself is section 5's "your command in the Side" |
| Mods as code from outside | the spec's "Program" level: a stable API, a permission model and a sandbox, in an app whose files are untrusted |
| Git fetch and push | no network (the spec's section 7) |

## 7. Decisions for you

Ruled on 2026-12-08; each ruling follows its question in bold. The last two had no recommendation and stay open.

- [x] **#875 and #877.** Rebase #875 onto `main` and re-review its head (recommended now; any session can do it),
      then merge both. **Both merged by the owner.**
- [x] **The seven decisions.** The spec's recommended answers, with this pass's amendment: optional mods switch in
      `proposals`, so the word *mod* stays in code (recommended); or as the spec has them. **As recommended, but the
      name is *kit*, in the code too.**
- [x] **`[strip]`.** Retire it, a setting that does nothing (recommended); or rebuild a kind's tools in the head.
      **Retire it.**
- [x] **The Foot's rule.** Siblings the page shows one at a time, and dials (recommended); or let each kind decide.
      **As recommended.**
- [x] **The next build.** The pages mechanism with the hue test, then the mod context (recommended). **As
      recommended.**
- [x] **The first new mod.** Notes (recommended); History; Binder; Git or Backup as the spec has them. **Notes.**
- [ ] **Beside the frame.** History's spike, Binder, F27: which may start now, as tracker rows for the night runs or
      as sessions of their own. *History's spike is in section 8's order; Binder and F27 are open.*
- [ ] **Commonplace and Read aloud.** Wanted, or not yet.
- [ ] **Backup's shape** (section 8, added after the ruling). Where the copies go, and Marxy's own things to one
      file and back (recommended); or the places copied elsewhere, as the spec drew it; or not yet.

## 8. Triage for prototyping: Notes, Git, Backup

Asked on 2026-12-08, after the ruling: "Triage the different ideas for prototyping: Notes, Backup, Git." Each needs a
different kind of prototype, because each has a different open question.

| | Notes | Git | Backup |
| --- | --- | --- | --- |
| The question a prototype answers | Does one kit hold together with a button, a panel, two pages and the Side, on code that exists? | Can Marxy read a repository's history without running anything the repository names? | What is backed up, and to where? |
| What exists | the notes sidecar (`notes/store.ts`), the tray (`tray/tray.ts`), the reply page; the badge rule allows its count | the spec's drawing (`../2026-12-04-mods/git.png`); Versions' list of copies, which History feeds | the Versions panel's Backup: copies kept per file (5, 20 or 100), kept in Marxy's data folder, export all as a zip, clear older |
| What blocks it | its two pages wait for the pages mechanism; nothing blocks the rest | the safe way to run git, not yet chosen | your answer |
| The prototype | code, behind `proposals = { notes = true }`: the button, the panel and the Side first; the pages when the mechanism lands | a spike that ends in a report, as #876 did: which settings each git command reads, on Windows and macOS; git started directly against a Rust reader of the object store | a drawing of the Backup page in the shape you choose |
| Fences it meets | none | nothing a file holds is run; no network, so no fetch or push | it writes outside the reader's files; a log of what each run copied comes close to "reports what changed" |
| Size | M: the panel S, the pages with the mechanism | the spike S; History M; the Git kit L | S to M for the recommended shape; L for copying places |
| Verdict | **prototype first, now** | **spike now, beside the frame; History after the kit context** | **wait for your answer; then draw it** |

### Notes: first, in code

1. A row in the kit table, `notes`, behind the proposal `notes`, off by default. Its button is the ninth, so
   `Alt+9`, and `rail` moves it. Its badge counts the notes in this file: state the reader made.
2. The drawer panel, as section 5 has it: every note grouped by file (this file, this place, the rest), then the
   tray's pieces; `o` goes to the note, `e` edits it, `d` removes it, `y` collects its part, `/` filters.
3. Going to a note from another file opens that file beside, at the note's lines: the Side.
4. When the pages mechanism lands: the reply page (`Y`) and the tray (`T`) as real pages, a tab each, with Back.
5. Export's feed: every note, or a place's, as Markdown.

Steps 1 to 3 need neither the pages mechanism nor the kit context, so they can start at once. What they prove is
the kit's switch (the ruled amendment: a proposal, not `kits = {}`), its button and badge, its panel and its use of
the Side, all on stored notes that already follow their lines through edits.

### Git: a spike first, then History

1. **The spike** (S, a report). Which settings `git rev-list`, `git log --format` and `git cat-file blob` consult,
   with `-c` overrides for those that name programs (`core.fsmonitor`, `core.hooksPath`, diff and text-conversion
   drivers, `core.pager`), on Git for Windows and on macOS. On macOS, `/usr/bin/git` is a stub that asks to install
   the command-line tools when they are missing: Marxy must find that out without starting the stub, since nothing
   it starts may open a prompt. Against that, a Rust reader of the object store: what it costs in size, whether it
   passes the dependency allow-list and the licence gate, and how long a file with 10,000 commits takes. The report
   picks one, with its safety argument.
2. **History** (M), on the spike's answer: a file's commits in Versions after the copies Marxy kept; compare, open as
   it was, restore as a staged change. Read-only. After the kit context, since it feeds Versions.
3. **The Git kit** (L): changed files, stage, commit, as the spec drew it. It writes into the repository, so it comes
   after History, and only if it is still wanted then.

### Backup: your answer first

Marxy already backs up the reader's work in one sense: before a save replaces a file, Versions keeps a copy. The
spec drew something else, a page that copies places elsewhere. Three shapes:

1. **Where the copies go** (recommended): the copies Marxy keeps can go to a folder you choose, another drive or a
   synced folder, as well as the data folder. S.
2. **Marxy's own things** (recommended): settings, notes, pins, sets and looks out to one file and back in, to move
   to another machine or recover after a reinstall. Reading places (`positions.json`) stay out: they are a record of
   what was read. S to M.
3. **The places copied elsewhere** (not recommended): a copier of folders, with mirrors, deletions and conflicts to
   handle. The system's own backup and git do it better, and it writes far outside the reader's files. L.

The first two make a small Backup page out of the Versions panel's section of that name. Its prototype is a drawing,
made once you choose.

### The order, with the explorer

The explorer (`../2026-12-08-explorer/`, its own pull request) waits for the same pages mechanism, so the order is:

1. The pages mechanism with the hue test (ruled; tracker F28).
2. At the same time, Notes' button, panel and Side (F31) and the git spike (S18): neither needs the mechanism.
3. The kit context (F29). `[strip]` retired (F30) whenever a night run has room.
4. The explorer's change to the shell, once you have ruled on its decisions; it needs your approval.
5. The real pages: Notes' reply page and tray, then the explorer's columns in place of the folder page.
6. History.
7. Backup, in the shape you choose.

## 9. What this pass did not do

- No code, no prototype, nothing measured. Sizes are guesses on the spec's scale.
- The git settings that name programs are listed from memory of git's documentation. History's spike checks which
  settings each command it uses consults, on Windows and macOS.
- No speech engine was tried. Whether WebView2 and WKWebView list only local voices, and whether WebKitGTK speaks,
  are unchecked.
- "Nothing reads `[strip]`" rests on a search of `apps/desktop/src` for the key and its parsed field; the tool
  commands it named (a log's "follow tail", a table's "column stats") still exist and are reached from the Line.
- Notes and Binder are drawn in words and one sketch only; neither has been put in front of you.
- The triage (section 8) changed no code either. That `/usr/bin/git` on macOS is a stub which asks to install the
  command-line tools is from memory, not tried; the Backup panel's facts were read at `1e481bde`
  (`left/panels/versions.ts`).
