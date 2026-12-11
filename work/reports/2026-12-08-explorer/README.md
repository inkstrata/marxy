# The explorer: the whole disk in columns

Written 2026-12-08 on Osiris, from `main` at `1e481bde`. A design, not a change: nothing in `apps/`, `packages/` or
`docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.html` is the design to
click through (one file; it loads nothing), `check.mjs` clicks through it and checks what it says, and the pictures
are of the prototype. It builds on the kits design (`../2026-12-04-mods/`, pull request 870, ruled on 2026-12-08:
the design's *mod* is now a *kit*) and the pages spike (`../2026-12-04-mod-pages/`, pull request 876).

## Bottom line

- **The explorer is the folder page, rebuilt as Finder's column view.** Today's folder page lists one folder as
  rows, over the page area, with no tab. The new one is a real page: a column for each folder from the computer
  down to the one you are in, the folder under the cursor opening in the next column, and a last column with the
  facts of the file under the cursor. Places stays the sidebar, and nothing new joins the rail.
- **The whole disk, by one new rule in the shell's scope.** Today the shell lists a folder only inside a place or
  beside an opened file, refuses a drive's root, and leaves links and tool folders out of every listing. The design
  adds **browsed folders**: the page records each folder you go to, and the shell lists the names in it. Reading a
  file's bytes still needs an open, as now. Nothing outside a place is indexed, searched or watched as a tree, and
  a drive's root is listed one level at a time, never read as a whole.
- **A file is read only when you ask.** Moving the cursor shows what the listing already knows: the kind its name
  gives, its size and dates, where a link leads. Space reads the file beside the columns, in a glance tab the next
  Space replaces; Enter or `o` opens it.
- **Your fences hold** (section 6): rows in columns, no grid of tiles; one head; no recents, no tags, no file
  management; no shares found or watched; nothing a file holds is run.
- **It waits for the pages mechanism** (the next build, as ruled), then needs a change to the shell that you
  approve (it touches `src-tauri/capabilities/`), then the page itself: about M, then L, then S (section 7).
- **Nine decisions are yours** (section 8). Their recommended answers are the bullets above.

## 1. Today

| What | Shows | Reads with | Reaches |
| --- | --- | --- | --- |
| Places (the drawer) | pinned files, each place as a tree, loose files, sets; counts by kind | the index (`index/`), never the disk: "nothing here reads a folder" (`left/panels/places.ts`) | the places and their repositories |
| The folder page | one folder's entries as rows: how each would be read, its size and date; small pictures in a folder of images | `readDir`, once, when it opens | inside a place, or the folder of an opened file |
| A folder crumb | that folder's entries as a menu, up to 200 | `readDir` | the same; folders above a place by name only |

What the shell answers today (`docs/desktop-shell.md`, "Scope of the path commands"):

- `read_dir` follows the **Folder** rule: inside a place, or the folder of a file opened. "A folder above is not
  listed." A drive's or a share's own root is refused, and the folder page says so: "a drive's or a share's own root,
  which Marxy does not read as a whole · open a folder inside it" (`folderUnread`, `frame/folder-page.ts`).
- `readDir` omits every symbolic link (`packages/shell-api`, on `stat`).
- Folders named `node_modules`, `target`, `.git` and the rest of `DENY_DIRECTORY_NAMES` are skipped by listing, as
  by search, the tree watch and `marxy-file://`.

So the disk outside the places is out of sight, and so are links and tool folders everywhere. The folder page is
also an overlay (`frame/app-page.ts`): no tab, no Back, nothing beside it. The pages spike lists what that costs and
moves the folder page to a real page last of the three overlays.

## 2. The design

### Where it sits

| Place | What it takes |
| --- | --- |
| Rail | nothing new: Places' button |
| Drawer | Places, as it is, with **This computer** added to its head's buttons |
| Page | the column page, at a `marxy:` address naming a folder (the pages mechanism's address); This computer when it names none |
| Side | what you read beside it: Space's glance, or the tab `O` opens |
| Foot | nothing: a path is not a set of siblings shown one at a time (the Foot's rule, ruled 2026-12-08) |
| Head | the crumbs, from This computer down to the folder under the cursor, and two tools: hidden names, add as a place |
| Lists | two commands, *Go to folder* (Mod+Shift+G, free today) and *This computer*; the rows' verbs |

The column page is Places' page: in the kit table, Places' row gains the page that the pages mechanism lets a row
name. A place's row and a folder crumb open it where today they open the folder page.

### The columns

- **Column 0 is This computer**: Home, then each volume (section 4 lists them for each system). Home is a way in,
  not a folder of its own: choosing it draws the columns along its real path (`C:` › `Users` › `reader`).
- Then **one column per folder on the path**. The folder under the cursor opens in the next column at once, as in
  Finder; only that folder is listed, never one beside it.
- When the cursor is on a file, the last column is its **facts**.
- A volume's or a package's own facts are **one line at the head of its listing** (`Z:\ · network`), since the
  column after it is its listing, not its facts. A link to a folder is the other way round: its next column is its
  facts ("leads to …"), and → follows it.
- Columns are 240 px wide, the facts 260. Drag a divider to widen one; a double click on it fits the longest name.
  The page scrolls sideways to keep the cursor's column and the next one in view, and stops so that its leftmost
  column is whole. The crumbs always hold the whole path; a long one shortens its crumbs from the start.
- Every column lists in the folder page's order (`folderOrder`: folders first, then by name, numbers by value). An
  empty folder's column says "Empty".

![The prototype's window: Places in the drawer, the columns down to Notes › 2026, and a note's facts](columns.png)

### Rows

One row, the drawer's: the kind's icon, the name, and a chevron at the right for a folder.

- **Dim**: a hidden name, when hidden names are shown, and a folder search leaves out (`node_modules`, `target`).
- **A link**: an arrow after the name. The facts say where it leads, or that it leads nowhere.
- **A folder of images**: each row starts with its small picture where the folder page draws one today (inside a
  place); elsewhere the row has its icon, and Space shows the picture.
- **A folder you may not read**: the next column holds one line, "No access", and the reason.
- **A file kept in the cloud and not on this disk**: the facts say so, and moving the cursor never reads it.

![The prototype's window: hidden names shown dim in Users and in a home folder, the links among them marked with an arrow](hidden.png)

### Keys

| Key | Does |
| --- | --- |
| ↑ ↓, Home, End, PageUp, PageDown | move in the column |
| → | into the folder under the cursor, on its first entry |
| ← | back to the column before, the folder still chosen in it |
| Enter, `o` | open the file in this pane, as the folder page's rows do; on a folder, go into it; on the file the glance tab holds, keep that tab |
| `O` | open it beside (a file only: on a folder it says so) |
| Space | read it beside, in a glance tab: the next Space on another file replaces it, Enter keeps it, Space on the same file closes it; on a folder, nothing |
| `~` | compare it with the file open beside |
| `c` | copy its path |
| `f` | find in this folder (inside a place; outside one, `+` first, since search reads places only) |
| `+` | add this folder as a place; never a drive's or a share's root, which may not be a place today either (`src/scope.rs`) |
| `.` | show or hide hidden names |
| `/`, Mod+Shift+G | Go to: a name jumps to it in this column; a path (`C:\Users`, `~/Documents`, `/usr/share`) goes there; Tab completes |
| Back, Forward | the jumps: a place, a crumb, Go to, Home, a link followed. Each step of the cursor is not one |

*This folder*, for `f` and `+`, is the folder under the cursor, or the one that holds the file under it. `o`, `O`,
`~`, `c` and `f` are Places' verbs, with the same words on the verb bar. `+`, `.`, `/` and Space are new, and only
the column page has them.

### The facts column

For a file: its name; its kind, in the folder page's words (`readAsWords`: "Markdown", "a log", "data, a table"); its size;
when it was changed and made; which place holds it, or none; where a link leads; why search leaves it out
(`leftOutWhy`). For a volume: its label, its letter or mount point, and whether it is local, removable or on the
network. Nothing is read from the file to fill it: these are what the listing returns.

### Reading beside

Space is an open like any other: the file is marked opened in the scope, read, and drawn by its kind in the other
pane, in the glance tab the Glance tabs proposal already has (the italic tab the next glance replaces). With one
pane, the window splits as Open beside does. This is where "a file explorer in the main pane with the document
beside it", from the kits design's bottom line, comes true.

Beside a file, the page is narrow: 420 px in a window 1200 px wide with the drawer open, room for the cursor's
column and most of the facts. The drawing keeps the facts and lets them be cut; folding them while a glance is open
is the other answer, for the build to choose with pictures of the real page.

![The prototype's window: Space on a note reads it beside the columns, in an italic glance tab](beside.png)

### Left out on purpose

- No icon, gallery or cover view, and no list view beside the columns (decision 2).
- No rename, move, copy, delete, new folder, dragging files, tags or sharing: Marxy reads.
- No Recents, no record of the folders you went to beyond the open tabs, no status bar, no path bar (the crumbs
  are the path), no sidebar of its own (the drawer is one).
- No shares found on the network, and none listed by name (`\\server\share`).

## 3. The whole disk: one new rule for the shell

| Command | Today | With the explorer |
| --- | --- | --- |
| `read_dir`, or a new listing beside it | **Folder** | Folder, or **Browse**: a folder the page has marked browsed, or a root of the computer. Its entries now include links (flagged, with where they lead), hidden names (flagged) and the names search leaves out (flagged); at most 100,000, with the count |
| `stat_file`, `real_path` | **List** | List, or Browse: a browsed folder and its entries (for the facts and for links) |
| a flat `watch_root` | Folder | Folder, or Browse while the folder is in a column on screen; never a network volume |
| `mark_browsed` (new) | | records a folder the reader went to; refuses a relative path and a share's name |
| `computer` (new) | | Home and the volumes, each with its label and kind |
| `read_file`, `read_head`, the served set, search, the index, a tree watch, writes | Read, served, Write | unchanged |

Why this is safe enough, measured by the threat the scope is there for ("The scope stops content in a document (a
link, an image path, a name in a file) from making the shell read or write elsewhere"):

- **A document cannot list a folder by itself.** The page marks a folder browsed only for a gesture of yours: a key
  or a click in the column page, a crumb, a place, Go to, a restored tab. A link to a folder is a click, as a link to
  a file is today.
- **Names, not bytes.** Browse reaches a folder's listing and an entry's facts, never a file's contents.
- **Nothing leaves the machine.** Marxy has no network.
- **Nothing is kept.** The browsed set lives in memory and is rebuilt at start from the restored tabs, as the
  opened files are, never from history.
- **A compromised page** could list any folder. It can already open any file (`docs/desktop-shell.md` says so), so
  this adds nothing of a new kind.

What the systems do about it:

- **macOS** asks, once per app and per kind of folder, before an app reads Desktop, Documents, Downloads, a
  removable volume or a network volume (its Files and Folders privacy prompt). The column page lists only the
  folders you go into, so the prompt comes when you go into one, never from the cursor passing by. A folder macOS
  keeps private (Mail, Messages and Safari's folders in `~/Library`) shows "No access · macOS keeps this folder
  private: Full Disk Access in System Settings opens it to Marxy". Words, not a button: Marxy opens no prompt.
- **Windows** refuses a few folders to anyone but the system or their owner (`System Volume Information`, another
  account's home): "No access".

![The prototype's macOS computer: ~/Library/Mail, which macOS keeps private, says No access and why](mac.png)

## 4. Each system

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| This computer | Home, then each drive by letter, with its label and kind: local, removable, network, disc | Home, then the start volume as Finder names it (`/`), then each other volume under `/Volumes` | Home, then `/`, then each mount under `/media/<user>`, `/run/media/<user>` and `/mnt` |
| Hidden | the hidden and system attributes (`AppData`, `ProgramData`, `$Recycle.Bin`), and names that start with a dot | the hidden flag (`/usr`, `/bin`, `~/Library`), and names that start with a dot | names that start with a dot |
| Links | symbolic links and junctions (`Documents and Settings`, `Application Data`, both hidden) | symbolic links (`/tmp`, `/var`, `/etc`, all hidden); a Finder alias is a file | symbolic links |
| Packages | | an app or a bundle (`.app`, `.bundle`, `.photoslibrary`) is a folder, its kind in the facts | |
| In the cloud | OneDrive files kept online only | iCloud Drive files not downloaded (tracker R15: reading one may stall) | |

## 5. Big folders and slow disks

The big-files rule applies to folders as to files: a key, a scroll or a cursor move costs what is on screen.

- A column keeps only the rows near its view in the page (`left/row-window.ts`, as the drawer's long lists do), so a
  folder of 100,000 entries scrolls as one of 100 does.
- A folder is listed once each time you go into it, then kept up to date by its flat watch while it is on screen.
  Its order is worked out once per listing, off the main thread when the folder is large.
- At most 100,000 entries are listed. Past that the column ends with "the first 100,000 of 812,113", and Go to with
  a full name still finds any of them, by asking for that one name.
- A slow volume shows "Reading…" in its column; going elsewhere stops the listing, and the newer listing wins.
- A network volume is never watched (tracker S10: polling a share costs). It is listed again when you come back to it.
- Go to's jump by name searches the column's sorted names, never the folder again.

## 6. Your fences, checked

- **No grid of tiles**: rows in columns; no icon, gallery or cover view.
- **No stacked chrome, tinted tags or pill rows**: one head, holding the crumbs and two tools; no toolbar, path bar
  or status bar; no tag colours. A row's state is a dim name, an arrow or a line in the facts.
- **Nothing that records what was read**: no Recents and no history of the folders you browsed beyond the open
  tabs, which the layout already restores. The browsed set is kept in memory only.
- **No network**: no shares found or listed by name; a drive that is a network volume is listed when you go into it
  and never watched.
- **Nothing a file holds is run**: an app, a script or an `.exe` is a row like any other; Enter reads it, by its
  kind's page or as bytes, and never starts it.
- **Bytes are the document**: the explorer writes nothing.

## 7. What it would take

| Step | What | Size | Needs your approval |
| --- | --- | --- | --- |
| 0 | The pages mechanism with the hue test: the next build, as ruled; pull request 876's first | S to M | |
| 1 | The shell: browsed folders in `src/scope.rs`, `computer`, `mark_browsed`, a listing that keeps links, hidden names and left-out names; the memory shell's twin, with a made-up computer; `docs/desktop-shell.md` | M | yes, `src-tauri/capabilities/` |
| 2 | The column page as a real page, replacing the folder page and its overlay (the spike's last move): columns, rows, keys, facts, Go to, hidden names, pictures, the crumbs to This computer; its browser tests | L | |
| 3 | Places: This computer at its head, *Go to folder* (Mod+Shift+G) and the Line's command; a place's row opens the column page | S | |
| 4 | Space reads it beside | S | |

The tests run on the memory shell's made-up computer: two drives, a home, a link, a folder with no access, a
network volume and a folder of 100,000 entries, with one test per key and a growth case for the large folder (the
rows in the page stay under a fixed count).

## 8. Decisions for you

> **Ruled on 2026-12-10**, with the fifteen concepts (`../2026-12-10-explorer-concepts/`, its rulings): every
> recommended answer here stands but two. *Reading a file*: a file is read when the cursor rests on it, as Finder
> does (the rule below was "too restrictive"), never a file kept online only. *The old folder page*: replaced by
> the columns, with a table view of the same folder to sort by. The build is planned in
> `../2026-12-10-explorer-plan/`.

- [ ] **Where it sits.** The folder page, rebuilt in columns, as Places' page (recommended); or a kit of its own,
      *Files*, with a button in the rail.
- [ ] **The old folder page.** Replaced by the columns (recommended); or kept as a list view beside them.
- [ ] **The whole disk.** Names anywhere you go, bytes only when you open (recommended); or names inside places
      only, as today.
- [ ] **Network volumes.** One mapped or mounted is listed when you go into it, marked, never watched, and shares are
      never listed by name (recommended); or network volumes left out.
- [ ] **Hidden names.** Hidden by default, shown dim with `.`, and folders search leaves out shown dim (recommended);
      or those folders hidden with the rest.
- [ ] **Links.** Going into a link goes where it leads, the columns drawn along that path (recommended); or the
      columns carry on under the link's own name, as Finder's do.
- [ ] **Reading a file.** Only on Space, Enter or `o` (recommended); or its first lines shown as the cursor rests
      on it, as Finder does.
- [ ] **Packages on macOS.** Folders (recommended); or files, as Finder shows them.
- [ ] **The build.** Steps 1 to 4 as tracker rows for the night runs once the pages mechanism lands (recommended);
      or a session of its own.

## 9. What this design did not do

- No code changed and nothing was measured. The sizes in section 7 are guesses.
- What macOS's privacy prompts cover, which Windows folders are junctions, how OneDrive marks a file kept online
  and how fast a listing of 100,000 entries crosses from the shell are from documentation and memory, not tried.
- It did not design a list view (decision 2's other answer), free space on a volume, or dragging a file out of the
  page into another app.
- The prototype is a drawing in HTML, not Marxy's code. Its window is laid out to Marxy's numbers and wears the Ink
  theme's colours; its computers are made up, and it uses the system's fonts.

## The prototype

Open `prototype.html` in any browser. It draws a made-up Windows computer and a macOS one, with the keys of
section 2. The column beside the window switches the computer, lists sixteen things to try (a note deep in
Documents, Space on a note, hidden names in Home and in `C:`, Go to `node` in a place, the link `latest`, `System
Volume Information`, a folder of 100,000 and one over the cap, the network drive `Z:`, a file kept online only, and
on macOS `~/Library/Mail`, `/tmp`, `Preview.app` and `/usr/share`), says where the cursor is and how many rows are
drawn, and lists the keys and the recommended decisions.

`node work/reports/2026-12-08-explorer/check.mjs` (from the repository's root, after `pnpm install`) clicks through
it and checks what each step shows: 109 checks, and four more with `--pictures`, which takes the pictures beside this
file (`--window` leaves the column of controls out of them). The page asks for nothing but itself and logs no error.

Drawing it settled details the text had left open, and they are written in above: a volume's facts as a line at the
head of its listing; what a link to a folder shows; Enter on the glanced file; which moves are jumps for Back;
which folder `+` and `f` mean, and `+` refused on a drive; the crumbs shortening from the start; `O` and Space on a
folder; an empty folder. It also found the kind words this text first quoted wrong (`readAsWords` says "Markdown",
not more), and one question for the build: the facts column in a page narrowed by a file beside it.
