# Hunt 10's rows, made ready to build

Hunt 10 (`runs/2026-12-18-hunt-10/`) left 22 rows, B174 to B195. This note holds what a builder needs beyond the row:
the fix's shape at the concern's one owner, the tests and their files, the order, and the files other branches touch.
Every cause was checked against `origin/main` at `d06bc042` (18 December, after #1056 and #1059); the rows carry the
line numbers as they are there.

The hunt named one structural problem: a rule kept at every site instead of by its owner. Three rows are that problem
and each gets an owner here: held keys (B174, with B185 beside it), the document as the reader has it (B177), and what
counts as prose (B175, B176).

## Order

The week's queue (`weeks/2026-12-18.md`) takes the S1s and the S2s in Next, in "Order of work" order: data loss first
(B195, B174), then cause rows by how much they cover (B177 six findings, B179 four, B180, B178 and B183 two each), then
the rest by severity and tracker order (B181, B182).

| Piece | Row | Branch | Size | After | Files it holds |
| --- | --- | --- | --- | --- | --- |
| 1 | B195 | `typed-after-answer` | S | | `document/open.ts`, `open-read.ts`, `open-viewer.ts`, `open-store.ts`, `open-state.ts`, `view/rendered-view.ts` (one accessor), `docs/architecture.md` |
| 2 | B174 | `held-keys` | M | | `keys/` (a new `event.ts`), `pane/keys.ts`, `selection/bind.ts`, `tray/page.ts`, `frame/tab-row.ts`, `explorer/page.ts`, `studio/fit.ts`, `selection/verb-menu.ts`, `palette/view.ts`, `palette/early-chords.ts`, `scripts/check-listeners.mjs`, `docs/keys.md` |
| 3 | B177 | `typed-readers` | M | | `commands/edits.ts`, `commands/compare.ts`, `commands/kind-tools.ts`, `left/panels/versions.ts`, `line/scopes-rows.ts`, `line/go.ts`, `read-as/ladder.ts`, `frame/branches/clip.ts`, `palette/view.ts` (the Line's open, one line), `scripts/check-whole-store.mjs`, a new allowlist |
| 4 | B179 | `columns-back` | M | 2 | `explorer/page.ts`, `explorer/table-model.ts`, `docs/using-marxy.md` |
| 5 | B180 | `columns-hidden` | S | 4 | `explorer/page.ts` |
| 6 | B178 | `chord-labels` | S | | `keys/keymap.ts` (`shownChord`), `palette/commands.ts` (`keyLabel`), `commands/source-edit.ts`, `commands/frame.ts`, `docs/keys.md` |
| 7 | B183 | `goto-canonical` | S | | `explorer/goto.ts`, `explorer/model.ts`, `commands/collection.ts` |
| 8 | B181 | `log-no-head` | S | | `parts/reading-parts.ts` |
| 9 | B182 | `notes-move-twin` | S | | `notes/anchor.ts`, `notes/store.ts`, `packages/core/src/operations/move-section.ts` (if the move must hand back its mapping) |

Paths are under `apps/desktop/src/` unless they say otherwise.

### Overlaps with work in flight

Open pull requests on 18 December: #1061 (`test-reds-win`: three test files), #1060 (`hunt-10`: `work/` only),
#1055 (`geometry-table-6`: `render/incremental.ts`, `view/mounted-set.ts`, `docs/architecture.md`), #1047
(`file-words`: `work/` only), #1033 (the plan: `work/` only), #1006 (`source-open-stall`: `view/mounted-set.ts`), #949
(`palette-hold`: `kinds/quiet-dates.ts`). Not pushed: `menu-panels` (F88), on Osiris only, which touches
`frame/branches/clip.ts`, `frame/branches/kits.ts`, `left/frame.ts`, `left/panels/*` and `settings/settings.ts`.

- **B195 and #1055** both edit `docs/architecture.md`, in different paragraphs (the open queue, the geometry table): no
  conflict in the text; whichever lands second rebases.
- **B177 and `menu-panels`** both edit `frame/branches/clip.ts` (B177: the copy rows read the document as typed;
  F88: the rows' right-click). B177 rebases over F88 if F88 lands first, or leaves `clip.ts` to the last commit.
- **B174, B179 and B180** all edit `explorer/page.ts` (B174: the keydown handler at `:794-860`; B179: `enterFolder`,
  `goUp`, the kept view; B180: `toggleHidden`, the pick at `:376-383`). Built in that order.
- **B174 and B185** share the key helper (below); B185 comes after B174.
- **B174 and B89** (top-up) both edit `frame/tab-row.ts`; B89 comes after.
- **B174 and F50** (the Look kit, not queued): F50 removes `studio/`, so whichever lands second drops or keeps
  `studio/fit.ts`'s call.
- **B182 and B160** (Later): B160's empty worktree `move-section-blank` is for `operations/move-section.ts`. Nothing is
  pushed; whoever starts second rebases.
- **B175, B176, B190, B191**: all in `packages/core/src/transforms/` and `operations/`; see their section.

## B195: typing after the reader's answer is lost

**Checked.** `document/open.ts:223-224` sets `s.answered` and takes `s.typedBase` at each `openReplacing`;
`open-read.ts:228` and `open-viewer.ts:65` skip `typedSinceAsked` (`open-store.ts:54-61`) when `answered` is set. The
reopening after the answer is a fresh `openReplacing` (`open.ts:320-345`, `attempt(true)`), so its base is already
taken at the answer. Two things make the late typing pass unseen: the `answered` skip, and the base's `unfolded` flag,
a boolean. Text typed in Source before the open began is unfolded, so `base.unfolded` is true at the answer and
`typedSinceAsked` returns false for any later Source typing, which is also unfolded.

**Shape.** The owner is `typedSinceAsked` in `open-store.ts`. Drop `answered` (the field in `open-state.ts:110`, the
parameter of `openReplacing`, the two skips). Keep in the base, for each view over the store, what its Source holds
(its editor's document, which CodeMirror keeps as an immutable value: compared by identity, it costs nothing), in place
of the boolean; `typedSinceAsked` is true when the store took an edit since the base or any view's Source document is
not the one kept. One accessor on the view returns it (`sourceDoc(): unknown | null`), beside
`sourceHasUnfoldedEdits`; nothing else is added to `rendered-view.ts`. Save and open needs nothing more: the save
finishes before `go` runs, and the reopening's base is taken after it.

**Docs.** `docs/architecture.md:254`: replace "Typing after the reader's answer, during the reopening's own read, is
not asked about again, and Source text typed before the open began counts only once folded." with: typing after the
answer, during the reopening's read, is asked about again in the same open, and the landing compares each pane's
Source text with what it held at the answer, folded or not.

**Tests.** `apps/desktop/test/open-typed-during-read.test.mjs` (mapped for `apps/desktop/src/document`). New case
beside the Open without saving case at `:109`: type in Source, open a slow file, answer Open without saving, type again
during the read; the question shows again and the second typing is in the page. A second case for Save and open. A
third: answer, type nothing, and the open lands once (no second question). The probe
`runs/2026-12-18-hunt-10/probes/UNO/p6.mjs` has the slow-read setup.

## B174 and B185: one rule for whether a key event may act

**Checked.** The keymap's two dispatchers drop repeats each with their own line: `pane/keys.ts:184` and
`selection/bind.ts:281`, `:316` (`event.repeat && !command.repeats`). Every other handler is on its own:
`tray/page.ts:126-138`, `frame/tab-row.ts:651-669`, `explorer/page.ts:794-860` (`.` at `:845`, `v` `:846`, Space
`:840`, `c` `:849`), `studio/fit.ts:363-392` (`1`/`2` at `:380`, Space `:384`), `selection/verb-menu.ts:515-565` (Enter
at `:531`; #1059 reshaped the menu, the gap stays), `palette/view.ts:1861-1915` (the summoning chords, Mod+. at `:1893`,
`:1903`), `palette/early-chords.ts:14-24`. `docs/keys.md:25` promises the rule.

**Decision: the narrow helper first; Q2 absorbs it.** B174 is S1 data loss and Q2 (the one key router) is L and waits
on the menu work, so this does not wait for Q2 (AGENTS.md: the narrow fix and a row). The helper is written so that Q2
keeps it: Q2's router will ask it once, before it hands the event to whatever owns the keyboard, and the call sites
added here then go. B185's half (a chord given by its character) lives in the same module, after B174, and Q2 takes it
the same way. Q2's row says so.

**Shape.** `keys/event.ts` (the keymap's folder, the concern's owner): `mayAct(event, { repeats?: boolean })`, false
for a repeat unless the action repeats, and false for a stray Ctrl, Alt or Meta on a bare key (a handler that wants a
modifier says so). `pane/keys.ts` and `selection/bind.ts` call it in place of their own lines; each handler above calls
it before it acts. Arrows, PageUp and PageDown in the explorer and the verb menu repeat (they only move). The check: a
second rule in `scripts/check-listeners.mjs` (already run by `pnpm check`, so `scripts/check.mjs`, an owner path, is not
touched), counted per file in `scripts/allowlists/listeners.json`: a `keydown` listener outside `keys/` whose body reads
`.key` and never calls `mayAct(` counts, and the count may not grow. Every site above leaves the count.

**Tests.** One new browser file, `apps/desktop/test/held-keys.test.mjs`, one case per site with
`page.keyboard.down` and repeated `keydown` events carrying `repeat: true`: the Tray's `d` removes one piece; Delete on a
tab closes one tab; `.` in the columns flips hidden names once; Space in Fit answers one round; Enter in the verb menu
runs once; Mod+Shift+P leaves the Line open; Mod+. pins once. `scripts/verify-map.json`: add it under
`apps/desktop/src/keys`, `tray`, `frame`, `explorer`, `studio`, `selection` and `palette`. A unit test for `mayAct` in
`keys/event.test.ts`; `scripts/check-listeners.test.mjs` gets a case for the new rule.

**B185 after it.** The page keys already match by the character typed: `typedCharacter` (`selection/bind.ts:112`) and
`isAltGraphText` (`pane/keys.ts:88`), proved by `palette/commands.test.ts:313-329`. The Mod chords do not
(`palette/chords.ts:15-22` holds `{ key: '/', shift: false }`, `palette/early-chords.ts:18-19`), nor do the `~`
handlers (`explorer/page.ts:854`, `left/frame.ts:555-562`). Move those two helpers into `keys/event.ts`, which also
keeps `palette/` from importing `selection/bind.ts`, and route `paletteChordFor` and both `~` handlers through them.
Tests in `keys/event.test.ts`, `palette.test.mjs` and `explorer-columns.test.mjs`, all mapped.

## B177: the document as the reader has it

**Checked.** The writers of a whole store already have their owner: `foldWholeStore` (`commands/edits.ts:26`), and
`scripts/check-whole-store.mjs` fails on a store write that does not say where Source was folded. The readers have
none. The seven named in the row read `store.snapshot()` without a fold (all still so at `d06bc042`):
`left/panels/versions.ts:295`, `line/scopes-rows.ts:447`, `commands/compare.ts:266` (`showVersionChanges` takes the
snapshot it is given), `commands/kind-tools.ts:14-20`, `:50-58`, `line/go.ts:18-22`, `read-as/ladder.ts:149-173`,
`frame/branches/clip.ts:78-81`. Export, Compare with a file, the table lens and Copy as fold first
(`left/panels/export.ts:323`, `commands/compare.ts:319`, `kinds/table-lens.ts:90`). 84 lines in the app read
`snapshot().buffer` or `.text`; most redraw a panel on a store event and are for B89's redraw, not this row.

**Shape.** Beside `foldWholeStore` in `commands/edits.ts`: `asTyped(store): Promise<DocumentSnapshot | null>`, the
fold and then the snapshot. Every command, copy and comparison above takes it in place of `snapshot()`. The Line reads
its scopes synchronously as the reader types (`:N`, a copy's row), so the Line folds the focused pane's Source once when
it opens (`palette/view.ts`, its open), and its readers then see the typed text with no fold per key. Read as bytes over
typed Source folds before it shows the bytes. The check: `check-whole-store.mjs` counts, per file, the lines that read
`snapshot().buffer` or `snapshot().text`, against a new `scripts/allowlists/whole-store-readers.json`; the count may
not grow, and the seven sites leave it.

**Tests.** One new browser file, `apps/desktop/test/typed-readers.test.mjs`: type in Source, then each of Compare with
an earlier copy (shows the typing), Copy release notes and Copy output (copy the typed text), `:N` past the saved
file's end (lands on the typed line), the Clip panel's copy and byte count, and Read as bytes (the bytes include the
typing). `scripts/verify-map.json`: add it under `apps/desktop/src/commands`, `line`, `read-as`, `frame` and `left`.
`scripts/check-whole-store.test.mjs` gets a case for the reader count.

## The other S2s

- **B179** (columns and Back). `explorer/page.ts:497-514` (`enterFolder`, `goUp`), the kept view
  `explorer/table-model.ts:100-103` (`table` and `sort` only), `showHidden` at `:101`. Shape as the row: each move is
  the tab's address (`marxy:files:<folder>`, the same replace Go to folder makes, so `window-tabs.ts` keeps it as a
  step of Back), and the kept view adds the cursor's row key and the hidden flag. One change: the kept view is keyed by
  the address, so the two halves land together. Tests in `explorer-columns.test.mjs` (go into `sub`, open a file, Back
  lands in `sub` on the file) and `explorer-table.test.mjs` (the cursor and the hidden flag survive Back); both mapped.
- **B180** (hidden files). The pick is matched after hidden names are filtered (`explorer/page.ts:376-383`, `pick` at
  `:83`), and `toggleHidden` (`:779`) never checks the cursors. XPL-04 (case-blind pick on Windows) stays with the
  row as plausible; a builder on Osiris checks it under `check:tauri` before changing the match. Tests in
  `explorer-columns.test.mjs`.
- **B178** (chords shown off a Mac). The label owner is `shownChord` in `keys/keymap.ts:19`; `keyLabel`
  (`palette/commands.ts:135-150`) prints `Ctrl` for both `Mod` and `Ctrl`. A spec with a literal `Ctrl` is a Mac's
  (`commands/source-edit.ts:53`), so `shownChord` gives nothing for it off a Mac. Toggle task (`:70`, `Ctrl+Shift+T`)
  and Toggle comment (`:72`, `Ctrl+Shift+C`) then show no chord off a Mac, which the row allows; giving them free chords
  is a later choice. Next and Previous tab (`commands/frame.ts:160`, `:172`) are the same case. Tests: `keys/keymap.test.ts`
  (no shown chord off a Mac is a literal `Ctrl` one; no shown chord is another command's) and `palette/commands.test.ts`.
- **B183** (Go to folder spelling). `explorer/goto.ts:60`, `:69`, `:108` call `files.mark` and drop its answer;
  `commands/collection.ts:45-56` compares raw strings; `plainPath` at `explorer/model.ts:41`. Tests:
  `explorer/model.test.ts` for `plainPath` (`C://`, `C:\\`), `explorer-places.test.mjs` for one place from three spellings
  and the own-folder refusal; both exist and are mapped.
- **B181** (a log with no heads). `parts/reading-parts.ts:227-232`: a line with no head joins the open entry. Shape:
  when no drawn line of the block has a head, each line is its own entry; the scan is over the block's drawn lines, which
  the loop already walks. Test: `part-copy.test.mjs` (a JSON-lines log and a bare-message log copy one line per `c`).
- **B182** (a note on a repeated line after a move). `notes/anchor.ts:92-112` (`followOne` calls `nearestKey` at `:98`,
  `:112`). Shape: the move hands its old-to-new range map to the follow (`notes/store.ts:146`, `follow`), and a note
  inside a moved range follows the map before the nearest same key is tried. Test: `notes/anchor.test.ts` for the map,
  and a browser case in `notes-kit.test.mjs` (three sections, a note on A's second fence, A moved last).

## The rest

Later and the real window. Every cause still stands at `d06bc042`; the rows carry the corrected lines, the owner and the
test file. Three rows were two changes each and are split, under new ids:

| Row | What changed here |
| --- | --- |
| B175 | Inline spans only (raw tags, entities, `{#id}`, destinations, autolinks): one guard in `mapInline` (`transforms/prose.ts:263`), the `LOCATOR` moved there from `case.ts:9`, read by `KEEP` too, since Title and Sentence case bypass `mapInline`. M |
| B196 | New, split from B175: raw HTML blocks (`<script>`, `<style>`, `<pre>`), kept by `protectedSpans` (`prose.ts:158`). Every transform that uses it changes. S, after B175 |
| B176 | Slack and Jira only (`transforms/markup.ts`'s dialects). S |
| B197 | New, split from B176: Plain text keeps an HTML block's words (`operations/plain-text.ts:64`). S |
| B186 | HTML pages only: the cause is `viewerPlace` (`position/reading-persistence.ts:268-273`), not `page-place.ts`. S |
| B198 | New, split from B186: the office viewers take `remember` as the book does (`viewers/index.ts:89-101`). S |
| B185 | Moves the existing `typedCharacter` and `isAltGraphText` into `keys/event.ts` (above). S, after B174 |
| B188 | The row said the old column tab closes first. It closes after `open` resolves, which is when the question shows, not when the open lands. The fix is to close it on `onLanded`. S |
| B193 | Up to M: the four state files load by four paths; split per file if they cannot share the reporter. |
| B194 | S to M: hearing the reader early must not add a window `wheel` listener (`rendered-view.ts:1714`: WebKit repaints for one). |
| B187, B189, B190, B191, B192, B184 | Lines corrected; owners and tests named. |

The transform rows run in one order, since they share `packages/core/src/transforms/`: B175, then B196, then B190.
B191 and B197 are in `operations/` and stand alone.

## Seen in passing

- B125 (Later, hunt 09) may be half done: `codeUnits` (`parts/reading-parts.ts:188-232`) now makes a log's entry its head
  and continuation lines through `logHead`, which is the row's log half. Its patch half (a hunk closes at `diff --git`)
  was not checked. Someone should check it and narrow the row.
- F42 is still in Next though `explorer-metadata` merged (#1049). Its words say it waits for F63, which merged with
  #1056. Someone should check that and remove it with the next tracker pass.
