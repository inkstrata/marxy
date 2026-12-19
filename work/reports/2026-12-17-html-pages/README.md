# HTML pages: what Marxy should be for the pages AI sessions write

Written 2026-12-17 on Osiris, from `main` at `d77feabe`. A design, not a change: nothing in `apps/`, `packages/`
or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request and its follow-up. `census.mjs`
measured what the one-file pages AI sessions wrote on this machine ask of a reader, with its output in
`census.out.txt` (pages from other projects are counted there, not named).

## Bottom line

- **Ruled on 17 December 2026: every recommended answer, with the system's confinement deferred in priority**
  (section 11). The pieces are S19 and F71 to F81 in the tracker's Next; confinement and Open as window are F82 to
  F85 in Later.
- **First class, not specialised.** Marxy stays a reader for every file on the machine; HTML becomes the second
  kind held to Markdown's standard. A narrower app would give up what Marxy has that the pages' own viewers lack.
- **Why now: Marxy cannot open its own design reports.** Of 26 one-file pages AI sessions wrote here, 22 carry
  scripts and 16 show under 500 characters in Marxy today, because Marxy never runs a script. All ten of Marxy's
  own pages (five design prototypes, five typography labs) are among the 16.
- **The fork is where a page's scripts run.** Today they never do. Three designs:
  1. **Run, a ladder of trust.** Read (today), Run (scripts, offline, sealed) and Run online (the page's own
     network calls, host by host).
  2. **The Pages kit.** HTML gets places: a shelf of pages, what each asks for, its state kept, Freeze to a document.
  3. **The HTML studio.** Source beside the running page, a picker, templates, Marxy as the workbench and launcher.
- **Recommended: all of 1, most of 2, one piece of 3.** A spike first proves the sealed frame cannot reach the app
  (Tauri's IPC) on WebView2 and WebKit. Then Run, the console, Keep state, Freeze, Read as text, the shelf, and
  Run online last. From the studio only *Run beside Source*.
- **Every step up the ladder is warned, outside the page.** A running page can draw anything in its own area,
  including a fake Marxy prompt, so Marxy's real prompts sit in Marxy's frame, the safe choice is the default, and
  each level stays marked while it holds (section 6).
- **Lockdown, a setting that holds everything at Read, lockable by an administrator** (the owner's "high-trust
  mode"; section 7). In two layers: Marxy refuses every way it reaches beyond the file it shows (pages' scripts,
  the network, other programs), on every system, shipped with Run; and later the system itself confines Marxy, so
  a flaw in one of its readers cannot reach the disk or the network either. Only the second layer is a sandbox in
  the strict sense, and it is a different job on each system.
- **AI reaches Marxy through files, never through an API.** A session writes the page; Marxy watches the file and
  redraws it. Marxy calls no model.
- **Twelve pieces, six of them in Rust and yours to merge,** and confinement after them, one system at a time.
  Nine decisions, ruled (section 11).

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
| Ask the network from a script | 2 (both labs, posting results to a save address on this machine) |
| Show under 500 characters with scripts off | 16 |

"Characters" counts the text left once scripts, styles and tags are taken out: what the page shows when no script
runs, as in Marxy's sandbox. The ten pages of Marxy's own all show between 17 and 313 characters: a title and an
empty frame.

So the pages are small programs. They draw themselves from scripts written in the page, want a typeface from
Google, and some keep the reader's input in the browser, where it is lost when the browser's data is cleared.
None of them needs the internet for anything but typefaces; the two that call out want somewhere to save.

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

## 3. Idea one: Run, a ladder of trust

Three levels for an HTML file, each a grant kept per file in `trust.json` beside today's `html`:

| Level | Scripts | Network | Files it can read | Asked |
| --- | --- | --- | --- | --- |
| **Read** (today, no grant) | none | none (remote images on ask) | none | never |
| **Run** | the page's own | none | its folder, by relative path | once per file |
| **Run online** | the page's own | the hosts you allowed for it | its own file and the files its markup names | per file, host by host |

**Run.** A frame with `sandbox="allow-scripts"` and no `allow-same-origin`, so the page has an origin of its own
that no other page shares, loaded from a scheme of Marxy's (`marxy-run:`) and not from `srcdoc`. The scheme serves
the document's bytes (the unsaved ones when there are any) with its own policy: scripts and styles written in the
page or beside it, images and fonts from the page or beside it, `connect-src 'none'`, no forms sent, no frames, no
base. Files beside the page are served by relative path, held to its folder by the one rule links follow
(`selection/link-target.ts`), which also mends B156 for running pages. A page cannot reach the network, Marxy, any
file outside its folder, another page or the window above it; it cannot open a popup, a dialog, a download, a new
address or full screen. What it was refused is said in its console (section 4).

**Typefaces.** Google Fonts are not fetched at Run. Where a family the page asks for is one Marxy bundles, Marxy's
copy is served; otherwise the system's face stands in. Of the 24 families the nine pages ask Google for, 16 are
faces Marxy bundles (Inter, JetBrains Mono, IBM Plex Mono, Literata, Source Serif 4); Fraunces is most of the rest.

**Run online.** The same frame, with the hosts you allowed for this page added to its policy, and nothing else
changed: no cookies and no sign-ins (each page's origin is its own and empty), so a page that needs your login
belongs in your browser, and the prompt offers *Open in browser* for it. Three rules hold it:

- **Network and files do not mix freely.** A page that can read and send could send anything it can read: a page
  saved in a folder of projects would see all of them. Online, a page sees only its own file and the files its
  markup names (`src`, `href`), never its folder at large. A page that builds file paths in its scripts stays at
  Run.
- **Host by host, per file, never per place.** The prompt names the hosts the page's markup names. A call to any
  other host is refused and logged in its console with an *Allow* beside it. A page that changes on disk and
  names a new host asks again; its other grants stand.
- **Seen while it holds.** The tab is marked while a page is online, and its facts (section 4) list each host and
  how many requests went to it. None of the page players does this.

It also changes what Marxy promises. The README says nothing is sent anywhere; it would say Marxy's own code
sends nothing but the remote images you allow, and a page you put online makes its own calls, each one shown.

**The unknown it rests on.** Tauri's IPC was reachable from frames until 2.0.0-beta.20 (CVE-2024-35222), fixed by
checking the caller's origin; and WebView2 runs the scripts a host injects in every frame, not only the top one.
Whether a sealed frame on a scheme of Marxy's can reach a command must be tried on WebView2 and WebKit before
anything ships. If it can, the page runs in a webview of its own with no capabilities instead (Tauri's
multi-webview, behind its `unstable` flag), or in a window of its own. Tried on WebView2 and WebKit on 17 December:
it cannot, as long as the frame never keeps its origin. On macOS the navigation guard has to let the frame load,
and doing so needs a second wall (`../2026-12-17-run-spike/README.md`).

**Cost:** the spike (S), Run (M) and Run online (M), all touching Rust and the capabilities: yours to merge.
**Gives:** the 16 blank pages draw, and a page that truly needs a service can reach it. **Leaves:** no home for the
pages, no state, no find in a running page.

## 4. Idea two: the Pages kit

Run, plus places, by the kits design (Rail, Drawer, Page, Side, Foot):

| Place | What it holds |
| --- | --- |
| Rail | A Pages button |
| Drawer | **The shelf:** every HTML page in your places, newest first, one row each: title, folder, date, size, where it came from when the system recorded it, and marks for its level and what it asks (scripts, fonts, storage, network). Pinned rows stay at the top: the pages you use as tools, opened at their level with one key. This is the launcher. |
| Page | The page, at its level |
| Side | **Its facts:** its level and what it was given, what it asks for, the hosts it reached and how often, its outline (from a freeze), the files beside it it uses, its kept state |
| Foot | **Its console:** the page's errors, what it logs, what it was refused and why (in the Side until kits can reach the Foot) |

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

**Where a page came from.** Windows records a download's address in the file's Mark of the Web
(`Zone.Identifier`: `HostUrl`, `ReferrerUrl`) and macOS in `kMDItemWhereFroms` beside its quarantine flag. Marxy
reads them, shows them on the shelf ("from claude.ai, 12 Dec") and names them in the prompts. They are signals, not
proof: any program can strip or write them.

**Cost:** L in all, in six pieces after Run. **Gives:** a home for AI output; answers that are not lost; pages that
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
Handing off to Claude means Marxy starting another program or using the network. An authoring studio competes
with an editor and a browser, which do it well, and is the furthest of the three from "a reader for the files on
your machine". The authoring is the session's job now; what a person needs is to read, run, trust, keep and
compare what the session made.

**Cost:** XL. **Gives:** a good bench for hand-tuning a page (the typography labs, the prototypes). **Risk:** what
Marxy is for drifts, and the studio becomes a second product to keep up.

## 6. Warnings

What the research on security warnings says, and what Marxy takes from it:

- **A warning that stops you is heeded; one that only informs is mostly not.** In a lab study of phishing
  warnings, 79% followed an active warning (one that interrupts and needs a choice) and 13% a passive one. But
  people habituate: each needless interruption teaches the next one to be clicked through, and it carries over
  from one kind of prompt to another. So Marxy interrupts only at the step that raises a page, never to say
  something you cannot act on, and says the rest passively.
- **Trusted prompts live outside the content.** A page can draw anything in its own area, so anything there is to
  be disbelieved (the "line of death"). Marxy's prompts appear in Marxy's own notice bar or over the pane, never
  inside the page's area, which is dimmed while one is open; a running page may not go full screen, which would
  erase the line.
- **Words by R28's rule:** a short verdict first, the reasons one step away.
- **The safe choice is the default** (Enter takes it), every grant is taken back where it was given, and every
  level above Read is marked as long as it holds.

| Moment | Kind | What it says (draft) |
| --- | --- | --- |
| A page with scripts opens at Read | passive, the notice under the page (today's) | *Scripts not run.* [Run…] |
| Asking for Run | active, in the notice bar above the page | *Run this page's scripts? It stays offline and sees only the files in its folder.* [Run] [Not now]. One step away: what a running page can and cannot do. |
| Asking for Run, for a file from the internet | active, the same bar, with its source | *This page was downloaded from claude.ai on 12 Dec. Run its scripts? It stays offline and sees only the files in its folder.* [Run] [Not now] |
| Asking for Run online | active, over the pane, safe choice first | *Let this page use the internet? It could send what it shows, and the files it names, to fonts.googleapis.com and api.example.com.* [Keep it offline] [Allow these hosts]. One step away: the files it names, its source if recorded, and that sign-ins never carry over (*Open in browser* for those). |
| A call to a host not allowed | passive, in the console; active only when you press Allow | *Refused: api.other.com (3 calls).* [Allow] |
| A granted page now names a new host | active, the notice bar | *This page changed and now asks for cdn.example.net.* [Allow] [Keep it to the hosts it had] |
| While a page is online | passive, constant | a mark on the tab; *Online: 2 hosts, 14 requests* in the notice |
| Under Lockdown | passive, the notice | *Lockdown is on: scripts are not run.* No button: it is lifted only in Settings. |

There is no "always allow everything" and no grant per folder for Run online.

## 7. Lockdown: a setting that holds everything at Read

The owner's "high-trust mode": one setting, for people who open files from people they do not trust (a source's
documents, a case's discovery, a help desk's attachments), that keeps everything Marxy does sealed, and that can be
locked so it cannot be turned off from inside Marxy.

**The name.** "High trust" collides with the ladder, where higher trust means a page may do more; here it means
Marxy may do less. *Lockdown* is the word Apple uses for the same idea and says what it does (decision 7).

**What others do.** Tor Browser has three levels the reader sets for every site, the last of which blocks
JavaScript everywhere: Lockdown is Marxy's version of that last level. Apple's Lockdown Mode turns off complex web
features and web fonts for the whole device. Office opens files from the internet in Protected View, a read-only
sandbox, with its rules set by administrators' policy. Acrobat's Protected Mode confines PDF handling to a sandbox
with a broker process, and an administrator locks it on through a registry key the user cannot write
(`FeatureLockDown`). VS Code opens unfamiliar folders in Restricted Mode, and its settings can be enforced by
policy (`Software\Policies\Microsoft\VSCode` on Windows, `/etc/vscode/policy.json` on Linux), as Chrome's are
(`Software\Policies\Google\Chrome`, managed preferences on macOS, `/etc/opt/chrome/policies/managed`).

**What it holds.** Every way Marxy reaches beyond the file it shows, today and planned:

| What | Today | Under Lockdown |
| --- | --- | --- |
| A page's scripts (Run) | planned | refused: every page at Read |
| A page's network (Run online) | planned | refused |
| Remote images in a document or a message | on ask, per document | refused; the offer is not shown |
| Raw HTML in Markdown (the HTML grant) | on ask, per document | refused; existing grants are not used |
| A link opened in the browser | on a press | refused; the address is copied instead |
| Open with the system's app | a verb | refused (Reveal still works: it shows the file, it does not open it) |
| The external editor | a verb | refused |
| Your own `[[command]]` programs | a key | refused |
| History (git) | on a file in a repository | refused: git is a program, and reads the repository's settings |
| Marxy's own readers (archives, Office, mail, PDF, SQLite, fonts, images, media) | drawn | still drawn: only confinement, below, holds them |

**Two layers, and which one is a sandbox.**

- **Layer one, refusals.** Marxy's own code refuses each row above, in the shell and in the commands, on every
  system. It is cheap, and it stops Marxy from choosing to reach out. It does not stop a flaw in one of Marxy's
  readers from being made to: a crafted archive that found a bug in a reader would run with your rights. Pages'
  scripts are already held by the engines' own sandboxes (Chromium's in WebView2, where renderers run in an
  AppContainer or at low integrity; WebKit's content process on macOS), so the gap is Marxy's own process.
- **Layer two, confinement.** The system refuses, even if Marxy is fooled: no network, files only in your places
  and Marxy's data folders, no programs started. It is a different job on each system:
  - **Linux: Landlock, at start.** A process may confine itself and everything it starts, with no privileges:
    files since kernel 5.13, TCP connections from Landlock ABI 4 (kernel 6.7), UDP from ABI 10, checked at run
    time. Marxy applies it before the window opens when Lockdown is on; it holds until Marxy quits. M.
  - **macOS: a second build.** The App Sandbox is set when an app is signed, not when it runs, and the call that
    once confined a running process (`sandbox_init`) is deprecated, its profile language undocumented. So a
    confined Marxy on a Mac is a separate build signed with the App Sandbox and without the network entitlement,
    your places granted through the open panel and kept as security-scoped bookmarks, which Marxy's places map onto
    well. Whether an unnotarised build can carry it is for a spike. L.
  - **Windows: readers in a helper.** Marxy's readers would move into a helper process started with a restricted
    token or in an AppContainer, the main process brokering every file it may read, as Acrobat's Protected Mode
    does. XL.

**The lock.**

- **By an administrator.** A policy in a place only an administrator can write: `HKLM\SOFTWARE\Policies\Marxy` on
  Windows, managed preferences for `dev.marxy.app` (a configuration profile) on macOS, `/etc/marxy/policy.toml` on
  Linux. Marxy reads it before anything else and ignores one a user could have written. A setting it names cannot
  be changed in Marxy: Settings shows *Set by your administrator*. Lockdown is the first such setting; the same
  policy can lock others (remote images, your own commands).
- **By yourself.** Turning Lockdown on in Settings takes effect at once. Turning it off is only in Settings, never
  from a notice, a page or a command a document could suggest; it asks once and takes effect when Marxy restarts,
  as Apple's does both ways.
- **Seen.** While Lockdown is on, a mark in Marxy's frame says so in every window.

**Checked against the Mac's own Lockdown Mode.** When a Mac is in Apple's Lockdown Mode, its web views apply it to
Marxy too, and Apple says web fonts may not show. Marxy's bundled faces load as web fonts, so on such a Mac its
typesetting may fall back to the system's faces. Not tried; it belongs to the spike.

## 8. The three side by side

| | 1. Run | 2. Pages kit | 3. Studio |
| --- | --- | --- | --- |
| The 16 blank pages draw | yes | yes | yes |
| A home and a launcher for pages | no | the shelf, pins | the bench |
| Answers and ticks kept | no | Keep state | no |
| A page becomes a document (find, export, compare) | no | Freeze, Read as text | no |
| Network | Run online, host by host | the same | needed for a hand-off |
| Writes files | no | only on Save | yes, as an editor |
| Held at Read by Lockdown | yes | yes | yes |
| Rust, yours to merge | 3 pieces | the same, and where a page came from | the same, more |
| Size | M | L | XL |
| Keeps Marxy a reader | yes | yes | no |

## 9. Recommendation

**Build Run and Lockdown's refusals together, then the Pages kit, Run online last, and take from the studio only
*Run beside Source*.**

1. **Specialise? No: first class.** The page players are a crowded, shallow niche. Marxy's case is that one reader
   handles every file the same careful way; HTML joins Markdown in the tier held to the full standard (which
   answers part of R20).
2. **Run is the floor.** Without it Marxy shows AI pages as empty frames, its own prototypes included.
3. **No new power without its off switch.** Lockdown's refusals ship with Run, so the release that first runs a
   page's scripts is also the one that can refuse to. The administrator's lock follows; confinement comes after,
   Linux first (cheapest), then macOS, then Windows. (Ruled: confinement is deferred in priority, to Later.)
4. **Keep state and Freeze are what no player has.** Keep state stops answers being lost; Freeze turns a page into
   something Marxy already reads, finds in, exports and compares. Both follow from one served script.
5. **Run online, last and narrow.** None of today's 26 pages needs it beyond typefaces, which Marxy mostly has; it
   is for pages to come. Per file, host by host, its own and named files only, always marked.
6. **The launcher is the shelf's pins,** not a studio.
7. **From the studio, Run beside Source only.** Source in one pane and Run in the other, redrawn from the unsaved
   bytes: the scheme already serves them, so this costs little.
8. **AI through files.** A session writes the page; the watch redraws it; Keep state carries the reader's input
   across the rewrite. Marxy never calls a model.

## 10. The pieces

| # | Piece | Size | Notes |
| --- | --- | --- | --- |
| 0 | **Spike: the sealed frame.** Probe pages on WebView2 and WebKit: no IPC, no storage, no network, no navigation of the window, no popups, no full screen; unsaved bytes served; files beside served and held to the folder; `localStorage` replaced before the page's scripts; the parent hears only its own frame; Marxy's faces under the Mac's Lockdown Mode | S | Rust and capabilities: yours to merge. Settles frame or own webview |
| 1 | **Run.** The grant, the scheme, the frame, the policy, the prompts outside the page, bundled faces for Google's | M | Rust and capabilities: yours to merge |
| 2 | **Lockdown's refusals.** The setting, every row of section 7's table refused at the shell, the mark, off only in Settings and at restart | M | Rust: yours to merge. Lands with piece 1 |
| 3 | **Console** in the Side, the Foot later | S | |
| 4 | **Keep state**, and Keep beside on Save | M | |
| 5 | **Freeze**, with Find, Copy, Export and Compare through their own paths | M | |
| 6 | **Read as text** through the XHTML reader | S | |
| 7 | **Where a page came from**: Mark of the Web and `kMDItemWhereFroms`, read only | S | Rust: yours to merge |
| 8 | **The shelf and the facts**: the Pages kit's Rail, Drawer and Side; pins | M | After the explorer queue, whose index it lists from |
| 9 | **Run beside Source**, from unsaved bytes | S | |
| 10 | **The administrator's lock**: the policy read on each system, *Set by your administrator* | M | Rust: yours to merge |
| 11 | **Run online**: hosts in the frame's policy, own and named files only, the prompts, the mark, the count | M | Rust: yours to merge. Last |
| later | Confinement: Linux (Landlock, M), macOS (a sandboxed build, L, after its spike), Windows (readers in a helper, XL); Open as window | | One system at a time |

In the tracker: piece 0 is S19 and pieces 1 to 11 are F71 to F81, in Next; the confinement of each system (F82 to
F84) and Open as window (F85) are in Later.

## 11. Decisions for the owner

Ruled on 17 December 2026: the owner approved every recommended answer (R30), with one change to the eighth:
"Approve all, system sandbox confinement deferred in priority". Confinement keeps its place in the design and its
order (Linux, then macOS, then Windows), but its rows wait in Later rather than following the administrator's lock.

- [x] **1. What HTML is to Marxy:** first class, held to Markdown's standard (recommended); an HTML-first app; or
      as it is. This answers R20 for HTML: it joins the tier held to the full standard.
- [x] **2. Who may run a page's scripts:** a grant per file, asked once (recommended); also a grant per place, so
      every page under a folder you name runs without asking; or never.
- [x] **3. Network for a running page:** a third level, Run online: per file, host by host, a new host asked again,
      its own and named files only, marked while it holds, built last (recommended); none, typefaces stand in; or
      any host once a page is allowed online.
- [x] **4. A page's kept state:** in Marxy's data per path, beside the file only on Save (recommended); kept but
      never beside; or not kept.
- [x] **5. The studio:** Run beside Source only (recommended); the whole studio; or none.
- [x] **6. When:** the spike in the next weekly plan, then Run and Lockdown's refusals together, behind the explorer
      queue and R29's file verbs (recommended); or after the release (R14).
- [x] **7. The mode's name:** Lockdown (recommended); High-trust mode; or Sealed.
- [x] **8. Lockdown's reach:** refusals on every system with Run, confinement later one system at a time, Linux
      first (recommended, **with confinement deferred in priority**); refusals only; or nothing shipped until all
      three systems confine.
- [x] **9. The lock:** an administrator's policy, plus your own switch that lifts only in Settings and at restart
      (recommended); the policy only; or the switch only.

## 12. What this report did not do

- It did not try whether a frame can reach Tauri's IPC, or how Marxy's faces fare under the Mac's Lockdown Mode.
  Both are piece 0, and Run waits on it.
- Confinement was read about, not tried on any system: Landlock under WebKitGTK, a sandboxed Mac build of an
  unnotarised app, and a reader helper on Windows each need their own spike.
- No prototype and no pictures: the request was for the fork, and the ruling decides what is worth drawing. The
  warnings' words are drafts for R28's pass.
- The census counts characters outside scripts and styles; the 26 pages were not opened in the real window.
- The page players named in section 1 were read about, not tried.

## Sources

- Inherited policy in `srcdoc` frames: WHATWG thread on `srcdoc` and CSP,
  https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2012-June/078745.html; the platform test of a `srcdoc`
  frame under its parent's policy,
  https://searchfox.org/firefox-main/source/testing/web-platform/tests/content-security-policy/inheritance/iframe-srcdoc-inheritance.html
- Tauri's IPC from frames: CVE-2024-35222, https://nvd.nist.gov/vuln/detail/CVE-2024-35222; advisory
  GHSA-57fm-592m-34r7, https://osv.dev/vulnerability/GHSA-57fm-592m-34r7
- Scripts a host injects run in every frame on WebView2:
  https://learn.microsoft.com/microsoft-edge/webview2/concepts/frames; WebView2's renderer sandbox:
  https://learn.microsoft.com/en-us/deployedge/webview2-security-tools
- Page players: `@agentuse/artifacts`, https://awesome.ecosyste.ms/projects/github.com%2Fagentuse%2Fartifacts;
  Off Grid AI, https://github.com/off-grid-ai/OGAD; Claude Artifact Player,
  https://www.producthunt.com/posts/claude-artifact-player
- Warnings: Egelman, Cranor and Hong, "You've Been Warned" (CHI 2008),
  https://css.csail.mit.edu/6.566/2018/readings/youve-been-warned.pdf; on habituation,
  https://cacm.acm.org/blogcacm/designing-effective-warnings and
  https://blues.cs.berkeley.edu/wp-content/uploads/2018/01/chi18-warnings.pdf; the line of death,
  https://textslashplain.com/2017/01/14/the-line-of-death/ and Chromium's
  https://chromium.googlesource.com/chromium/src/+/main/docs/security/security-considerations-for-browser-ui.md
- Modes and locks: Tor Browser's security levels, https://tb-manual.torproject.org/security-settings; Apple's
  Lockdown Mode, https://support.apple.com/en-in/HT212650, and its web view switch,
  https://developer.apple.com/documentation/webkit/wkwebpagepreferences; Office's Protected View,
  https://support.microsoft.com/office/what-is-protected-view-d6f09ac7-e6b9-4495-8e43-2bbcdbcb6653; Acrobat's
  Protected Mode and its lock, https://www.adobe.com/devnet-docs/acrobatetk/tools/PrefRef/Windows/Privileged.html
  and https://www.adobe.com/ee/devnet-docs/acrobatetk/tools/AppSec/sandboxprotections.html; VS Code's Restricted
  Mode and policies, https://code.visualstudio.com/docs/editing/workspaces/workspace-trust and
  https://code.visualstudio.com/docs/enterprise/policies; Chrome's policy locations,
  https://chromium.googlesource.com/chromium/src/+/HEAD/docs/enterprise/policies.md
- Confinement: Landlock, https://docs.kernel.org/userspace-api/landlock.html; the App Sandbox and its entitlements,
  https://developer.apple.com/documentation/security/app-sandbox; `sandbox_init`'s deprecation and the undocumented
  profile language, https://developer.apple.com/forums/thread/777509
- Where a file came from: Mark of the Web, https://en.wikipedia.org/wiki/Mark_of_the_Web and
  https://isc.sans.edu/diary.html?date=2025-03-03; `kMDItemWhereFroms`,
  https://eclecticlight.co/2017/12/21/xattr-com-apple-metadatakmditemwherefroms-origin-of-downloaded-file/
