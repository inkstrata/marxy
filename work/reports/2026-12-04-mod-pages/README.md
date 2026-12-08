# Real pages: what the overlay's going costs

A spike for the mods design (pull request 870, `work/reports/2026-12-04-mods/`, section 10 and PLAN.md's stage 3).
Read on `main` `2630d719`, 2026-12-04. Nothing here lands; the decision on real pages is the owner's.

> **Ruled on 2026-12-08.** Real pages, as the design recommended, and this report's first pull request, the
> mechanism with the hue test, is the next build (tracker F28, added by pull request 881). The design's *mod* is now
> a *kit* (the code's `mods/` becomes `kits/` in pull request 886). The folder page this report moves last is
> redesigned as the explorer, Finder's column view over the whole disk (`../2026-12-08-explorer/`, pull request 885).

## Bottom line

- **Real pages are buildable without a new kind of pane.** Shape 2 of the design, *a viewer picked by address*, fits
  all three overlay users: the hue test, the Tray with the Reply page, and the folder page. Shape 3, a pane with no
  store, is not needed.
- **Shape 2 does not exist yet, though the design assumed it does.** Nothing on `main` makes a `marxy:` document address
  any more: About and the bundled pages that used to have one went with the reader architecture's import (#773). And
  `createViewer` (`viewers/index.ts`) has no branch for one. What survives is the other half: **20 files still refuse a
  `marxy:` path** (Save, Export, Versions, Transforms, the tab row, sets, restore and the rest), so a page at such an
  address gets most of the right answers for free.
- **The first pull request is therefore the mechanism plus the hue test**, about S to M:
  - one branch at the top of the open path that skips the shell's read and detection for `marxy:`;
  - one branch at the top of `createViewer` that maps the address to a page's `PaneViewer`;
  - the hue test wrapped as that viewer;
  - a browser test: a tab, Back, beside.

  The Tray and the Reply page come next (M; Q2 makes the Reply page cheaper). The folder page comes last (M), when
  `frame/app-page.ts` can go.
- **No proof branch was built in this run.** The 5-hour usage meter was near the run's stop line. The proof would have
  been the mechanism itself, the first row of "After this run" in PLAN.md, which waits for the owner's decision. The
  shape is argued from the code below; the first pull request of that row is the proof.

## What goes when the overlay goes

`openAppPage` (`frame/app-page.ts`, 74 lines) has three things `docs/principles.md` says not to add:

1. **A module singleton**, `current`: one app page at a time, app-wide, not per pane.
2. **A `role="dialog"` on `document.body`** that is not a dialog. It sits over the page area, takes no tab, and is not
   in the pane's tree, so the beside, Back and the tab row know nothing of it.
3. **A capture-phase `keydown` listener on `document`** for Escape. It has to guess what else owns Escape (the
   palette, Find, a menu) by testing `[role="dialog"], [role="menu"], [role="search"]`.

Its callers: `frame/hue-test.ts:151` (`openHueTest`, from `commands/appearance.ts:134`), `tray/page.ts:161`
(`openTrayPage`) and `:213` (`openReplyPage`), and `frame/folder-page.ts:36` (`openFolderPage`, which calls itself to
go up a folder). When the last of them moves, the file and its CSS go.

## The three shapes, against the code

| Shape | Exists today | Fits | Cost |
| --- | --- | --- | --- |
| 1. A made document: bytes the app writes, read by a kind | Yes: `openScratch` (`document/scratch.ts`, `pane/index.ts:237`) opens bytes at an `untitled:` path with a label. The Changes page uses it (`changes/page.ts:168`) | Text or rows of text that the reader only reads. None of the three overlay pages is that: the hue test times clicks, the Tray acts on its rows, the Reply page has a field to write in, and the folder page opens files | Nothing new. It is also the wrong answer for a page with controls, since its bytes could be saved |
| 2. A viewer picked by address | **No.** No `marxy:` branch in `createViewer` or in the open path (`document/open.ts:580-598` sends every path to `shell.detectFiles` and `shell.readFile`) | All three: a `PaneViewer` draws into its mount, owns its keys and gets the pane's tab, Back, beside, Outline and crumbs | Two branches, about 30 lines: the open path goes straight to `showViewerFor` for `marxy:`, as it does for a binary kind with no signals, and `createViewer` returns the page's viewer before `gatherFile`. Then each page becomes a `PaneViewer` |
| 3. A pane that holds a page with no store | No | Not needed: shape 2 already has a store with no bytes (the binary kinds' path) | Largest: `pane/`, `document/` and every reader of `pane.store` |

## What `marxy:` addresses already give

`isTransient` (`frame/tabs.ts:9`) counts a `marxy:` path as transient, beside `untitled:` and an archive's entry. The
files that test for it, and whether a page wants the answer a bundled document got:

| Where | What it does with a `marxy:` path | Right for a page? |
| --- | --- | --- |
| `frame/tabs.ts`, `frame/tab-row.ts`, `frame/window-tabs.ts` | named by `documentName`, not a path; no "Show in Places"; no Compare | yes; the page's name needs a source (the viewer's label) |
| `frame/row-layout.ts`, `frame/sets.ts` | left out of what is saved in `frame.json` and in sets | yes: a page is not restored. The hue test's results must not outlive it |
| `frame/crumbs.ts` | the crumb is the scratch label | yes, given a label |
| `commands/beside.ts` | a transient path does not count as "the file beside" | yes |
| `save.ts` | Save refused: "is part of Marxy and cannot be saved" | the words are wrong for a page (it has nothing to save); Save should simply not apply |
| `commands/document.ts`, `commands/editor.ts`, `commands/copy-as.ts`, `commands/changes.ts`, `document/new-file.ts` | not a file: no reveal, no editor, no Copy as path, no Changes, no New file here | yes |
| `left/panels/export.ts`, `versions.ts`, `transforms.ts`, `search.ts`, `places.ts` | not a file the panel acts on | yes; Outline and Metadata come from the viewer as for any kind |
| `line/go-rows.ts` | no path shown in the Line's rows | yes |
| `pane/narrow.ts` | treated as transient when the window narrows | to be checked in the proof |

Back and Forward, sets and pairs, Find and the Line all come from the pane once the page is a viewer. Find needs the
viewer's `find` hooks or finds nothing, which is acceptable for the hue test.

## The move, in order

1. **The hue test** (`frame/hue-test.ts`, 277 lines). The smallest: it reads no app state, writes nothing, and only
   takes clicks. Its results living "until it closes" becomes "until its tab closes", which is the same promise made
   by the pane. Needs the mechanism above and nothing else.
2. **The Tray and the Reply page** (`tray/page.ts`, 253 lines with both). They need the app: `openTrayPage(handle)`
   reaches for `AppHandle`, so their viewer is given a narrow interface (the tracker's Q3 makes that a pattern rather
   than a one-off). The Reply page has a text field in a pane. The pane's own chords (Alt+N, j and k, the verb keys) must
   step back while the field has focus, which is decided today by `stopPropagation` and capture order (Q2).
3. **The folder page** (`frame/folder-page.ts`, 171 lines). It opens files, and opening one beside it is the point.
   Its address needs the folder in it (`marxy:folder/<path>`), and "up a folder" becomes Back or a new address rather
   than a recursive call. When it moves, `frame/app-page.ts` goes.

## Sizes

| # | Pull request | Size | Notes |
| --- | --- | --- | --- |
| 1 | The address branch in the open path and in `createViewer`, the hue test as the first page, a browser test (tab, Back, beside, Close) | S to M | the proof of this report |
| 2 | The Tray and the Reply page as pages | M | smaller after Q3; the Reply field's keys are smaller after Q2 |
| 3 | The folder page; `frame/app-page.ts` and its CSS removed | M | its address carries a path |

**If Q3 (layering) came first,** each page would be given what it needs instead of calling `appHandle()`, and 2 and 3
would not each invent their own narrow interface. **If Q2 (one key router) came first,** a page with a field would
declare that it owns the keyboard, instead of 2 adding one more capture-phase exception. Neither blocks 1.

## Not checked

- No proof was run: nothing here has been seen on screen.
- `pane/narrow.ts`'s handling of a transient path in a narrow window was not read in full.
- Whether `showViewerFor` needs a store at all for a path with no bytes was read from the binary kinds' path, not
  tried with a `marxy:` path.
