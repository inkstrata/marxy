# Design principles

The rules every change follows, a one-line fix as much as a new subsystem. The checks in `pnpm check` enforce some
of them; the rest rely on whoever writes and reviews the change. A rule that keeps being broken is a check that has not
been written yet.

They come from a review of the whole code base in November 2026. The core was sound: the byte buffer, the parser,
the sanitiser, the registries. The problems were at the seams: the same idea implemented several times, every
folder importing every other, a few functions thousands of lines long, and tests that pass on only one machine.
Each of those started as a narrow change that was reasonable on its own. Where the code still breaks a principle,
the principle says so: do not copy the exception.

## Before a narrow change

1. **Find the owner.** Most problems belong to a concern that already has one place in the code (the table below).
   Make the fix there, not where the symptom shows.
2. **Look for copies.** Search for the function, selector or check you are about to touch (`rg`). If it exists twice,
   a fix to one copy is half a fix: fix every copy, or route your caller through the owner.
3. **Add nothing global.** Do not add a `document` or `window` key listener, a module-level singleton, a new
   `appHandle()` call in a leaf module, a new "is a modal open" selector, or a new copy of a helper.
4. **Keep the narrow fix narrow.** If the right fix is structural (merging copies, splitting a function, moving a
   module), make the smallest correct fix and add a row to `work/todo.md` for the structural work. Do not grow the
   workaround, and do not restructure as a side effect of a fix.
5. **Check work in flight.** Before you move or split a file, check whether an open pull request or a live branch
   changes it (`pnpm work`, `gh pr list`, the `Branch` cells in `work/todo.md`). If one does, wait or coordinate.

## One owner per concern

Every decision that cuts across the app has one implementation. Before writing a helper, a check or a mechanism,
look for its owner. If there is none, make one, and do not add a second.

| Concern | Owner | Exceptions in the code today; do not add more |
| --- | --- | --- |
| Which paths and handles the shell may touch | `src-tauri/src/scope.rs` and `scope/`: `scope::check` with a `Need`, the served rule for what a document loads (`scope::served`), one handle check | none |
| Every privileged operation | the `Shell` interface, implemented in `shell/tauri.ts` and `shell/memory.ts` | none |
| What this shell can do | its record, `shell.can` (`ShellCan` in `packages/shell-api`) | places that look whether a call is there; `check-shell-can` counts them |
| Which chord runs what | the keymap (`keys/keymap.ts`), read from the command registry (`commands/registry.ts`: a command's `key` and `keys`); palette and keyboard share one list, and every place that shows a chord asks the keymap | about ten `document` and `window` keydown dispatchers, ordered by capture phase and `stopPropagation`; a sheet's, a viewer's, a panel's and the Line's own keys are written where they are heard |
| Which menu a right-click or the menu key opens | the right-click's owner (`menu/context.ts`): one `contextmenu` listener, and the command `menu.open` for the menu key and Shift+F10; a surface gives its menu with `provideMenu` and takes it back in its `destroy` | none |
| Who has the keyboard: the page, a menu, the Line, a sheet, a modal | `keys/owner.ts`: `keyOwner`; for what is under a menu, `dialogOver`; for the dialog itself, `dialogAround` an element and `layerOver`, the one a menu is drawn inside | `inEditable` is defined twice; whether the Line is open is asked by its id in `commands/paste.ts` and `commands/navigation.ts`; what has the focus inside the page is still asked by each handler |
| Which document an office file's bytes hold, whatever its name says | `packages/core/src/office/held.ts`: `containerOf` for the head, `heldInZip` for a zip's parts; RTF is `startsAsRtf` | a workbook's bytes are read by the shell (`tables/sheets.rs`) |
| Where a written name or a link leads | `names/`: `leadsTo` for a name, `followLinkFrom` for a link (`linkHere` before it is followed) | a book's links and a scratch page's have no folder to be read from |
| That a pressed link is the app's, never the webview's | `keepLinks` (`names/kept.ts`), once for the window: no link navigates, and a middle click reaches the page as Mod+click; what following does is written where the page hears its clicks | none |
| Whether an address opens with a scheme | `opensWithScheme` (`packages/core/src/sanitize/urls.ts`), which the app's `hasScheme` (`names/link-target.ts`) asks; the address a browser is given is `sanitizeHref`'s | `link-target.ts` refuses any scheme's shape in a path already taken apart; `book/xhtml.ts` and `book/package.ts` test the shape themselves, so a book's link to `plan.md:68` is text; `office/odf.ts` and `render/link-host.ts` look at a picture's address and at a link's words |
| A work limit on untrusted input | `budget()` (`packages/core/src/util/budget.ts`) | some readers carry their own (`XmlBudget` in `office/xml.ts`) |
| Text helpers in core | `packages/core/src/util/text.ts` (line starts, offsets, trimming, and `linesOf` / `lfLinesOf` for a text's lines); `utf8Length` in `util/count.ts` (a string's length in UTF-8 bytes, exported from `@marxy/core`) | several readers split lines themselves |
| Where the reader is | the place: the view's `position()`, in Source `sourcePosition()`, always bytes of the store's document (in Source through what is typed and not in it, `source/typed.ts`); the section: `sectionHere` (`frame/section-here.ts`), which the address, the Outline's mark and the Clip drawer ask. The page kept behind Source is older than the text and is never asked there | a kind with an outline of its own finds its row by the place |
| What is typed and not saved, kept for the start after a crash | `drafts/`: the keeper writes and empties it, asked by the stores, the views and the close question, and the offer (`offer.ts`) what no open document holds, from an earlier start or a document closed since; nothing else writes a `draft-NN` | none |
| What the settings files say now, and that one changed | `theme/settings-folder.ts`, the one watch on the settings folder and its `looks/`; `config.toml` is read and handed on by `theme/config-file.ts` (`configFile.onChange`), the look files by `look/store.ts`; a file that does not read leaves what it last said standing | a theme of the reader's own is watched by `theme/user-theme.ts` |
| What follows a path when a file or folder is renamed or moved | `files/moved.ts`: `move(from, to)` once, each holder registered by the module that keeps something under a path (reading place, Recent and pins, tabs, saved sets, kind chosen, reading choices, margin notes, trust, earlier copies, unsaved changes that wait for an answer); `scripts/check-path-holders.mjs` names a holder that is missing | how an open file's bytes were read, and the notes on a Save As, follow through the document store |
| Whether two paths are the same file | `files/spelling.ts`: a path, a column page's folder with it, is spelled as the disk writes it when the reader opens it, and what is kept under a path compares it letter for letter | open documents and what a watch hears, by `sameFilePath` (`packages/core/src/index-model/paths.ts`), which folds the case of a Windows path without asking the disk |
| A file's extension | `extensionOf` and `dotExtensionOf` in `packages/core/src/index-model/paths.ts` (the app imports it by that path, as it does the other index-model helpers) | none in core or the app |
| Counted words the reader sees | `plural` in `frame/dom.ts` in the app; `plural` in `packages/core/src/util/count.ts` for the text core writes, since core cannot import the app (both group the digits: 1,234 files) | 18 other definitions print the bare number (1234 files); 5 more group the digits (`book/index.ts`, `reading/index.ts`, `reading/rows.ts`, `left/panels/metadata.ts`, `line/scopes-rows.ts`) |
| What a kind is called | `packages/core/src/kind/words.ts`: three tables (file-type rows, pane viewers, reader kinds), each entry a noun, a title form and a verdict form; every list that names a kind reads from them (`aNoun`, `aTitle`, `rowNoun`), and `words.test.ts` fails on a row, viewer or reader kind with no entry. The phrase for a file with no reading is `NO_READING`, and its sentence `noReadingFor` | none |
| A size the reader sees | `sizeWords` (`5.1 MB`, one decimal dropped when zero, the unit chosen after rounding; a count that is not a number, or is negative, reads `—`) and `sizeTitle` (the exact bytes, for a tooltip) in `packages/core/src/viewer/size.ts`, both exported from `@marxy/core` | `viewer/archive-read.ts`: its refusal sentences are the shell's, which prints the same words, so the two must change together; `commands/copy-write.ts`: decimal units, as the clipboard and the system's own size labels say them; the other formatters (`reading/rows.ts`, `reading/notebook.ts`, `reading/lines.ts`, `scale/class.ts`, `highlight/tier.ts`, `office/rtf-text.ts`, `frame/model/versions.ts`, `left/versions-model.ts`, `left/panels/export.ts`, `read-as/show-rendered.ts`, `settings/privacy.ts`) are unmigrated, not exceptions; a tracker row moves them |
| A sum of an archive's sizes | `sumWords` in `packages/core/src/viewer/archive.ts`: "at least" when a size is not said or an entry is not listed, "not said" when none is | none |
| A recording's length the reader sees | `durationWords` (rounded once, then split, so never "60 s"; a length no file can have reads "length not known") and, with "about" for an estimate, `lengthWords`, in `packages/core/src/viewer/media.ts` | none |
| Whether a day is on the calendar | `isCalendarDay` in `packages/core/src/util/day.ts`: a date in a document that is not is left as written | none |
| Errors from Rust commands | `ShellError` (`src-tauri/src/error.rs`) | `commands/os.rs` defines a second one; many commands return `Result<_, String>` |
| Limits and failures of a binary reader | `Limits` and `Fault`, as in `archive/`, `tables/`, `outlook/` and `legacy_office/` | none |

## Dependencies point one way

- Packages never import the app, and `packages/core` uses no DOM and no Node (enforced).
- Import core from the package, `@marxy/core`. If the name you need is not exported, export it from
  `packages/core/src/index.ts` instead of importing from `@marxy/core/src/...`. Most of the app still uses the
  deep paths; `check-coupling` counts them and fails on one more.
- A module gets what it needs as arguments: an interface holding only the calls it makes. Viewers, renderers,
  document code, Source and the view do not call the global `appHandle()`; the composition root and command handlers
  pass them what they need.
- A folder that many others use (the helpers in `frame/dom.ts`, `pane/`) does not import the folders that use it.
  Folders that import each other cannot be moved, tested or understood alone. `check-coupling` holds the pairs that do
  and the calls to `appHandle()`, and both may only shrink; an interface taken as a type is how a pair is undone.

## The keyboard decides once

- A new chord is a `key` or `keys` entry on a command in the registry, not a new listener.
- Something that takes the keyboard (a sheet, a menu, a popup) marks itself so that the existing owner checks
  find it. A `<div>` modal uses `role="dialog"` and `aria-modal="true"`, a menu `role="menu"`, for `keyOwner`.
- Do not fix a key bug by adding `stopPropagation`, switching to the capture phase, or reordering listeners. Find the
  dispatcher that should own the key, and give it the key.

## Functions short enough to read

- `createRenderedView`, typeset's `attach()`, and the archive viewer are closures over hundreds of
  `let`s and nested functions. New behaviour goes in its own module with explicit inputs, called from the factory,
  not as one more nested function and one more `let`. `check-coupling` holds the files over 1,500 lines to their size.
- A listener, observer, timer or subscription is removed in the same change that adds it, on the owner's
  `destroy`.
- Keeping the page still: the rendered view already has several ways to hold the scroll position. Use one of them
  and say which. Never add another. The same goes for "where the reader is": use an existing place type.

## Untrusted bytes get a budget

The rule is in [Architecture](architecture.md#work-on-untrusted-files). On a narrow change: every loop over a
file's bytes, lines, nodes, entries or nesting has a limit from `budget()`, and a quadratic step is a bug even when
small files are fast. Common quadratic steps: a join over every path prefix, `shift()` in a breadth-first walk, a
rescan per nesting level. Prove the limit with a hostile input, as in `packages/core/src/util/hostile-input.test.ts`.

## Two implementations only with a test that holds them equal

The Tauri and in-memory shells, and the Rust and TypeScript archive readers (the TypeScript one reads archives
nested inside archives), exist twice for a reason. They share fixtures, and a test fails when they disagree. A fix
to one goes into the other in the same change. Anything else exists once.

## Platform code at the edges

In Rust, `cfg(windows)`, `cfg(unix)` and `cfg(target_os = …)` go in small platform functions. They do not go
inline in logic: `atomic_write.rs` and `main.rs` show how that reads. In TypeScript, whether this is a Mac is
`isMac()` in `apps/desktop/src/platform.ts`; do not write another. The shells name the platform for themselves
(`shell/memory.ts`, `shell/tauri.ts`), and `frame/branch-info.ts`'s `MAC` also matches iPhone and iPad.

## Tests wait for conditions, not time

- A new browser test has no fixed sleep. It waits for something the reader would see or the app announces: an
  element, a `marxy:` event, the typesetter going idle. If nothing observable exists, add a hook registered in
  `scripts/registry.json`.
- Boot the app once per file, and share setup through `apps/desktop/test/support/` instead of pasting it.
- Record timings; fail on one only when the budget is what the test is for and holds on a hosted CI runner with room
  to spare.
- A test that passes only on one desktop is not finished.

## What the app says about a file

Every surface that says what a file is, how it was told, or why it cannot be read follows one writing rule. The
words are a table (see "What a kind is called" above), so the rule is about order and restraint.

1. **The verdict first, in a line.** Lead with what the file is, in words a person uses: "PNG image", "Sketch design
   file", "SQLite database", "Bytes, your choice". Reasons and facts come after it, never before.
2. **Where the verdict came from, in a word or two:** *from its name*, *from its first bytes*, *from its shape*
   (prose, verse, a log), *your choice*. Name only what decided. When the name and the bytes disagree, say so in one
   clause ("its name says .png, its bytes say ZIP"), because then it matters.
3. **Three degrees of certainty, no others.** Plain for what the bytes prove ("PNG image"). *Probably* for a guess
   from the name or the shape, after the noun ("Verse, probably"). *One of* when the name fits several kinds. No
   "seems", "likely", "appears" or "may be".
4. **Reasons one step away.** Past the verdict and its source, every reason is behind a disclosure (*Why?*) or in the
   Metadata panel. A surface shows at most one sentence before the disclosure.
5. **A number only where it decides something.** Size goes in a fact row, not a sentence. A limit is named only when
   the file is past it, and then once: "Too large to colour: 5.1 MB". Hex belongs in the first-bytes row and X-ray.
   The reasons can say "it is not text"; the counts behind that are for the disclosure.
6. **One word for one thing.** One name per kind in every list. One size format, `5.1 MB`, with the exact bytes in a
   tooltip. One phrase for no reading: **No reading**, and "Marxy has no reading for <kind>" in the one sentence that
   explains it. A file nothing identifies is an **Unknown kind**.
7. **End on what the reader can do,** named as its button or key: "Open", "Read as…", "r reads it another way". One
   action, not a menu in prose.
8. **The reader's words, not ours.** No library names (pdf.js), no internals (sqlite_master, detector ids, "bomb",
   NUL), no byte-level terms outside the bytes rows. The house style stays: full words ("cannot"), plain sentences, no
   exclamations.

Where code still breaks the rule, the surface says so in its own row of the tracker; do not copy it.

## Every check runs somewhere

A gate, probe or check runs in a `pnpm verify` tier or in CI. Otherwise its header and [Testing](testing.md) say it
is run by hand, and why. A check that never runs stops being true.

## Structure changes stand alone

A move, split or merge changes no behaviour and lands in its own pull request, after the in-flight branches that
touch the same files. Review compares behaviour before and after, so mixing structure and behaviour in one pull
request hides both.

## Shapes to copy

When something new needs a design, model it on what already works:

- **The byte buffer and `splice`:** one way to change a document, with byte provenance kept.
- **The command registry:** one list, one shape per entry, read by the palette and the keyboard.
- **The kind registry:** a new file type is one entry ([File types](file-kinds.md)); what the app calls it is one entry in the kinds table.
- **`scope::check` with a `Need`:** the question asked in one place, with what is needed stated.
- **`Limits` and `Fault`:** limits as data, failures as values.
- **`Shell` with two implementations:** privilege behind one interface, testable without a window.
