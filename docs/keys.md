# Keys

Every key and chord, by where it applies. "Mod" is Ctrl on Windows and Linux and Cmd on macOS. The
authoritative list is in code: each command's `key` and `keys` in the registry (`apps/desktop/src/commands/`,
gathered by `commands()` in `commands/index.ts`), read by the keymap (`apps/desktop/src/keys/keymap.ts`).

## How keys are dispatched

The keymap (`apps/desktop/src/keys/keymap.ts`) owns which chord runs which command, and every place that shows a
chord asks it. Three listeners hear the keys, in this order:

1. Pane chords (`PANE_CHORDS`, `apps/desktop/src/pane/keys.ts`) and the Line's chords (`palette/chords.ts`) are caught
   first, on the window: the pane chords by physical key. Their tables say only how a chord is heard; the keymap says
   which command it runs.
2. Then the command registry (`installCommandKeys`, `apps/desktop/src/selection/bind.ts`): the first
   command whose key matches and whose condition holds runs. Then the focused viewer's own keys.

Whether a key is the page's at all is asked of `keyOwner` (`apps/desktop/src/keys/owner.ts`): an open menu, the Line, a
sheet or a modal has the keyboard while it is up. The pane chords, the command registry, Enter on a selection, the
frame's two Escapes, the left section's keys and the archive filter's Escape ask it. Not every handler does yet: a log's
level filter and the peek in Links hear Escape on the whole document without asking, and the viewers' keys and paging
look at what is around the key's target instead.

The menu key and Shift+F10 are a command's like any other (`menu.open`): outside a field and under no dialog, they open
the menu of what has the focus, asked of its surface by the right-click's owner (`apps/desktop/src/menu/context.ts`): a
tab's, a table lens cell's, a transcript's turn's, a panel's cursor row's, a Kits row's, a rail button's, the divider's,
and anywhere else the page's selection's; where nothing answers (no selection, a part with no verbs), the window's menu.

Single-character keys and two-key sequences (`g g`) are **page keys**: they act only when the page or
nothing has focus, the `verbs` setting is on, and no field, editor, menu, dialog or list has focus. A
sequence's second key must come within 900 ms. Inside a field or the Source editor only global chords
act. A held key runs its command once, so `d` held removes one part; the same holds for the keys the pages and menus hear themselves (a tab's Delete, the column page's `.`, Fit's answers, the verb menu's Enter, the Line's chords, every verb of a row in the left section, `u` for undo there included), which ask `mayAct` in `apps/desktop/src/keys/event.ts` before they act. Only what is reversible or only moves repeats: the cursor (`j` `k` `h` `l`, `Shift+J` `Shift+K`, `[` `]`, `g g`, `Shift+G`), Alt+arrows (select, or move the part), undo and redo (`u`, `Shift+U`, Mod+Z), text size (`=` `+` `-`, Mod+= Mod+-) and tab cycling. Back and forward run once per press. A few Source chords are written with `Ctrl` and exist on macOS only; off a Mac the Line, menus and palette show no chord for them (`shownChord`). A held key that opens a file (Enter from the Line or the column page, `Shift+O` there), unfolds a fold in Source, or does anything in the left section that is not a move takes its hold with it: the repeats are swallowed wherever focus goes next, until the key is released (`carryHold` in `apps/desktop/src/keys/held.ts`), so they never type into the text that took focus. `Shift+J` on the last row of a list there, and `Shift+K` on the first, hand their hold over the same way: with no row to move to, a repeat would untick the row just ticked. A match in Search has its file's tick: `Shift+J` there ticks the file once and goes on to the next file, over the matches in between.

A key that belongs to an input method's composition (Japanese, Chinese, Korean and other IMEs) is the input method's,
never Marxy's: the Enter that confirms a candidate and the Escape that cancels one do nothing else. A margin note being
written stays open, the transform sheet adds no step, the go-to boxes (hex offset, PDF page, database row) do not jump,
Find neither steps nor closes, and no sheet, menu or panel closes. Every handler that reads Enter or Escape
asks `composing` in `apps/desktop/src/keys/event.ts` first, which also catches the keydown a WebKit window sends as a
composition ends (keyCode 229, with `isComposing` already false); `check-listeners` fails on one that does not, and on
a test of `isComposing` alone.

## The cursor

| Key | Does |
| --- | --- |
| `j` / `k` | next / previous part at this level |
| `l` / `h` | into the part / out to its holder (a heading stands for its section) |
| `J` / `K` | grow / shrink a run of parts |
| `]` / `[` | next / previous top-level heading |
| `g g` / `G` | first / last part |
| `Enter` | the verb menu for the part (or for any selection), the one a right-click opens; it names every verb the verb bar does |
| `Esc` | leave "only this" or a lens, then put the marks of what changed away, then clear the cursor |
| Alt+Shift+↓ / Alt+Shift+↑ | extend to the next block / select the parent block |

## Verbs on the part under the cursor

| Key | Does |
| --- | --- |
| `c` | copy the part's bytes exactly |
| `C` | copy it as a quote with its `path:lines` |
| `e`, Mod+Enter | edit the block in place |
| `t` | tick or untick the task |
| `\` | show the part in Source (a viewer flips to its bytes) |
| `o` | open the part in a tab of its own (an archive entry, an attachment, a cell) |
| `r` | read it another way |
| `x` / `X` | x-ray: the part as stored / reveal the markup the reading left out |
| `z` / `Z` | fold the section / fold every section to its second level |
| `v` | only this part on the page (again or Esc to show everything) |
| `d` | remove the part (staged); a top-level heading takes its whole section; a part alone in its quote or item takes the holder with it; neighbours that would join keep a blank line between them; refused ("Not changed") when the result would still not parse to the same blocks, on a footnote's lone paragraph (its references would be left as text) and on a table cell |
| Alt+↑ / Alt+↓ | move the part past its neighbour (a section moves with its heading); neighbours that would join keep a blank line between them, numbered items keep their numbers in place and carry their continuation lines to a marker of another width; refused when the result would still not parse to the same blocks, and never on a table cell |
| `<` / `>` | promote / demote a heading with its section |
| `u` / `U` | undo / redo |
| `y` / `T` | collect into the tray / open the tray |
| `n` / `Y` | write a margin note / open the reply page of the file's notes |
| `R` | read the unsaved changes as a patch |
| `w` / `W` | what another program changed in this file since you last saw it: mark it and go to the first change from here, then the next, and after the last put the marks away / both sides on a page of their own |

## The Line and its scopes

| Key | Opens |
| --- | --- |
| Mod+P, Mod+K | the Line on Go (again to select its text; Esc closes) |
| Mod+Shift+P | commands (`>`) |
| Mod+/ | transforms |
| `@` `/` `#` `:` `!` `%` `~` `&` (on the page) | the Line in that scope: headings, find, search the workspace, line, change the text, lens, compare, read as |

In the Line: Enter chooses, Mod+Enter opens beside, Alt+Enter takes the scope's second choice (for
find: show only what matches), Tab keeps the result in its panel, Mod+. pins a file, Esc closes.

## Documents

| Key | Does |
| --- | --- |
| Mod+O | open files |
| Mod+N | new scratch document |
| Mod+Shift+N | fork this file beside itself |
| Mod+S | save (or open the changes page first when `review_changes` is on) |
| Mod+Shift+S | save as |
| Mod+Z / Mod+Shift+Z | undo / redo |
| Mod+A | select all (on a viewer's page: that page, not the rail) |
| Mod+F | find in the page |
| Mod+Alt+F | find and replace (Source) |
| Mod+Shift+C | Copy as… |
| Mod+V (Read) | paste the clipboard as a new scratch document |
| Mod+Alt+Shift+V | paste as plain text (Source) |
| Mod+Alt+E | open in the external editor |

## View and window

| Key | Does |
| --- | --- |
| Mod+E | switch between Read and Source; the caret is in the editor, at the reading line or where it was left |
| `g r` | Markdown from 5 MB: show rendered (the whole page, parsed first), or again back to lines |
| Mod+1 / Mod+2 / Mod+3 | Read / Read and Source side by side / Source |
| Mod+[ , Alt+← / Mod+] , Alt+→ | back / forward in the focused pane, the head buttons' history |
| Mod+\ | the page alone (hide rail, drawer and tabs) |
| F11 (Windows and Linux; macOS keeps it for the system) | full screen: the window fills the screen and the page is alone; F11 again, or Esc when nothing else wants it, leaves |
| Mod+Alt+\ / Mod+Shift+\ | open beside / close the pane |
| Mod+Alt+← / Mod+Alt+→ | focus the left / right pane |
| `b`, Mod+B (outside an editor) | cycle the left section: open, rail, hidden |
| Mod+Alt+B | show or hide the Metadata panel |
| Alt+1 … Alt+9 | the rail's buttons in order: Places, Metadata, Outline, Links, Search, Transforms, Export, Versions (and Notes, when its proposal is on) unless `rail` in config.toml says otherwise |
| Mod+Shift+E / Mod+Shift+F / Mod+Alt+R / Mod+Alt+V | Places / Search / Transforms / Versions |
| Mod+Shift+G | Go to folder (on the column page): the head's path becomes a field; Enter goes there (a name jumps in the cursor's column, a path opens the columns there), Tab completes, Esc gives the crumbs back; `/` in a column does the same |
| Mod+Shift+O | Show in columns: the open file's folder with the cursor on the file (This computer from a page that is no file); a column tab already open moves there |
| Mod+Alt+T / Mod+Alt+C / Mod+, | Look (again closes it) / Clip / Settings |
| `g t` / `g T` (on macOS also Ctrl+Tab / Ctrl+Shift+Tab, which the Line shows there) | next / previous tab |
| `g ]` / `g [`, Mod+Alt+] / Mod+Alt+[ | open the next / previous file in this file's folder, in the column page's order, in the same tab; none past either end (the chords are left to a Source editor, where Cmd+Alt+[ and ] fold on macOS) |
| Alt+W | close the tab |
| Mod+Shift+T | reopen the last tab closed |
| Mod+= or Mod++ (the number pad's too) / Mod+- / Mod+0 | text larger / smaller / default, in the look on the page or, with none, in config.toml (a PDF in front zooms instead; a page with no text of that size, such as a picture or a sheet, leaves them) |
| Mod+Alt+N | focus the newest notice |

## Looks

| Key | Does |
| --- | --- |
| `a` | the look pop-over (looks, size, measure, leading, day or night, lean back) |
| `A` | open Look |
| `+` or `=` / `-` / `0` | text larger / smaller / the look's own (they stand aside on a viewer page) |
| `N` | day or night |
| `B` | lean back |

With Look open, Tab hands the keys on: the page, the looks, the dials, the page.

| Where | Key | Does |
| --- | --- | --- |
| the looks | `↑` `↓`, `j` `k`, Home, End | move; the page shows the look under the cursor |
| the looks | `l`, or a click | wear it |
| the looks | Enter | its verbs: wear, save as new, copy its file, undo your changes, remove (yours) |
| the looks | `n` | save the look the page wears as one of your own |
| the looks | Esc | end what the page is only showing; then the page has the keys |
| both panels | `b` held | the page as Look found it |
| the dials | `↑` `↓`, `j` `k` | move between the sections |
| the dials | Enter or `l` | open a section, or shut it |
| the dials | Esc | end what is only being seen; then Look closes |
| Fit | 1, 2, Space, Backspace, Enter, Esc | the first, the second, no difference, back a step, keep, leave |

## Source editor

CodeMirror's default, history and search keys, minus the chords the app owns, plus:

| Key | Does |
| --- | --- |
| Mod+S / Mod+Shift+S | save / save as |
| Mod+B / Mod+I | bold / italic (Markdown) |
| Mod+L, Mod+D, Mod+Shift+L, Mod+Shift+K | select the line, select the next occurrence, select every occurrence, delete the line |
| Ctrl+Shift+[ / Ctrl+Shift+] (Cmd+Alt+[ / ] on macOS) | fold / unfold |
| Alt+↑ / Alt+↓ | move lines |
| Enter / Mod+Enter in the replace field | replace one / preview "Replace all…" |

The block editor (`e`) opens with the caret at the end of the block's text, after any list or quote marker, and leaves with Esc or Mod+Enter, folding the text in as one undo step. Its structure and line chords are the Source editor's: a literal Ctrl chord (Ctrl+Shift+B, Ctrl+Shift+S, Ctrl+J, Ctrl+Shift+Q, Ctrl+Shift+ArrowRight, Ctrl+Shift+C, Ctrl+Shift+T) is a Mac's and is not bound elsewhere, so off a Mac Ctrl+Shift+C is Copy as alone.

## Panels

Tab on the page hands the keys to the open panel; Tab or Esc gives them back. A panel still loading
has them from when it is asked for, and does not take them again once they are given back. In a panel: `j` `k` and
the arrows move, `l` opens or descends, `h` folds or goes up, Enter opens the row's verb menu, `O` opens
beside, Space ticks, `/` goes to the field, and each row's own single-letter verbs are shown in the
panel's foot ([using-marxy.md](using-marxy.md#panels)). The menu key or Shift+F10 opens the cursor row's menu, the
one Enter opens; a right-click on a row makes it the cursor row and opens the same menu.

In Kits (a right-click on the rail, or "Kits" in the Line): `j` `k` and the arrows move, Home and End go
to the ends, Enter or `l` opens a row and `h` folds it, Alt+↑ and Alt+↓ move the kit on the rail, `-` puts a
rule above it, Space takes it off the rail or puts it back, `s` switches an optional kit, `0` puts Marxy's
order back, Esc folds an open row and then gives the keys back. The menu key, Shift+F10 or a right-click on a row
opens the row's menu: these keys as rows, each with its key. Kits has no chord of its own.

## Viewers

| Viewer | Keys |
| --- | --- |
| Hex | arrows and PageUp/PageDown move the byte; Mod+Home / Mod+End first and last byte; Enter in Go to jumps to an offset |
| Image | ← / → previous and next image in the folder; `+` `-` zoom; `0` fit; `1` 100%; Ctrl or Cmd with the wheel zooms |
| PDF | `+` `-` zoom, `0` fit width (with Ctrl or Cmd too), `1` 100%; Home / End first and last page; PageDown or → next, PageUp or ← previous |
| Sheet, database | ← → Home End step the sheets or tables; Esc lets go of a cell; Enter in Go to row jumps |
| Font, archive | Esc lets go of the glyph, clears the archive's filter |
| Table lens (CSV in Source) | arrows and PageUp/PageDown move the cell; Mod+C copies the value; Mod+Shift+C Copy as; Esc back to Source |
| Log | Enter or Space on a hidden run shows it; Esc shows every level |
| Transcript | Mod+C copies the turn or output; Esc deselects |

## Menus and notices

The menu key or Shift+F10 opens the menu of what has the focus, under it: a tab's, the table lens's selected cell's, a
transcript's turn's; a panel's cursor row's, a Kits row's, a rail button's, the columns page's cursor row's; elsewhere
the verbs of the page's selection, under the selection, the same menu Enter opens; where nothing answers, the window's
menu. A right-click opens the same menus at the pointer, and those of the Drawer's heads, empty bodies and feet, Clip's
and Settings' rows, the rail's empty stretch, a crumb of a folder or the file, the page's head and the file card, the
tab row's end, the unsaved chip, a heading in the address, the spine, the verb bar, a notice, the divider, the foot, and a sheet's or a dialog's
buttons (the menu drawn over it). Each row shows its key from the keymap, or
a panel row's letter as its foot shows it. A file's menu is the same wherever the file is shown
([using-marxy.md](using-marxy.md#menus-and-notices)); its letters show only where they work: in Places (`o` open, `O`
open beside, `r` read as, `c` copy path, `e` export, `~` compare, `i` its metadata, `m` pin, `d` take off the list,
Space tick) and on the columns page (`o` or Enter, `O`, `c`, `~`, Space glance), each the key the row already had.

A link, and a name in the text (a page's, a session's turn, a big file's line) that leads to a file here, takes the focus: Shift+Tab walks them (Tab alone hands the keys to
the open panel), Enter follows the one with the focus (on a name that cites a line in a paragraph, Enter and Space show its lines below it and fold them), and the menu key or Shift+F10 opens a name's own menu.

In a verb menu: ↑ ↓ Home End move (never onto its head), Enter or Space run, Esc or Tab close. In a second menu (one a
row such as *Copy as…* or *Sort by…* opened in the first one's place) ← or Backspace goes back to the first; Esc closes
both. Any other key closes the menu and does its own work. A focused notice: Esc dismisses,
Tab and the arrows step through its buttons. The tray and the reply page are tabs: Back (Alt+←) returns to the document they replaced, and a piece's source button opens its file beside, at its lines. In them `j` and `k`
move, and in the tray Alt+↑/↓ reorder, `d` removes and `n` edits the note.
