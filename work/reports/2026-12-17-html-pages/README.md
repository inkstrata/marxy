# HTML pages: what Marxy should be for the pages AI sessions write

Written 2026-12-17 on Osiris, from `main` at `d77feabe`. A design, not a change: nothing in `apps/`, `packages/`
or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `census.mjs` measured what
the one-file pages AI sessions wrote on this machine ask of a reader, with its output in `census.out.txt`
(pages from other projects are counted there, not named).

## Bottom line

- **First class, not specialised.** Marxy stays a reader for every file on the machine; HTML becomes the second
  kind held to Markdown's standard. A narrower app would give up what Marxy has that the pages' own viewers lack.
- **Why now: Marxy cannot open its own design reports.** Of 26 one-file pages AI sessions wrote here, 22 carry
  scripts and 16 show under 500 characters in Marxy today, because Marxy never runs a script. All ten of Marxy's
  own pages (five design prototypes, five typography labs) are among the 16.
- **The fork is where a page's scripts run.** Today they never do. Three designs:
  1. **Run, a trust tier.** Scripts run in a sealed frame: no network, no app, no other files.
  2. **The Pages kit.** HTML gets places: a shelf of pages, what each asks for, its state kept, Freeze to a document.
  3. **The HTML studio.** Source beside the running page, a picker, templates, Marxy as the workbench and launcher.
- **Recommended: all of 1, most of 2, one piece of 3.** A spike first proves the sealed frame cannot reach the app
  (Tauri's IPC) on WebView2 and WebKit. Then Run, the console, Keep state, Freeze and Read as text, and the
  shelf. From the studio only *Run beside Source*, which two panes and the file watch nearly give already.
- **AI reaches Marxy through files, never through an API.** A session writes the page; Marxy watches the file and
  redraws it. Marxy calls no model and opens no connection (section 7).
- **Eight pieces, two of them in Rust and yours to merge.** Six decisions are yours, in row R30 (section 9).

## 1. What these pages are

Every page an AI session wrote as one file on Osiris, outside build output and test fixtures: design prototypes,
typography labs, research syntheses, surveys, home and lighting previews, a house tour, question lists. Four
templates that a script fills in were left out.

| Measure | Pages |
| --- | --- |
| Pages | 26 |
| Carry scripts | 22 |
| Only scripts written in the page | 18 |
| A script from another host | 1 (an analytics tag) |
| Load Google Fonts | 9 |
| Keep state in the browser's storage (answers, ticks, notes) | 6 |
| Ask the network from a script | 2 |
| Show under 500 characters with scripts off | 16 |

"Characters" counts the text left once scripts, styles and tags are taken out: what the page shows when no script
runs, as in Marxy's sandbox. The ten pages of Marxy's own all show between 17 and 313 characters: a title and an
empty frame.

So the pages are small programs. They draw themselves from scripts written in the page, want a typeface from
Google, and some keep the reader's input in the browser, where it is lost when the browser's data is cleared.
They seldom need the network for anything else.

**Others in this space.** A handful of apps play AI pages: Claude Artifact Player and AI Artifact Reader, Off
Grid AI's artifacts pane, the open-source `@agentuse/artifacts`. The last two run pages in a sandboxed frame
without same-origin and with no network, which is the shape section 3 takes. None of them reads a page: no exact
bytes, no trust kept per file, no find, no state on disk, no diff of two versions. That is the room Marxy has.

## 2. What Marxy does with them today

- An HTML file opens in Read as a page in the sandbox a message's HTML part uses (`viewers/sandbox.ts`): cleaned
  by the one sanitiser (`core/src/page/clean.ts`), scripts and handlers removed, a form shown and never sent, a
  link shown and never followed, remote images held back until allowed. Source shows its bytes.
- An HTML grant in `trust.json` draws a file's HTML in the page itself, sanitised; it is for HTML inside Markdown.
- The file's folder is watched: when a session rewrites the page, Marxy reloads it and keeps the place.
- Find says "0 of 0" on an HTML page (B149); a link to a file beside it fails when its name is encoded (B156).

**Why scripts cannot just be switched on.** The frame is drawn from `srcdoc`, and a `srcdoc` document inherits
the policy of the page that holds it: Marxy's own, `script-src 'self'`. Adding `allow-scripts` to the frame would
change nothing, and loosening Marxy's policy would loosen it for Marxy itself. A page that runs needs an origin and
a policy of its own.

## 3. Idea one: Run, a trust tier

A third way to see an HTML file, beside Read (the cleaned page, as today) and Source: **Run**.

- **The grant.** Run is a per-file grant in `trust.json`, beside `html`: `run: true`, asked the first time, kept,
  revoked from the same notice. The page opens in Read until it is granted. The ladder is Read (no grant), then
  Run; there is no tier above Run.
- **Where it runs.** A frame with `sandbox="allow-scripts"` and no `allow-same-origin`, so the page has an origin
  of its own that no other page shares, loaded from a scheme of Marxy's (`marxy-run:`) and not from `srcdoc`. The
  scheme serves the document's bytes (the unsaved ones when there are any) with its own policy: scripts and styles
  written in the page or beside it, images and fonts from the page or beside it, `connect-src 'none'`, no forms
  sent, no frames, no base. Files beside the page are served by relative path, held to its folder by the one rule
  links follow (`selection/link-target.ts`), which also mends B156 for running pages.
- **What a page cannot do.** Reach the network, Marxy, any file outside its folder, another page or the window
  above it; open a popup, a dialog, a download or a new address. A dialog or a blocked download is said in the
  console (section 4) instead.
- **Typefaces.** Google Fonts are not fetched. Where a family the page asks for is one Marxy bundles, Marxy's
  copy is served; otherwise the system's face stands in. Of the 24 families the nine pages ask Google for, 16 are
  faces Marxy bundles (Inter, JetBrains Mono, IBM Plex Mono, Literata, Source Serif 4); Fraunces is most of the
  rest. The notice under the page names what was left out, as "How this is shown" does today.
- **The unknown it rests on.** Tauri's IPC was reachable from frames until 2.0.0-beta.20 (CVE-2024-35222), fixed
  by checking the caller's origin; and WebView2 runs the scripts a host injects in every frame, not only the top
  one. Whether a sealed frame on a scheme of Marxy's can reach a command must be tried on WebView2 and WebKit
  before anything ships. If it can, the page runs in a webview of its own with no capabilities instead (Tauri's
  multi-webview, behind its `unstable` flag), or in a window of its own.

**Cost:** the spike (S) and the grant, scheme, frame and notice (M). Both touch Rust and the capabilities: yours to
merge. **Gives:** the 16 blank pages draw. **Leaves:** no home for the pages, no state, no find in a running page.

## 4. Idea two: the Pages kit

Run, plus places, by the kits design (Rail, Drawer, Page, Side, Foot):

| Place | What it holds |
| --- | --- |
| Rail | A Pages button |
| Drawer | **The shelf:** every HTML page in your places, newest first, one row each: title, folder, date, size, and marks for what it asks (scripts, fonts, storage, network). Pinned rows stay at the top: the pages you use as tools, opened in Run with one key. This is the launcher. |
| Page | The page, in Run or Read |
| Side | **Its facts:** what it asks for and what it was given, its grant, its outline (from a freeze), the files beside it it uses, its kept state |
| Foot | **Its console:** the page's errors, what it logs, the dialogs and downloads it was refused (in the Side until kits can reach the Foot) |

And four verbs no page player has:

- **Keep state.** A small script served before the page's own gives it `localStorage` over values Marxy keeps per
  path in its data folder, as it keeps trust. A survey half answered survives a reload, a rewrite by a session and
  a cleared browser. *Keep beside* writes the state next to the page (`name.html.state.json`) when you Save, and
  only then: git can hold the answers.
- **Freeze.** The running page's drawn document, sent out by that same served script and passed through the one
  sanitiser, becomes a still page: Find works on it (B149's half for HTML), Copy as Markdown, Export to a web page,
  PDF or a book for the Kindles, and Compare two freezes. Freeze is how a page that is a program becomes a
  document.
- **Read as text.** A page's main text, from the file or from a freeze, read by the XHTML reader EPUB chapters go
  through and typeset by Marxy in your look. A white dashboard reads in Indigo at night.
- **Open as window** (later). A pinned page in a window of its own, for a tool kept open beside work.

**Cost:** L in all, in five pieces after Run. **Gives:** a home for AI output; answers that are not lost; pages that
become documents. **Risk:** the storage stand-in must behave as the browser's does, which is an item for the spike.

## 5. Idea three: the HTML studio

Marxy as the place pages are made:

- Source on the left, the running page on the right, redrawn from the unsaved bytes as you type.
- A picker: point at an element in the page and Source jumps to its bytes, through Marxy's provenance.
- Templates and snippets: a starter page in a Marxy look, from its tokens.
- *Wear a look* on any page, laying Marxy's tokens over its own styles.
- Launch: open in your browser, hand the page to a Claude session.

**Where it stops.** The picker finds only markup written in the file, and 16 of the 26 pages draw themselves from
scripts, so on most AI pages a pick lands in a script. A look laid over a page's own styles mostly breaks it.
Handing off to Claude means Marxy starting another program (it starts only git) or using the network (its rule
forbids it). An authoring studio competes with an editor and a browser, which do it well, and is the furthest of
the three from "a reader for the files on your machine". The authoring is the session's job now; what a person
needs is to read, run, trust, keep and compare what the session made.

**Cost:** XL. **Gives:** a good bench for hand-tuning a page (the typography labs, the prototypes). **Risk:** what
Marxy is for drifts, and the studio becomes a second product to keep up.

## 6. The three side by side

| | 1. Run | 2. Pages kit | 3. Studio |
| --- | --- | --- | --- |
| The 16 blank pages draw | yes | yes | yes |
| A home and a launcher for pages | no | the shelf, pins | the bench |
| Answers and ticks kept | no | Keep state | no |
| A page becomes a document (find, export, compare) | no | Freeze, Read as text | no |
| New mechanism | a scheme and a frame | a served script, the shelf | a live preview, a picker, templates |
| Network | none | none | needed for a hand-off |
| Writes files | no | only on Save | yes, as an editor |
| Rust, yours to merge | 2 pieces | the same 2 | the same 2, more |
| Size | M | L | XL |
| Keeps Marxy a reader | yes | yes | no |

## 7. Recommendation

**Build Run, then the Pages kit, and take from the studio only *Run beside Source*.**

1. **Specialise? No: first class.** The page players are a crowded, shallow niche. Marxy's case is that one reader
   handles every file the same careful way; HTML joins Markdown in the tier held to the full standard (which
   answers part of R20).
2. **Run is the floor.** Without it Marxy shows AI pages as empty frames, its own prototypes included.
3. **Keep state and Freeze are what no player has.** Keep state stops answers being lost; Freeze turns a page into
   something Marxy already reads, finds in, exports and compares. Both follow from one served script.
4. **The launcher is the shelf's pins,** not a studio. Pinned pages open in Run with one key; a window of their own
   comes later.
5. **From the studio, Run beside Source only.** Source in one pane and Run in the other, redrawn from the unsaved
   bytes: the scheme already serves them, so this costs little.
6. **AI through files.** A session writes the page; the watch redraws it; Keep state carries the reader's input
   across the rewrite. Marxy never calls a model and never opens a connection; its no-network rule stands.

## 8. The pieces

| # | Piece | Size | Notes |
| --- | --- | --- | --- |
| 0 | **Spike: the sealed frame.** Probe pages on WebView2 and WebKit: no IPC, no storage, no network, no navigation of the window, no popups; unsaved bytes served; files beside served and held to the folder; `localStorage` replaced before the page's scripts; the parent hears only its own frame | S | Rust and capabilities: yours to merge. Settles frame or own webview |
| 1 | **Run.** The grant, the scheme, the frame, the policy, the notice, bundled faces for Google's | M | Rust and capabilities: yours to merge |
| 2 | **Console** in the Side, the Foot later | S | |
| 3 | **Keep state**, and Keep beside on Save | M | |
| 4 | **Freeze**, with Find, Copy, Export and Compare through their own paths | M | |
| 5 | **Read as text** through the XHTML reader | S | |
| 6 | **The shelf and the facts**: the Pages kit's Rail, Drawer and Side; pins | M | After the explorer queue, whose index it lists from |
| 7 | **Run beside Source**, from unsaved bytes | S | |
| later | Open as window; typefaces fetched per host, if decision 3 allows | | |

## 9. Decisions for the owner

Row R30 in `work/todo.md`, Waiting on Ian.

1. **What HTML is to Marxy:** first class, held to Markdown's standard (recommended); an HTML-first app; or as it is.
2. **Who may run a page's scripts:** a grant per file, asked once (recommended); also a grant per place, so every
   page under a folder you name runs without asking; or never.
3. **Network for a running page:** none, typefaces stand in (recommended); typefaces fetched per host when you
   allow, as remote images are; or any host you allow.
4. **A page's kept state:** in Marxy's data per path, beside the file only on Save (recommended); kept but never
   beside; or not kept.
5. **The studio:** Run beside Source only (recommended); the whole studio; or none.
6. **When:** the spike in the next weekly plan and the rest after it reports, behind the explorer queue and R29's
   file verbs (recommended); or after the release (R14).

## 10. What this report did not do

- It did not try whether a frame can reach Tauri's IPC. That is piece 0, and Run waits on it.
- No prototype and no pictures: the request was for the fork, and the ruling decides what is worth drawing.
- The census counts characters outside scripts and styles; the 26 pages were not opened in the real window.
- The page players named in section 1 were read about, not tried.

## Sources

- Inherited policy in `srcdoc` frames: WHATWG thread on `srcdoc` and CSP,
  https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2012-June/078745.html; Firefox's test of a sandboxed
  `srcdoc` frame under its parent's policy,
  https://searchfox.org/firefox-main/source/testing/web-platform/tests/content-security-policy/inheritance/iframe-srcdoc-inheritance.html
- Tauri's IPC from frames: CVE-2024-35222, https://nvd.nist.gov/vuln/detail/CVE-2024-35222; advisory
  GHSA-57fm-592m-34r7, https://osv.dev/vulnerability/GHSA-57fm-592m-34r7
- Scripts a host injects run in every frame on WebView2:
  https://learn.microsoft.com/microsoft-edge/webview2/concepts/frames
- Page players: `@agentuse/artifacts`, https://awesome.ecosyste.ms/projects/github.com%2Fagentuse%2Fartifacts;
  Off Grid AI, https://github.com/off-grid-ai/OGAD; Claude Artifact Player,
  https://www.producthunt.com/posts/claude-artifact-player
