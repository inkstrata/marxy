# Mods: the implementation plan

Written 2026-12-04 on Osiris, the evening the owner said "Plan implementation, then start an Opus high
implementor to work". It plans the build of `README.md` beside this file (the spec). The code it describes
was read at `origin/main` `2630d719`. Whoever builds from it adds a row to "Progress" at the end after each
pull request.

## Bottom line

- **One pull request per stage, in the spec's order, each leaving the app whole.** This run takes four
  pieces: stage 1 (the registry), stage 2 (the rail's order from `config.toml`), stage 5 (the Foot), then a
  spike for stage 3 (real pages) that ends in a report, not a build. Stages 3, 4 and 6 themselves are not
  in this run; "After this run" lists them as nine pull requests in order.
- **The spec's recommended answers stand in for the seven decisions.** The owner asked for the build
  without ruling on them, so each pull request is where a decision is taken: merging it accepts the
  assumption it names, and declining it loses nothing before it.
- **Nothing the reader sees says "mod" in this run.** The word is in code and `docs/architecture.md` only.
  The `mods = { … }` switch waits for the first optional mod (stage 6): a switch with nothing to switch is
  dead UI, and it is the one place the name decision becomes the reader's.
- **Stage 1 must change nothing.** Its proof is a dump of the rail, the tips, the commands and the chords
  taken before and after, with an empty diff.

## What is assumed

Ruled on 2026-12-08: every assumption below stands but the name, which is *kit* (the code's `mods/` becomes
`kits/` in pull request 886), and the first new kit is Notes. "After this run" is ruled too: its row 1 is the
next build, then a kit context (a panel's context without the app handle), as the idea pass recommended
(`../2026-12-08-mods-next/`, pull request 881).

| Decision (spec, section 11) | Assumed | First exercised | To undo |
| --- | --- | --- | --- |
| The name | *mod*, lowercase, in code and architecture docs | stage 1 (identifiers) | a rename in code; no config or UI says it before stage 6 |
| The places | Rail, Drawer, Page, Side, Foot | stage 5 (the Foot is built) | decline stage 5's pull request |
| Kinds | same places, own registry | stage 5 (a kind asks for the Foot) | decline stage 5's pull request |
| Real pages | yes | the stage 3 spike (a report) | nothing is built |
| A panel in the Side | only for mods that need it | not in this run | |
| When | stage 1 now | stage 1 | |
| The first new mod | not chosen | not in this run | |

## Rules of the run

1. **Where.** `git -C D:/Dev/marxy fetch origin`, then from `D:\Dev\marxy`:
   `pnpm work start <name> --from <ref>` (branch `agent/<name>`, worktree `D:\Dev\marxy-wt\<name>`,
   installed). Never work in the main checkout. Run pnpm from inside the tree it acts on.
2. **Other work in flight.** Before each stage, list the open pull requests and the files each changes
   (`gh pr list`, `gh pr diff <n> --name-only`). If one touches a file the stage rewrites, rebase over it
   when it lands instead of racing it. The scheduled night build (00:20) and nightly check (05:15) share this
   machine: browser tests at `--jobs 3` at most, and `check:tauri` only when port 9333 is free (wait, do not
   kill).
3. **Verify.** `pnpm verify --tier changed --base <the branch's base>` before every push, the browser
   files named in the stage three at a time, and for stages 1, 2 and 5 `pnpm --filter @marxy/desktop build`
   then `check:tauri` once (they change the frame or a pane). Look at what changed: `shots`, or the dev
   server in a browser.
4. **Commits and words.** Subjects `type(scope): what changed`. Comments say why. Nothing in code,
   comments, test names, commit subjects or `docs/` mentions a tracker id, a stage number, this plan or the
   report. Keep `docs/` true in the same commit. No attribution lines of any kind.
5. **Pushing.** `gh auth switch --user inkstrata` before a push or any `gh` write on `inkstrata/marxy`;
   `gh auth switch --user ijdio` after.
6. **The pull request.** Against `main`, or against the branch it is stacked on (the table below). The body
   says what changed for the reader, the tests run with counts, what was not done or not checked, which
   assumption from the table above it rests on, and links the spec (pull request 870). The markers the
   merge gate reads name a model: whether to write them is for the session's own rules; if they are left
   out, say so in the body. The gate then leaves the pull request alone and the owner merges.
7. **A review that did not write it.** For each pull request, a subagent on a different model reads the
   diff by `.claude/skills/review/SKILL.md` and `.claude/agents/reviewer.md`, runs and mutation-checks the
   new tests, and its verdict goes on the pull request as one comment. Give it the diff, not conclusions.
   Fix what it finds that is real, then verify again.
8. **Never.** Merge, enable auto-merge, push to `main`, `git stash`, delete a branch this run did not
   make, start a scheduled task, or touch a path listed in `.github/CODEOWNERS` (among them `.github/`,
   `.claude/`, `scripts/auto/`, `scripts/verify.mjs`, `scripts/check.mjs`, `scripts/work.mjs`, `AGENTS.md`,
   `docs/working.md`, the dependency allow-lists, `src-tauri/capabilities/`, `tauri.conf.json` and
   `packages/core/src/sanitize/`).
9. **Usage.** Read the 5-hour meter before each stage and each long step. At 85% or more: finish the commit
   in hand, push, write the progress row, stop.
10. **Stop and write up, do not guess,** when a stage's proof fails twice, when the right change is larger
    than the stage (make the narrow one and add a tracker row), or when a choice would change what the
    reader sees beyond what the stage says. Whoever started the run is not there to ask: decide what can be
    decided, and record it in the pull request and in "Progress".

## Stacking and landing

| Piece | Branch | Cut from | Pull request |
| --- | --- | --- | --- |
| Stage 1 | `agent/mods-registry` | `origin/main` | stands alone |
| Stage 2 | `agent/rail-order` | `agent/mods-registry` | stacked: its base is `agent/mods-registry`, so its diff is stage 2 alone; its body names stage 1's pull request and the command that rebases it once stage 1 lands (`git rebase --onto origin/main <stage 1's tip>`) |
| Stage 5 | `agent/foot-strip` | `origin/main` | stands alone (it shares no file with stages 1 and 2; if that turns out false, stack it and say so) |
| Stage 3 spike | `agent/mod-pages-spike` | wherever it needs | a report under `work/reports/`; any code is a draft pull request labelled `hold` |

`ci` runs for every pull request whatever its base (`.github/workflows/ci.yml`), so a stacked one is
checked. It leaves out the browser suite and the real-window check: those are run here, on this machine.
Merges are squashes, so a stacked branch is rebased after the one under it lands; that is expected.

## Stage 1: the registry as data

**For the reader: nothing.** A structure change, alone in its pull request.

### Where the rail and its mods are written today

| # | What | Where |
| --- | --- | --- |
| 1 | the panel ids, and through their order `Alt+N` | `LEFT_PANELS` in `packages/core/src/layout/frame-storage.ts` (it also says which `leftPanel` a `frame.json` may name) |
| 2 | the rail's groups and order | `RAIL_GROUPS` in `apps/desktop/src/left/registry.ts` |
| 3 | the panels' names | `PANEL_NAMES` in `left/registry.ts`, again in `line/scopes.ts` (read by `palette/view.ts`), and `name` in each `PanelDef` |
| 4 | Look, Settings and Clip's names | `EXTRA_NAMES` in `left/registry.ts` |
| 5 | the second line of each rail tip | `RAIL_LINES` in `left/registry.ts` |
| 6 | `Alt+N` | `panelKey` in `left/registry.ts`, and eight literal rows (`Digit1` to `Digit8`) in `PANE_CHORDS`, `pane/keys.ts` |
| 7 | the chords kept from retired branches; which panel is shown with its field focused | `OLD_CHORD` and `FIELD_FIRST` in `commands/frame.ts`; the kept chords again as physical keys in `PANE_CHORDS` (`KeyE`, `KeyF`, `KeyR`, `KeyV`) |
| 8 | Look, Settings and Clip's chords | literals in `left/frame.ts` (the rail's buttons) and again in `commands/frame.ts` (their commands); Look and Clip again in `PANE_CHORDS` (`KeyT`, `KeyC`) |
| 9 | each panel's code | `PANEL_LOADERS` in `left/registry.ts` |
| 10 | Settings and Clip's code | `LOADERS` in `left/host-branch.ts`; `ExtraId` in `left/types.ts` |
| 11 | the glyphs | `RAIL` in `frame/icons.ts`, keyed by the same ids |
| 12 | Look and Settings at the rail's foot | written out in `mountLeft`, `left/frame.ts` |
| 13 | tests that say it again, on purpose | `test/keys-table.test.mjs` (`LEFT_PANELS` order, `KEPT_CHORDS`) |

### Target

One table, `apps/desktop/src/mods/registry.ts`, with its types in `mods/types.ts`: eleven rows (the eight
panels, Look, Settings, Clip), in the rail's order. A row is data plus lazy loaders. A sketch, to adjust
while building; the rule is that **a field exists only if something reads it today**:

```ts
export interface ModDef {
  readonly id: ModId;
  readonly name: string; // 'Outline'
  readonly line?: string; // the rail tip's second line
  /** Its button. `gap`: a rule above it. Absent: no button (Clip). */
  readonly rail?: { readonly glyph: RailIconName; readonly at: 'group' | 'foot'; readonly gap?: boolean };
  readonly command: string; // 'left.outline', 'view.settings', 'branch.look': the ids do not change
  readonly key?: string; // its chord when the rail's position does not give it one ('Mod+,')
  readonly keys?: readonly string[]; // a chord kept from the branch it replaced
  readonly fieldFirst?: boolean; // shown by its key, the keys go to its field (Search)
  readonly panel?: () => Promise<{ readonly default: PanelDef<any> }>;
  readonly branch?: () => Promise<BranchModule>;
  readonly open?: () => void | Promise<void>; // Look: the Studio
}
```

- Everything in rows 2 to 12 above is read from the table, through a few small functions (the rail in
  order with its gaps, a mod's name, its chord, its row). The tables they replace go; the second copy of
  the names in `line/scopes.ts` goes. `PanelDef.name` either goes or is held equal by a test, whichever is
  the smaller diff.
- `ModId` is derived from the table. `PanelId` stays core's `LeftPanelId`, and a compile-time check holds
  "the rows that have a panel" equal to it, so the tuple and the table cannot drift.
- Core does not change. `LEFT_PANELS` stays as the ids a `frame.json` may name. `Alt+N` is read from the
  rail's order in the table, which is the tuple's order today.
- `PANE_CHORDS` stays the one table of physical keys: it exists because a chord's spelling
  (`'Mod+Shift+E'`) and its key (`KeyE` with Shift) are different things, and `keys-table.test.mjs` already
  holds the two equal. Derive the mods' fourteen rows from the table only if that takes one small
  spelling-to-key function beside the chords' owners (`registryChord` in `source/structure.ts`,
  `chordText` in `frame/branch-info.ts`) and the cycle test stays green; otherwise leave the rows and say so.
  Either way no second spelling of a chord is left outside the table and `PANE_CHORDS`.
- `CARD_PANEL` (cards to panels) and `KEEP_IN` (a Line scope to a panel) stay where they are: they map
  another concern onto a panel id and are not the rail's.
- The loaders keep literal `import('…')` strings, so each panel stays its own chunk, and the table imports
  types only. No `appHandle()` in it. `test/lazy-chunks.test.mjs` (what stays out of the startup chunk) and
  `test/import-cycles.test.mjs` stay green without raising a baseline.
- `docs/architecture.md`: its account of the left section's tables becomes an account of the table. This is
  where the word enters the docs: define a mod once, as a named part of the app that may have a rail button
  and brings a panel, a drawer branch or a dialog.

### Proof

1. **Before any edit**, on `origin/main`, write a probe (a browser test or a `shots` scenario) that dumps,
   as text: the rail's HTML at a wide and a narrow window; each button's tip (both lines) and accessible
   name; the drawer's head for each of the eight panels, Settings and Clip; every command whose id starts
   `left.` or `branch.`, and `view.settings`, as `{ id, title, key, keys, global, group }`; and the rows of
   `PANE_CHORDS` that name those commands. Run it again on the branch. **The diff is empty**, and the pull
   request says so with the line counts.
2. A unit test beside the table that writes today's values out (order, gaps, names, tips, chords, command
   ids). It is the second statement of the rail, as `keys-table.test.mjs` is of the chords.
3. `pnpm verify --tier changed --base origin/main`, and these browser files whether or not the map picks
   them: `left-frame`, `frame-drawer`, `frame-chrome`, `keys-table`, `page-states`, `demo-tour`,
   `full-screen`, `frame-minimap`, `pane-set`, `line`. A new browser test file goes in
   `scripts/verify-map.json`, and `apps/desktop/src/mods` gets its row there.
4. The built app: the startup chunk does not gain panel code (compare the build's chunk list before and
   after), and `check:tauri` passes.
5. What the dump cannot see. If a row reaches its code a new way (Look opening the Studio through a lazy
   import where the rail's button called it in the click), that path's shape changed, not only its source:
   press the button and its chord in the dev server and in the real window, read the build log for a new
   warning about a module imported both ways, and say in the pull request which paths these are and what
   was seen. The table's comment says what the order of its rows decides (the rail's order, and the order
   the commands are listed in), because stage 2 takes the first away from it.

### Not in this stage

No `config.toml` key. No new field. No change to core, to `frame.json` or to any command id. Tray, Reply,
Changes, Compare, the folder page and the hue test are not rows yet: they have no rail button, and their
places are stages 3 and 4. `left/` keeps its name.

### Done when

A ninth panel would be one row in the table, its id in core's tuple, its glyph and its module. The proof's
four points hold. The pull request is open with its review.

## Stage 2: the rail's order

**For the reader:** the rail's buttons can be ordered, grouped and left out in `config.toml` and in
Settings, and `Alt+1` to `Alt+9` follow the rail.

```toml
rail = ["places", "-", "outline", "metadata", "links", "-", "search", "transforms", "-", "export", "versions"]
```

- **The key.** `rail` in `packages/theme/src/config.ts`, parsed the way `[strip]` and `proposals` are: an
  unknown id warns and is dropped, a second mention is dropped, `"-"` is a gap, gaps at the ends or doubled
  collapse. Absent means today's rail. A mod not named has no button and no `Alt+N`; it keeps its command
  in the Line and any kept chord. Look and Settings stay at the foot and are not named in `rail`; naming
  them, or Clip, warns and is dropped like any id the rail does not know.
- **The ids theme may know.** `@marxy/theme` imports neither the app nor core. Restate the ids in theme
  and hold them equal to the table by a desktop test, as `[strip]`'s tool ids are (`strip.test.ts`).
- **Drawing.** `left/frame.ts` draws the rail from the configured order and draws it again when the
  config changes (find how the frame hears a config write; do not add a second listener of that kind).
- **`Alt+N`.** One function gives a mod's chord from its place in the rail, and everything that shows or
  runs the chord reads it: the command's `key` (the finder and the key table), the rail tip, and the
  physical-key rows in `pane/keys.ts`, which become "the Nth button" instead of eight ids. One owner: no
  second map. "Alt and its number again shuts the drawer" keeps working. `commands()` in
  `commands/index.ts` assembles the list on each call and `frameCommands()` works each `key` out then, so a
  chord that follows the config is possible without a new mechanism; find every place that keeps a copy of
  the list or of a chord (the key dispatcher `installCommandKeys`, the palette, the native menu built from
  `menu/menu-commands.ts`, the key table in the docs) and make sure each sees a change of order. A tenth
  button and beyond have no `Alt+N`.
- **Settings.** One row, "Rail", drawn by `settings/settings.ts` with the control `[strip]` uses (`table`)
  or `text`, whichever edits an ordered list without a new control family. Keyboard-operable. Rows, terse,
  no explanatory prose. Drag to reorder is not in this stage.
- **Tests.** Config parsing (theme unit tests: order, gaps, unknown, duplicate, empty). A browser test: the
  default rail is today's; a config with another order moves the buttons and the `Alt+N` chords; a panel
  left out has no button and no `Alt+N` and still opens from the Line and its kept chord; the rail redraws
  on a config write. `keys-table.test.mjs` changes from "the tuple's order" to "the rail's order".
- **Docs.** `docs/using-marxy.md` (the rail, `Alt+N`, and where it documents `[strip]` and `proposals`),
  `docs/keys.md`, `docs/data-on-disk.md` (the keys of `config.toml`), and the settings schema's own test.
- **Not in this stage.** `mods = { … }` (nothing is optional yet). Moving Look or Settings. Drag. A rail
  per window.
- **Proof.** Pictures of the default rail before and after (identical), and of a reordered one, in the
  pull request; `check:tauri`.

## Stage 5: the Foot

**For the reader:** SQLite's row of tables and the image viewer's Strip look and behave as one thing, a
strip under the page it belongs to.

- **Today.** `viewers/sqlite.ts` draws a row of tables under its grid, with its own sheet
  (`marxy-tables-style`) and its own `key`. `viewers/image.ts` draws its Strip of the folder's pictures
  (`marxy-imgstrip`), shown when the folder holds three or more or when the reader presses the Strip chip in
  its bar (`marxy-imgbar`); that switch is kept per file in the viewer's state. Each is built inside the
  kind's own page. The Studio's dock is the third, and is not touched.
- **The contract.** `PaneViewer` (`viewers/types.ts`) gains one optional feed in the idiom of
  `outline?()`: a strip, or null while there is none to show; what it is called, its items (a word or a
  picture each), which is current, what picking one does. The pane draws the Foot under its page: one
  height, one look, sideways scroll when it does not fit, one Foot per pane when the window is split. A
  kind declares; the pane places. Whether the Foot shows stays the kind's to say (the Strip chip and its
  three-or-more rule do not change).
- **Keys.** Every key that works on either strip today keeps working and does the same thing. If the two
  kinds use different keys for the same act, both keep theirs and the pull request lists the difference for
  the owner; unifying them is a change to what the reader presses and is not this stage's to make.
- **Big files.** A folder of thousands of pictures, or a database of hundreds of tables: the Foot draws
  what the screen shows, never the whole list (`check-scale`; say why on any bounded line).
- **Names.** New `data-marxy-*` attributes and `--marxy-*` properties go in `scripts/registry.json`. One
  scrollbar rule: nothing sets `scrollbar-color` or a `scrollbar-width` other than `none`.
- **Not in this stage.** `[strip]` in `config.toml` (the head's tools) keeps its name; the clash with the
  Foot's word is a row for the owner in the pull request, not a rename. A mod's strip (`ModDef.strip`):
  nothing but the Studio would use it.
- **Tests and proof.** The existing SQLite and image browser tests pass with their selectors moved. A new
  one: the Foot under each kind, picking an item, the current item, a narrow window, a split window. Pictures
  before and after. `check:tauri`.

## Stage 3: a spike, ending in a report

Real pages are the hard stage (the spec's section 10), and whether to have them is the owner's. So this
run answers the question that sizes it and builds nothing that lands.

`work/reports/<date>-mod-pages/README.md`, bottom line first:

- **What goes when the overlay goes.** `openAppPage` (`frame/app-page.ts`) is a module singleton
  (`current`), a `role="dialog"` laid on `document.body` that is not a dialog, and a capture-phase `keydown`
  listener on `document` for Escape: three things `docs/principles.md` says not to add.
- **The fork, with a third way.** Three shapes exist in the code already. Say which fits each page, and
  what each costs in `pane/`, `document/` and `viewers/`:
  1. *A made document*: bytes the app writes, at an address of its own, read by a kind. The Changes and
     Compare pages are this (`document/scratch.ts`), and so are About and the empty state's passages. A page
     that is text or rows of text (the Tray? the Reply page?) may need nothing new.
  2. *A viewer picked by address*: `createViewer` (`viewers/index.ts`) picks a `PaneViewer` for a `marxy:`
     address before any detection, over a store with no bytes. It gets the whole viewer contract (keys,
     the head, Outline, Find, crumbs) and the pane's tab, Back and beside. Try this first for the hue test and
     the folder page.
  3. *A pane that holds a page with no store.* The largest change; take it only if 1 and 2 fail, and say
     what failed.
- **What `marxy:` addresses already give.** `isTransient` (`frame/tabs.ts`) already keeps them out of what
  is restored; about twenty files test for the prefix, `frame/tab-row.ts` and `frame/window-tabs.ts` most.
  List them, and say for each whether a mod's page wants the same answer a bundled document gets: the tab
  row's rules, Back and Forward, sets and pairs, the Line, Save, Find, Export.
- **The move, in order.** The hue test first (smallest), then the Tray and the Reply page, then the folder
  page (`openAppPage` is called from `frame/hue-test.ts`, `tray/page.ts`, which draws the Tray and the
  Reply page, and `frame/folder-page.ts`). What each needs that the others do not.
- **Proof it can work.** The hue test as a real page on a throwaway branch: a tab, Back, beside. If it
  works, a draft pull request labelled `hold`; if it does not, why not.
- **Sizes** by pull request, and what the tracker's Q3 (layering) and Q2 (one key router) would make
  cheaper if they came first.

## After this run

Not in this run, and not to be started without the owner. The order they would come in, each row a pull
request of its own:

| # | Piece | What it is | Waits for |
| --- | --- | --- | --- |
| 1 | Pages: the mechanism | the shape the spike chose, with the hue test as the first real page | the owner on real pages, with the spike's report in hand |
| 2 | Pages: the Tray and the Reply page | each a tab with Back, able to stand beside | 1 |
| 3 | Pages: the folder page | a tab, Back, and a file opened beside it; `openAppPage` goes | 2 |
| 4 | The Side: one owner | what is beside, which of the four relations it has, who holds it, Esc gives it back. The reader's split and Read beside Source go through it first, with nothing visible changed. It starts by finding out what a window too narrow to split does today, which the spec did not check | 3; best after the tracker's Q2 (one key router), since it decides who has the keyboard |
| 5 | The Side: Changes and Compare | they go through it, and their head says what it is and whose | 4 |
| 6 | The Side: a transform's result | it stands in the Side with Apply and Discard, in place of the sheet | 4; drawn for the owner first, since it changes how a transform is confirmed |
| 7 | The Side: an archive's entry | it moves from inside the archive's page to the Side, asked for through `PaneViewer` | 4 |
| 8 | The Side: a panel | Metadata beside Outline | the owner's decision, made knowing why the panel of cards was retired |
| 9 | A new mod | Git or Backup, built only from the contract. `mods = { … }` and its Settings heading arrive here: the first place the reader meets the name | the owner's choice of mod and of name; 1 to 5 |
| | The Studio | moves last, or not at all | |

The tracker's Q3 (front-end layering) makes 1 to 3 cheaper if it comes first: a mod's page is given what
it needs instead of reaching for `appHandle()`.

## Progress

| Date | Piece | Branch | Pull request | State | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-04 | Stage 1, the registry | `agent/mods-registry` | [#874](https://github.com/inkstrata/marxy/pull/874) | open; review: approve | before/after dump of the rail, tips, drawer heads, commands and pane chords: 209 lines each, empty diff; 10 named browser files 118/118; verify 10/11 (browser 608 pass, 2 fail that fail identically on `origin/main` 2630d719: `left-out` 08b, `outline-rows` 20,000); build and smoke pass; `check:tauri` 120/0. No gate marker: the owner merges. |
| 2026-12-04 | Stage 2, the rail's order | `agent/rail-order` (on `agent/mods-registry`) | [#875](https://github.com/inkstrata/marxy/pull/875) | open; review: approve | `rail = [...]` in config.toml plus a Settings row; Alt+N follows the rail. verify 11/12 (browser 638 pass, 3 fail: the two above, and `left-work` Alt+6 CRLF timing, which passes alone 31/31); 10 named browser files 128/128; build and smoke pass; `check:tauri` 120/0. Default rail picture identical to `main`. Rebase onto `main` after #874: `git rebase --onto origin/main c4f70636`. |
| 2026-12-04 | Stage 3, the spike | `agent/mod-pages-spike` | [#876](https://github.com/inkstrata/marxy/pull/876) | draft, `hold`; review: approve | report `work/reports/2026-12-04-mod-pages/README.md`. Shape 2 (a viewer picked by address) fits all three overlay pages, but does not exist on `main`: no `marxy:` document address is made since #773 and `createViewer` has no branch for one; 20 files still refuse such a path. First pull request: the address branch plus the hue test (S to M). No proof branch built (usage). |
| 2026-12-04 | Stage 5, the Foot | `agent/foot-strip` | [#877](https://github.com/inkstrata/marxy/pull/877) | open; review: approve (no test pins the Foot's teardown: two mutations survive) | `PaneViewer.foot` + `view/foot.ts` (windowed); SQLite tables and the image strip drawn as one strip under the page; keys unchanged (SQLite stops at the ends, images wrap). verify 11/12 (browser 466 pass, 4 fail: `archive-held-kinds` and `reading-lines` pass alone; two `links` fail identically on `main` `b540701d`); build and smoke pass; `check:tauri` 120/0. Workbook sheet bar now differs: tracker F27. `[strip]` name clash flagged, not renamed. |
| 2026-12-08 | Stages 1, 2 and 5 land | | #874, #875, #877 | merged by the owner | The decisions ruled the same day: every recommended answer but the name, which is *kit*. |
| 2026-12-08 | The spec, the spike and the idea pass land | | #870, #876, #881 | merged by the owner | Merged as written, before the rulings were put in them; the pull request that adds this row puts them in, with the idea pass's triage of Notes, Git and Backup. |
| 2026-12-08 | The name | `agent/kits-rename` | [#886](https://github.com/inkstrata/marxy/pull/886) | open | `mods/` is `kits/`: `KITS`, `KitDef`, `KitId`, `kitOf`, `kitName`, `railKits`, `kitKey`; the docs that name the folder follow. Nothing the reader sees changes. |
