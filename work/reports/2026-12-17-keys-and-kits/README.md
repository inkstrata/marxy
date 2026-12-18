# Keys and Kits: every key yours to change, and the kits arranged in one place

Written 2026-12-17 on Osiris, from `main` at `d77feabe`. A design, not a change: nothing in `apps/`, `packages/`
or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.html` is the idea
to click through: open it in any browser, nothing to build. It is a drawing of Marxy's window in the Indigo
look, with both kits in it. `check.mjs` clicks through it in headless Edge, and the pictures here are of it.

## Bottom line

- **Two kits.** **Keys** shows every key Marxy answers and lets you change any chord a command has. **Kits**
  lists every kit, in the rail's order, and is where the rail is arranged and an optional kit is switched.
- **Keys is a page, `marxy:keys`:** a keyboard drawn at its head, a list of every command under it. Hold a
  modifier and the keyboard shows that layer: what each key does, which are yours, which are free. Press a
  chord in the field and the list shows what it does.
- **Changing a key is pressing it.** Enter on a row, then `c`, and the row listens. Press the chord, and the row
  says at once whether it is free, whose it is, or why it can't be had. Nothing is written until you keep it.
- **One chord, one command, in one place.** Taking a chord another command has takes it from that command, and
  its row says so. Today the first command that matches wins and nobody is told.
- **What you change is written to `config.toml`,** under `[keys]`, one line per command you changed. Remove the
  line and the command has Marxy's own keys again. The file stays the truth, as for every other setting.
- **Kits sits in the Drawer, beside the rail it arranges.** Move a row and the button moves in the real rail, and
  each button's Alt+N follows. Today the rail is a text field in Settings where you type ids.
- **The rail's row leaves Settings, and so do the kits' proposals** (Notes today). Both are still written where
  they are written now, `rail` and `proposals`: only the place you change them moves.
- **The two kits meet:** a kit's row in Kits lists its keys, and *Its keys* opens Keys at that kit.
- **One structural piece comes first.** Chords are written today in three tables and read in some fifteen
  places. Before a reader's key can mean anything, one module owns which chord runs which command, and every
  place that shows a chord asks it (section 6, piece 1). On a Mac the menu bar's shortcuts come from Rust and
  must follow too.
- **Nine pieces** (section 6). **Fourteen decisions** in section 7, ruled on 17 December as recommended; the
  pieces are F63 to F70 in the tracker.

## 1. Today

### Keys

Marxy answers some 200 keys and chords, and no reader can change one. They are written in three tables and
dispatched by three listeners (`docs/keys.md`, "How keys are dispatched"):

| Where a chord is written | What reads it | How it matches |
| --- | --- | --- |
| `key` and `keys` on a command, 156 fields in 45 files under `apps/desktop/src` | `commandForKey` and `sequenceFor` (`palette/commands.ts`), from the dispatcher in `selection/bind.ts` | by `event.key`; the first command whose chord matches and whose `when` holds runs |
| `PANE_CHORDS`, 24 rows (`pane/keys.ts`) | a capture listener on the window, before anything else, Source's editor included | by physical key (`event.code`) |
| `PALETTE_CHORDS`, 4 rows (`palette/chords.ts`) | the Line's own listener | by `event.key` |

Beside these sit keys that are not commands at all: the panels' list keys (`j` `k` `l` `h`, Enter, Space, `/`)
and each row's letters, every viewer's own keys, and CodeMirror's keymap in Source.

What follows from it:

- **The same chord is written twice.** Places' `Mod+Shift+E` is in its kit row's `keys` and again in
  `PANE_CHORDS` as `KeyE` with Shift. Search, Transforms, Versions, Look and Clip are the same. That is two owners
  of one concern, which `docs/principles.md` forbids.
- **A clash is silent.** Two commands on one chord both stay in the registry; the first in the list that may run
  wins. Some are meant (`Mod+S` is Save, or the changes page first when `review_changes` is on, two commands with
  opposite `when`). Nothing tells the meant ones from a mistake.
- **A chord's label is written where it is shown.** Settings' foot says `chordText('Mod+,')` in its own words
  (`frame/branches/settings.ts`); transcript rows carry `chord: 'Mod+E'`; the Line's foot hints are written in
  `line/scopes.ts`. Fifteen modules call `keyLabel` or `chordText` on a spelling they hold themselves.
- **On a Mac the menu bar has its own copy.** `main.rs` builds the menu with each command's accelerator as a
  `&'static str` (`Entry::Cmd`). The menu catches its accelerators before the page sees them.
- **What a reader can change today:** `verbs = false` turns the page's single keys off, and the rail's order moves
  Alt+1 to Alt+9. Nothing else.

### The rail and the kits

- The kit table, `kits/registry.ts`, has eleven rows: nine with a button in the rail's groups, Look and Settings
  at its foot, Clip with no button.
- **The rail's order is a text field.** Settings › Appearance › Rail: "Its buttons, top to bottom; a dash starts
  a group." You type `places - metadata outline links`. A mistyped id warns and is skipped. The ids are not shown
  anywhere you would learn them, and nothing shows what the order will do to Alt+N until it is written.
- **A kit is switched on in Settings › Proposals**, among eleven ways of working that are not kits (Notes is the
  one there today). Switched off, its button, its Alt+N and its command go.
- **Nothing lists the kits.** What each one is, where it puts things (Rail, Drawer, Page, Side, Foot), what its keys
  are and whether it is on are known to the code and to `work/reports/2026-12-04-mods/`, not to the reader.

## 2. The Keys kit

![The Keys page after Search took Ctrl+Alt+F: the keyboard on the Ctrl+Alt layer with F as yours, Search's row open with Marxy's key struck, and the notice with Undo](keys.png)

| Place | Holds | Notes |
| --- | --- | --- |
| Rail | nothing | Keys is opened from the Line, `?` on the page, Mod+Alt+K, and from Kits |
| Drawer | nothing | |
| Page | **`marxy:keys`**: the keyboard, the field, the list | a page of the app's own, with a tab and Back |
| Side | nothing | the keyboard needs the width; it sits on the page (decision K1) |
| Foot | nothing | |

### The keyboard

- **A drawing of a keyboard** (the main block and the arrows, no number pad) at the head of the page, about 210 px
  tall, labelled by the reader's own layout where the window can read it (`navigator.keyboard.getLayoutMap()`, in
  WebView2 and Chromium), else US.
- **It shows one layer at a time:** the keys alone (the page's keys), or with Shift, Mod, Mod+Shift, Alt,
  Mod+Alt. Holding a modifier on the real keyboard switches the layer while it is held; the switches above the
  drawing (*Keys, Shift, Mod, Mod+Shift, Alt, Mod+Alt*) keep one.
- **Each key says what it does in a word or two** ("Save", "Find", "Beside"), and is marked by whose it is:
  Marxy's (plain), yours (the accent), the system's (struck, with its owner in the tip: "Windows keeps
  Alt+F4"), shared by design (two words), free (empty, faint). A key can be pressed with the pointer: the
  list shows what that key does in every layer.
- **The row under the cursor lights its keys** on the keyboard, in the layer its chord is in.
- **Fold it** with the switch at its corner, or `f`: the page is then the list alone. The fold is kept.

### The list

- **The field** at the top finds a command by its words, its id or its chord's name (`ctrl shift f`). The button
  at its end, *Press*, or `p`, turns it into a listener: the next key pressed is shown in the field, and the list
  narrows to what that key does, in every place.
- **A view switch** under it: *All*, *Yours*, *Without a key*, *Clashes* (Marxy's own clashes that are not meant;
  empty when the table is sound, decision K4).
- **Groups,** by where a key applies, in the order of `docs/keys.md`: *Anywhere*, *On the page*, *The Line*,
  *Documents*, *View and window*, *Looks*, *Kits*, then the keys that are listed but not changed here: *Panels*,
  *Viewers*, *Source editor*.
- **A row:** the command's title, its group in grey, then its chords as keys on the right. A chord you set is in
  the accent with a dot; when it replaces Marxy's, Marxy's is shown after it, struck. A command whose chord comes
  from the rail says so: "Alt+3 · its place in the rail", with *Kits* as a link.
- **Moving:** ↑ ↓ or `j` `k`, Home, End; `/` to the field; Enter opens the row (one at a time), Esc folds it.

### A row opened

- **What the command is**, in a line (its `title`, and the condition it runs under when it has one: "only with
  unsaved changes").
- **Each chord on its own line,** with its verbs: *Change*, *Remove*. Then *Add a key*. Then, when yours differ,
  *Marxy's keys* (puts the line out of `config.toml`).
- **The keys of the row:** `c` changes the first chord, `a` adds one, `d` removes the one under the cursor, `0`
  gives back Marxy's. They are in the page's foot, as a panel's letters are.

### Changing a key

![Changing Search's key: Ctrl+Alt+F pressed into the well is Replace's; the keyboard shows it in its layer, and Enter would take it from Replace](clash.png)

`c` or *Change* makes the chord a well that listens. What it says as you press:

| You press | The well says | Enter |
| --- | --- | --- |
| nothing yet | "Press the new key · Esc leaves it as it was" | |
| a modifier alone | the modifier, waiting: "Ctrl+…" | |
| a free chord | "Ctrl+Alt+J · free" | keeps it |
| a chord another command has in the same place | "Ctrl+Alt+F is Replace's · Enter takes it from it" | takes it; that row now shows Marxy's key struck |
| a chord Marxy shares by design | "Ctrl+S is Save's and Review changes' · Enter takes it from both" | takes it from both |
| a chord of the system's | "Windows keeps Alt+F4 · choose another" | nothing |
| a key the lists keep | "Tab, Esc, Enter and the arrows move through every list · choose another" | nothing |
| a single key, for a command that runs in fields | "A single key types in a field · this one will act on the page only" | keeps it, with that said in the row |
| `g`, then within 900 ms `x` | "g x", a sequence | keeps it |
| `t`, then `x` | "t is Tick's on its own · a sequence starts with a key that has no command of its own, as g does" | nothing |
| `g` alone | "g starts g g, g t, g r and g [ · choose another" | nothing |
| Alt+1 to Alt+9 | "Alt+3 is the rail's button 3 (Outline) · its order is arranged in Kits" | nothing |
| a chord whose Alt types a letter (macOS Option, AltGr) | "Option+E types é on this keyboard · choose another" | nothing |

- **Nothing is written until Enter.** Esc, or a click outside the well, leaves the row as it was.
- **The keyboard shows the chord pressed,** in its layer, marked, with whose it is now: the clash is seen as well as read.
- **The well takes the key before anything else does,** at the window's capture phase, as the pane chords do, so
  even `Mod+\` or `Alt+1` can be pressed into it. Esc alone cannot be taken: it is how the well is left.
- **A chord is recorded as Marxy spells it:** `Mod` for the platform's command key (Ctrl on Windows and Linux,
  Cmd on a Mac), so one `config.toml` serves every machine. A Mac's Control key is recorded as `Ctrl`, which
  exists on a Mac only, as today.
- **Taking a chord is said once in a notice,** with *Undo*: "Ctrl+Alt+F is Search's now · Replace has none".

### What can't be taken

- **The system's:** Alt+F4, Win+anything and Ctrl+Alt+Del on Windows; Cmd+Q, Cmd+H, Cmd+M, Cmd+Tab and Cmd+Space
  on a Mac; Super on Linux. A list per platform, in one module.
- **The lists' and fields' own:** Tab, Esc, Enter and the arrows, alone. With a modifier they are chords like any
  other (Alt+↑ moves a part).
- **Typed characters:** a chord that types a character on this layout (AltGr on Windows, Option on a Mac). Marxy
  already refuses these as chords (`isAltGraphText`, `isMacOptionText`).
- **The last way in.** The Line's last chord can't be removed: "The Line needs a key: everything else is found
  from it". Keys itself and Settings are always found by name in the Line.

### What is written

```toml
[keys]
"left.search" = "Mod+Alt+F"           # one chord, in place of Marxy's
"tab.next-page" = ["g t", "Mod+Tab"]  # several
"view.toggle-drawer" = []             # none
"view.replace" = []                   # taken by Search: written so it stays taken
```

- **A line replaces the command's chords whole** (decision K3). What the file says is what the command has, so
  a line read alone is never ambiguous.
- **A chord taken from another command writes that command's line too,** so a hand-edited file that names one
  chord twice is settled the same way each time: the line written later wins, the other loses it, and Settings
  warns: "`[keys]`: Ctrl+Alt+F is named twice; Replace's is not used".
- **The names are command ids,** which become something a reader's file depends on (decision K5). An id that
  no longer exists warns and is skipped, as an unknown rail id is today.
- **Written by the same line-keeping writer as every setting** (`config.ts`'s statement edit), so comments and
  order in the file stay.
- **Settings gets one row, under Accessibility:** "Keys · 4 of yours · Open Keys". Its search finds "keys",
  "shortcuts", "hotkeys", "keyboard", "bindings".

### Where a chord is shown

Everything that names a chord asks the keymap for it, so a key changed in Keys is the key you see everywhere,
at once: the Line's rows, the verb menu and the verb bar, a panel's foot, the rail's tips, Settings' foot, the
Line's foot hints, a transcript row's chord, the native menu on a Mac (a shell call that builds it again with
the reader's accelerators). This is the bulk of piece 1, and the reason it comes first.

## 3. The Kits kit

![Kits in the Drawer, beside the rail it arranges: Search moved up, its Alt+N following](kits.png)

| Place | Holds | Notes |
| --- | --- | --- |
| Rail | nothing new | opened by a right-click on the rail, the Line, Settings' Rail row; decision T3 |
| Drawer | **Kits**: every kit, in the rail's order | a branch, as Settings is; 316 px |
| Page | nothing | |
| Side | nothing | |
| Foot | nothing | |

### The list

- **The head:** "Kits · 8 on the rail · 1 off".
- **On the rail**, in the rail's order: one row per button. Between groups, a rule that can be moved.
- **Not on the rail:** kits that are on, with no button. Their command is in the Line and their own keys work;
  they have no Alt+N.
- **Switched off:** optional kits whose proposal is off (Notes, today). No button, no command, no keys.
- **At the foot:** Look and Settings, drawn for completeness, not moved: the foot is the app's.
- **Without a button:** Clip, shown by its key alone.

### A row

- **The kit's glyph, its name, its line** ("Find and replace, in a file or a place").
- **Its places**, as five small marks in a fixed order, R D P S F, lit for the places it takes. A tip names them:
  "Rail, Drawer, Page".
- **Its Alt+N**, at the right, for a button in the first nine. It moves as the row moves.
- **Opened** (Enter, or `l`; `h` or Esc folds): what it is in two lines, its keys (from the keymap, yours in the
  accent) with *Its keys* to open Keys at them, its switch when it is optional, and its verbs.

### Arranging

| Do | Key | Pointer | Written |
| --- | --- | --- | --- |
| move a row up or down | Alt+↑, Alt+↓ (as a part moves on the page) | drag it | `rail`, at once |
| a rule above a row, or none | `-` | drag the rule; a rule dragged off goes | `rail` |
| take it off the rail, or put it back | Space (as a tick, in every panel) | its tick | `rail` |
| switch an optional kit on or off | `s` | its switch | `proposals` |
| Marxy's own order | `0` on the head, or the head's verb | the head's *Marxy's order* | `rail` taken out |

- **The real rail moves as the list does.** The rail is beside the Drawer, so moving a row is seen twice: in the
  list, and as the button changing place in the rail with its Alt+N. Nothing waits for a save.
- **Alt+N is shown where it changes.** A row whose Alt+N moved says its old one, struck, for a moment.
- **Writing is as Settings writes,** 250 ms after the last move, so a run of Alt+↓ is one write. The rail redraws
  from the file's change, as it does today when `rail` changes.
- **`rail` keeps its meaning,** so a hand-written `rail` still works and Kits shows it. A kit the list leaves out
  is "not on the rail", as today. The only new thing written is when there was no `rail` before: the full order.

### What leaves Settings

- **Settings › Appearance › Rail** becomes a link row: "Rail · arranged in Kits · 3 moved". Its text field goes.
  Settings' search for "rail", "buttons", "order", "alt" finds it.
- **A kit's proposal leaves Settings › Proposals** for Kits' "Switched off". It is still written in `proposals`
  (one owner of switching, ruled on 8 December), so a file that says `proposals = { notes = true }` means what
  it meant. Proposals then lists ways of working only, with a line at its head: "Kits are switched in Kits".

### The word

The 8 December rulings kept *mod*, then *kit*, in code and away from the reader. This kit puts the word in front
of the reader: the branch is called Kits, and the rail's right-click says *Arrange the rail…* (decision T1).

## 4. How the two meet

- **A kit's row lists its keys**, read from the keymap: its command's chord, its Alt+N, the keys of its rows.
- ***Its keys*** opens Keys with the field set to the kit's name, so the list is that kit's commands.
- **In Keys, a chord from the rail** ("Alt+3 · its place in the rail") links to Kits at that row. Alt+1 to Alt+9
  are not changed in Keys: the rail's order changes them. A kit's command can be given another chord as well.
- **Switching a kit off** takes its keys with it, and Keys shows them under the kit, faint: "off with Notes".

## 5. Keys for the two kits

| Where | Key | Does |
| --- | --- | --- |
| anywhere | Mod+Alt+K | open Keys (free today) |
| on the page | `?` | open Keys (free on the page today; `?` in the Line is its help scope, unchanged) |
| the Line | `keys`, `kits`, `rail`, `shortcuts` | the two commands |
| the rail | right-click | *Arrange the rail…* opens Kits |
| Keys | `p`, `/`, `f` | press to find; the field; fold the keyboard |
| Keys | ↑ ↓ `j` `k`, Enter, Esc | move; open a row; fold it |
| Keys, a row open | `c`, `a`, `d`, `0` | change, add, remove, Marxy's |
| Keys, a well listening | any key; Enter; Esc | shown; kept; left as it was |
| Kits | ↑ ↓ `j` `k`, Enter or `l`, `h` | move; open; fold |
| Kits | Alt+↑ Alt+↓, `-`, Space, `s`, `0` | move; rule; on the rail; switch; Marxy's order |

`?`, Mod+Alt+K and Kits' command have no Alt+N: neither kit has a rail button (decision T3).

## 6. What it would take

Each piece stands alone and leaves the app whole. Sizes are guesses: S is less than a night's piece, M a
night's piece, L more.

| # | Piece | What | The reader sees | Size | After |
| --- | --- | --- | --- | --- | --- |
| 1 | `keymap` | One owner of which chord runs which command: `keys/keymap.ts` built from the commands' `key` and `keys`, with `PANE_CHORDS` and `PALETTE_CHORDS` reduced to how a chord is matched (physical key, capture phase, left to an editor) and no longer what it runs; the kit rows' duplicated `keys` go. Every place that shows a chord asks the keymap. A test lists every chord Marxy shares by design, and fails on a new one. A structure change, in its own pull request, with the dispatch unchanged | nothing | L | |
| 2 | `menu-accelerators` | The Mac menu's accelerators from the keymap: a shell command that sets an item's accelerator, called at launch and when the keymap changes (`build.rs`, `main.rs`, `capabilities/main.json`: the owner merges) | nothing yet | S to M | 1 |
| 3 | `keys-config` | `[keys]` in `config.toml`: the theme parses its shape (a chord or a list, each spelled as the registry spells), the app checks ids and settles a chord named twice; applied at launch and after each write; Settings' row | your keys work, from the file | M | 1 |
| 4 | `keys-page` | `marxy:keys`: the list, the field and *Press*, the view switch, a row opened, the well and everything it says, the refusals, the notice with Undo, the Line's commands, `?` and Mod+Alt+K | Keys | L | 2, 3 |
| 5 | `keys-board` | The keyboard at the page's head: the layout read where it can be, the layers, holding a modifier, the marks, a key pressed with the pointer, the fold | the keyboard | M | 4 |
| 6 | `kits-branch` | Kits as a Drawer branch: the sections, the rows, the place marks, Alt+N live, the moves and the rules, Space, the switch, Marxy's order; writes `rail` and `proposals` as Settings does; the rail's right-click | Kits | M | |
| 7 | `kits-settings` | Settings' Rail row becomes the link; kit proposals leave Settings › Proposals; `docs/using-marxy.md` and `docs/keys.md` follow | the rail arranged in one place | S | 6 |
| 8 | `kits-keys` | A kit's row lists its keys from the keymap, *Its keys*, Keys' link back to Kits, a switched-off kit's keys in Keys | the two kits meet | S | 4, 6 |
| 9 | `keys-docs` | `docs/keys.md` says that every chord can be changed in Keys and where it is written; `docs/data-on-disk.md` gains `[keys]` | | S | 3 |

Notes on cost:

- **Piece 1 is the one that matters.** It touches every module that shows a chord and the three listeners. Done
  alone and first, with the dispatch unchanged and a test that every chord of today still runs the same command,
  it makes everything after it small. It follows in-flight branches that touch `pane/keys.ts`,
  `selection/bind.ts` and `palette/` (none open today).
- **Kits (6 and 7) needs nothing from Keys** and can be built first: it is the smaller kit, folds the rail now,
  and is the one asked for by name ("fold wherever rail config is into this").
- **No cost on a big file.** Neither kit reads a document. The keymap is built once per change of the file, and a
  key press asks a map, not a list (today's dispatcher walks the commands in order).
- **Both are given what they need**, never the app handle: Keys the keymap and the config writer; Kits the kit
  table, the rail's order and the config writer. The kits' rule for what a kit reaches.

## 7. Decisions for the owner

Ruled on 17 December 2026: the owner chose every recommended answer (R30, R31). The pieces are F63 to F70 in the
tracker, in the order of T7: Kits (F63, F64), then the keymap alone (F65), then F66 to F69, then F70. Piece 9 is not
a row of its own: `docs/` follows each piece in the same commit, as AGENTS.md asks, so its lines went into F64 and F67.

### R30: Keys

- [x] **K1. Where.** A page, `marxy:keys`, with the keyboard at its head (recommended); or the keyboard in the
      Side, which waits for a kit's panel in the Side (F49); or a section of Settings, a list with no keyboard.
- [x] **K2. What can be changed.** Every command's chords: the registry's, the pane chords and the Line's, page keys
      and two-key sequences (recommended). The panels' list keys, viewers' keys and Source editor's keys are
      listed, not changed. Or those too, later, each as a command of its own.
- [x] **K3. A line in `[keys]`.** Replaces the command's chords whole (recommended); or adds to Marxy's, with a
      separate way to remove one.
- [x] **K4. Clashes.** One chord, one command, in one place: taking a chord takes it from the other, said in
      its row and a notice with Undo (recommended). Marxy's own shared chords are a written list a test holds.
      Or allow a shared chord, with a warning, as the first-wins dispatch does today.
- [x] **K5. Command ids are the file's names.** They become stable: renaming one keeps the old as an alias
      for a release, and a test fails on a removed id (recommended). Or the file names commands by title.
- [x] **K6. How it opens.** `?` on the page and Mod+Alt+K, both free, and the Line (recommended); or the Line
      alone.
- [x] **K7. Sets of keys** (like VS Code's, like Vim's). Not now: the file can be shared as text (recommended);
      or a few, offered in Keys' head.

### R31: Kits

- [x] **T1. The word.** The branch is called Kits, and the reader meets the word (recommended); or it is called
      Rail, and *kit* stays in code as ruled on 8 December.
- [x] **T2. Where.** A Drawer branch beside the rail, so a move is seen in the rail (recommended); or a page.
- [x] **T3. How it opens.** A right-click on the rail, the Line, and Settings' Rail row (recommended); or a third
      button at the rail's foot, above Look.
- [x] **T4. Settings' Rail row.** Becomes a link to Kits, its text field gone (recommended); or both.
- [x] **T5. A kit's proposal.** Switched in Kits only, still written in `proposals` (recommended); or in both
      places.
- [x] **T6. Off the rail and switched off** stay two things: a kit on with no button keeps its command and keys
      (recommended); or one switch, off meaning gone.
- [x] **T7. When.** Kits first, in the plan of 19 December (6, 7); then Keys' piece 1 alone, then 2 to 5, then 8
      and 9 (recommended). Or Keys' piece 1 first, since it is structure that touches much; or not yet.

## 8. What this report did not do

- **No code changed** and nothing was measured. The sizes in section 6 are guesses; piece 1's is the least sure.
- **The prototype is a drawing, not Marxy's code.** Its window is laid out to Marxy's numbers (a 44 px rail, a
  316 px drawer) in Indigo's colours. It holds 112 of Marxy's commands, by their real ids, titles and chords (the
  Line's four chords and the two new kits' commands get ids of their own in piece 1); the rest are left out. It reads no layout map: the keyboard is US.
- **Some parts are shortened.** Dragging a row or a rule in Kits is not drawn: Alt+↑ ↓ and `-` do it. A kit's
  rail button opens a stub panel. The page keys of the window around Keys (`j` on the essay) do nothing.
- **The system's chords** are listed from each platform's documentation, not tried on each machine.
- **Linux** was not looked at beyond Super: its desktops keep different chords.
- **Kits' writes were not timed.** A run of moves is meant to be one write; the prototype writes nothing.

Seen on the way, not changed:

- **Settings' foot writes its own chord** (`chordText('Mod+,')` in `frame/branches/settings.ts`); it would go stale
  the day Settings' key changes. Piece 1 covers it.

## The prototype

Open `prototype.html` in a browser. The bench on the left switches what the drawing shows; the window is
Marxy's, drawn.

| Try | What it shows |
| --- | --- |
| *Keys* on the bench, or `?` in the window | the Keys page: the keyboard, the field, the list |
| hold Ctrl, Alt or Shift; or the layer switches | the keyboard's layer: what each key does, yours in the accent |
| a key on the keyboard | the list narrows to what that key does |
| `p`, then a chord | press to find: the list shows that chord's command |
| ↑ ↓, Enter on a row | the row opens; its keys light on the keyboard |
| `c`, then a chord, then Enter | the well: free, taken, shared, the system's, a sequence; Enter keeps it |
| *Yours* | what you changed, and the `[keys]` lines it writes, on the bench |
| *Kits* on the bench, or right-click the rail | Kits in the Drawer |
| Alt+↑ Alt+↓ on a row | the row moves, and so does the button in the rail, with its Alt+N |
| `-`, Space, `s` | a rule; off the rail; Notes switched on and off |
| *Its keys* on an open row | Keys, at that kit |

`node work/reports/2026-12-17-keys-and-kits/check.mjs` clicks through it in headless Edge and checks what the
window says: 62 checks, among them that the page logs no error and asks nothing of the network. `--pictures`
writes this report's three pictures again.
